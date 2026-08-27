import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { LanguageCode } from "@/config/languages";
import { DEFAULT_LANGUAGE, getLanguage } from "@/config/languages";
import { resolveLLMProvider } from "@/lib/providers/llm.server";
import {
  assessEligibility,
  nextMissingField,
  rankAssessments,
  type EligibilityAssessment,
} from "./eligibility";
import {
  mergeProfile,
  PROFILE_FIELD_LABELS,
  profileCompleteness,
  type CitizenProfile,
  type ConversationTurn,
  type ProfileField,
} from "./profile";
import { retrieveSchemes } from "./retrieval.server";
import { sanitizeSpokenReply } from "./reply-validator";

const MAX_RESULTS = 5;

const GraphState = Annotation.Root({
  utterance: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  language: Annotation<LanguageCode>({
    reducer: (_, next) => next,
    default: () => DEFAULT_LANGUAGE,
  }),
  history: Annotation<ConversationTurn[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  profile: Annotation<CitizenProfile>({ reducer: (_, next) => next, default: () => ({}) }),
  retrievalQuery: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  relevance: Annotation<Map<string, number>>({
    reducer: (_, next) => next,
    default: () => new Map(),
  }),
  assessments: Annotation<EligibilityAssessment[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  followUpField: Annotation<ProfileField | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  reply: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  summary: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  stage: Annotation<"gathering" | "results">({
    reducer: (_, next) => next,
    default: () => "gathering",
  }),
  /** True when the citizen asked about one specific scheme by name. */
  focused: Annotation<boolean>({ reducer: (_, next) => next, default: () => false }),
  // How retrieval went for this turn, so the page can tell the citizen whether
  // we answered from stored data or fetched fresh pages from MyScheme.
  liveScrape: Annotation<{ scrapeAttempted: boolean; scraped: number }>({
    reducer: (_, next) => next,
    default: () => ({ scrapeAttempted: false, scraped: 0 }),
  }),
});

type State = typeof GraphState.State;

function historyText(history: ConversationTurn[]): string {
  return history
    .slice(-8)
    .map((turn) => `${turn.role === "user" ? "Citizen" : "Assistant"}: ${turn.content}`)
    .join("\n");
}

const NAME_STOPWORDS = new Set([
  "scheme",
  "schemes",
  "yojana",
  "yojna",
  "scholarship",
  "pension",
  "government",
  "national",
  "state",
  "india",
]);

/**
 * Did the citizen name one particular scheme? If most of that scheme's own
 * title words appear in what they said, we answer about that scheme alone.
 */
function namedSchemeAsk(utterance: string, name: string): boolean {
  const words = (text: string) =>
    (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((w) => !NAME_STOPWORDS.has(w));
  const asked = new Set(words(utterance));
  const title = words(name);
  if (asked.size === 0 || title.length === 0) return false;
  const hits = title.filter((word) => asked.has(word)).length;
  return hits / title.length >= 0.5;
}

/** Agent 1 — profile extraction from free speech. Never a form. */
async function profileAgent(state: State): Promise<Partial<State>> {
  const llm = resolveLLMProvider();
  const extracted = await llm.completeJson<Partial<CitizenProfile>>(
    [
      {
        role: "system",
        content: [
          "You extract structured facts from what an Indian citizen says about themselves.",
          "Only include a key when the citizen actually stated or clearly implied it. Never guess.",
          "Keys: age (number), gender (male|female|other), occupation (english lowercase word),",
          "annualIncome (number of rupees per year), state (English state name), district,",
          "socialCategory (SC|ST|OBC|General|EWS|Minority), landHolding (boolean), disability (boolean),",
          "maritalStatus, householdSize (number), needs (array of short English need phrases).",
          "Convert spoken amounts: 'do lakh' = 200000, '50 thousand' = 50000.",
        ].join(" "),
      },
      {
        role: "user",
        content: `Conversation so far:\n${historyText(state.history)}\n\nLatest message: ${state.utterance}`,
      },
    ],
    {},
    { maxTokens: 180 },
  );
  return { profile: mergeProfile(state.profile, extracted) };
}

/**
 * Agent 2 — retrieval query. Built locally from the utterance and the profile
 * we already know, so the turn spends no extra model round trip on it.
 */
function buildRetrievalQuery(state: State): string {
  return [state.utterance, ...(state.profile.needs ?? []), state.profile.occupation ?? ""]
    .filter(Boolean)
    .join(" ")
    .slice(0, 300);
}

/**
 * Agents 1-3 combined — profile extraction and RAG retrieval run at the same
 * time instead of one after the other, which removes most of the turn latency.
 */
async function understandAgent(state: State): Promise<Partial<State>> {
  const retrievalQuery = buildRetrievalQuery(state);
  const trace = { scrapeAttempted: false, scraped: 0 };
  const [profile, retrieved] = await Promise.all([
    profileAgent(state).then((patch) => patch.profile ?? state.profile),
    retrieveSchemes(retrievalQuery || state.utterance, 10, {
      state: state.profile.state ?? null,
      trace,
    }),
  ]);
  const relevant = await filterRelevant(state.utterance, retrieved);
  // One scheme asked about by name, or only one genuinely relevant match:
  // answer about that scheme alone and skip everything else.
  const focused =
    relevant.length === 1 ||
    (relevant.length > 1 && namedSchemeAsk(state.utterance, relevant[0]!.scheme.name));
  const chosen = focused ? relevant.slice(0, 1) : relevant;
  return {
    profile,
    retrievalQuery,
    focused,
    liveScrape: trace,
    relevance: new Map(chosen.map((entry) => [entry.scheme.id, entry.similarity])),
    assessments: chosen.map((entry) => assessEligibility(entry.scheme, profile)),
  };
}

/**
 * Gemini reranks what the vector search returned and throws away anything that
 * does not actually answer the citizen's question. Showing an unrelated scheme
 * is worse than showing none, so an empty list is a valid outcome here.
 */
async function filterRelevant(
  utterance: string,
  retrieved: Awaited<ReturnType<typeof retrieveSchemes>>,
): Promise<Awaited<ReturnType<typeof retrieveSchemes>>> {
  if (retrieved.length === 0 || utterance.trim().length < 4) return retrieved;
  const llm = resolveLLMProvider();
  const listing = retrieved
    .map(
      (entry, index) =>
        `${index}. ${entry.scheme.name} — ${(entry.scheme.description ?? "").slice(0, 200)}`,
    )
    .join("\n");
  const picked = await llm.completeJson<number[]>(
    [
      {
        role: "system",
        content:
          "You judge whether each government scheme actually answers the citizen's question. Return a JSON array of the indexes that are genuinely relevant, best first. Return [] when none of them are relevant. Never include a scheme just because it shares a word.",
      },
      { role: "user", content: `Citizen question: ${utterance}\n\nSchemes:\n${listing}` },
    ],
    retrieved.map((_, index) => index),
    { maxTokens: 80 },
  );
  const order = Array.isArray(picked) ? picked : [];
  const filtered = order
    .map((index) => retrieved[index])
    .filter((entry): entry is (typeof retrieved)[number] => Boolean(entry))
    .slice(0, MAX_RESULTS);
  return filtered;
}

/** Agent 4 — deterministic eligibility + ranking + next-question selection. */
async function eligibilityAgent(state: State): Promise<Partial<State>> {
  const ranked = rankAssessments(state.assessments, state.relevance);
  // A named-scheme question is answered straight away — no profile questions.
  if (state.focused) {
    return { assessments: ranked, followUpField: null, stage: "results" };
  }
  const viable = ranked.filter((entry) => entry.verdict !== "not_eligible");
  const missing = nextMissingField(viable);
  const completeness = profileCompleteness(state.profile);
  const askedFields = new Set(
    state.history
      .filter((turn) => turn.role === "assistant")
      .flatMap((turn) => Object.entries(PROFILE_FIELD_LABELS)
        .filter(([, label]) => turn.content.toLowerCase().includes(label.split(" ")[0]!))
        .map(([field]) => field as ProfileField)),
  );
  const askable = missing && !askedFields.has(missing) ? missing : null;
  // Anyone — including a first-time visitor with no saved details — gets the
  // full answer once we have matches. We ask at most one question per chat.
  const enoughInfo = completeness >= 60 || viable.length === 0 || askedFields.size >= 1;
  if (viable.length > 0) {
    // Matches in hand: answer with benefits, documents and where to apply
    // instead of asking anything, even for a brand-new visitor.
    return { assessments: ranked, followUpField: null, stage: "results" };
  }
  return {
    assessments: ranked,
    followUpField: enoughInfo && !askable ? null : askable,
    stage: askable && !enoughInfo ? "gathering" : "results",
  };
}

/** Agent 5 — speaks back in the citizen's own language. */
/** Model output that is scaffolding or a truncated fragment must never be spoken. */
function usableReply(text: string): string | null {
  return sanitizeSpokenReply(text);
}

async function conversationAgent(state: State): Promise<Partial<State>> {
  const llm = resolveLLMProvider();
  const languageName = getLanguage(state.language).englishLabel;
  const top = state.assessments.filter((entry) => entry.verdict !== "not_eligible").slice(0, MAX_RESULTS);

  if (!state.focused && state.stage === "gathering" && state.followUpField) {
    const reply = await llm.complete(
      [
      {
        role: "system",
        content: [
          `You are GenIndian AI, a warm human-sounding government-scheme helper talking with a citizen who may not read well.`,
          `Reply ONLY in ${languageName}, out loud, like a kind neighbour on a phone call: at most two short sentences, everyday words, no bullet points, no markdown, no emoji.`,
          `Acknowledge what they said, then gently ask about their ${PROFILE_FIELD_LABELS[state.followUpField]}.`,
          `Never list schemes yet. Never ask more than one thing. Never use English jargon or numbers in digits.`,
        ].join(" "),
      },
      { role: "user", content: `Citizen said: ${state.utterance}` },
      ],
      { maxTokens: 90 },
    );
    return {
      reply:
        usableReply(reply) ||
        `I heard you. Could you also tell me your ${PROFILE_FIELD_LABELS[state.followUpField]}?`,
    };
  }

  if (state.focused) {
    const only = state.assessments[0];
    if (only) {
      const reply = await llm.complete(
        [
          {
            role: "system",
            content: [
              `You are GenIndian AI. The citizen asked about ONE scheme: "${only.scheme.name}".`,
              `Reply ONLY in ${languageName}, spoken plainly, at most 5 short sentences.`,
              `Answer only about this scheme: what it gives, who can get it, and the first step to apply.`,
              `Do not mention any other scheme, do not greet, do not ask questions, do not add closing pleasantries or filler.`,
              `Never invent a detail. If something is UNKNOWN, leave it out. No markdown, no bullet points, no emoji.`,
            ].join(" "),
          },
          {
            role: "user",
            content: `Citizen question: ${state.utterance}\nScheme: ${only.scheme.name}\nBenefit: ${
              only.scheme.benefits ?? "UNKNOWN"
            }\nWho can get it: ${only.scheme.eligibility_text ?? "UNKNOWN"}\nHow to apply: ${
              only.scheme.application_process ?? "UNKNOWN"
            }`,
          },
        ],
        { maxTokens: 200 },
      );
      return {
        reply:
          usableReply(reply) ||
          `${only.scheme.name}: ${only.scheme.benefits ?? "Details are published on the official page."}`,
      };
    }
  }

  const schemeBrief = top
    .map(
      (entry, index) =>
        `${index + 1}. ${entry.scheme.name} — verdict ${entry.verdict}. Benefit: ${
          entry.scheme.benefits ?? "UNKNOWN"
        }. Rules checked: ${entry.rules.map((rule) => `${rule.rule}:${rule.status}`).join(", ")}`,
    )
    .join("\n");

  // Nothing passed the rules, but we may still have assessed close matches.
  // Telling the citizen "no scheme exists" while we did look at one is wrong,
  // so we speak about the closest scheme and why it did not fit.
  const closest = top.length === 0 ? state.assessments.slice(0, 2) : [];
  const closestBrief = closest
    .map(
      (entry, index) =>
        `${index + 1}. ${entry.scheme.name}. Benefit: ${entry.scheme.benefits ?? "UNKNOWN"}. Why it did not fit: ${
          entry.failedReasons.join("; ") || "some details are still missing"
        }. How to apply: ${entry.scheme.application_process ?? "UNKNOWN"}`,
    )
    .join("\n");

  const reply = await llm.complete(
    [
    {
      role: "system",
      content: [
        `You are GenIndian AI. Reply ONLY in ${languageName}, in a natural spoken voice, at most 4 short sentences.`,
        `Sound like a real person talking, not a document: no markdown, no bullet points, no emoji, no abbreviations that cannot be spoken.`,
        top.length > 0
          ? `Name the best scheme and say in simple words what the citizen gets and the very first step to apply.`
          : closest.length > 0
            ? `Do NOT say that no scheme exists. Name the closest scheme, say plainly why it may not fit yet, and give the one thing the citizen should do or tell you next.`
            : `Say briefly that you could not find a scheme for this yet, and ask one simple question that would help you find one.`,
        `Never repeat yourself, never add filler sentences about rules or missing information, and never contradict yourself.`,
        `Never invent a scheme, amount or rule that is not in the list. If a detail is UNKNOWN, simply leave it out.`,
      ].join(" "),
    },
    {
      role: "user",
      content: `Citizen question: ${state.utterance}\nCitizen profile: ${JSON.stringify(state.profile)}\n${
        top.length > 0
          ? `Matched schemes:\n${schemeBrief}`
          : closest.length > 0
            ? `Closest schemes we checked:\n${closestBrief}`
            : "We have no scheme for this question."
      }`,
    },
    ],
    { maxTokens: 170 },
  );

  return {
    reply:
      usableReply(reply) ||
      (top.length > 0
        ? `I found ${top.length} schemes that may suit you. Please look at the list below.`
        : closest.length > 0
          ? `The closest scheme I found is ${closest[0]!.scheme.name}. Tell me a little more about yourself so I can check it properly.`
          : "I could not find a matching scheme yet. Tell me a little more about yourself."),
  };
}

/** Agent 6 — a plain-language written summary for WhatsApp and the screen. */
async function summaryAgent(state: State): Promise<Partial<State>> {
  if (state.stage !== "results") return { summary: "" };
  const top = state.assessments
    .filter((entry) => entry.verdict !== "not_eligible")
    .slice(0, MAX_RESULTS);
  const shown = top.length > 0 ? top : state.assessments.slice(0, 2);
  const { formatSchemeSummary } = await import("./scheme-template");
  return { summary: formatSchemeSummary(shown) };
}

const workflow = new StateGraph(GraphState)
  .addNode("understand", understandAgent)
  .addNode("assess_eligibility", eligibilityAgent)
  .addNode("compose_reply", conversationAgent)
  .addNode("write_summary", summaryAgent)
  .addEdge(START, "understand")
  .addEdge("understand", "assess_eligibility")
  .addEdge("assess_eligibility", "compose_reply")
  .addEdge("compose_reply", "write_summary")
  .addEdge("write_summary", END);

const compiled = workflow.compile();

export interface AssistantTurnInput {
  utterance: string;
  language: LanguageCode;
  history: ConversationTurn[];
  profile: CitizenProfile;
}

export interface AssistantTurnOutput {
  reply: string;
  summary: string;
  profile: CitizenProfile;
  stage: "gathering" | "results";
  followUpField: ProfileField | null;
  assessments: EligibilityAssessment[];
  completeness: number;
  liveScrape: { scrapeAttempted: boolean; scraped: number };
}

export async function runAssistantTurn(input: AssistantTurnInput): Promise<AssistantTurnOutput> {
  const result = (await compiled.invoke({
    utterance: input.utterance,
    language: input.language,
    history: input.history,
    profile: input.profile,
  })) as State;

  return {
    reply: result.reply,
    summary: result.summary,
    profile: result.profile,
    stage: result.stage,
    followUpField: result.followUpField,
    // Never hand back an empty list when we did assess something: showing the
    // closest scheme with its reason is more useful than showing nothing.
    assessments: (() => {
      const viable = result.assessments
        .filter((entry) => entry.verdict !== "not_eligible")
        .slice(0, MAX_RESULTS);
      return viable.length > 0 ? viable : result.assessments.slice(0, 2);
    })(),
    completeness: profileCompleteness(result.profile),
    liveScrape: result.liveScrape ?? { scrapeAttempted: false, scraped: 0 },
  };
}