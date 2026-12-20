import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultState, normalizeState } from "./shared/state.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(dir, "dist");
const dataDir = path.join(dir, "data");
const dataFile = path.join(dataDir, "state.json");
const iconsDir = path.join(dataDir, "icons");
const PORT = Number(process.env.PORT) || 3001;

const ICON_EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

function load() {
  try {
    return normalizeState(JSON.parse(fs.readFileSync(dataFile, "utf8")));
  } catch {
    return defaultState();
  }
}

function save(state) {
  try {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile, JSON.stringify(state, null, 2));
  } catch (err) {
    console.error("Could not save state:", err.message);
  }
}

let state = load();
const clients = new Set();

function broadcast() {
  const payload = `data: ${JSON.stringify({ state, serverNow: Date.now() })}\n\n`;
  for (const res of clients) res.write(payload);
}

const app = express();

app.get("/api/state", (_req, res) => {
  res.json(state);
});

app.post("/api/state", express.json({ limit: "2mb" }), (req, res) => {
  state = normalizeState({ ...req.body, rev: (state.rev || 0) + 1, updatedAt: Date.now() });
  save(state);
  broadcast();
  res.json({ ok: true, rev: state.rev });
});

app.get("/api/events", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`retry: 2000\ndata: ${JSON.stringify({ state, serverNow: Date.now() })}\n\n`);
  clients.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 20000);
  req.on("close", () => {
    clearInterval(ping);
    clients.delete(res);
  });
});

app.post("/api/icon", express.raw({ type: Object.keys(ICON_EXT), limit: "4mb" }), (req, res) => {
  const ext = ICON_EXT[req.headers["content-type"]];
  if (!ext || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "Send a PNG, JPEG, WebP or GIF image." });
  }
  fs.mkdirSync(iconsDir, { recursive: true });
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  fs.writeFileSync(path.join(iconsDir, name), req.body);
  res.json({ url: `/icons/${name}` });
});

app.use("/icons", express.static(iconsDir, { maxAge: "1h" }));
app.use(express.static(dist));
app.use((_req, res) => res.sendFile(path.join(dist, "index.html")));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Overlay hub ready on http://localhost:${PORT}`);
});
