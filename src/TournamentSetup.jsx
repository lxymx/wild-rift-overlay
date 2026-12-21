import { useEffect, useState } from "react";
import { autoPlayInGroups, emptyTournament, emptyTournamentMatch, newTournamentId } from "../shared/state.js";
import { uploadIcon } from "./uploadIcon.js";
import { SlotIcon } from "./SlotIcon.jsx";
import { FormatPreview } from "./FormatPreview.jsx";
import { PresetTeamPicker, PresetTeamsManager } from "./PresetTeams.jsx";
import { presetInTeams, presetToTeam } from "./presetTeams.js";
import { CastersPanel } from "./CastersOverlay.jsx";

// Keep the open tournament in the Leagues array, so the grid always shows the
// latest data for every league, including a league just created.
export function saveActiveTournament(s) {
  const active = s.tournament;
  if (!active || active.mode !== "tournament" || !active.id) return s;
  const list = Array.isArray(s.tournaments) ? s.tournaments : [];
  const clone = { ...structuredClone(active), championStats: structuredClone(s.championStats || {}) };
  const idx = list.findIndex((item) => item.id === clone.id);
  if (idx >= 0) {
    const createdAt = list[idx]?.createdAt || clone.createdAt || Date.now();
    s.tournaments = list.map((item, i) => (i === idx ? { ...clone, createdAt } : item));
  } else {
    s.tournaments = [...list, { ...clone, createdAt: clone.createdAt || Date.now() }].slice(-50);
  }
  return s;
}

// Remove one tournament: its record, its match snapshots, and the open session
// when it is the active tournament. No other league and no Test Mode data changes.
export function deleteTournamentData(s, id) {
  if (!id || s.tournament?.mode === "test") return s;
  const list = Array.isArray(s.tournaments) ? s.tournaments : [];
  const saved = list.find((item) => item.id === id) || null;
  const active = s.tournament?.id === id ? s.tournament : null;
  if (!saved && !active) return s;
  const remaining = list.filter((item) => item.id !== id);
  const keepMatch = new Set();
  for (const league of remaining) {
    for (const m of league?.schedule || []) if (m?.id) keepMatch.add(m.id);
  }
  if (s.tournament?.id !== id) {
    for (const m of s.tournament?.schedule || []) if (m?.id) keepMatch.add(m.id);
  }
  const goneMatch = new Set();
  for (const league of [saved, active]) {
    for (const m of league?.schedule || []) if (m?.id) goneMatch.add(m.id);
  }
  s.tournaments = remaining;
  if (s.matchGames && typeof s.matchGames === "object") {
    for (const key of Object.keys(s.matchGames)) {
      const matchId = key.split(":")[0];
      if (goneMatch.has(matchId) && !keepMatch.has(matchId)) delete s.matchGames[key];
    }
  }
  if (active) {
    const next = emptyTournament();
    next.id = "";
    next.mode = "";
    s.tournament = next;
    s.championStats = {};
    s.selectedMatchId = "";
    s.gameNumber = 1;
    s.postgame = {};
    s.score = { blue: 0, red: 0, bestOf: 5 };
    s.isDraftLocked = false;
    s.draft = { step: 0 };
  }
  return s;
}

// Dark confirmation modal for permanent deletion. The confirm button stays
// disabled until the user types DELETE or the tournament name.
export function DeleteTournamentModal({ name, onCancel, onConfirm }) {
  const [typed, setTyped] = useState("");
  const label = (name || "Unnamed tournament").trim();
  const value = typed.trim();
  const matches = value.toUpperCase() === "DELETE" || (label !== "" && value.toLowerCase() === label.toLowerCase());

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card delete-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-tournament-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="delete-tournament-title" className="delete-modal-title">Delete permanently?</h3>
        <p className="delete-modal-text">
          Are you sure you want to permanently delete <strong>{label}</strong>? This will erase all teams, schedule
          matches, and bracket data, and cannot be undone.
        </p>
        <label className="modal-field delete-confirm-field">
          Type <code>DELETE</code> or the tournament name to confirm
          <input
            className="input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="DELETE"
            autoFocus
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn danger" disabled={!matches} onClick={onConfirm}>
            Yes, Delete Permanently
          </button>
        </div>
      </div>
    </div>
  );
}

const DRAFT_PATH = "/overlay/draft";
const GAME_PATH = "/overlay/game";
const BRACKET_PATH = "/overlay/bracket";
const SCHEDULE_PATH = "/overlay/schedule";
const BRACKET_STAGES = [
  ["playIns", "Play-ins"],
  ["group", "Group stage"],
  ["swiss", "Swiss stage"],
  ["playoffs", "Playoffs"],
];
const BRACKET_PARAM = { playIns: "playIns", group: "groupStage", swiss: "swiss", playoffs: "playoffs" };

