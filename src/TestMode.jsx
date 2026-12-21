import { useState } from "react";
import { DraftControl, GameControl, PostGameEditor } from "./Hub.jsx";
import { ScheduleControl } from "./ScheduleOverlay.jsx";
import { CastersPanel } from "./CastersOverlay.jsx";

const TABS = [
  { key: "draft", label: "Draft Overlay", path: "/overlay/draft?mode=test" },
  { key: "game", label: "In-Game Overlay", path: "/overlay/ingame?mode=test" },
  { key: "postgame", label: "Post-Game Overlay", path: "/overlay/postgame?mode=test" },
  { key: "bracket", label: "Bracket Overlay", path: "/overlay/bracket?mode=test" },
  { key: "schedule", label: "Schedule Overlay", path: "/overlay/schedule?mode=test" },
  { key: "casters", label: "Casters Overlay", path: "/overlay/casters?mode=test" },
];

const SHOW_KEYS = { draft: "draft", game: "game", bracket: "bracket", postgame: "postgame" };

export default function TestMode({ state, update }) {
  const [tab, setTab] = useState("draft");
  const [copied, setCopied] = useState("");

  const active = TABS.find((t) => t.key === tab) || TABS[0];
  const showKey = SHOW_KEYS[tab] || "";
  const visible = showKey ? state.show?.[showKey] !== false : false;

  function openWindow(path) {
    window.open(path, path.replace(/[^a-z0-9]+/gi, "-"), "width=1600,height=900");
  }

  async function copyUrl(path) {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setCopied(path);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  function toggleShow() {
    if (!showKey) return;
    update((s) => {
      s.show = s.show || {};
      s.show[showKey] = !visible;
      return s;
    });
  }

  function resetTest() {
    fetch("/api/state?mode=test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).then(() => window.location.reload());
  }

  return (
    <div className="dash" style={{ display: "block", overflowY: "auto" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: "1px solid #1f2233", background: "#141621", position: "sticky", top: 0, zIndex: 20, gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="dash-brand" style={{ margin: 0 }}>TEST MODE — Quick Edit Sandbox</div>
          <span style={{ fontSize: 11, color: "#fca5a5", border: "1px solid #7f1d1d", borderRadius: 6, padding: "2px 8px" }}>
            Changes will not affect official tournaments
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`btn small ${tab === t.key ? "primary" : "ghost"}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn small ghost" onClick={resetTest}>Reset Test Data</button>
          <button type="button" className="btn small primary" onClick={() => { window.location.href = "/"; }}>Exit Test Mode</button>
        </div>
      </div>

      {/* Active overlay actions */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: "1px solid #1f2233", gap: 12, flexWrap: "wrap" }}>
        <div>
          <strong>{active.label}</strong>
          <span className="muted" style={{ marginLeft: 10, fontSize: 12 }}>{active.path}</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {showKey && (
            <button type="button" className="btn small" onClick={toggleShow}>{visible ? "Hide" : "Show"}</button>
          )}
          <button type="button" className="btn small" onClick={() => openWindow(active.path)}>Open window</button>
          <button type="button" className="btn small ghost" onClick={() => copyUrl(active.path)}>Copy Test OBS URL</button>
        </div>
      </div>
      {copied && <p style={{ padding: "6px 20px", fontSize: 12, color: "#86efac" }}>Copied {copied}</p>}

      <div className="dash-content" style={{ padding: 20, maxWidth: 1400 }}>
        {tab === "draft" && (
          <>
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
          </>
        )}

        {tab === "game" && (
          <GameControl state={state} update={update} onNextGame={() => setTab("draft")} />
        )}

        {tab === "postgame" && (
          <PostGameEditor key={`test-${state.gameNumber || 1}`} state={state} update={update} />
        )}

        {tab === "schedule" && (
          <ScheduleControl state={state} update={update} />
        )}

        {tab === "casters" && (
          <CastersPanel state={state} update={update} />
        )}

        {tab === "bracket" && (
          <div style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 16 }}>
            {(() => {
              const manual = (state.tournament?.bracketManual?.playoffs) || {};
              const matches = Array.isArray(manual.matches) ? manual.matches : [{ teamA: 0, teamB: 1, finalScore: "0-0" }, { teamA: 2, teamB: 3, finalScore: "0-0" }];
              const setManual = (patch) => update((s) => {
                s.tournament.bracketManual = s.tournament.bracketManual || {};
                s.tournament.bracketManual.playoffs = { override: true, ...(s.tournament.bracketManual.playoffs || {}), matches, ...patch };
                return s;
              });
              const setMatch = (idx, patch) => {
                const next = matches.map((m, i) => i === idx ? { ...m, ...patch } : m);
                setManual({ matches: next });
              };
              return (
                <>
                  <label style={{ display: "block", fontSize: 12, marginBottom: 10 }}>Stage Title
                    <input className="input" value={manual.title || "PLAYOFFS"} onChange={(e) => setManual({ title: e.target.value })} />
                  </label>
                  <label style={{ display: "block", fontSize: 12, marginBottom: 10 }}>Accent Strip Color
                    <input type="color" value={manual.accentColor || "#331C5A"} onChange={(e) => setManual({ accentColor: e.target.value, accentMode: "solid" })} />
                  </label>
                  <div style={{ fontWeight: 600, fontSize: 12, margin: "10px 0 6px" }}>Team Slots &amp; Scores</div>
                  {matches.map((m, i) => (
                    <div key={i} style={{ display: "grid", gridTemplateColumns: "60px 1fr 1fr 100px", gap: 8, marginBottom: 8, alignItems: "center" }}>
                      <span style={{ fontSize: 12 }}>Match {i + 1}</span>
                      <input className="input" placeholder="Team A" value={m.teamA ?? ""} onChange={(e) => setMatch(i, { teamA: e.target.value === "" ? -1 : Number(e.target.value) })} />
                      <input className="input" placeholder="Team B" value={m.teamB ?? ""} onChange={(e) => setMatch(i, { teamB: e.target.value === "" ? -1 : Number(e.target.value) })} />
                      <input className="input" placeholder="Score A-B" value={m.finalScore || ""} onChange={(e) => setMatch(i, { finalScore: e.target.value })} />
                    </div>
                  ))}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
