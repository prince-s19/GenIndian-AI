/**
 * Strict validator for anything we speak out loud.
 *
 * Model output can contain style/section scaffolding ("✦ Style", "Answer:",
 * "**Tone**") or a truncated tail when the token budget runs out. None of that
 * may ever reach the text-to-speech engine, so we keep only the intended
 * answer section and drop everything else.
 */

const STYLE_LABELS = [
  "style",
  "tone",
  "voice",
  "format",
  "answer",
  "response",
  "reply",
  "output",
  "note",
  "notes",
  "reasoning",
  "thinking",
  "thought",
  "plan",
  "draft",
  "summary",
  "instructions",
  "system",
  "assistant",
  "user",
];

const SENTENCE_END = /[.!?。！？|॥…]$/u;

/** Bullet, heading, decoration and label noise that is never spoken. */
function isScaffoldLine(line: string): boolean {
  const bare = line
    .replace(/^[\s*_>#\-•‣◦–—✦✧★☆*]+/u, "")
    .replace(/[\s*_:：]+$/u, "")
    .trim();
  if (!bare) return true;
  // A short line that is only a label, with or without a leading decoration.
  const words = bare.split(/\s+/);
  if (words.length <= 3 && STYLE_LABELS.includes(bare.toLowerCase())) return true;
  // "Style: something" / "Answer — ..." style prefixes are stripped elsewhere.
  return false;
}

/** Remove a leading "Answer:" / "✦ Style:" label from a line. */
function stripLeadingLabel(line: string): string {
  const match = line.match(/^[\s*_>#\-•‣◦–—✦✧★☆]*([A-Za-z ]{2,20})\s*[:：-]\s*(.+)$/u);
  if (match && STYLE_LABELS.includes((match[1] ?? "").trim().toLowerCase())) return (match[2] ?? "").trim();
  return line;
}

/** Drop a trailing fragment left behind when generation was cut off. */
function dropTruncatedTail(text: string): string {
  const parts = text.split(/(?<=[.!?。！？|॥…])\s+/u);
  if (parts.length <= 1) return text;
  const last = (parts[parts.length - 1] ?? "").trim();
  if (!SENTENCE_END.test(last)) parts.pop();
  return parts.join(" ").trim();
}

export function sanitizeSpokenReply(raw: string): string | null {
  if (!raw) return null;

  let text = raw
    .replace(/```[\s\S]*?```/g, " ") // code fences
    .replace(/<[^>]+>/g, " ") // stray tags
    .replace(/\r/g, "");

  const kept = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !isScaffoldLine(line))
    .map(stripLeadingLabel)
    .filter(Boolean);

  text = kept
    .join(" ")
    .replace(/[*_#`>|]+/gu, " ") // markdown emphasis / table pipes
    .replace(/[✦✧★☆•‣◦]+/gu, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!text) return null;

  text = dropTruncatedTail(text).trim();
  if (!text) return null;

  // Must look like a real spoken sentence, not a stray token or fragment.
  const words = text.split(/\s+/).filter(Boolean);
  if (text.length < 12 || words.length < 3) return null;
  // Reject output that is still mostly punctuation/decoration.
  const letters = text.replace(/[^\p{L}\p{N}]/gu, "");
  if (letters.length < 8) return null;

  return text;
}
