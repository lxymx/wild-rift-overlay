import { useState, useEffect, useRef } from "react";
import {
  DRAGON_TYPES,
  DRAFT_SEQUENCE,
  championKey,
  clockText,
  draftStepMs,
  dragonOf,
  emptySlots,
  gameMs,
  newTournamentId,
  objectiveStatus,
  spawnTimeMs,
  parseClock,
  pickSlotOfStep,
} from "../shared/state.js";
import { CHAMPION_NAMES, championIcon } from "./championIcons.js";
import { SlotIcon } from "./SlotIcon.jsx";
import { baseStageMatches, computePipeline, feedPlaceholder } from "../shared/pipeline.js";
import { DeleteTournamentModal, ModeSelect, TournamentSetup, TournamentTeamsPanel, deleteTournamentData, saveActiveTournament } from "./TournamentSetup.jsx";
import { ScheduleControl } from "./ScheduleOverlay.jsx";
import { CastersPanel } from "./CastersOverlay.jsx";
import { useLiveState } from "./useLiveState.js";
import TestMode from "./TestMode.jsx";
import { useNow } from "./useNow.js";

const DRAFT_PATH = "/overlay/draft";
const GAME_PATH = "/overlay/game";
const BRACKET_PATH = "/overlay/bracket";
const SCHEDULE_PATH = "/overlay/schedule";

// Champion name -> portrait URL, the same lookup that the Draft overlay uses.
// Plain URLs and data URLs pass through as they are.
function resolveChampionPortrait(value, kind = "square") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^(\/|https?:\/\/|data:image\/)/i.test(raw)) return raw;
  return championIcon(raw, kind);
}

function openWindow(path) {
  const name = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  window.open(path, name, "width=1600,height=900");
}

// Bracket overlay links: one page for each chosen stage.
const BRACKET_STAGES = [
  ["playIns", "Play-ins"],
  ["group", "Group stage"],
  ["swiss", "Swiss stage"],
  ["playoffs", "Playoffs"],
];
const BRACKET_PARAM = { playIns: "playIns", group: "groupStage", swiss: "swiss", playoffs: "playoffs" };

// Champion stats, counted automatically: picks and bans when a slot is locked,
// and wins and losses when a team gets a game in the series score.
function addChampCount(s, name, field, delta) {
  const key = championKey(name);
  if (!key) return;
  if (!s.championStats) s.championStats = {};
  const cur = s.championStats[key] || { picks: 0, bans: 0, wins: 0, losses: 0 };
  cur[field] = Math.max(0, (cur[field] || 0) + delta);
  s.championStats[key] = cur;
}

function countSlotLock(s, kind, slot, locked) {
  if (!slot.name) return;
  addChampCount(s, slot.name, kind === "picks" ? "picks" : "bans", locked ? 1 : -1);
}

// Credit a game win to the winner's picked champions and a loss to the other side.
function creditResult(s, winnerSide, delta) {
  for (const side of ["blue", "red"]) {
    const field = side === winnerSide ? "wins" : "losses";
    for (const slot of s.teams[side].picks) {
      if (slot.name) addChampCount(s, slot.name, field, delta);
    }
  }
}

