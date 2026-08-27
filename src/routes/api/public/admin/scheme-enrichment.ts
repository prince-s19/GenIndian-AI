import { createFileRoute } from "@tanstack/react-router";

/**
 * Offline maintenance endpoint for the scheme catalogue.
 *
 * GET  -> catalogue status (how many schemes are officially verified)
 * POST -> enrich the next batch of seed schemes from their official pages
 *
 * Deliberately NOT part of any conversation flow: MyScheme is scraped here, on
 * demand, by an operator holding the maintenance token — never per user turn.
 */

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "unauthorized" }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });
}

function authorized(request: Request): boolean {
  const expected = process.env["SCHEME_MAINTENANCE_TOKEN"];
  if (!expected) return false;
  const provided =
    request.headers.get("x-maintenance-token") ??
    (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (provided.length !== expected.length) return false;
  // Constant-time-ish comparison.
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/admin/scheme-enrichment")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!authorized(request)) return unauthorized();
        const { schemeCatalogueStatus } = await import("@/lib/ingestion/enrich.server");
        return json(await schemeCatalogueStatus());
      },
      POST: async ({ request }) => {
        if (!authorized(request)) return unauthorized();
        let body: {
          batchSize?: number;
          slugs?: string[];
          revalidate?: boolean;
          concurrency?: number;
          action?: "enrich" | "import-seed";
        } = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          /* empty body is fine */
        }
        if (body.action === "import-seed") {
          const { importDetailedSeedSchemes } = await import(
            "@/lib/ingestion/import-seed.server"
          );
          try {
            return json(await importDetailedSeedSchemes());
          } catch (error) {
            console.error("[scheme-seed-import] failed", error);
            return json(
              { error: error instanceof Error ? error.message : "seed import failed" },
              500,
            );
          }
        }
        const { enrichSeedSchemes } = await import("@/lib/ingestion/enrich.server");
        try {
          const summary = await enrichSeedSchemes({
            batchSize: body.batchSize ?? 5,
            concurrency: body.concurrency ?? 6,
            ...(body.slugs ? { slugs: body.slugs } : {}),
            ...(body.revalidate ? { revalidate: body.revalidate } : {}),
          });
          return json(summary);
        } catch (error) {
          console.error("[scheme-enrichment] failed", error);
          return json(
            { error: error instanceof Error ? error.message : "enrichment failed" },
            500,
          );
        }
      },
    },
  },
});