// First screen: workspace dashboard. Keeps mode selection and tournament opening logic.
export function ModeSelect({ state, update, onOpen }) {
  const [view, setView] = useState("leagues");
  const [copied, setCopied] = useState("");
  const [addLeagueOpen, setAddLeagueOpen] = useState(false);
  const [leagueName, setLeagueName] = useState("");
  const [leagueCover, setLeagueCover] = useState("");
  const [coverBusy, setCoverBusy] = useState(false);
  const [leagueError, setLeagueError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const previous = state.tournaments || [];

  function choose(mode) {
    update((s) => {
      s.tournament.mode = mode;
      return s;
    });
  }

  async function handleCoverFile(file) {
    if (!file) return;
    setCoverBusy(true);
    setLeagueError("");
    try {
      const url = await uploadIcon(file);
      setLeagueCover(url);
    } catch (err) {
      console.error("Cover upload failed:", err);
      setLeagueError("Cover upload failed. Try a smaller PNG, JPEG or WebP image.");
      setTimeout(() => setLeagueError(""), 5000);
    } finally {
      setCoverBusy(false);
    }
  }

  function confirmAddLeague() {
    const name = leagueName.trim();
    if (!name) return;
    update((s) => {
      // Keep any open league up to date before adding the new one.
      saveActiveTournament(s);
      const t = emptyTournament();
      t.name = name;
      t.logo = leagueCover;
      t.mode = "tournament";
      t.createdAt = Date.now();
      s.tournament = t;
      s.championStats = {};
      if (t.name) s.meta.event = t.name.slice(0, 40);
      // Append the new league to the shared leagues array right away.
      saveActiveTournament(s);
      return s;
    });
    setAddLeagueOpen(false);
    setLeagueName("");
    setLeagueCover("");
  }

  function confirmDelete() {
    if (!deleteTarget?.id) return;
    const id = deleteTarget.id;
    update((s) => deleteTournamentData(s, id));
    setDeleteTarget(null);
  }

  function openWindow(path) {
    const name = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    window.open(path, name, "width=1600,height=900");
  }

  async function copy(path, label) {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setCopied(label);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  function toggle(key) {
    update((s) => {
      s.show[key] = !s.show[key];
      return s;
    });
  }

  const bracketStages = BRACKET_STAGES.filter(([key]) => state.tournament?.stages?.[key]?.on);

  const navItems = [
    { key: "leagues", label: "Leagues" },
    { key: "overlays", label: "Overlays" },
    { key: "teams", label: "Teams" },
    { key: "schedule", label: "Schedule" },
    { key: "media", label: "Media & Fonts" },
    { key: "test", label: "Test Mode" },
  ];

  return (
    <div className="dash">
      <aside className="dash-sidebar">
        <div className="dash-brand">WILD RIFT</div>
        <nav className="dash-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`dash-nav-item ${view === item.key ? "active" : ""}`}
              onClick={() => {
                if (item.key === "test") {
                  if (new URLSearchParams(window.location.search).get("mode") === "test") choose("test");
                  else window.location.href = "/?mode=test";
                } else setView(item.key);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="dash-main">
        <header className="dash-header">
          <h1 className="dash-title">WILD RIFT — OVERLAY HUB</h1>
          <div className="dash-avatar" aria-label="User profile">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          </div>
        </header>

        {new URLSearchParams(window.location.search).get("mode") === "test" && (
          <div style={{ background: "#7f1d1d", color: "#fff", padding: "8px 12px", fontSize: 12, fontWeight: 700 }}>
            TEST MODE — Sandbox (Changes will not affect official tournaments)
            <button className="btn small ghost" style={{ marginLeft: 12 }} onClick={() => {
              fetch("/api/state?mode=test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).then(() => window.location.reload());
            }}>Reset Test Data</button>
          </div>
        )}
        <div className="dash-content">
          {view === "leagues" && (
            <section className="dash-view">
              <div className="dash-view-head">
                <h2 className="dash-view-title">Leagues</h2>
                <button className="btn dash-add-btn" onClick={() => { setLeagueName(""); setLeagueCover(""); setAddLeagueOpen(true); }}>
                  + Add League
                </button>
              </div>
              {previous.length === 0 ? (
                <p className="dash-empty">No leagues yet. Click "+ Add League" to create one.</p>
              ) : (
                <div className="league-grid">
                  {previous.map((item) => (
                    <div
                      className="league-card"
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpen(item.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpen(item.id);
                        }
                      }}
                      title={`Open ${item.name || "Unnamed league"}`}
                    >
                      <div className="league-card-cover">
                        {item.logo ? (
                          <img src={item.logo} alt="" />
                        ) : (
                          <span className="league-card-cover-empty">
                            {(item.name || "?").slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="league-card-footer">
                        <strong className="league-card-name">{item.name || "Unnamed league"}</strong>
                        <button
                          type="button"
                          className="btn small league-delete-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(item);
                          }}
                          title={`Delete ${item.name || "Unnamed league"}`}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {addLeagueOpen && (
            <div className="modal-backdrop" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
              <div className="modal" style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 20, width: 400, color: "#fff" }}>
                <h3 style={{ marginTop: 0 }}>Add League</h3>
                <label style={{ display: "block", marginBottom: 10, fontSize: 12 }}>Name
                  <input className="input" value={leagueName} onChange={(e) => setLeagueName(e.target.value)} />
                </label>
                <div style={{ marginBottom: 10, fontSize: 12 }}>Cover
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleCoverFile(f); }}
                    style={{ border: "1px dashed #444", padding: 16, borderRadius: 8, textAlign: "center", marginTop: 4 }}
                  >
                    {coverBusy ? "Uploading..." : leagueCover ? <img src={leagueCover} alt="" style={{ width: 64, height: 64, objectFit: "cover" }} /> : "Drag & drop .jpg/.png here or choose file"}
                    <input type="file" accept="image/jpeg,image/png" onChange={(e) => handleCoverFile(e.target.files?.[0])} />
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button className="btn ghost" onClick={() => setAddLeagueOpen(false)}>Cancel</button>
                  <button className="btn primary" onClick={confirmAddLeague} disabled={!leagueName.trim()}>Confirm</button>
                </div>
              </div>
            </div>
          )}

          {view === "overlays" && (
            <section className="dash-view">
              <h2 className="dash-view-title">Overlays</h2>
              <div className="overlay-links">
                <div className="link-row">
                  <div>
                    <strong>Draft overlay</strong>
                    <span className="muted">Pick and ban board</span>
                  </div>
                  <div className="link-actions">
                    <button className={`btn small ${state.show?.draft ? "primary" : "ghost"}`} onClick={() => toggle("draft")}>
                      {state.show?.draft ? "Show: on" : "Show: off"}
                    </button>
                    <button className="btn small" onClick={() => openWindow(DRAFT_PATH)}>
                      Open window
                    </button>
                    <button className="btn small ghost" onClick={() => copy(DRAFT_PATH, "draft")}>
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
                    <button className={`btn small ${state.show?.game ? "primary" : "ghost"}`} onClick={() => toggle("game")}>
                      {state.show?.game ? "Show: on" : "Show: off"}
                    </button>
                    <button className="btn small" onClick={() => openWindow(GAME_PATH)}>
                      Open window
                    </button>
                    <button className="btn small ghost" onClick={() => copy(GAME_PATH, "game")}>
                      Copy OBS URL
                    </button>
                  </div>
                </div>
                {bracketStages.length === 0 ? (
                  <div className="link-row">
                    <div>
                      <strong>Bracket overlay</strong>
                      <span className="muted">Tournament bracket graphic.</span>
                    </div>
                    <div className="link-actions">
                      <button className="btn small" onClick={() => openWindow(BRACKET_PATH)}>
                        Open window
                      </button>
                      <button className="btn small ghost" onClick={() => copy(BRACKET_PATH, "bracket")}>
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
                          <span className="muted">Bracket overlay for this stage.</span>
                        </div>
                        <div className="link-actions">
                          <button className="btn small" onClick={() => openWindow(path)}>
                            Open window
                          </button>
                          <button className="btn small ghost" onClick={() => copy(path, `${label} bracket`)}>
                            Copy OBS URL
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                <div className="link-row">
                  <div>
                    <strong>Schedule overlay</strong>
                    <span className="muted">Today's schedule / today's matches board</span>
                  </div>
                  <div className="link-actions">
                    <button className="btn small" onClick={() => openWindow(SCHEDULE_PATH)}>
                      Open window
                    </button>
                    <button className="btn small ghost" onClick={() => copy(SCHEDULE_PATH, "schedule")}>
                      Copy OBS URL
                    </button>
                  </div>
                </div>
                {copied && <p className="copied">Copied the {copied} overlay link.</p>}
              </div>
              <CastersPanel state={state} update={update} />
            </section>
          )}

          {view === "teams" && (
            <PresetTeamsManager />
          )}

          {view === "schedule" && (
            <section className="dash-view">
              <h2 className="dash-view-title">Schedule</h2>
              <p className="dash-empty">Schedule is managed inside a tournament. Create or open a league to edit matches.</p>
            </section>
          )}

          {view === "media" && (
            <section className="dash-view">
              <h2 className="dash-view-title">Media & Fonts</h2>
              <p className="dash-empty">
                Upload team logos, covers, backgrounds, and custom fonts (such as Compacta Std Bold) from the control room or tournament setup.
              </p>
            </section>
          )}
        </div>
      </div>

      {deleteTarget && (
        <DeleteTournamentModal
          name={deleteTarget.name}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />
      )}
      {leagueError && (
        <div className="hub-toast" role="alert">
          {leagueError}
        </div>
      )}
    </div>
  );
}

// Team players are listed in draft slot order: P1 to P5.
const PLAYER_ROLES = ["Baron / Top", "Jungle", "Mid", "Dragon / ADC", "Support", "Sub"];

const STAGE_LABELS = [
  ["playIns", "Play-ins"],
  ["group", "Group stage"],
  ["swiss", "Swiss stage"],
  ["playoffs", "Playoffs"],
];

const FORMAT_OPTIONS = {
  playIns: [
    ["single", "Single elimination"],
    ["double", "Double elimination"],
    ["other", "Round Robin"],
  ],
  group: [
    ["roundrobin", "Round Robin"],
    ["doubleround", "Double Round Robin"],
    ["gsl", "GSL"],
    ["other", "Other format"],
  ],
  swiss: [
    ["swissbo1", "Swiss Bo1"],
    ["swissbo3", "Swiss Bo3"],
    ["other", "Other format"],
  ],
  playoffs: [
    ["single", "Single elimination"],
    ["double", "Double elimination"],
    ["other", "Other format"],
  ],
};

// Tournament setup wizard: details, teams, then schedule.
export function TournamentSetup({ state, update }) {
  const [step, setStep] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [draftTeam, setDraftTeam] = useState(null);
  const t = state.tournament;

  function setTournament(patch) {
    update((s) => {
      Object.assign(s.tournament, patch);
      return s;
    });
  }

  function setStage(key, on) {
    update((s) => {
      const stage = s.tournament.stages[key];
      if (stage && typeof stage === "object") stage.on = on;
      else s.tournament.stages[key] = { on, format: "single", other: "" };
      if (!on) {
        for (const match of s.tournament.schedule) if (match.stage === key) match.stage = "";
      }
      return s;
    });
  }

  function setStageFormat(key, format) {
    update((s) => {
      s.tournament.stages[key].format = format;
      return s;
    });
  }

  function setStageOther(key, value) {
    update((s) => {
      s.tournament.stages[key].other = value;
      return s;
    });
  }

  function setTeamCount(value) {
    const raw = Math.floor(Number(value));
    if (!Number.isFinite(raw)) return;
    const count = Math.max(2, Math.min(32, raw));
    update((s) => {
      const teams = s.tournament.teams;
      if (teams.length > count) teams.length = count;
      s.tournament.teamCount = count;
      for (const m of s.tournament.schedule) {
        if (m.teamA >= count) m.teamA = -1;
        if (m.teamB >= count) m.teamB = -1;
      }
      s.tournament.playIns = {
        ...(s.tournament.playIns || {}),
        groups: autoPlayInGroups(count),
      };
      return s;
    });
  }

  function finish() {
    update((s) => {
      if (!s.tournament.id) s.tournament.id = newTournamentId();
      if (!s.tournament.createdAt) s.tournament.createdAt = Date.now();
      s.tournament.setupDone = true;
      if (s.tournament.name) s.meta.event = s.tournament.name.slice(0, 40);
      saveActiveTournament(s);
      return s;
    });
  }

  function skip() {
    finish();
  }

  function saveAndContinue() {
    update((s) => {
      if (!s.tournament.id) s.tournament.id = newTournamentId();
      if (!s.tournament.createdAt) s.tournament.createdAt = Date.now();
      if (s.tournament.name) s.meta.event = s.tournament.name.slice(0, 40);
      saveActiveTournament(s);
      return s;
    });
    setStep(1);
  }

  function backToModes() {
    update((s) => {
      // Exit saves the league to the Leagues grid before closing setup.
      saveActiveTournament(s);
      s.tournament.mode = "";
      return s;
    });
  }

  function openCreateModal() {
    setDraftTeam({
      name: "",
      tag: "",
      color: "#266bc5",
      logo: "",
      region: "",
      coach: "",
      players: ["", "", "", "", ""],
      subs: [],
    });
    setEditingIndex(null);
    setModalOpen(true);
  }

  function openEditModal(index) {
    const team = t.teams[index];
    setDraftTeam({
      name: team.name || "",
      tag: team.tag || "",
      color: team.color || "#266bc5",
      logo: team.logo || "",
      region: team.region || "",
      coach: team.coach || "",
      players: [...(team.players || ["", "", "", "", ""])],
      subs: [],
    });
    setEditingIndex(index);
    setModalOpen(true);
  }

  function deleteTeam(index) {
    update((s) => {
      s.tournament.teams.splice(index, 1);
      s.tournament.teamCount = s.tournament.teams.length;
      return s;
    });
  }

  function saveDraftTeam() {
    if (!draftTeam) return;
    if (!draftTeam.name.trim() || !draftTeam.tag.trim()) return;
    const players = [...draftTeam.players, ...(draftTeam.subs || []).map((s) => s.name || "")];
    update((s) => {
      const team = {
        name: draftTeam.name.slice(0, 24),
        tag: draftTeam.tag.slice(0, 4).toUpperCase(),
        color: draftTeam.color,
        logo: draftTeam.logo,
        region: (draftTeam.region || "").slice(0, 24),
        coach: draftTeam.coach.slice(0, 24),
        players,
      };
      if (editingIndex === null) {
        s.tournament.teams.push(team);
      } else {
        s.tournament.teams[editingIndex] = team;
      }
      s.tournament.teamCount = Math.max(s.tournament.teamCount, s.tournament.teams.length);
      return s;
    });
    setModalOpen(false);
    setDraftTeam(null);
    setEditingIndex(null);
  }

  // Copy preset teams into this tournament only. Duplicates are skipped.
  function importPresets(list) {
    update((s) => {
      const teams = s.tournament.teams;
      const limit = Math.max(0, s.tournament.teamCount - teams.length);
      let added = 0;
      for (const preset of list) {
        if (added >= limit) break;
        if (presetInTeams(preset, teams)) continue;
        teams.push(presetToTeam(preset));
        added++;
      }
      return s;
    });
  }

  const stepNames = ["Details", "Teams", "Schedule"];
  const inputStyle = { background: "#1B1D29", border: "1px solid rgba(255, 255, 255, 0.12)", borderRadius: 8, color: "#fff", height: 42, padding: "0 12px", width: "100%", boxSizing: "border-box" };
  const cardStyle = { background: "#141621", border: "1px solid rgba(255, 255, 255, 0.12)", borderRadius: 12, padding: 24 };
  const labelStyle = { display: "block", fontSize: 12, letterSpacing: 0.5, textTransform: "uppercase", color: "#9CA3AF", marginBottom: 6 };

  return (
    <div className="dash setup-page" style={{ display: "block", background: "#12141F", minHeight: "100vh" }}>
      <div className="dash-main" style={{ marginLeft: 0 }}>
        <header className="dash-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 28px", borderBottom: "1px solid rgba(255, 255, 255, 0.12)", background: "#141621" }}>
          <div>
            <div className="dash-brand" style={{ marginBottom: 4 }}>WILD RIFT</div>
            <h1 className="dash-title" style={{ margin: 0 }}>WILD RIFT — OVERLAY HUB</h1>
          </div>
          <button
            type="button"
            className="btn small ghost"
            onClick={backToModes}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, border: "1px solid rgba(255,255,255,0.12)", background: "#1B1D29", color: "#fff", borderRadius: 8, padding: "8px 14px" }}
            title="Exit setup and return to Leagues"
          >
            <span aria-hidden="true">←</span> Exit
          </button>
        </header>

        <div className="dash-content" style={{ padding: "24px 28px", maxWidth: 1280, margin: "0 auto", boxSizing: "border-box" }}>
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 28, letterSpacing: 1, textTransform: "uppercase" }}>Tournament Setup</h2>
            <p className="hub-sub" style={{ margin: 0 }}>Set up the tournament details, teams and schedule.</p>
          </div>

          {/* Stepper progress bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 24, background: "#141621", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: "14px 20px" }}>
            {stepNames.map((label, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <div key={label} style={{ display: "flex", alignItems: "center", flex: i < stepNames.length - 1 ? 1 : "0 0 auto" }}>
                  <button
                    type="button"
                    onClick={() => setStep(i)}
                    style={{ display: "flex", alignItems: "center", gap: 10, background: "transparent", border: "none", cursor: "pointer", color: "#fff", padding: 0 }}
                  >
                    <span style={{
                      width: 30, height: 30, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 700,
                      background: active || done ? "#EF4444" : "#1B1D29",
                      border: active ? "2px solid #FCA5A5" : "1px solid rgba(255,255,255,0.12)",
                      color: "#fff",
                    }}>
                      {done ? "✓" : i + 1}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: active ? 700 : 500, color: active || done ? "#fff" : "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</span>
                  </button>
                  {i < stepNames.length - 1 && (
                    <div style={{ flex: 1, height: 2, margin: "0 16px", background: done ? "#EF4444" : "rgba(255,255,255,0.12)" }} />
                  )}
                </div>
              );
            })}
          </div>

      {step === 0 && (
        <section className="card" style={cardStyle}>
          <h2 style={{ margin: "0 0 18px", textTransform: "uppercase", letterSpacing: 1 }}>Tournament Details</h2>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
            <div>
              <label style={labelStyle}>Tournament Name</label>
              <input
                className="input"
                style={inputStyle}
                value={t.name}
                onChange={(e) => setTournament({ name: e.target.value })}
                placeholder="For example: Wild Rift Open"
                maxLength={40}
              />
            </div>

            <div>
              <label style={labelStyle}>Tournament Default Logo</label>
              <div className="setup-logo-row" style={{ display: "flex", alignItems: "center", gap: 12, background: "#1B1D29", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "6px 12px", minHeight: 42 }}>
                <SlotIcon icon={t.logo} onChange={(url) => setTournament({ logo: url })} />
                <span className="muted" style={{ fontSize: 12 }}>Used for teams without a logo.</span>
              </div>
            </div>

            <div>
              <label style={labelStyle}>Start Date &amp; Time</label>
              <input
                className="input"
                style={inputStyle}
                type="datetime-local"
                value={t.startDate || ""}
                onChange={(e) => setTournament({ startDate: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle}>End Date &amp; Time</label>
              <input
                className="input"
                style={inputStyle}
                type="datetime-local"
                value={t.endDate || ""}
                onChange={(e) => setTournament({ endDate: e.target.value })}
              />
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <label style={labelStyle}>Number of Teams</label>
              <div className="team-count-presets" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {[4, 8, 12, 16].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTeamCount(n)}
                    style={{
                      minWidth: 56, height: 40, borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 700,
                      border: t.teamCount === n ? "1px solid #EF4444" : "1px solid rgba(255,255,255,0.12)",
                      background: t.teamCount === n ? "#EF4444" : "#1B1D29",
                      color: "#fff",
                    }}
                  >
                    {n}
                  </button>
                ))}
                <input
                  className="input time-input"
                  style={{ ...inputStyle, width: 100, marginLeft: 8 }}
                  type="number"
                  min="2"
                  max="32"
                  value={t.teamCount}
                  onChange={(e) => setTeamCount(e.target.value)}
                  placeholder="Custom"
                />
              </div>
            </div>
          </div>

          <div style={{ marginTop: 22 }}>
            <label style={labelStyle}>Tournament Stages &amp; Format</label>
            <p className="hint" style={{ fontSize: 12, color: "#9CA3AF", marginTop: 0 }}>Toggle each stage on or off, then choose its format.</p>
            <div className="stage-list" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {STAGE_LABELS.map(([key, label]) => {
                const stage = t.stages[key] || { on: false, format: "single", other: "" };
                return (
                  <div
                    className={`stage-block ${stage.on ? "on" : ""}`}
                    key={key}
                    style={{
                      background: "#1B1D29",
                      border: stage.on ? "1px solid rgba(239, 68, 68, 0.55)" : "1px solid rgba(255, 255, 255, 0.12)",
                      borderRadius: 10,
                      padding: "12px 16px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                      <span style={{ fontWeight: 600, letterSpacing: 0.3 }}>{label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(stage.on)}
                        aria-label={`Toggle ${label}`}
                        onClick={() => setStage(key, !stage.on)}
                        style={{
                          position: "relative", width: 46, height: 26, borderRadius: 999, border: "none", cursor: "pointer", flexShrink: 0,
                          background: stage.on ? "#EF4444" : "#374151", transition: "background 0.2s",
                        }}
                      >
                        <span style={{
                          position: "absolute", top: 3, left: stage.on ? 23 : 3, width: 20, height: 20, borderRadius: "50%",
                          background: "#fff", transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
                        }} />
                      </button>
                    </div>
                    {stage.on && (
                      <div className="stage-format" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                        <span className="wiz-label" style={{ fontSize: 12, color: "#9CA3AF", textTransform: "uppercase" }}>Format</span>
                        <select
                          className="input stage-format-select"
                          style={{ ...inputStyle, maxWidth: 280 }}
                          value={stage.format}
                          onChange={(e) => setStageFormat(key, e.target.value)}
                        >
                          {FORMAT_OPTIONS[key].map(([value, text]) => (
                            <option key={value} value={value}>
                              {text}
                            </option>
                          ))}
                        </select>
                        {stage.format === "other" && (
                          <input
                            className="input"
                            style={{ ...inputStyle, maxWidth: 240 }}
                            value={stage.other}
                            onChange={(e) => setStageOther(key, e.target.value)}
                            placeholder="Type the format"
                            maxLength={40}
                          />
                        )}
                      </div>
                    )}
                    {stage.on && (
                      <FormatPreview stageKey={key} format={stage.format} other={stage.other} teamCount={t.teamCount} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="setup-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
            <button className="btn ghost" onClick={skip}>
              Skip for now
            </button>
            <button
              className="btn primary"
              onClick={saveAndContinue}
              style={{ background: "#EF4444", borderColor: "#EF4444", color: "#fff" }}
            >
              Save &amp; Continue to Teams
            </button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="card">
          <div className="card-head">
            <h2>Teams ({t.teams.length} / {t.teamCount})</h2>
            <button
              className="btn primary small"
              onClick={openCreateModal}
              disabled={t.teams.length >= t.teamCount}
            >
              + Add Team
            </button>
          </div>

          <PresetTeamPicker teams={t.teams} teamCount={t.teamCount} onImport={importPresets} />

          <div className="team-card-grid">
            {t.teams.map((team, i) => (
              <div className="team-card" key={i} style={{ borderTopColor: team.color }}>
                <div className="team-card-head">
                  <div className="team-card-logo">
                    {team.logo ? (
                      <img src={team.logo} alt="" />
                    ) : (
                      <span>{(team.name || "?").slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <strong className="team-card-name">{team.name || "Unnamed team"}</strong>
                    <span className="team-card-tag">{team.tag || "—"}</span>
                  </div>
                </div>
                <div className="team-card-meta">
                  <span>Roster: {team.players.filter(Boolean).length}</span>
                  <span>Coach: {team.coach || "—"}</span>
                  {team.region ? <span>Region: {team.region}</span> : null}
                </div>
                <div className="team-card-actions">
                  <button className="btn small ghost" onClick={() => openEditModal(i)}>Edit</button>
                  <button className="btn small ghost" onClick={() => deleteTeam(i)}>Delete</button>
                </div>
              </div>
            ))}
          </div>

          {t.teams.length === 0 && <p className="muted">No teams yet. Click "+ Add Team" or pick a preset team.</p>}

          <div className="setup-actions">
            <button className="btn ghost" onClick={() => setStep(0)}>
              Back
            </button>
            <button className="btn primary" onClick={() => setStep(2)}>
              Next: Schedule
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="card">
          <div className="card-head">
            <h2>Schedule</h2>
            <button className="btn small primary" onClick={() => {
              update((s) => {
                const n = s.tournament.schedule.length + 1;
                const firstStage = STAGE_LABELS.find(([key]) => s.tournament.stages?.[key]?.on);
                s.tournament.schedule.push(emptyTournamentMatch(`m${Date.now().toString(36)}${n}`, firstStage ? firstStage[0] : ""));
                return s;
              });
            }}>
              + Add match
            </button>
          </div>
          <p className="hint">For each match choose the stage, the teams, the date, the time and the best of.</p>

          {t.schedule.length === 0 && <p className="muted">No matches yet. Click "Add match" to add the first one.</p>}

          <div className="sched-list">
            {t.schedule.map((match, i) => {
              const stageOptions = STAGE_LABELS.filter(([key]) => t.stages?.[key]?.on);
              const stageValue = stageOptions.some(([key]) => key === match.stage) ? match.stage : "";
              return (
                <div className="sched-row" key={match.id}>
                  <span className="slot-num">M{i + 1}</span>
                  <select
                    className="input sched-stage"
                    value={stageValue}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.stage = e.target.value;
                        return s;
                      });
                    }}
                    title="Stage"
                  >
                    <option value="">Stage</option>
                    {stageOptions.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input"
                    type="date"
                    value={match.date}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.date = e.target.value;
                        return s;
                      });
                    }}
                    title="Date"
                  />
                  <input
                    className="input"
                    type="time"
                    value={match.time}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.time = e.target.value;
                        return s;
                      });
                    }}
                    title="Time"
                  />
                  <select
                    className="input"
                    value={match.teamA}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.teamA = Number(e.target.value);
                        return s;
                      });
                    }}
                    title="Team A"
                  >
                    <option value={-1}>Team A</option>
                    {t.teams.map((team, ti) => (
                      <option key={ti} value={ti}>
                        {team.name || `Team ${ti + 1}`}
                      </option>
                    ))}
                  </select>
                  <span className="muted">vs</span>
                  <select
                    className="input"
                    value={match.teamB}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.teamB = Number(e.target.value);
                        return s;
                      });
                    }}
                    title="Team B"
                  >
                    <option value={-1}>Team B</option>
                    {t.teams.map((team, ti) => (
                      <option key={ti} value={ti}>
                        {team.name || `Team ${ti + 1}`}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input sched-bo"
                    value={match.bestOf}
                    onChange={(e) => {
                      update((s) => {
                        const m = s.tournament.schedule.find((x) => x.id === match.id);
                        if (m) m.bestOf = Number(e.target.value);
                        return s;
                      });
                    }}
                    title="Best of"
                  >
                    {[3, 5, 7].map((n) => (
                      <option key={n} value={n}>
                        Bo{n}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn ghost small"
                    onClick={() => {
                      update((s) => {
                        s.tournament.schedule = s.tournament.schedule.filter((x) => x.id !== match.id);
                        return s;
                      });
                    }}
                    title="Remove match"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div className="setup-actions">
            <button className="btn ghost" onClick={() => setStep(1)}>
              Back
            </button>
            <button className="btn primary" onClick={finish}>
              Finish setup
            </button>
          </div>
        </section>
      )}

      {/* Create / Edit Team Modal */}
      {modalOpen && draftTeam && (
        <TeamEditorModal
          draftTeam={draftTeam}
          setDraftTeam={setDraftTeam}
          editing={editingIndex !== null}
          onSave={saveDraftTeam}
          onCancel={() => {
            setModalOpen(false);
            setDraftTeam(null);
          }}
        />
      )}
        </div>
      </div>
    </div>
  );
}

// Shared Create / Edit Team modal. Used by Tournament Setup and the Teams tab.
export function TeamEditorModal({ draftTeam, setDraftTeam, editing, onSave, onCancel }) {
  const subs = Array.isArray(draftTeam.subs) ? draftTeam.subs : [];
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" style={{ background: "#1B1D29" }} onClick={(e) => e.stopPropagation()}>
        <h2>{editing ? "Edit Team" : "Add Team"}</h2>

        <div className="modal-field">
          <label className="muted">Team Logo</label>
          <div className="setup-logo-row">
            <SlotIcon icon={draftTeam.logo} onChange={(url) => setDraftTeam({ ...draftTeam, logo: url })} />
            <span className="muted">.png / .jpg, preview with object-fit: contain.</span>
          </div>
        </div>

        <div className="modal-field">
          <label className="muted">Team Name</label>
          <input
            className="input"
            value={draftTeam.name}
            onChange={(e) => setDraftTeam({ ...draftTeam, name: e.target.value })}
            placeholder="Fnatic"
            maxLength={24}
          />
        </div>

        <div className="modal-field">
          <label className="muted">Short Name / Tag (3-4 Letters)</label>
          <input
            className="input"
            value={draftTeam.tag}
            onChange={(e) => setDraftTeam({ ...draftTeam, tag: e.target.value.toUpperCase().slice(0, 4) })}
            placeholder="FNC"
            maxLength={4}
          />
        </div>

        <div className="modal-field">
          <label className="muted">Team Color</label>
          <div className="color-row">
            <input
              type="color"
              value={draftTeam.color}
              onChange={(e) => setDraftTeam({ ...draftTeam, color: e.target.value })}
            />
            <input
              className="input"
              value={draftTeam.color}
              onChange={(e) => setDraftTeam({ ...draftTeam, color: e.target.value })}
              placeholder="#FF5900"
              maxLength={7}
            />
          </div>
        </div>

        <div className="modal-field">
          <label className="muted">Region / Seed Label</label>
          <input
            className="input"
            value={draftTeam.region || ""}
            onChange={(e) => setDraftTeam({ ...draftTeam, region: e.target.value })}
            placeholder="SEA #1"
            maxLength={24}
          />
        </div>

        <div className="modal-field">
          <label className="muted">Players & Roles</label>
          <div className="player-rows">
            {(draftTeam.players || []).map((name, i) => (
              <div className="player-row" key={`p-${i}`}>
                <select className="input player-role" defaultValue={PLAYER_ROLES[i] || "Sub"}>
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => {
                    const players = [...draftTeam.players];
                    players[i] = e.target.value;
                    setDraftTeam({ ...draftTeam, players });
                  }}
                  placeholder="Player IGN"
                  maxLength={16}
                />
              </div>
            ))}
            {subs.map((sub, i) => (
              <div className="player-row" key={`s-${i}`}>
                <select className="input player-role" defaultValue="Sub">
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <input
                  className="input"
                  value={sub.name}
                  onChange={(e) => {
                    const next = [...subs];
                    next[i] = { name: e.target.value };
                    setDraftTeam({ ...draftTeam, subs: next });
                  }}
                  placeholder="Sub IGN"
                  maxLength={16}
                />
              </div>
            ))}
          </div>
          <button
            className="btn ghost small"
            type="button"
            onClick={() => setDraftTeam({ ...draftTeam, subs: [...subs, { name: "" }] })}
          >
            + Add Sub
          </button>
        </div>

        <div className="modal-field">
          <label className="muted">Coach</label>
          <input
            className="input"
            value={draftTeam.coach}
            onChange={(e) => setDraftTeam({ ...draftTeam, coach: e.target.value })}
            placeholder="Coach name"
            maxLength={24}
          />
        </div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" onClick={onSave}>
            Save Team
          </button>
        </div>
      </div>
    </div>
  );
}

// Tournament Teams tab: manual "+ Add Team", preset import and team cards.
export function TournamentTeamsPanel({ state, update }) {
  const t = state.tournament || {};
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [draftTeam, setDraftTeam] = useState(null);
  const teams = Array.isArray(t.teams) ? t.teams : [];

  function openCreateModal() {
    setDraftTeam({
      name: "",
      tag: "",
      color: "#266bc5",
      logo: "",
      region: "",
      coach: "",
      players: ["", "", "", "", ""],
      subs: [],
    });
    setEditingIndex(null);
    setModalOpen(true);
  }

  function openEditModal(index) {
    const team = teams[index];
    setDraftTeam({
      name: team.name || "",
      tag: team.tag || "",
      color: team.color || "#266bc5",
      logo: team.logo || "",
      region: team.region || "",
      coach: team.coach || "",
      players: [...(team.players || ["", "", "", "", ""])],
      subs: [],
    });
    setEditingIndex(index);
    setModalOpen(true);
  }

  function deleteTeam(index) {
    update((s) => {
      s.tournament.teams.splice(index, 1);
      s.tournament.teamCount = s.tournament.teams.length;
      return s;
    });
  }

  function saveDraftTeam() {
    if (!draftTeam) return;
    if (!draftTeam.name.trim() || !draftTeam.tag.trim()) return;
    const players = [...draftTeam.players, ...(draftTeam.subs || []).map((s) => s.name || "")];
    update((s) => {
      const team = {
        name: draftTeam.name.slice(0, 24),
        tag: draftTeam.tag.slice(0, 4).toUpperCase(),
        color: draftTeam.color,
        logo: draftTeam.logo,
        region: (draftTeam.region || "").slice(0, 24),
        coach: draftTeam.coach.slice(0, 24),
        players,
      };
      if (editingIndex === null) s.tournament.teams.push(team);
      else s.tournament.teams[editingIndex] = team;
      s.tournament.teamCount = Math.max(s.tournament.teamCount, s.tournament.teams.length);
      return s;
    });
    setModalOpen(false);
    setDraftTeam(null);
    setEditingIndex(null);
  }

  function importPresets(list) {
    update((s) => {
      const listTeams = s.tournament.teams;
      const limit = Math.max(0, s.tournament.teamCount - listTeams.length);
      let added = 0;
      for (const preset of list) {
        if (added >= limit) break;
        if (presetInTeams(preset, listTeams)) continue;
        listTeams.push(presetToTeam(preset));
        added++;
      }
      return s;
    });
  }

  return (
    <section className="card span-2">
      <div className="card-head">
        <h2>Teams ({teams.length} / {t.teamCount})</h2>
        <button type="button" className="btn primary small" onClick={openCreateModal} disabled={teams.length >= (t.teamCount || 0)}>
          + Add Team
        </button>
      </div>
      <PresetTeamPicker teams={teams} teamCount={t.teamCount} onImport={importPresets} />
      <div className="team-card-grid">
        {teams.map((team, i) => (
          <div className="team-card" key={i} style={{ borderTopColor: team.color }}>
            <div className="team-card-head">
              <div className="team-card-logo">
                {team.logo ? <img src={team.logo} alt="" /> : <span>{(team.name || "?").slice(0, 1).toUpperCase()}</span>}
              </div>
              <div>
                <strong className="team-card-name">{team.name || "Unnamed team"}</strong>
                <span className="team-card-tag">{team.tag || "—"}{team.region ? ` · ${team.region}` : ""}</span>
              </div>
            </div>
            <div className="team-card-meta">
              <span>Roster: {team.players.filter(Boolean).length}</span>
              <span>Coach: {team.coach || "—"}</span>
            </div>
            <div className="team-card-actions">
              <button type="button" className="btn small ghost" onClick={() => openEditModal(i)}>Edit</button>
              <button type="button" className="btn small ghost" onClick={() => deleteTeam(i)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      {teams.length === 0 && <p className="muted">No teams yet. Click "+ Add Team" or pick a preset team.</p>}
      {modalOpen && draftTeam && (
        <TeamEditorModal
          draftTeam={draftTeam}
          setDraftTeam={setDraftTeam}
          editing={editingIndex !== null}
          onSave={saveDraftTeam}
          onCancel={() => {
            setModalOpen(false);
            setDraftTeam(null);
          }}
        />
      )}
    </section>
  );
}