// Clear the draft and series score when the tournament changes.
function resetDraftState(s) {
  for (const side of ["blue", "red"]) {
    for (const kind of ["picks", "bans"]) {
      for (const slot of s.teams[side][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
    }
    s.teams[side].name = side === "blue" ? "BLUE" : "RED";
    s.teams[side].coach = "";
    s.teams[side].logo = "";
    s.teams[side].picks = emptySlots();
    s.teams[side].bans = emptySlots();
  }
  s.score = { blue: 0, red: 0, bestOf: 5 };
  s.draft.step = 0;
  s.isDraftLocked = false;
  s.timer.running = false;
  const ms = draftStepMs(0, s.timer);
  s.timer.durationMs = ms;
  s.timer.remainingMs = ms;
  s.timer.endsAt = null;
}

// Mark a schedule match completed and take it off the schedule overlay.
function completeScheduleMatch(s, id, winner, score) {
  const m = (s.tournament.schedule || []).find((x) => x.id === id);
  if (m) {
    m.status = "COMPLETED";
    m.winner = winner;
    m.finalScore = score;
  }
  const so = s.tournament.scheduleOverlay;
  if (so && Array.isArray(so.selected)) so.selected = so.selected.filter((x) => x !== id);
}

// Save the active tournament, with its own champion stats, into the archive.
function archiveActive(s) {
  if (!s.tournament || s.tournament.mode !== "tournament") return;
  if (!s.tournament.id) s.tournament.id = newTournamentId();
  saveActiveTournament(s);
}

// Go back to a previous tournament, with its own setup and champion stats.
function openTournamentEntry(s, id) {
  archiveActive(s);
  const entry = (s.tournaments || []).find((item) => item.id === id);
  if (!entry) return s;
  const { championStats, ...rest } = structuredClone(entry);
  s.tournament = { ...rest, mode: "tournament" };
  s.championStats = championStats || {};
  if (s.tournament.name) s.meta.event = s.tournament.name.slice(0, 40);
  resetDraftState(s);
  return s;
}

export default function App() {
  const { state, update, connected } = useLiveState();

  if (!state) return <div className="hub-loading">Connecting to hub server…</div>;

  const isTest = new URLSearchParams(window.location.search).get("mode") === "test";
  if (isTest) {
    return <TestMode state={state} update={update} />;
  }
  // Every official edit keeps the open league in the shared leagues array.
  function updateHub(fn) {
    return update((s) => {
      const next = fn(s);
      if (!next) return next;
      if (next.tournament?.mode === "tournament") saveActiveTournament(next);
      return next;
    });
  }

  const tournament = state.tournament || {};
  if (!tournament.mode) {
    return <ModeSelect state={state} update={updateHub} onOpen={(id) => updateHub((s) => openTournamentEntry(s, id))} />;
  }
  if (tournament.mode === "tournament" && !tournament.setupDone) {
    return <TournamentSetup state={state} update={updateHub} />;
  }
  return <HubPage state={state} update={updateHub} connected={connected} />;
}

function saveGameSlice(s) {
  const mId = s.selectedMatchId || s.tournament?.currentMatchId || "";
  const gNo = s.gameNumber || 1;
  if (!mId) return;
  if (!s.matchGames || typeof s.matchGames !== "object") s.matchGames = {};
  s.matchGames[`${mId}:${gNo}`] = {
    teams: structuredClone(s.teams),
    clock: structuredClone(s.clock),
    objectives: structuredClone(s.objectives),
    dragonType: s.dragonType,
    timer: structuredClone(s.timer),
    draft: structuredClone(s.draft),
    score: structuredClone(s.score),
    postgame: structuredClone(s.postgame || {}),
    isDraftLocked: Boolean(s.isDraftLocked),
    completed: Boolean(s.postgame?.blue?.result),
  };
}

function switchMatchGame(s, matchId, gameNo) {
  const schedule = s.tournament?.schedule || [];
  const match = schedule.find((m) => m.id === matchId);
  if (!match) return s;
  const curId = s.selectedMatchId || s.tournament?.currentMatchId || "";
  if (curId) saveGameSlice(s);
  const rawBo = Number(match.bestOf);
  const bestOf = [1, 3, 5, 7].includes(rawBo) ? rawBo : 5;
  const idx = schedule.findIndex((m) => m.id === matchId);
  s.selectedMatchId = matchId;
  s.tournament.currentMatchId = matchId;
  s.gameNumber = Math.max(1, Math.min(bestOf, Number(gameNo) || 1));
  s.seriesNumber = idx >= 0 ? idx + 1 : 1;
  const key = `${matchId}:${s.gameNumber}`;
  const saved = s.matchGames?.[key];
  if (saved) {
    s.teams = structuredClone(saved.teams);
    s.clock = structuredClone(saved.clock);
    s.objectives = structuredClone(saved.objectives);
    s.dragonType = saved.dragonType || s.dragonType;
    s.timer = structuredClone(saved.timer);
    s.draft = structuredClone(saved.draft);
    s.score = { ...structuredClone(saved.score), bestOf };
    s.postgame = structuredClone(saved.postgame || {});
    s.isDraftLocked = Boolean(saved.isDraftLocked);
  } else {
    const setupTeam = (side, index) => {
      const team = s.tournament.teams?.[index];
      const picks = emptySlots();
      const players = team?.players || [];
      picks.forEach((slot, i) => {
        slot.player = (players[i] || "").slice(0, 16);
      });
      s.teams[side].name = (team?.name || (side === "blue" ? "BLUE" : "RED")).slice(0, 20);
      s.teams[side].coach = (team?.coach || "").slice(0, 24);
      s.teams[side].logo = team?.logo || s.tournament.logo || "";
      if (team?.color) s.teams[side].banColor = team.color;
      s.teams[side].picks = picks;
      s.teams[side].bans = emptySlots();
    };
    setupTeam("blue", match.teamA);
    setupTeam("red", match.teamB);
    s.clock = { baseMs: 0, startedAt: null };
    s.objectives = (s.objectives || []).map((o) => ({
      ...o, kills: 0, killTimes: [], killWallTimes: [], killSides: [], dragonTypes: [],
    }));
    const durationMs = s.timer?.durationMs || draftStepMs(0, s.timer);
    s.timer = { durationMs, baseMs: durationMs, remainingMs: durationMs, endsAt: null, running: false };
    s.draft = { step: 0 };
    s.score = { blue: 0, red: 0, bestOf };
    s.postgame = {};
    s.isDraftLocked = false;
  }
  return s;
}

function MatchGameBar({ state, update }) {
  const schedule = state.tournament?.schedule || [];
  const matchId = state.selectedMatchId || state.tournament?.currentMatchId || "";
  const match = schedule.find((m) => m.id === matchId);
  const rawBo = Number(match?.bestOf);
  const bestOf = [1, 3, 5, 7].includes(rawBo) ? rawBo : 5;
  const gameNo = Math.min(bestOf, state.gameNumber || 1);
  if (schedule.length === 0) return null;

  const tagOf = (idx) => {
    const team = state.tournament?.teams?.[idx];
    return team?.tag || (team?.name || "TBD").slice(0, 4).toUpperCase();
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 14, padding: "10px 12px", background: "#141621", border: "1px solid #1f2233", borderRadius: 10 }}>
      <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 8 }}>
        Match
        <select
          className="input"
          value={matchId}
          onChange={(e) => update((s) => switchMatchGame(s, e.target.value, 1))}
          style={{ minWidth: 220 }}
        >
          {!match && <option value="">Select a match…</option>}
          {schedule.map((m) => (
            <option key={m.id} value={m.id}>
              {tagOf(m.teamA)} vs {tagOf(m.teamB)} (Bo{m.bestOf || 5})
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {Array.from({ length: bestOf }, (_, i) => i + 1).map((g) => {
          const key = `${matchId}:${g}`;
          const saved = state.matchGames?.[key];
          const done = Boolean(saved?.completed) || (g === gameNo && Boolean(state.postgame?.blue?.result));
          const active = g === gameNo;
          return (
            <button
              key={g}
              type="button"
              onClick={() => update((s) => switchMatchGame(s, matchId, g))}
              style={{
                padding: "5px 12px",
                borderRadius: 999,
                fontSize: 12,
                cursor: "pointer",
                border: active ? "1px solid #3B6EF6" : "1px solid #2a2f45",
                background: active ? "#3B6EF6" : "transparent",
                color: "#fff",
                fontWeight: active ? 700 : 500,
              }}
            >
              {done ? "✓ " : ""}Game {g}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HubPage({ state, update, connected }) {
  const [tab, setTabState] = useState("overview");
  const [matchFlow, setMatchFlow] = useState(null);
  const t = state.tournament || {};
  const prevLocked = useRef(state.isDraftLocked);
  useEffect(() => {
    if (state.isDraftLocked && !prevLocked.current) {
      openTab("game");
    }
    prevLocked.current = state.isDraftLocked;
  }, [state.isDraftLocked]);

  function openTab(next) {
    setMatchFlow(null);
    setTabState(next);
    if (next === "postgame") {
      // Auto-sync picks and bans from Draft Control when opening Post-Game.
      update((s) => { s.postgame = pullPostgameFromMatch(s); return s; });
    }
  }
  function backToLeagues() {
    update((s) => {
      saveActiveTournament(s);
      s.tournament.mode = "";
      return s;
    });
  }

  function editSetup() {
    update((s) => {
      s.tournament.setupDone = false;
      return s;
    });
  }

  function deleteTournament() {
    update((s) => deleteTournamentData(s, s.tournament?.id));
  }

  function loadMatch(match) {
    update((s) => {
      for (const side of ["blue", "red"]) {
        for (const kind of ["picks", "bans"]) {
          for (const slot of s.teams[side][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
        }
      }
      for (let i = 0; i < s.score.blue; i++) creditResult(s, "blue", -1);
      for (let i = 0; i < s.score.red; i++) creditResult(s, "red", -1);
      const setupTeam = (side, index) => {
        const team = s.tournament.teams[index];
        const picks = emptySlots();
        const players = team?.players || [];
        picks.forEach((slot, i) => {
          slot.player = (players[i] || "").slice(0, 16);
        });
        s.teams[side].name = (team?.name || (side === "blue" ? "BLUE" : "RED")).slice(0, 20);
        s.teams[side].coach = (team?.coach || "").slice(0, 24);
        s.teams[side].logo = team?.logo || s.tournament.logo || "";
        if (team?.color) s.teams[side].banColor = team.color;
        s.teams[side].picks = picks;
        s.teams[side].bans = emptySlots();
      };
      setupTeam("blue", match.teamA);
      setupTeam("red", match.teamB);
      s.score.blue = 0;
      s.score.red = 0;
      s.score.bestOf = match.bestOf;
      s.isDraftLocked = false;
      s.draft.step = 0;
      s.timer.running = false;
      const ms = draftStepMs(0, s.timer);
      s.timer.durationMs = ms;
      s.timer.remainingMs = ms;
      s.timer.endsAt = null;
      s.tournament.currentMatchId = match.id;
      s.selectedMatchId = match.id;
      const idx = (s.tournament.schedule || []).findIndex((m) => m.id === match.id);
      s.seriesNumber = idx >= 0 ? idx + 1 : (s.seriesNumber || 1);
      s.gameNumber = 1;
      return s;
    });
  }

  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "bracket", label: "Bracket" },
    { key: "teams", label: "Teams" },
    { key: "draft", label: "Draft Control" },
    { key: "game", label: "In-Game HUD" },
    { key: "postgame", label: "Post-Game" },
    { key: "schedule", label: "Schedule" },
    { key: "overlays", label: "Overlays" },
    { key: "settings", label: "Settings" },
  ];

  const stages = [
    ["playIns", "Play-ins"],
    ["group", "Group stage"],
    ["swiss", "Swiss stage"],
    ["playoffs", "Playoffs"],
  ]
    .filter(([key]) => t.stages?.[key]?.on)
    .map(([key]) => key === "playIns" ? "Play-ins" : key === "group" ? "Group stage" : key === "swiss" ? "Swiss stage" : "Playoffs");

  const formatLine = `${t.teamCount || 0} teams${stages.length ? " · " + stages.join(" · ") : ""}`;

  const isTestMode = new URLSearchParams(window.location.search).get("mode") === "test" || state.tournament?.mode === "test";
  return (
    <div className="dash">
      {isTestMode && (
        <div style={{ background: "#7f1d1d", color: "#fff", padding: "8px 12px", fontSize: 12, fontWeight: 700 }}>
          TEST MODE — Sandbox (Changes will not affect official tournaments)
          <button className="btn small ghost" style={{ marginLeft: 12 }} onClick={() => {
            fetch("/api/state?mode=test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).then(() => window.location.reload());
          }}>Reset Test Data</button>
        </div>
      )}
      <aside className="dash-sidebar">
        <div className="dash-brand">WILD RIFT</div>
        <button type="button" className="dash-back-link" onClick={backToLeagues}>
          ← Back to Leagues
        </button>
        <nav className="dash-nav">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`dash-nav-item ${tab === item.key ? "active" : ""}`}
              onClick={() => openTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="dash-main">
        <header className="dash-header">
          <div>
            <h1 className="dash-title">{t.name || "Unnamed tournament"}</h1>
            <p className="dash-subtitle">{formatLine}</p>
          </div>
          <div className="dash-head-right">
            <div className={`pill ${connected ? "on" : "off"}`}>
              <span className="dot" />
              {connected ? "Live" : "Offline"}
            </div>
            <button
              className="btn small ghost"
              onClick={() => {
                try {
                  navigator.clipboard.writeText(new URL(DRAFT_PATH, window.location.origin).href);
                } catch {}
              }}
              title="Copy Draft URL"
            >
              Copy Draft URL
            </button>
            <button className="btn small ghost" onClick={() => openTab("overlays")} title="Overlays">
              Overlays
            </button>
          </div>
        </header>

        <div className="dash-content">
          {matchFlow && (
            <MatchFlow state={state} update={update} match={matchFlow.match} step={matchFlow.step} setStep={(n) => setMatchFlow((f) => f ? { ...f, step: n } : f)} onClose={() => setMatchFlow(null)} />
          )}
          {!matchFlow && tab === "overview" && (
            <section className="dash-view">
              <h2 className="dash-view-title">Overview</h2>
              <TournamentPanel state={state} update={update} onOpenMatch={(match) => { loadMatch(match); update((s) => { const m = (s.tournament.schedule || []).find((x) => x.id === match.id); if (m) m.status = "LIVE"; return s; }); setMatchFlow({ match, step: 1 }); }} />
            </section>
          )}

          {!matchFlow && tab === "draft" && (
            <section className="dash-view">
              <MatchGameBar state={state} update={update} />
              <div className="version-switcher">
                <span className="muted">Draft Overlay Version</span>
                <select
                  className="input"
                  value={state.meta?.draftVersion || "v26"}
                  onChange={(e) => update((s) => { s.meta.draftVersion = e.target.value; return s; })}
                >
                  <option value="v26">v26</option>
                  <option value="classic">Classic</option>
                </select>
              </div>
              <DraftControl state={state} update={update} />
            </section>
          )}

          {!matchFlow && tab === "game" && (
            <section className="dash-view">
              <MatchGameBar state={state} update={update} />
              <GameControl state={state} update={update} onNextGame={() => openTab("draft")} />
            </section>
          )}

          {!matchFlow && tab === "postgame" && (
            <section className="dash-view">
              <MatchGameBar state={state} update={update} />
              <PostGameEditor key={`${state.selectedMatchId || state.tournament?.currentMatchId || ""}-${state.gameNumber || 1}`} state={state} update={update} />
            </section>
          )}

          {!matchFlow && tab === "bracket" && (
            <section className="dash-view">
              <BracketEditor state={state} update={update} />
            </section>
          )}

          {!matchFlow && tab === "teams" && (
            <div className="dash-view">
              <TournamentTeamsPanel state={state} update={update} />
            </div>
          )}

          {!matchFlow && tab === "schedule" && (
            <section className="dash-view">
              <ScheduleControl state={state} update={update} />
            </section>
          )}

          {!matchFlow && tab === "overlays" && (
            <section className="dash-view">
              <div className="version-switcher">
                <span className="muted">Draft Overlay Version</span>
                <select
                  className="input"
                  value={state.meta?.draftVersion || "v26"}
                  onChange={(e) => update((s) => { s.meta.draftVersion = e.target.value; return s; })}
                >
                  <option value="v26">v26</option>
                  <option value="classic">Classic</option>
                </select>
              </div>
              <OverlayLinks state={state} update={update} />
              <CastersPanel state={state} update={update} />
              <p className="muted overlay-foot">
                Add to OBS as Browser Sources (1920×1080, transparent background).
              </p>
            </section>
          )}

          {tab === "settings" && (
            <section className="dash-view">
              <SettingsPanel state={state} update={update} editSetup={editSetup} deleteTournament={deleteTournament} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function TournamentPanel({ state, update, onOpenMatch }) {
  const t = state.tournament;
  const teamName = (index) => t.teams[index]?.name || (index >= 0 ? `Team ${index + 1}` : "TBD");
  const formatLabels = { single: "Single elimination", double: "Double elimination", swiss: "Swiss format", other: "Other format" };
  const stages = [
    ["playIns", "Play-ins"],
    ["group", "Group stage"],
    ["swiss", "Swiss stage"],
    ["playoffs", "Playoffs"],
  ]
    .filter(([key]) => t.stages?.[key]?.on)
    .map(([key, label]) => {
      const st = t.stages[key];
      const format = formatLabels[st.format] || "Other format";
      const extra = st.format === "other" && st.other ? ` (${st.other})` : "";
      return `${label}: ${format}${extra}`;
    });

  function editSetup() {
    update((s) => {
      s.tournament.setupDone = false;
      return s;
    });
  }

  function loadMatch(match) {
    update((s) => {
      // Remove the old draft from the champion stats and undo its credited results.
      for (const side of ["blue", "red"]) {
        for (const kind of ["picks", "bans"]) {
          for (const slot of s.teams[side][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
        }
      }
      for (let i = 0; i < s.score.blue; i++) creditResult(s, "blue", -1);
      for (let i = 0; i < s.score.red; i++) creditResult(s, "red", -1);
      const setupTeam = (side, index) => {
        const team = s.tournament.teams[index];
        const picks = emptySlots();
        const players = team?.players || [];
        picks.forEach((slot, i) => {
          slot.player = (players[i] || "").slice(0, 16);
        });
        s.teams[side].name = (team?.name || (side === "blue" ? "BLUE" : "RED")).slice(0, 20);
        s.teams[side].coach = (team?.coach || "").slice(0, 24);
        // Team logo, or the tournament default logo when the team has none.
        s.teams[side].logo = team?.logo || s.tournament.logo || "";
        if (team?.color) s.teams[side].banColor = team.color;
        s.teams[side].picks = picks;
        s.teams[side].bans = emptySlots();
      };
      setupTeam("blue", match.teamA);
      setupTeam("red", match.teamB);
      s.score.blue = 0;
      s.score.red = 0;
      s.score.bestOf = match.bestOf;
      s.isDraftLocked = false;
      s.draft.step = 0;
      s.timer.running = false;
      const ms = draftStepMs(0, s.timer);
      s.timer.durationMs = ms;
      s.timer.remainingMs = ms;
      s.timer.endsAt = null;
      s.tournament.currentMatchId = match.id;
      const idx = (s.tournament.schedule || []).findIndex((m) => m.id === match.id);
      s.seriesNumber = idx >= 0 ? idx + 1 : (s.seriesNumber || 1);
      s.gameNumber = 1;
      return s;
    });
  }

  return (
    <section className="card span-2">
      <div className="card-head">
        <h2>Tournament</h2>
      </div>
      <p className="tour-line">
        <strong>{t.name || "Unnamed tournament"}</strong>
        <span className="muted">
          {t.teamCount} teams{t.stages && stages.length > 0 ? ` · ${stages.join(" · ")}` : ""}
        </span>
      </p>

      <div className="sched-list">
        {t.schedule.map((match, i) => {
          const current = match.id === t.currentMatchId;
          return (
            <div className={`sched-row hub ${current ? "current" : ""}`} key={match.id} onClick={() => onOpenMatch && onOpenMatch(match)} style={{ cursor: "pointer", opacity: match.status === "COMPLETED" ? 0.85 : 1 }}>
              <span className="slot-num">M{i + 1}</span>
              <span className="sched-when">
                {match.date || "No date"} {match.time || ""}
              </span>
              <strong className="sched-teams">
                <span style={{ opacity: match.status === "COMPLETED" && match.winner !== match.teamA ? 0.5 : 1 }}>{teamName(match.teamA)}</span>
                {" "}
                {match.status === "COMPLETED" && match.finalScore ? (
                  <span style={{ fontFamily: "Compacta Std Bold, sans-serif", margin: "0 6px" }}>{match.finalScore}</span>
                ) : (
                  <span className="muted"> vs </span>
                )}
                {" "}
                <span style={{ opacity: match.status === "COMPLETED" && match.winner !== match.teamB ? 0.5 : 1 }}>{teamName(match.teamB)}</span>
              </strong>
              <span className="muted">Bo{match.bestOf}</span>
              <span style={{ marginLeft: 8, fontSize: 11, padding: "2px 8px", borderRadius: 999, background: match.status === "LIVE" ? "#16a34a" : match.status === "COMPLETED" ? "#b45309" : "#1f2233", color: "#fff" }}>
                {match.status === "LIVE" && <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#22c55e", marginRight: 4, animation: "pulse 1.2s infinite" }} />}
                {match.status || "UPCOMING"}
              </span>
            </div>
          );
        })}
        {t.schedule.length === 0 && (
          <div className="empty-state">
            <p className="muted">No matches in the schedule.</p>
            <button className="btn small primary" onClick={editSetup}>+ Add match</button>
          </div>
        )}
      </div>


    </section>
  );
}

function OverlayLinks({ state, update }) {
  const [copied, setCopied] = useState("");
  const origin = window.location.origin;
  const bracketStages = BRACKET_STAGES.filter(([key]) => state.tournament?.stages?.[key]?.on);

  function toggle(key) {
    update((s) => {
      s.show[key] = !s.show[key];
      return s;
    });
  }

  function toggleButton(key, label) {
    const on = state.show[key];
    return (
      <button className={`btn small ${on ? "primary" : "ghost"}`} onClick={() => toggle(key)}>
        {on ? `${label}: on` : `${label}: off`}
      </button>
    );
  }

  async function copy(path, label) {
    try {
      await navigator.clipboard.writeText(new URL(path, origin).href);
      setCopied(label);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  return (
    <section className="card span-2">
      <h2>Overlays</h2>
      <div className="link-row">
        <div>
          <strong>Draft overlay</strong>
          <span className="muted">Pick and ban board</span>
        </div>
        <div className="link-actions">
          {toggleButton("draft", "Show")}
          <button className="btn" onClick={() => openWindow(DRAFT_PATH)}>
            Open window
          </button>
          <button className="btn ghost" onClick={() => copy(DRAFT_PATH, "draft")}>
            Copy OBS URL
          </button>
        </div>
      </div>
      <div className="link-row">
        <div>
          <strong>In-game overlay</strong>
          <span className="muted">Clock and objectives</span>
        </div>
        <div className="link-actions">
          {toggleButton("game", "Show")}
          <button className="btn" onClick={() => openWindow(GAME_PATH)}>
            Open window
          </button>
          <button className="btn ghost" onClick={() => copy(GAME_PATH, "game")}>
            Copy OBS URL
          </button>
        </div>
      </div>
      {bracketStages.length === 0 ? (
        <div className="link-row">
          <div>
            <strong>Bracket overlay</strong>
            <span className="muted">Tournament bracket graphic. It has no on/off; reload the page to play the animation again.</span>
          </div>
          <div className="link-actions">
            <button className="btn" onClick={() => openWindow(BRACKET_PATH)}>
              Open window
            </button>
            <button className="btn ghost" onClick={() => copy(BRACKET_PATH, "bracket")}>
              Copy OBS URL
            </button>
          </div>
        </div>
      ) : (
        bracketStages.map(([key, label]) => {
          const path = `${BRACKET_PATH}?stage=${BRACKET_PARAM[key] || key}`;
          return (
            <div className="link-row" key={key}>
              <div>
                <strong>{label} bracket</strong>
                <span className="muted">
                  Bracket overlay for this stage. It has no on/off; reload the page to play the animation again.
                </span>
              </div>
              <div className="link-actions">
                <button className="btn" onClick={() => openWindow(path)}>
                  Open window
                </button>
                <button className="btn ghost" onClick={() => copy(path, `${label} bracket`)}>
                  Copy OBS URL
                </button>
              </div>
            </div>
          );
        })
      )}
      <div className="link-row">
        <div>
          <strong>Post-Game overlay</strong>
          <span className="muted">Post-game result and player gold breakdown.</span>
        </div>
        <div className="link-actions">
          <button className="btn" onClick={() => openWindow("/overlay/postgame")}>
            Open window
          </button>
          <button className="btn ghost" onClick={() => copy("/overlay/postgame", "postgame")}>
            Copy OBS URL
          </button>
        </div>
      </div>
      <div className="link-row">
        <div>
          <strong>Schedule overlay</strong>
          <span className="muted">Today's schedule / today's matches board. Pick matches in the Schedule tab.</span>
        </div>
        <div className="link-actions">
          <button className="btn" onClick={() => openWindow(SCHEDULE_PATH)}>
            Open window
          </button>
          <button className="btn ghost" onClick={() => copy(SCHEDULE_PATH, "schedule")}>
            Copy OBS URL
          </button>
        </div>
      </div>
      {copied && <p className="copied">Copied the {copied} overlay link.</p>}
    </section>
  );
}

export function DraftControl({ state, update }) {
  const [seconds, setSeconds] = useState(() => String(Math.round((state.timer.baseMs || 30000) / 1000)));
  const step = state.draft.step;
  const locked = Boolean(state.isDraftLocked);
  const active = DRAFT_SEQUENCE[step];
  const [dragPick, setDragPick] = useState(null);
  const [dragOverPick, setDragOverPick] = useState(null);

  // Reset the bar for the new step. It counts down only if it was started.
  // The last step (all picks and bans done) gives 60 s to switch picks.
  function resetTimer(s) {
    const ms = draftStepMs(s.draft.step, s.timer);
    s.timer.durationMs = ms;
    s.timer.remainingMs = ms;
    s.timer.endsAt = s.timer.running ? Date.now() + ms : null;
  }

  // "Start the game": start the countdown bar from the full time.
  function startTimer() {
    update((s) => {
      const ms = draftStepMs(s.draft.step, s.timer);
      s.timer.running = true;
      s.timer.durationMs = ms;
      s.timer.remainingMs = ms;
      s.timer.endsAt = Date.now() + ms;
      if (s.draft.step === DRAFT_SEQUENCE.length - 1) s.isDraftLocked = true;
      return s;
    });
  }

  function setDuration(value) {
    setSeconds(value);
    const secs = Math.round(Number(value));
    if (!secs || secs < 1 || secs > 600) return;
    update((s) => {
      s.timer.baseMs = secs * 1000;
      resetTimer(s);
      return s;
    });
  }

  // Swap P1 with the slot of the current pick step (for example P1 and P4).
  // The other slots (P2, P3) stay as they are.
  function swapP1WithStepSlot(s) {
    const turn = DRAFT_SEQUENCE[s.draft.step];
    if (!turn || turn.phase !== "pick") return;
    const target = pickSlotOfStep(s.draft.step);
    if (target <= 0) return;
    const picks = s.teams[turn.side].picks;
    [picks[0], picks[target]] = [picks[target], picks[0]];
  }

  function stepDraft(delta) {
    update((s) => {
      // Going forward from a pick step (P4, P5, ...): swap P1 with that step's slot.
      if (delta > 0) swapP1WithStepSlot(s);
      s.draft.step = Math.max(0, Math.min(DRAFT_SEQUENCE.length - 1, s.draft.step + delta));
      resetTimer(s);
      return s;
    });
  }

  // A lock on the active side's slot moves to the next step and restarts the bar.
  function setLock(side, kind, index) {
    update((s) => {
      const slot = s.teams[side][kind][index];
      slot.locked = !slot.locked;
      countSlotLock(s, kind, slot, slot.locked);
      const turn = DRAFT_SEQUENCE[s.draft.step];
      const phase = kind === "bans" ? "ban" : "pick";
      if (slot.locked && turn.side === side && turn.phase === phase) {
        // Locking P1 on a pick step (for example P4) swaps P1 with that step's slot.
        if (phase === "pick" && index === 0) swapP1WithStepSlot(s);
        s.draft.step = Math.min(DRAFT_SEQUENCE.length - 1, s.draft.step + 1);
        resetTimer(s);
      }
      return s;
    });
  }

  function setScore(patch) {
    update((s) => {
      Object.assign(s.score, patch);
      return s;
    });
  }

  function bumpScore(side, delta) {
    update((s) => {
      const need = Math.ceil(s.score.bestOf / 2);
      const next = Math.max(0, Math.min(need, s.score[side] + delta));
      const applied = next - s.score[side];
      if (applied !== 0) creditResult(s, side, applied);
      s.score[side] = next;
      return s;
    });
  }

  function setField(team, group, index, patch) {
    update((s) => {
      Object.assign(s.teams[team][group][index], patch);
      return s;
    });
  }

  // Typing a known champion name fills the icon. An uploaded icon is kept
  // until the name matches a champion.
  function setName(team, group, index, value) {
    update((s) => {
      const target = s.teams[team][group][index];
      if (target.locked) countSlotLock(s, group, target, false);
      target.name = value;
      // Picks use the wide centered splash art, bans use the square icon.
      const icon = championIcon(value, group === "picks" ? "splash" : "square");
      if (icon) target.icon = icon;
      if (target.locked) countSlotLock(s, group, target, true);
      return s;
    });
  }

  function setTeamName(team, value) {
    update((s) => {
      s.teams[team].name = value;
      return s;
    });
  }

  function setTeamField(team, patch) {
    update((s) => {
      Object.assign(s.teams[team], patch);
      return s;
    });
  }

  function toggleAllLocks(team) {
    update((s) => {
      const allLocked = s.teams[team].picks.every((pick) => pick.locked);
      for (const pick of s.teams[team].picks) {
        pick.locked = !allLocked;
        countSlotLock(s, "picks", pick, pick.locked);
      }
      return s;
    });
  }

  function clearTeam(team) {
    update((s) => {
      for (const kind of ["picks", "bans"]) {
        for (const slot of s.teams[team][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
      }
      s.teams[team].coach = "";
      s.teams[team].logo = "";
      s.teams[team].picks = emptySlots();
      s.teams[team].bans = emptySlots();
      return s;
    });
  }

  function clearAll() {
    update((s) => {
      for (const side of ["blue", "red"]) {
        for (const kind of ["picks", "bans"]) {
          for (const slot of s.teams[side][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
        }
        s.teams[side].name = side === "blue" ? "BLUE" : "RED";
        s.teams[side].coach = "";
        s.teams[side].picks = emptySlots();
        s.teams[side].bans = emptySlots();
      }
      s.draft.step = 0;
      resetTimer(s);
      return s;
    });
  }

  // Swap champions between two pick slots on the same team. Player names and
  // lock buttons stay in their rows; champion stat counts stay correct.
  function swapPicks(team, from, to) {
    if (from === to) return;
    update((s) => {
      const picks = s.teams[team].picks;
      const a = picks[from];
      const b = picks[to];
      if (!a || !b) return s;
      if (a.locked) countSlotLock(s, "picks", a, false);
      if (b.locked) countSlotLock(s, "picks", b, false);
      const name = a.name;
      const icon = a.icon;
      a.name = b.name;
      a.icon = b.icon;
      b.name = name;
      b.icon = icon;
      if (a.locked) countSlotLock(s, "picks", a, true);
      if (b.locked) countSlotLock(s, "picks", b, true);
      return s;
    });
  }

  // Banned champions do not show in the champion list.
  const bannedNames = new Set(
    [...state.teams.blue.bans, ...state.teams.red.bans]
      .map((slot) => (slot.name || "").trim().toLowerCase())
      .filter(Boolean),
  );
  const championOptions = CHAMPION_NAMES.filter((name) => !bannedNames.has(name.toLowerCase()));

  return (
    <section className="card span-2">
      <div className="card-head">
        <h2>Draft</h2>
        <span className="series-game-pill" style={{ marginLeft: 8, padding: "2px 10px", borderRadius: 999, background: "#1f2233", color: "#fff", fontSize: 12, fontFamily: "Compacta Std Bold, sans-serif" }}>
          SERIES {state.seriesNumber || 1} · GAME {state.gameNumber || 1} | {state.teams.blue.name} vs {state.teams.red.name} (Bo{state.score?.bestOf || 5})
        </span>
        <span style={{ marginLeft: 8, display: "inline-flex", gap: 4, alignItems: "center" }}>
          <input type="number" className="input" style={{ width: 50 }} value={state.seriesNumber || 1} onChange={(e) => update((s) => { s.seriesNumber = Math.max(1, Number(e.target.value) || 1); return s; })} />
          <button className="btn small ghost" onClick={() => update((s) => { s.gameNumber = Math.max(1, (s.gameNumber || 1) - 1); return s; })}>-</button>
          <input type="number" className="input" style={{ width: 50 }} value={state.gameNumber || 1} onChange={(e) => update((s) => { s.gameNumber = Math.max(1, Number(e.target.value) || 1); return s; })} />
          <button className="btn small ghost" onClick={() => update((s) => { s.gameNumber = (s.gameNumber || 1) + 1; return s; })}>+</button>
        </span>
        <div className="card-head-actions">
          <button className="btn ghost small" onClick={clearAll} disabled={locked}>
            Clear draft
          </button>
        </div>
      </div>

      {locked && (
        <div className="draft-lock-banner" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", marginBottom: 12, borderRadius: 8, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.4)", color: "#fca5a5", fontWeight: 600 }}>
          <span>Draft Locked — Match in Progress</span>
          <button
            className="btn small ghost"
            onClick={() => {
              if (window.confirm("Unlock draft to make corrections?")) {
                update((s) => { s.isDraftLocked = false; return s; });
              }
            }}
          >
            Unlock Draft
          </button>
        </div>
      )}

      <fieldset disabled={locked} className="draft-lock-body" style={locked ? { pointerEvents: "none", opacity: 0.6, cursor: "not-allowed", border: "none", margin: 0, padding: 0, minWidth: 0 } : { border: "none", margin: 0, padding: 0, minWidth: 0 }}>
      <div className="score-row">
        <span className="muted">Score</span>
        <button className="btn small ghost" onClick={() => bumpScore("blue", -1)}>
          −
        </button>
        <strong className="score-value">{state.score.blue}</strong>
        <button className="btn small ghost" onClick={() => bumpScore("blue", 1)}>
          +
        </button>
        <span className="muted">–</span>
        <button className="btn small ghost" onClick={() => bumpScore("red", -1)}>
          −
        </button>
        <strong className="score-value">{state.score.red}</strong>
        <button className="btn small ghost" onClick={() => bumpScore("red", 1)}>
          +
        </button>
        <span className="muted turn-label">Best of</span>
        {[3, 5, 7].map((n) => (
          <button
            key={n}
            className={`btn small ${state.score.bestOf === n ? "primary" : "ghost"}`}
            onClick={() => setScore({ bestOf: n })}
          >
            Bo{n}
          </button>
        ))}
      </div>


      <div className="timer-row">
        <span className="muted">Timer</span>
        <input
          className="input time-input"
          value={seconds}
          onChange={(e) => setDuration(e.target.value)}
          placeholder="30"
        />
        <span className="muted">s</span>

        <span className="muted turn-label">Draft step</span>
        <strong className="score-value">
          {step + 1}/{DRAFT_SEQUENCE.length}
        </strong>
        <span className="muted">
          {active.phase === "ban" ? "Ban" : "Pick"} phase
        </span>
        <button className="btn small primary" onClick={startTimer}>
          {state.timer.running ? "Restart timer" : "Start the game"}
        </button>
        <button className="btn small ghost" onClick={() => stepDraft(-1)} disabled={step === 0}>
          Back
        </button>
        <button
          className="btn small primary"
          onClick={() => stepDraft(1)}
          disabled={step === DRAFT_SEQUENCE.length - 1}
        >
          Next
        </button>
      </div>

      <datalist id="champion-list">
        {championOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="teams">
        {["blue", "red"].map((side) => (
          <div key={side} className={`team-box ${side}`}>
            <div className="team-head">
              <input
                className="input team-name"
                value={state.teams[side].name}
                onChange={(e) => setTeamName(side, e.target.value)}
                placeholder="Team name"
                maxLength={20}
              />
              <SlotIcon icon={state.teams[side].logo} onChange={(url) => setTeamField(side, { logo: url })} />
              <button className="btn ghost small" onClick={() => clearTeam(side)}>
                Clear
              </button>
            </div>
            <div className="team-extra">
              <input
                className="input coach-input"
                value={state.teams[side].coach}
                onChange={(e) => setTeamField(side, { coach: e.target.value })}
                placeholder="Coach name"
              />
              <label className="color-field">
                <span>Ban colour</span>
                <input
                  type="color"
                  value={state.teams[side].banColor}
                  onChange={(e) => setTeamField(side, { banColor: e.target.value })}
                />
              </label>
            </div>

            <div className="group-row">
              <span className="group-label">Picks</span>
              <button className="btn ghost small" onClick={() => toggleAllLocks(side)}>
                {state.teams[side].picks.every((pick) => pick.locked) ? "Unlock all" : "Lock all"}
              </button>
            </div>
            <div className="slot-list">
              {state.teams[side].picks.map((slot, i) => {
                const key = `${side}:${i}`;
                const isDragging = dragPick?.side === side && dragPick?.index === i;
                return (
                  <div
                    className={`slot ${isDragging ? "dragging" : ""} ${dragOverPick === key ? "drag-over" : ""}`}
                    key={`pick-${i}`}
                    onDragOver={(e) => {
                      if (!dragPick || dragPick.side !== side || dragPick.index === i) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverPick !== key) setDragOverPick(key);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragOverPick((cur) => (cur === key ? null : cur));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragPick && dragPick.side === side && dragPick.index !== i) {
                        swapPicks(side, dragPick.index, i);
                      }
                      setDragPick(null);
                      setDragOverPick(null);
                    }}
                  >
                    <span
                      className="drag-handle"
                      draggable={!locked}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", key);
                        setDragPick({ side, index: i });
                      }}
                      onDragEnd={() => {
                        setDragPick(null);
                        setDragOverPick(null);
                      }}
                      title="Drag to swap champion"
                      aria-label={`Drag P${i + 1} to swap champion`}
                      role="button"
                    >
                      ⋮⋮
                    </span>
                    <span className="slot-num">P{i + 1}</span>
                    <input
                      className="input champion-input"
                      value={slot.name}
                      onChange={(e) => setName(side, "picks", i, e.target.value)}
                      placeholder="Champion"
                      list="champion-list"
                    />
                    <input
                      className="input player-input"
                      value={slot.player}
                      onChange={(e) => setField(side, "picks", i, { player: e.target.value })}
                      placeholder="Player"
                    />
                    <button
                      className={`btn small lock-btn ${slot.locked ? "primary" : "ghost"}`}
                      onClick={() => setLock(side, "picks", i)}
                      title={slot.locked ? "Locked in" : "Not locked in"}
                    >
                      {slot.locked ? "Locked" : "Lock"}
                    </button>
                  </div>
                );
              })}
            </div>

            <label className="group-label">Bans</label>
            <div className="slot-list">
              {state.teams[side].bans.map((slot, i) => (
                <div className="slot" key={`ban-${i}`}>
                  <span className="slot-num">B{i + 1}</span>
                  <input
                    className="input champion-input"
                    value={slot.name}
                    onChange={(e) => setName(side, "bans", i, e.target.value)}
                    placeholder="Champion"
                    list="champion-list"
                  />
                  <button
                    className={`btn small lock-btn ${slot.locked ? "primary" : "ghost"}`}
                    onClick={() => setLock(side, "bans", i)}
                    title={slot.locked ? "Locked in" : "Not locked in"}
                  >
                    {slot.locked ? "Locked" : "Lock"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      </fieldset>
    </section>
  );
}

function MatchFlow({ state, update, match, step, setStep, onClose }) {
  const t = state.tournament || {};
  const teamA = t.teams?.[match.teamA];
  const teamB = t.teams?.[match.teamB];
  const ROLES = ["Baron / Top", "Jungle", "Mid", "Dragon / ADC", "Support"];
  const [readyA, setReadyA] = useState(false);
  const [readyB, setReadyB] = useState(false);

  // Auto-advance from Draft to In-Game when draft locked
  useEffect(() => {
    if (step === 2 && state.isDraftLocked) setStep(3);
  }, [state.isDraftLocked, step]);

  function teamCard(team, side, ready, setReady) {
    const players = team?.players || [];
    return (
      <div className="team-check-card" style={{ flex: 1, background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          {team?.logo ? <img src={team.logo} alt="" style={{ width: 48, height: 48, objectFit: "contain" }} /> : <div style={{ width: 48, height: 48, background: "#1f2233", borderRadius: 8 }} />}
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{team?.name || "TBD"}</div>
            <div className="muted" style={{ fontSize: 12 }}>{team?.tag || ""}</div>
          </div>
        </div>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Coach: {team?.coach || "—"}</div>
        <div style={{ display: "grid", gap: 4 }}>
          {ROLES.map((role, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span className="muted">{role}</span>
              <span>{players[i] || "—"}</span>
            </div>
          ))}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, cursor: "pointer" }}>
          <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} />
          Ready / Verified
        </label>
      </div>
    );
  }

  return (
    <section className="dash-view">
      <div className="match-stepper" style={{ display: "flex", gap: 8, marginBottom: 16, fontSize: 13 }}>
        {["1. Team Check-In", "2. Draft Control", "3. In-Game Control", "4. Post-Game", "5. Game Ended"].map((label, i) => (
          <div key={i} style={{ flex: 1, padding: "8px 10px", borderRadius: 8, background: step === i + 1 ? "#2563eb" : "#141621", color: step === i + 1 ? "#fff" : "#94a3b8", textAlign: "center", border: "1px solid #1f2233" }}>
            {label}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div>
          <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
            {teamCard(teamA, "blue", readyA, setReadyA)}
            <div style={{ alignSelf: "center", fontWeight: 700, color: "#94a3b8" }}>VS</div>
            {teamCard(teamB, "red", readyB, setReadyB)}
          </div>
          <div style={{ textAlign: "right" }}>
            <button className="btn primary" disabled={!(readyA && readyB)} onClick={() => setStep(2)}>
              Proceed to Draft Control →
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <DraftControl state={state} update={update} />
        </div>
      )}

      {step === 3 && (
        <div>
          <GameControl state={state} update={update} onNextGame={() => { setStep(4); }} />
          <div style={{ textAlign: "right", marginTop: 12 }}>
            <button className="btn primary" onClick={() => setStep(4)}>
              End Game / Proceed to Post-Game →
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div style={{ textAlign: "center", padding: 40, borderRadius: 12, background: "#141621", border: "1px solid #1f2233" }}>
          <h2>Post-Game Control <span style={{ marginLeft: 8, fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "#1f2233", color: "#94a3b8" }}>Coming Soon</span></h2>
          <p className="muted">MVP, match stats, and series summary will appear here.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
            <button className="btn ghost" onClick={onClose}>Back to Overview</button>
            <button className="btn primary" onClick={() => setStep(5)}>Next →</button>
          </div>
        </div>
      )}

      {step === 5 && (() => {
        const score = state.score || { blue: 0, red: 0, bestOf: match.bestOf };
        const blueScore = score.blue || 0;
        const redScore = score.red || 0;
        const bestOf = score.bestOf || match.bestOf || 5;
        const need = Math.ceil(bestOf / 2);
        const finished = blueScore >= need || redScore >= need;
        const winnerIdx = blueScore > redScore ? match.teamA : match.teamB;
        const winnerTeam = (state.tournament?.teams || [])[winnerIdx];
        const t = state.tournament || {};
        const teamA = t.teams?.[match.teamA];
        const teamB = t.teams?.[match.teamB];
        function resetDraft() {
          update((s) => {
            s.isDraftLocked = false;
            s.gameNumber = (s.gameNumber || 1) + 1;
            for (const side of ["blue", "red"]) {
              for (const kind of ["picks", "bans"]) {
                for (const slot of s.teams[side][kind]) if (slot.locked) countSlotLock(s, kind, slot, false);
              }
            }
            s.draft.step = 0;
            s.timer.running = false;
            const ms = draftStepMs(0, s.timer);
            s.timer.durationMs = ms;
            s.timer.remainingMs = ms;
            s.timer.endsAt = null;
            // reset picks players keep; reset slots
            for (const side of ["blue", "red"]) {
              s.teams[side].picks = emptySlots();
              s.teams[side].bans = emptySlots();
              const team = s.tournament.teams[side === "blue" ? match.teamA : match.teamB];
              const players = team?.players || [];
              s.teams[side].picks.forEach((slot, i) => { slot.player = (players[i] || "").slice(0, 16); });
            }
            return s;
          });
        }
        return (
          <div style={{ textAlign: "center", padding: 40, borderRadius: 12, background: "#141621", border: "1px solid #1f2233" }}>
            <h2 style={{ fontFamily: "Compacta Std Bold, sans-serif", letterSpacing: 1 }}>{finished ? "MATCH ENDED" : "GAME ENDED"}</h2>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 24, margin: "24px 0" }}>
              <div style={{ opacity: winnerIdx === match.teamA ? 1 : 0.4, textAlign: "center" }}>
                {teamA?.logo ? <img src={teamA.logo} alt="" style={{ width: 64, height: 64, objectFit: "contain" }} /> : null}
                <div style={{ fontWeight: 700, color: teamA?.color || "#fff" }}>{teamA?.tag || teamA?.name}</div>
                <div className="muted" style={{ fontSize: 12 }}>{teamA?.name}</div>
              </div>
              <div style={{ fontFamily: "Compacta Std Bold, sans-serif", fontSize: 40, color: "#fff" }}>{blueScore} - {redScore}</div>
              <div style={{ opacity: winnerIdx === match.teamB ? 1 : 0.4, textAlign: "center" }}>
                {teamB?.logo ? <img src={teamB.logo} alt="" style={{ width: 64, height: 64, objectFit: "contain" }} /> : null}
                <div style={{ fontWeight: 700, color: teamB?.color || "#fff" }}>{teamB?.tag || teamB?.name}</div>
                <div className="muted" style={{ fontSize: 12 }}>{teamB?.name}</div>
              </div>
            </div>
            {finished ? (
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button className="btn primary" onClick={() => {
                  update((s) => {
                    completeScheduleMatch(s, match.id, winnerIdx, `${blueScore} - ${redScore}`);
                    s.isDraftLocked = false;
                    return s;
                  });
                  onClose();
                }}>Back to Overview / Schedule</button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button className="btn ghost" onClick={() => {
                  update((s) => { completeScheduleMatch(s, match.id, winnerIdx, `${blueScore} - ${redScore}`); return s; });
                  onClose();
                }}>Finish Match</button>
                <button className="btn primary" onClick={() => { resetDraft(); setStep(2); }}>Next Game (Reset Draft)</button>
              </div>
            )}
          </div>
        );
      })()}
    </section>
  );
}

function BracketEditor({ state, update }) {
  const t = state.tournament || {};
  const teams = t.teams || [];
  const stageLabels = { playIns: "Play-Ins", group: "Group Stage", swiss: "Swiss Stage", playoffs: "Playoffs / Knockout" };
  const pipeline = computePipeline(t);
  const enabledStages = pipeline.order;
  const [activeStage, setActiveStage] = useState(enabledStages[0] || "playIns");
  const stageKey = enabledStages.includes(activeStage) ? activeStage : enabledStages[0] || activeStage;

  const bm = (t.bracketManual && t.bracketManual[stageKey]) || {};
  const override = Boolean(bm.override);
  const stageView = pipeline.stages[stageKey] || null;
  const baseList = baseStageMatches(t, stageKey, teams);
  const list = stageView ? stageView.matches : baseList;
  const qualifiers = stageView ? stageView.qualifiers : [];
  const isFinalStage = stageView ? stageView.isFinal : true;
  const prevStage = stageView?.prevKey || "";
  const nextStage = stageView?.nextKey || "";
  const qualifyCount = stageView?.qualifyCount || 1;

  function updateStage(patch) {
    update((s) => {
      const tr = s.tournament;
      if (!tr.bracketManual) tr.bracketManual = {};
      const cur = tr.bracketManual[stageKey] || {};
      tr.bracketManual[stageKey] = { ...cur, ...patch };
      return s;
    });
  }

  function updatePipeline(patch) {
    update((s) => {
      const tr = s.tournament;
      if (!tr.pipeline || typeof tr.pipeline !== "object") tr.pipeline = {};
      tr.pipeline[stageKey] = { ...(tr.pipeline[stageKey] || {}), ...patch };
      return s;
    });
  }

  function updateMatch(idx, patch) {
    const cur = baseList.map((m) => ({ ...m }));
    while (cur.length <= idx) {
      cur.push({ teamA: -1, teamB: -1, bestOf: 5, status: "UPCOMING", finalScore: "", winner: -1, roundLabel: "", seedA: "", seedB: "", stage: stageKey });
    }
    cur[idx] = { ...cur[idx], ...patch };
    update((s) => {
      const tr = s.tournament;
      if (!tr.bracketManual) tr.bracketManual = {};
      const curManual = tr.bracketManual[stageKey] || {};
      tr.bracketManual[stageKey] = { ...curManual, matches: cur, override: true };
      // A completed match leaves the schedule overlay selection.
      if (cur[idx].status === "COMPLETED" && cur[idx].id && tr.scheduleOverlay && Array.isArray(tr.scheduleOverlay.selected)) {
        tr.scheduleOverlay.selected = tr.scheduleOverlay.selected.filter((x) => x !== cur[idx].id);
      }
      return s;
    });
  }

  function updateQualifiedSlot(slotIdx, value) {
    if (slotIdx === 0) {
      updateStage({ qualified: value });
      return;
    }
    const cur = Array.isArray(bm.qualifiedList) ? bm.qualifiedList.slice() : [];
    while (cur.length <= slotIdx) cur.push(-1);
    cur[slotIdx] = value;
    updateStage({ qualifiedList: cur });
  }

  function updateSource(slotIdx, matchIdx) {
    const cur = qualifiers.map((q) => q.sourceMatch);
    cur[slotIdx] = matchIdx;
    updatePipeline({ sources: cur });
  }

  function resetStage() {
    if (!window.confirm("Reset this stage bracket to default TBD slots?")) return;
    update((s) => {
      const tr = s.tournament;
      if (tr.bracketManual) delete tr.bracketManual[stageKey];
      if (tr.pipeline) delete tr.pipeline[stageKey];
      return s;
    });
  }

  const appearance = bm || {};
  const defaultTitles = { playIns: "PLAY-IN STAGE", group: "GROUP STAGE", swiss: "SWISS STAGE", playoffs: "PLAYOFFS" };
  const title = appearance.title || defaultTitles[stageKey] || "";
  const tagline = appearance.tagline || "";
  const accentMode = appearance.accentMode || "solid";
  const accentColor = appearance.accentColor || "#331C5A";
  const accentColor2 = appearance.accentColor2 || "#5a2d8a";

  function copyUrl() {
    const url = `${window.location.origin}/overlay/bracket?stage=${BRACKET_PARAM[stageKey] || stageKey}`;
    navigator.clipboard?.writeText(url);
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        {enabledStages.map((k) => (
          <button key={k} className={`btn small ${stageKey === k ? "primary" : "ghost"}`} onClick={() => setActiveStage(k)}>{stageLabels[k]}</button>
        ))}
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn small" onClick={copyUrl}>Copy Bracket URL</button>
          <button className="btn small" onClick={() => updateStage({ override: !override })}>Manual Override: {override ? "ON" : "OFF"}</button>
          <button className="btn small ghost" onClick={resetStage}>Reset Stage</button>
        </div>
      </div>

      {stageView ? (
        <div className="pipeline-badges">
          {prevStage && <span className="pipeline-badge">Feeds from ← {stageLabels[prevStage]}</span>}
          {prevStage && nextStage && <span className="pipeline-badge-sep">|</span>}
          {nextStage && <span className="pipeline-badge">Advances to → {stageLabels[nextStage]}</span>}
          {!prevStage && !nextStage && <span className="pipeline-badge">Single enabled stage</span>}
        </div>
      ) : (
        <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>No stages are enabled. Turn on stages in Tournament Setup to build the pipeline.</p>
      )}

      {/* Appearance panel */}
      <div style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 12, marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Overlay Appearance</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 12 }}>Stage Title
            <input className="input" value={title} onChange={(e) => updateStage({ title: e.target.value })} />
          </label>
          <label style={{ fontSize: 12 }}>Tagline (optional)
            <input className="input" placeholder="Centered uppercase text in the sub-header" value={tagline} onChange={(e) => updateStage({ tagline: e.target.value })} />
          </label>
          <label style={{ fontSize: 12 }}>Accent Bar Style
            <select className="input" value={accentMode} onChange={(e) => updateStage({ accentMode: e.target.value })}>
              <option value="solid">Solid Color</option>
              <option value="gradient">Gradient</option>
            </select>
          </label>
          <label style={{ fontSize: 12 }}>Accent Bar Color
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
              <input type="color" value={accentColor} onChange={(e) => updateStage({ accentColor: e.target.value })} style={{ width: 44, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 8, background: "transparent", cursor: "pointer" }} />
              <span className="muted" style={{ fontFamily: "monospace" }}>{String(accentColor).toUpperCase()}</span>
            </div>
          </label>
          {accentMode === "gradient" && (
            <label style={{ fontSize: 12 }}>Gradient Color 2
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                <input type="color" value={accentColor2} onChange={(e) => updateStage({ accentColor2: e.target.value })} style={{ width: 44, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 8, background: "transparent", cursor: "pointer" }} />
                <span className="muted" style={{ fontFamily: "monospace" }}>{String(accentColor2).toUpperCase()}</span>
              </div>
            </label>
          )}
          <div style={{ fontSize: 12 }}>Tournament Logo (1:1 square)
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 4 }}>
              <div style={{ width: 58, height: 58, flex: "none", aspectRatio: "1 / 1", borderRadius: 8, border: "1px solid var(--line)", background: t.logo ? "transparent" : "#331C5A", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {t.logo ? <img src={t.logo} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} /> : null}
              </div>
              <SlotIcon icon={t.logo} onChange={(url) => update((s) => { s.tournament.logo = url; return s; })} />
              <span className="muted" style={{ fontSize: 11 }}>Transparent background, fits the square.</span>
            </div>
          </div>
        </div>
      </div>

      {stageView && (
        <div className="pipeline-panel">
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Qualification Pipeline</div>
          {!isFinalStage && (
            <label style={{ fontSize: 12, display: "block", marginBottom: 10, maxWidth: 220 }}>Qualifying Slots
              <select className="input" value={qualifyCount} onChange={(e) => updatePipeline({ qualifyCount: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Top {n}</option>)}
              </select>
            </label>
          )}
          <div className="pipeline-qualified-list">
            {qualifiers.map((q, qi) => (
              <div key={qi} className="pipeline-qualified-row">
                <span className="pipeline-slot-label">QUALIFIED #{qi + 1}</span>
                {!isFinalStage && (
                  <select className="input" value={q.sourceMatch} onChange={(e) => updateSource(qi, Number(e.target.value))} title="Qualifying match">
                    <option value={-1}>Auto (last match)</option>
                    {list.map((m, mi) => (
                      <option key={mi} value={mi}>Match {mi + 1}{m.roundLabel ? ` · ${m.roundLabel}` : ""} winner</option>
                    ))}
                  </select>
                )}
                <select className="input" value={q.pinned ? q.team : -1} onChange={(e) => updateQualifiedSlot(qi, Number(e.target.value))} title="Manual qualified override">
                  <option value={-1}>Auto{!isFinalStage ? ` (Match ${q.sourceMatch + 1} winner)` : ""}</option>
                  {teams.map((tm, ti) => <option key={ti} value={ti}>{tm.name || tm.tag || `Team ${ti + 1}`}</option>)}
                </select>
                <span className={`pipeline-current ${q.team >= 0 ? "is-set" : ""}`}>
                  {q.team >= 0 ? (teams[q.team]?.tag || teams[q.team]?.name || `Team ${q.team + 1}`) : "TBD"}
                </span>
              </div>
            ))}
          </div>
          {nextStage && (
            <div className="pipeline-foot">
              Qualifiers fill the first slots of {stageLabels[nextStage]} automatically. Next-stage placeholders: {qualifiers.map((_, qi) => feedPlaceholder(stageKey, qi)).join(", ")}.
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button className="btn primary small" onClick={() => { updateStage({ override: true }); }}>Save & Sync Overlay</button>
      </div>

      {/* Match editors */}
      <div style={{ display: "grid", gap: 10 }}>
        {list.map((m, idx) => (
          <div key={idx} style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 10, padding: 10 }}>
            <div style={{ display: "flex", gap: 8, marginBottom: 6, alignItems: "center" }}>
              <span style={{ fontWeight: 700, fontSize: 12 }}>Match {idx + 1}</span>
              <input className="input" style={{ flex: 1 }} placeholder="Round label (e.g. ROUND 1 UPPER BRACKET)" value={m.roundLabel || ""} onChange={(e) => updateMatch(idx, { roundLabel: e.target.value })} />
            </div>
            {(m.feedA || m.feedB) && (
              <div className="pipeline-feed-hint">
                {m.feedA && <span>Slot A: {m.feedA} (auto)</span>}
                {m.feedB && <span>Slot B: {m.feedB} (auto)</span>}
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>Team A</div>
                <select className="input" value={m.teamA ?? -1} onChange={(e) => updateMatch(idx, { teamA: Number(e.target.value), winner: -1 })}>
                  <option value={-1}>{m.feedA ? `${m.feedA} (auto)` : "TBD"}</option>
                  {teams.map((tm, ti) => <option key={ti} value={ti}>{tm.name || `Team ${ti + 1}`}</option>)}
                </select>
                <input className="input" placeholder="Seed tag (optional)" value={m.seedA || ""} onChange={(e) => updateMatch(idx, { seedA: e.target.value })} />
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>Team B</div>
                <select className="input" value={m.teamB ?? -1} onChange={(e) => updateMatch(idx, { teamB: Number(e.target.value), winner: -1 })}>
                  <option value={-1}>{m.feedB ? `${m.feedB} (auto)` : "TBD"}</option>
                  {teams.map((tm, ti) => <option key={ti} value={ti}>{tm.name || `Team ${ti + 1}`}</option>)}
                </select>
                <input className="input" placeholder="Seed tag (optional)" value={m.seedB || ""} onChange={(e) => updateMatch(idx, { seedB: e.target.value })} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
              <select className="input" value={m.status || "UPCOMING"} onChange={(e) => {
                const value = e.target.value;
                if (value === "COMPLETED") updateMatch(idx, { status: value, finalScore: m.finalScore || "1 - 0" });
                else updateMatch(idx, { status: value, finalScore: "", winner: -1 });
              }}>
                <option value="UPCOMING">Upcoming (VS)</option>
                <option value="COMPLETED">Completed (Score)</option>
              </select>
              {(m.status === "COMPLETED" || m.finalScore) && (
                <>
                  <input type="number" className="input" style={{ width: 60 }} value={m.finalScore?.split("-")[0]?.trim() || 0} onChange={(e) => {
                    const b = (m.finalScore?.split("-")[1] || "0").trim();
                    updateMatch(idx, { finalScore: `${e.target.value} - ${b}`, winner: -1 });
                  }} />
                  <span>-</span>
                  <input type="number" className="input" style={{ width: 60 }} value={m.finalScore?.split("-")[1]?.trim() || 0} onChange={(e) => {
                    const a = (m.finalScore?.split("-")[0] || "0").trim();
                    updateMatch(idx, { finalScore: `${a} - ${e.target.value}`, winner: -1 });
                  }} />
                </>
              )}
              <select className="input" value={m.bestOf || 5} onChange={(e) => updateMatch(idx, { bestOf: Number(e.target.value) })}>
                <option value={3}>Bo3</option>
                <option value={5}>Bo5</option>
                <option value={7}>Bo7</option>
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function pullPostgameFromMatch(s) {
  const pg = s.postgame || {};
  const manual = pg.manual || {};
  const m = (side, key) => Boolean(manual?.[side]?.[key]);
  const out = { ...pg, manual };
  const tournamentTeams = Array.isArray(s.tournament?.teams) ? s.tournament.teams : [];

  for (const side of ["blue", "red"]) {
    const team = s.teams?.[side] || {};
    const prev = pg[side] || {};
    const matchTeam = tournamentTeams.find((t) => t && (t.name === team.name || (t.tag && t.name && t.name.startsWith(t.tag))));
    const tag = matchTeam?.tag || (team.name || (side === "blue" ? "BLUE" : "RED")).slice(0, 4).toUpperCase();
    const picks = Array.isArray(team.picks) ? team.picks : [];
    const bans = Array.isArray(team.bans) ? team.bans : [];
    const prevPlayers = Array.isArray(prev.players) ? prev.players : [];
    const players = Array.from({ length: 5 }, (_, i) => {
      const pick = picks[i] || {};
      const old = prevPlayers[i] || {};
      const ign = m(side, `p${i}ign`) ? (old.ign || "") : (pick.player || old.ign || "");
      // Resolve the champion name with the same lookup the Draft overlay uses.
      const champion = m(side, `p${i}champ`)
        ? (resolveChampionPortrait(old.champion, "splash") || old.champion || "")
        : (pick.icon || resolveChampionPortrait(pick.name, "splash") || "");
      return { ign, champion, damage: Number(old.damage) || 0 };
    });
    const prevBans = Array.isArray(prev.bans) ? prev.bans : [];
    const banList = Array.from({ length: 5 }, (_, i) => {
      if (m(side, `ban${i}`)) return resolveChampionPortrait(prevBans[i], "square") || prevBans[i] || "";
      return bans[i]?.icon || resolveChampionPortrait(bans[i]?.name, "square") || "";
    });
    const stats = { ...(prev.stats || {}) };
    const countSide = (id) => {
      const obj = (s.objectives || []).find((o) => o.id === id);
      if (!obj) return 0;
      const sides = Array.isArray(obj.killSides) ? obj.killSides : [];
      return sides.filter((x) => x === side).length;
    };
    if (!m(side, "riftHeralds")) stats.riftHeralds = String(countSide("herald"));
    if (!m(side, "dragons")) stats.dragons = String(countSide("dragon"));
    if (!m(side, "barons")) stats.barons = String(countSide("baron"));
    if (!m(side, "elderDragons")) stats.elderDragons = String(countSide("elder"));
    stats.kda = stats.kda || "0/0/0";
    if (stats.towers === undefined) stats.towers = "0";
    const sumGold = players.reduce((sum, p) => sum + (Number(p.damage) || 0), 0);
    stats.gold = (prev.autoGold === false || m(side, "gold")) ? (stats.gold || "0") : String(sumGold);

    out[side] = {
      ...prev,
      tag: m(side, "tag") ? (prev.tag || "") : tag,
      logo: m(side, "logo") ? (prev.logo || "") : (team.logo || prev.logo || ""),
      color: m(side, "color") ? (prev.color || "") : (matchTeam?.color || team.banColor || prev.color || ""),
      score: m(side, "score") ? (prev.score ?? 0) : (s.score?.[side] ?? prev.score ?? 0),
      gameTime: m(side, "gameTime") ? (prev.gameTime || "") : clockText(gameMs(s.clock)),
      players,
      bans: banList,
      stats,
      autoGold: prev.autoGold !== false && !m(side, "gold"),
    };
  }
  out.syncedAt = Date.now();
  return out;
}

export function PostGameEditor({ state, update }) {
  const pg = state.postgame || {};

  function runSync() {
    update((s) => {
      s.postgame = pullPostgameFromMatch(s);
      return s;
    });
  }

  // Sync every time the Post-Game tab opens, so picks and bans follow Draft Control.
  useEffect(() => {
    runSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function ensure(side) {
    const cur = pg[side] || {};
    const players = Array.isArray(cur.players) ? cur.players : Array.from({ length: 5 }, () => ({ ign: "", champion: "", damage: 0 }));
    const bans = Array.isArray(cur.bans) ? cur.bans : Array.from({ length: 5 }, () => "");
    const stats = cur.stats || {};
    return {
      tag: cur.tag || "",
      score: cur.score ?? 0,
      result: cur.result || (side === "blue" ? "LOSS" : "WIN"),
      gameTime: cur.gameTime || "",
      logo: cur.logo || "",
      color: cur.color || "",
      players,
      bans,
      stats: {
        kda: stats.kda || "0/0/0",
        gold: stats.gold || "0",
        towers: stats.towers || "0",
        riftHeralds: stats.riftHeralds || "0",
        dragons: stats.dragons || "0",
        barons: stats.barons || "0",
        elderDragons: stats.elderDragons || "0",
      },
    };
  }

  function markManual(s, side, key) {
    if (!s.postgame.manual) s.postgame.manual = {};
    if (!s.postgame.manual[side]) s.postgame.manual[side] = {};
    s.postgame.manual[side][key] = true;
  }

  function updateSide(side, patch) {
    update((s) => {
      if (!s.postgame) s.postgame = {};
      const cur = s.postgame[side] || {};
      s.postgame[side] = { ...cur, ...patch };
      for (const key of Object.keys(patch)) {
        if (["result", "score"].includes(key)) continue;
        markManual(s, side, key);
      }
      if (patch.result) {
        const other = side === "blue" ? "red" : "blue";
        s.postgame[other] = { ...(s.postgame[other] || {}), result: patch.result === "WIN" ? "LOSS" : "WIN" };
      }
      if (patch.score !== undefined) markManual(s, side, "score");
      return s;
    });
  }

  function updatePlayer(side, idx, patch) {
    // A typed champion name becomes its portrait URL, same lookup as Draft.
    const next = patch.champion !== undefined
      ? { ...patch, champion: resolveChampionPortrait(patch.champion, "splash") || patch.champion }
      : patch;
    update((s) => {
      if (!s.postgame) s.postgame = {};
      if (!s.postgame[side]) s.postgame[side] = {};
      if (!Array.isArray(s.postgame[side].players)) s.postgame[side].players = Array.from({ length: 5 }, () => ({ ign: "", champion: "", damage: 0 }));
      s.postgame[side].players[idx] = { ...s.postgame[side].players[idx], ...next };
      if (next.ign !== undefined) markManual(s, side, `p${idx}ign`);
      if (next.champion !== undefined) markManual(s, side, `p${idx}champ`);
      if (next.damage !== undefined) {
        const sum = s.postgame[side].players.reduce((acc, p) => acc + (Number(p.damage) || 0), 0);
        const cur = s.postgame[side];
        if (cur.autoGold !== false) {
          cur.stats = { ...(cur.stats || {}), gold: String(sum) };
        }
      }
      return s;
    });
  }

  function updateBan(side, idx, val) {
    const resolved = resolveChampionPortrait(val, "square") || val;
    update((s) => {
      if (!s.postgame) s.postgame = {};
      if (!s.postgame[side]) s.postgame[side] = {};
      if (!Array.isArray(s.postgame[side].bans)) s.postgame[side].bans = Array.from({ length: 5 }, () => "");
      s.postgame[side].bans[idx] = resolved;
      markManual(s, side, `ban${idx}`);
      return s;
    });
  }

  function updateStat(side, key, val) {
    update((s) => {
      if (!s.postgame) s.postgame = {};
      if (!s.postgame[side]) s.postgame[side] = {};
      if (!s.postgame[side].stats) s.postgame[side].stats = {};
      s.postgame[side].stats[key] = val;
      if (key === "gold") s.postgame[side].autoGold = false;
      markManual(s, side, key);
      return s;
    });
  }

  function updateTop(patch) {
    update((s) => {
      if (!s.postgame) s.postgame = {};
      s.postgame = { ...s.postgame, ...patch };
      return s;
    });
  }

  const blue = ensure("blue");
  const red = ensure("red");

  const sides = [
    { key: "blue", label: "Blue Team", data: blue, color: "#1e90ff" },
    { key: "red", label: "Red Team", data: red, color: "#ff4655" },
  ];

  const statKeys = [
    { key: "kda", label: "KDA" },
    { key: "gold", label: "GOLD" },
    { key: "towers", label: "TOWERS" },
    { key: "riftHeralds", label: "RIFT HERALDS" },
    { key: "dragons", label: "DRAGONS" },
    { key: "barons", label: "BARONS" },
    { key: "elderDragons", label: "ELDER DRAGONS" },
  ];

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <h2 className="dash-view-title" style={{ margin: 0 }}>Post-Game Control</h2>
        <button type="button" className="btn small primary" onClick={runSync}>Sync from Draft &amp; In-Game</button>
      </div>
      <div style={{ marginBottom: 12, display: "flex", gap: 8 }}>
        <label style={{ fontSize: 12 }}>Center Logo URL
          <input className="input" value={pg.centerLogo || ""} onChange={(e) => updateTop({ centerLogo: e.target.value })} />
        </label>
        <label style={{ fontSize: 12 }}>Footer Logo URL
          <input className="input" value={pg.footerLogo || ""} onChange={(e) => updateTop({ footerLogo: e.target.value })} />
        </label>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {sides.map(({ key, label, data, color }) => (
          <div key={key} style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8, color }}>{label}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
              <label style={{ fontSize: 12 }}>Tag
                <input className="input" value={data.tag} onChange={(e) => updateSide(key, { tag: e.target.value })} />
              </label>
              <label style={{ fontSize: 12 }}>Score
                <input type="number" className="input" value={data.score} onChange={(e) => updateSide(key, { score: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: 12 }}>Result
                <select className="input" value={data.result} onChange={(e) => updateSide(key, { result: e.target.value })}>
                  <option value="WIN">WIN</option>
                  <option value="LOSS">LOSS</option>
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Game Time
                <input className="input" placeholder="19:08" value={data.gameTime} onChange={(e) => updateSide(key, { gameTime: e.target.value })} />
              </label>
              <label style={{ fontSize: 12 }}>Logo URL
                <input className="input" value={data.logo} onChange={(e) => updateSide(key, { logo: e.target.value })} />
              </label>
              <label style={{ fontSize: 12 }}>Team Color
                <input type="color" value={data.color || color} onChange={(e) => updateSide(key, { color: e.target.value })} />
              </label>
            </div>
            <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>Players (5)</div>
            {data.players.map((p, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "36px 1fr 1fr 80px", gap: 6, marginBottom: 6, alignItems: "center" }}>
                <div style={{ width: 36, height: 36, background: "#0b0d14", overflow: "hidden" }}>
                  {p.champion ? <img src={resolveChampionPortrait(p.champion, "splash") || p.champion} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                </div>
                <input className="input" placeholder="IGN" value={p.ign || ""} onChange={(e) => updatePlayer(key, i, { ign: e.target.value })} />
                <input className="input" placeholder="Champion portrait URL" value={p.champion || ""} onChange={(e) => updatePlayer(key, i, { champion: e.target.value })} />
                <input type="number" className="input" placeholder="Gold" value={p.damage || 0} onChange={(e) => updatePlayer(key, i, { damage: Number(e.target.value) })} />
              </div>
            ))}
            <div style={{ fontWeight: 600, fontSize: 12, margin: "8px 0 4px" }}>Game Stats</div>
            {statKeys.map(({ key: sk, label }) => (
              <div key={sk} style={{ display: "flex", gap: 6, marginBottom: 4, alignItems: "center" }}>
                <span style={{ fontSize: 11, width: 110 }}>{label}</span>
                <input className="input" value={data.stats[sk]} onChange={(e) => updateStat(key, sk, e.target.value)} />
              </div>
            ))}
            <div style={{ fontWeight: 600, fontSize: 12, margin: "8px 0 4px" }}>Bans (5)</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
              {data.bans.map((b, i) => (
                <div key={i}>
                  <div style={{ width: "100%", aspectRatio: "1 / 1", background: "#0b0d14", overflow: "hidden", marginBottom: 4 }}>
                    {b ? <img src={resolveChampionPortrait(b, "square") || b} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                  </div>
                  <input className="input" placeholder="Ban URL" value={b || ""} onChange={(e) => updateBan(key, i, e.target.value)} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GameControl({ state, update, onNextGame }) {
  const now = useNow(250);
  const ms = gameMs(state.clock, now);
  const running = Boolean(state.clock.startedAt);
  const locked = Boolean(state.isDraftLocked);
  const [draftTime, setDraftTime] = useState("");

  function nextGame() {
    update((s) => {
      s.clock.baseMs = 0;
      s.clock.startedAt = null;
      (s.objectives || []).forEach((o) => {
        o.kills = 0;
        o.killTimes = [];
        o.killWallTimes = [];
        o.killSides = [];
        o.dragonTypes = [];
      });
      s.draft.step = 0;
      s.timer.running = false;
      const m = draftStepMs(0, s.timer);
      s.timer.durationMs = m;
      s.timer.remainingMs = m;
      s.timer.endsAt = null;
      for (const side of ["blue", "red"]) {
        s.teams[side].picks = emptySlots();
        s.teams[side].bans = emptySlots();
      }
      s.isDraftLocked = false;
      return s;
    });
    if (typeof onNextGame === "function") onNextGame();
  }

  function setClock(nextMs, started) {
    update((s) => {
      s.clock.baseMs = Math.max(0, nextMs);
      s.clock.startedAt = started ? Date.now() : null;
      if (started) s.isDraftLocked = true;
      return s;
    });
  }

  function applyTime() {
    const value = parseClock(draftTime);
    if (value === null) return;
    setClock(value, running);
    setDraftTime("");
  }

  function kill(id, side) {
    update((s) => {
      const obj = s.objectives.find((o) => o.id === id);
      if (!obj || obj.kills >= obj.maxKills) return s;
      obj.kills += 1;
      obj.killTimes = [...(obj.killTimes || []), Math.round(gameMs(s.clock, Date.now()))];
      obj.killWallTimes = [...(obj.killWallTimes || []), Date.now()];
      obj.killSides = [...(obj.killSides || []), side];
      obj.dragonTypes = [...(obj.dragonTypes || []), id === "dragon" ? s.dragonType : ""];
      return s;
    });
  }

  function undo(id) {
    update((s) => {
      const obj = s.objectives.find((o) => o.id === id);
      if (!obj) return s;
      obj.kills = Math.max(0, obj.kills - 1);
      obj.killTimes = (obj.killTimes || []).slice(0, obj.kills);
      obj.killWallTimes = (obj.killWallTimes || []).slice(0, obj.kills);
      obj.killSides = (obj.killSides || []).slice(0, obj.kills);
      obj.dragonTypes = (obj.dragonTypes || []).slice(0, obj.kills);
      return s;
    });
  }

  function resetObjective(id) {
    update((s) => {
      const obj = s.objectives.find((o) => o.id === id);
      if (!obj) return s;
      obj.kills = 0;
      obj.killTimes = [];
      obj.killWallTimes = [];
      obj.killSides = [];
      obj.dragonTypes = [];
      return s;
    });
  }

  function setMeta(field, value) {
    update((s) => {
      s.meta[field] = value;
      return s;
    });
  }

  function setDragonType(id) {
    update((s) => {
      s.dragonType = id;
      return s;
    });
  }


  const heraldKilled = (state.objectives.find((o) => o.id === "herald")?.kills || 0) > 0;
  const dragonsDone = (state.objectives.find((o) => o.id === "dragon")?.kills || 0) >= 3;
  const dragonObj = state.objectives.find((o) => o.id === "dragon");
  const objCtx = { heraldKilled, dragonsDone, dragon: dragonObj };
  const dragon = dragonOf(state.dragonType);

  return (
    <section className="card span-2">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <span className="series-game-pill" style={{ padding: "2px 10px", borderRadius: 999, background: "#1f2233", color: "#fff", fontSize: 12, fontFamily: "Compacta Std Bold, sans-serif" }}>
          SERIES {state.seriesNumber || 1} · GAME {state.gameNumber || 1} | {state.teams.blue.name} vs {state.teams.red.name} (Bo{state.score?.bestOf || 5})
        </span>
        <input type="number" className="input" style={{ width: 50 }} value={state.seriesNumber || 1} onChange={(e) => update((s) => { s.seriesNumber = Math.max(1, Number(e.target.value) || 1); return s; })} />
        <button className="btn small ghost" onClick={() => update((s) => { s.gameNumber = Math.max(1, (s.gameNumber || 1) - 1); return s; })}>-</button>
        <input type="number" className="input" style={{ width: 50 }} value={state.gameNumber || 1} onChange={(e) => update((s) => { s.gameNumber = Math.max(1, Number(e.target.value) || 1); return s; })} />
        <button className="btn small ghost" onClick={() => update((s) => { s.gameNumber = (s.gameNumber || 1) + 1; return s; })}>+</button>
      </div>
      {!locked && (
        <div className="standby-badge" style={{ padding: "8px 12px", marginBottom: 10, borderRadius: 8, background: "rgba(148,163,184,0.12)", border: "1px solid rgba(148,163,184,0.3)", color: "#cbd5e1", fontSize: 13 }}>
          Standby — draft still running. Start the game to unlock.
        </div>
      )}
      <div className="card-head">
        <h2>In-game</h2>
        <div className="meta-row">
          <input
            className="input small-input"
            value={state.meta.event}
            onChange={(e) => setMeta("event", e.target.value)}
            placeholder="Match label"
          />
          <input
            className="input small-input"
            type="number"
            min="1"
            value={state.meta.gameNo}
            onChange={(e) => setMeta("gameNo", Number(e.target.value))}
          />
          <input
            className="input small-input patch-input"
            value={state.meta.patch}
            onChange={(e) => setMeta("patch", e.target.value)}
            placeholder="Patch"
          />
        </div>
      </div>

      <div className="clock-row">
        <div className="clock-big">{clockText(ms)}</div>
        <div className="clock-actions">
          <button className={`btn ${running ? "warn" : "primary"}`} onClick={() => setClock(ms, !running)}>
            {running ? "Pause" : "Start"}
          </button>
          <button className="btn ghost" onClick={() => setClock(0, false)}>
            Reset
          </button>
          <button className="btn ghost" onClick={nextGame} title="Next game / reset draft">
            Next Game / Reset Draft
          </button>
          <button className="btn ghost" onClick={() => setClock(Math.max(0, ms - 60000), running)}>
            -1:00
          </button>
          <button className="btn ghost" onClick={() => setClock(ms + 60000, running)}>
            +1:00
          </button>
          <input
            className="input time-input"
            value={draftTime}
            onChange={(e) => setDraftTime(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && applyTime()}
            placeholder="mm:ss"
          />
          <button className="btn ghost" onClick={applyTime}>
            Set
          </button>
        </div>
      </div>

      <div className="dragon-row">
        <span className="dragon-label">Dragon about to spawn</span>
        <div className="dragon-picks">
          {DRAGON_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              className={`dragon-pick ${state.dragonType === type.id ? "on" : ""}`}
              onClick={() => setDragonType(type.id)}
              title={type.name}
            >
              <img src={type.icon} alt="" />
              <span>{type.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="obj-list">
        {state.objectives.map((obj) => {
          const status = objectiveStatus(obj, ms, objCtx);
          const name = obj.id === "dragon" ? `${dragon.name} Dragon` : obj.name;
          const sides = obj.killSides || [];
          const blueKills = sides.filter((side) => side === "blue").length;
          const redKills = sides.filter((side) => side === "red").length;
          return (
            <div className="obj-row" key={obj.id}>
              <span className="obj-code" style={{ background: obj.color }}>
                <img src={obj.id === "dragon" ? dragon.icon : obj.icon} alt="" />
              </span>
              <div className="obj-info">
                <strong>{name}</strong>
                <span className={`obj-state ${status.kind}`}>
                  {status.label}
                  <span className="muted">
                    {" "}
                    · next spawn {clockText(spawnTimeMs(obj, objCtx))} · kills {obj.kills}
                    {obj.kills > 0 ? ` · Blue ${blueKills} · Red ${redKills}` : ""}
                  </span>
                </span>
              </div>
              <div className="obj-actions">
                <button className="btn small kill-blue" onClick={() => kill(obj.id, "blue")}>
                  Blue kill
                </button>
                <button className="btn small kill-red" onClick={() => kill(obj.id, "red")}>
                  Red kill
                </button>
                <button className="btn ghost small" onClick={() => undo(obj.id)}>
                  Undo
                </button>
                <button className="btn ghost small" onClick={() => resetObjective(obj.id)}>
                  Reset
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SettingsPanel({ state, update, editSetup, deleteTournament }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  function setCenterImage(url) {
    update((s) => {
      s.meta.centerImage = url;
      return s;
    });
  }
  function setCenterBg(url) {
    update((s) => {
      s.meta.centerBg = url;
      return s;
    });
  }
  function addSponsor() {
    update((s) => {
      if (s.meta.sponsors.length < 4) s.meta.sponsors.push("");
      return s;
    });
  }
  return (
    <section className="card span-2">
      <div className="card-head">
        <h2>Settings</h2>
      </div>

      <div className="settings-block">
        <h3>Tournament setup</h3>
        <p className="muted">Edit tournament name, teams, stages, and schedule.</p>
        <button className="btn ghost small" onClick={editSetup}>
          Edit setup
        </button>
      </div>

      <div className="settings-block">
        <h3>Draft branding</h3>
        <p className="muted">
          Center background: use 240 × 220 px (the center box at 1600×900). Portrait art also fits; it is cropped to
          fill. Keep logos and text away from the edges.
        </p>
        <div className="branding-row">
          <span className="muted center-logo-label">Center logo</span>
          <SlotIcon icon={state.meta.centerImage} onChange={setCenterImage} />
          <span className="muted center-logo-label">Center background</span>
          <SlotIcon icon={state.meta.centerBg} onChange={setCenterBg} />
        </div>
        <div className="sponsor-row">
          <span className="muted">Sponsors</span>
          {state.meta.sponsors.map((url, i) => (
            <SlotIcon key={`sponsor-${i}`} icon={url} onChange={(next) => setSponsor(i, next)} />
          ))}
          {state.meta.sponsors.length < 4 && (
            <button className="btn ghost small" onClick={addSponsor}>
              + Add sponsor
            </button>
          )}
        </div>
      </div>

      <div className="settings-block danger">
        <h3>Danger Zone</h3>
        <p className="muted">Permanently delete this tournament and return to leagues.</p>
        <button className="btn ghost small" onClick={() => setConfirmDelete(true)}>
          Delete tournament
        </button>
      </div>

      {confirmDelete && (
        <DeleteTournamentModal
          name={state.tournament?.name}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            deleteTournament();
          }}
        />
      )}
    </section>
  );
}
