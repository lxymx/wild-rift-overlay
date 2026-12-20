// Cloudflare Worker entry for the demo site.
// Serves the built front end and the same /api/state and /api/events routes as server.js.
// The state is kept in the D1 database (binding DB), so all requests see the same state.
import { defaultState, normalizeState } from "./shared/state.js";

const KEY = "live";
const POLL_MS = 1500;

async function setup(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS state (id TEXT PRIMARY KEY, json TEXT NOT NULL, rev INTEGER NOT NULL)",
  ).run();
}

async function readState(env) {
  await setup(env);
  const row = await env.DB.prepare("SELECT json FROM state WHERE id = ?").bind(KEY).first();
  if (!row) return defaultState();
  try {
    return normalizeState(JSON.parse(row.json));
  } catch {
    return defaultState();
  }
}

async function writeState(env, state) {
  await setup(env);
  await env.DB.prepare(
    "INSERT INTO state (id, json, rev) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, rev = excluded.rev",
  )
    .bind(KEY, JSON.stringify(state), state.rev)
    .run();
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/state") {
      if (request.method === "POST") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Bad JSON." }, 400);
        const current = await readState(env);
        const next = normalizeState({ ...body, rev: (current.rev || 0) + 1, updatedAt: Date.now() });
        await writeState(env, next);
        return json({ ok: true, rev: next.rev });
      }
      return json(await readState(env));
    }

    if (url.pathname === "/api/events") {
      const encoder = new TextEncoder();
      let closed = false;
      const send = (controller, state) =>
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ state, serverNow: Date.now() })}\n\n`),
        );
      const stream = new ReadableStream({
        async start(controller) {
          controller.enqueue(encoder.encode("retry: 2000\n"));
          let last = -1;
          const tick = async () => {
            if (closed) return;
            try {
              const state = await readState(env);
              if (state.rev !== last) {
                last = state.rev;
                send(controller, state);
              }
            } catch {
              /* try again on the next tick */
            }
          };
          await tick();
          const timer = setInterval(tick, POLL_MS);
          request.signal.addEventListener("abort", () => {
            closed = true;
            clearInterval(timer);
          });
        },
        cancel() {
          closed = true;
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      });
    }

    if (url.pathname === "/api/icon") {
      return json({ error: "Icon upload is off in the demo." }, 503);
    }

    return env.ASSETS.fetch(request);
  },
};
