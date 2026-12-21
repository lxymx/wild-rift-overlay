import { useEffect, useRef, useState } from "react";
import { unconcludedSchedule } from "../shared/overlays.js";
import { enabledStageOrder } from "../shared/pipeline.js";

const DRAFT_PATH = "/overlay/draft";
const GAME_PATH = "/overlay/game";
const BRACKET_PATH = "/overlay/bracket";
const POSTGAME_PATH = "/overlay/postgame";
const SCHEDULE_PATH = "/overlay/schedule";
const CASTERS_PATH = "/overlay/casters";

const BRACKET_STAGES = [
  ["playIns", "Play-ins"],
  ["group", "Group stage"],
  ["swiss", "Swiss stage"],
  ["playoffs", "Playoffs"],
];
const BRACKET_PARAM = { playIns: "playIns", group: "groupStage", swiss: "swiss", playoffs: "playoffs" };

function isTestMode() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mode") === "test";
}

// Build an overlay URL with the Test Mode flag and/or the preview polling flag.
export function overlayUrl(path, { test = false, embed = false } = {}) {
  const [base, query = ""] = String(path).split("?");
  const params = new URLSearchParams(query);
  if (test) params.set("mode", "test");
  if (embed) params.set("embed", "1");
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

function OpenIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </svg>
  );
}

function ReloadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </svg>
  );
}

// 16:9 live preview: the real overlay page at 1920x1080, scaled to the card.
function OverlayPreview({ src, title, reloadKey }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.2);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => {
      const width = el.clientWidth;
      if (width > 0) setScale(width / 1920);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="overlay-preview" ref={wrapRef}>
      <iframe
        key={`${src}-${reloadKey}`}
        className="overlay-preview-frame"
        src={src}
        title={title}
        tabIndex={-1}
        aria-hidden="true"
        loading="lazy"
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}

// Card grid of every overlay, with a live preview and a bottom action bar.
export function OverlayCards({ state, update }) {
  const test = isTestMode();
  const t = state.tournament || {};
  const [copiedKey, setCopiedKey] = useState("");
  const [reloads, setReloads] = useState({});
  const copiedTimer = useRef(null);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  const stageLabel = Object.fromEntries(BRACKET_STAGES);
  const bracketStages = enabledStageOrder(t).map((key) => [key, stageLabel[key] || key]);
  const cards = [];
  cards.push({ key: "draft", title: "Draft overlay", desc: "Pick and ban board", path: DRAFT_PATH, showKey: "draft" });
  cards.push({ key: "game", title: "In-game overlay", desc: "Clock and objectives", path: GAME_PATH, showKey: "game" });
  if (bracketStages.length === 0) {
    cards.push({ key: "bracket", title: "Bracket overlay", desc: "Tournament bracket graphic", path: BRACKET_PATH, reloadOnly: true });
  } else {
    for (const [key, label] of bracketStages) {
      cards.push({
        key: `bracket-${key}`,
        title: `${label} bracket`,
        desc: "Tournament bracket graphic",
        path: `${BRACKET_PATH}?stage=${BRACKET_PARAM[key] || key}`,
        reloadOnly: true,
      });
    }
  }
  cards.push({ key: "postgame", title: "Post-Game overlay", desc: "Result, gold breakdown and bans", path: POSTGAME_PATH, showKey: "postgame" });
  cards.push({
    key: "schedule",
    title: "Today's Schedule",
    desc: unconcludedSchedule(t).length > 0 ? "Today's schedule / matches board" : "Pick matches in the Other tab",
    path: SCHEDULE_PATH,
    reloadOnly: true,
  });
  cards.push({ key: "casters", title: "Casters", desc: "Animated caster lower third", path: CASTERS_PATH, castersToggle: true });

  function statusOf(card) {
    if (card.showKey) return { known: true, on: state.show?.[card.showKey] !== false };
    if (card.castersToggle) return { known: true, on: Boolean(state.casters?.on) };
    return { known: false, on: false };
  }

  function toggleCard(card) {
    update((s) => {
      if (card.showKey) {
        s.show = s.show || {};
        s.show[card.showKey] = s.show[card.showKey] === false;
        return s;
      }
      if (card.castersToggle) {
        if (!s.casters || typeof s.casters !== "object") s.casters = {};
        const next = !s.casters.on;
        s.casters.on = next;
        if (next) s.casters.shownAt = Date.now();
      }
      return s;
    });
  }

  function reloadCard(card) {
    setReloads((cur) => ({ ...cur, [card.key]: (cur[card.key] || 0) + 1 }));
  }

  async function copyLink(card) {
    try {
      const link = overlayUrl(card.path, { test });
      await navigator.clipboard.writeText(new URL(link, window.location.origin).href);
      setCopiedKey(card.key);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopiedKey(""), 1500);
    } catch {
      setCopiedKey("");
    }
  }

  function openCard(card) {
    const link = overlayUrl(card.path, { test });
    const name = link.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    window.open(link, name, "width=1600,height=900");
  }

  return (
    <div className="overlay-card-grid">
      {cards.map((card) => {
        const status = statusOf(card);
        const previewSrc = overlayUrl(card.path, { test, embed: true });
        return (
          <article className="overlay-card" key={card.key}>
            {/* Card Header */}
            <div className="overlay-card-head">
              <div className="overlay-card-titles">
                <h3 className="overlay-card-title">{card.title}</h3>
                <p className="overlay-card-desc">{card.desc}</p>
              </div>
              {status.known && (
                <span className={`overlay-card-status ${status.on ? "on" : "off"}`}>
                  <i className="dot" />
                  {status.on ? "ON" : "OFF"}
                </span>
              )}
            </div>

            {/* Live 16:9 Preview */}
            <OverlayPreview src={previewSrc} title={`${card.title} live preview`} reloadKey={reloads[card.key] || 0} />

            {/* Bottom Action Bar */}
            <div className="overlay-card-foot">
              <div className="overlay-card-foot-left">
                {card.reloadOnly ? (
                  <button
                    type="button"
                    className="overlay-icon-btn overlay-reload-btn"
                    onClick={() => reloadCard(card)}
                    title="Reload preview"
                    aria-label={`Reload ${card.title} preview`}
                  >
                    <ReloadIcon />
                    <span>Reload</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={status.on}
                    className="overlay-toggle"
                    onClick={() => toggleCard(card)}
                    title={status.on ? `Turn off ${card.title}` : `Turn on ${card.title}`}
                  >
                    <span className={`overlay-toggle-track ${status.on ? "on" : ""}`}>
                      <span className="overlay-toggle-knob" />
                    </span>
                    <span className={`overlay-toggle-text ${status.on ? "on" : ""}`}>{status.on ? "ON" : "OFF"}</span>
                  </button>
                )}
              </div>
              <div className="overlay-card-foot-right">
                <button
                  type="button"
                  className={`overlay-copy-btn ${copiedKey === card.key ? "is-copied" : ""}`}
                  onClick={() => copyLink(card)}
                  title="Copy OBS URL"
                >
                  <CopyIcon />
                  <span>{copiedKey === card.key ? "Copied!" : "Copy OBS URL"}</span>
                </button>
                <button
                  type="button"
                  className="overlay-icon-btn"
                  onClick={() => openCard(card)}
                  title="Open window"
                  aria-label={`Open ${card.title} in a new window`}
                >
                  <OpenIcon />
                  <span>Open</span>
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
