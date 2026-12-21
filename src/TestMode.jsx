import { useState } from "react";

const TABS = [
  { key: "draft", label: "Draft Overlay", path: "/overlay/draft?mode=test" },
  { key: "game", label: "In-Game Overlay", path: "/overlay/game?mode=test" },
  { key: "postgame", label: "Post-Game Overlay", path: "/overlay/postgame?mode=test" },
  { key: "bracket", label: "Bracket Overlay", path: "/overlay/bracket?mode=test" },
];

const DRAGONS = ["infernal", "ocean", "mountain", "wind", "hextech", "chemtech", "cloud"];

export default function TestMode({ state, update }) {
  const [tab, setTab] = useState("draft");
  const [copied, setCopied] = useState("");

  const active = TABS.find((t) => t.key === tab) || TABS[0];
  const showKey = tab === "game" ? "game" : tab === "draft" ? "draft" : tab === "bracket" ? "bracket" : "postgame";
  const visible = state.show?.[showKey] !== false;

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

  const meta = state.meta || {};
  const teams = state.teams || {};
  const blue = teams.blue || {};
  const red = teams.red || {};
  const pg = state.postgame || {};
  const pgBlue = pg.blue || {};
  const pgRed = pg.red || {};

  return (
    <div className="dash" style={{ display: "block", overflowY: "auto" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: "1px solid #1f2233", background: "#141621", position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="dash-brand" style={{ margin: 0 }}>TEST MODE — Quick Edit Sandbox</div>
          <span style={{ fontSize: 11, color: "#fca5a5", border: "1px solid #7f1d1d", borderRadius: 6, padding: "2px 8px" }}>
            Changes will not affect official tournaments
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`btn small ${tab === t.key ? "primary" : "ghost"}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn small ghost" onClick={resetTest}>Reset Test Data</button>
      </div>

      {/* Active overlay actions */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: "1px solid #1f2233" }}>
        <div>
          <strong>{active.label}</strong>
          <span className="muted" style={{ marginLeft: 10, fontSize: 12 }}>{active.path}</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn small" onClick={toggleShow}>{visible ? "Hide" : "Show"}</button>
          <button type="button" className="btn small" onClick={() => openWindow(active.path)}>Open window</button>
          <button type="button" className="btn small ghost" onClick={() => copyUrl(active.path)}>Copy Test OBS URL</button>
        </div>
      </div>
      {copied && <p style={{ padding: "6px 20px", fontSize: 12, color: "#86efac" }}>Copied {copied}</p>}

      <div style={{ padding: 20, maxWidth: 1200 }}>
        {tab === "draft" && (
          <div className="panel" style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
              <button type="button" className={`btn small ${meta.draftVersion !== "classic" ? "primary" : "ghost"}`} onClick={() => update((s) => { s.meta.draftVersion = "v26"; return s; })}>v26</button>
              <button type="button" className={`btn small ${meta.draftVersion === "classic" ? "primary" : "ghost"}`} onClick={() => update((s) => { s.meta.draftVersion = "classic"; return s; })}>Classic</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {[["blue", "Blue Side"], ["red", "Red Side"]].map(([side, label]) => {
                const team = side === "blue" ? blue : red;
                return (
                  <div key={side}>
                    <h3 style={{ marginTop: 0 }}>{label}</h3>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Team Name / Tag
                      <input className="input" value={team.name || ""} onChange={(e) => update((s) => { s.teams[side].name = e.target.value; return s; })} />
                    </label>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Logo URL
                      <input className="input" value={team.logo || ""} onChange={(e) => update((s) => { s.teams[side].logo = e.target.value; return s; })} />
                    </label>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Picks (comma separated)
                      <input className="input" value={(team.picks || []).map((p) => p.champion || "").join(", ")} onChange={(e) => {
                        const vals = e.target.value.split(",").map((v) => v.trim());
                        update((s) => { s.teams[side].picks = (s.teams[side].picks || []).map((p, i) => ({ ...p, champion: vals[i] || "" })); return s; });
                      }} />
                    </label>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Bans (comma separated)
                      <input className="input" value={(team.bans || []).map((p) => p.champion || "").join(", ")} onChange={(e) => {
                        const vals = e.target.value.split(",").map((v) => v.trim());
                        update((s) => { s.teams[side].bans = (s.teams[side].bans || []).map((p, i) => ({ ...p, champion: vals[i] || "" })); return s; });
                      }} />
                    </label>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
              <label style={{ fontSize: 12 }}>Timer (seconds)
                <input type="number" className="input" value={Math.round((state.timer?.remainingMs || 0) / 1000)} onChange={(e) => update((s) => { const ms = Math.max(0, Number(e.target.value) * 1000); s.timer.remainingMs = ms; s.timer.durationMs = ms; s.timer.endsAt = null; s.timer.running = false; return s; })} />
              </label>
              <label style={{ fontSize: 12 }}>Blue Score
                <input type="number" className="input" value={state.score?.blue || 0} onChange={(e) => update((s) => { s.score.blue = Number(e.target.value); return s; })} />
              </label>
              <label style={{ fontSize: 12 }}>Red Score
                <input type="number" className="input" value={state.score?.red || 0} onChange={(e) => update((s) => { s.score.red = Number(e.target.value); return s; })} />
              </label>
            </div>
          </div>
        )}

        {tab === "game" && (
          <div style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", gap: 16, marginBottom: 14 }}>
              <label style={{ fontSize: 12 }}>Game Clock (seconds)
                <input type="number" className="input" value={Math.round((state.clock?.baseMs || 0) / 1000)} onChange={(e) => update((s) => { s.clock.baseMs = Math.max(0, Number(e.target.value) * 1000); s.clock.startedAt = null; return s; })} />
              </label>
              <label style={{ fontSize: 12 }}>Dragon Selector
                <select className="input" value={state.dragonType || "infernal"} onChange={(e) => update((s) => { s.dragonType = e.target.value; return s; })}>
                  {DRAGONS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
            </div>
            <h3>Objective Kills</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
              {(state.objectives || []).map((o, i) => (
                <label key={o.id} style={{ fontSize: 12 }}>{o.name}
                  <input type="number" className="input" value={o.kills || 0} onChange={(e) => update((s) => { s.objectives[i].kills = Math.max(0, Number(e.target.value)); return s; })} />
                </label>
              ))}
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 14 }}>
              <label style={{ fontSize: 12 }}>Blue Score
                <input type="number" className="input" value={state.score?.blue || 0} onChange={(e) => update((s) => { s.score.blue = Number(e.target.value); return s; })} />
              </label>
              <label style={{ fontSize: 12 }}>Red Score
                <input type="number" className="input" value={state.score?.red || 0} onChange={(e) => update((s) => { s.score.red = Number(e.target.value); return s; })} />
              </label>
            </div>
          </div>
        )}

        {tab === "postgame" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {[["blue", "Blue Team", pgBlue], ["red", "Red Team", pgRed]].map(([side, label, data]) => (
              <div key={side} style={{ background: "#141621", border: "1px solid #1f2233", borderRadius: 12, padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>{label}</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {[["tag", "Tag"], ["result", "WIN/LOSS"], ["score", "Score"], ["gameTime", "Game Time"], ["logo", "Logo URL"]].map(([key, lab]) => (
                    <label key={key} style={{ fontSize: 12 }}>{lab}
                      <input className="input" value={data[key] ?? ""} onChange={(e) => update((s) => { s.postgame = s.postgame || {}; s.postgame[side] = { ...(s.postgame[side] || {}), [key]: key === "score" ? Number(e.target.value) : e.target.value }; return s; })} />
                    </label>
                  ))}
                </div>
                <div style={{ fontWeight: 600, fontSize: 12, margin: "10px 0 4px" }}>Players (IGN / Champion URL / Damage)</div>
                {Array.from({ length: 5 }).map((_, i) => {
                  const p = (data.players || [])[i] || {};
                  const setP = (patch) => update((s) => {
                    s.postgame = s.postgame || {};
                    s.postgame[side] = s.postgame[side] || {};
                    if (!Array.isArray(s.postgame[side].players)) s.postgame[side].players = Array.from({ length: 5 }, () => ({ ign: "", champion: "", damage: 0 }));
                    s.postgame[side].players[i] = { ...s.postgame[side].players[i], ...patch };
                    return s;
                  });
                  return (
                    <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 80px", gap: 6, marginBottom: 6 }}>
                      <input className="input" placeholder="IGN" value={p.ign || ""} onChange={(e) => setP({ ign: e.target.value })} />
                      <input className="input" placeholder="Champion URL" value={p.champion || ""} onChange={(e) => setP({ champion: e.target.value })} />
                      <input type="number" className="input" placeholder="Damage" value={p.damage || 0} onChange={(e) => setP({ damage: Number(e.target.value) })} />
                    </div>
                  );
                })}
                <div style={{ fontWeight: 600, fontSize: 12, margin: "10px 0 4px" }}>Bans (5 URLs)</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                  {Array.from({ length: 5 }).map((_, i) => {
                    const val = (data.bans || [])[i] || "";
                    return <input key={i} className="input" placeholder="Ban URL" value={val} onChange={(e) => update((s) => {
                      s.postgame = s.postgame || {};
                      s.postgame[side] = s.postgame[side] || {};
                      if (!Array.isArray(s.postgame[side].bans)) s.postgame[side].bans = Array.from({ length: 5 }, () => "");
                      s.postgame[side].bans[i] = e.target.value;
                      return s;
                    })} />;
                  })}
                </div>
                <div style={{ fontWeight: 600, fontSize: 12, margin: "10px 0 4px" }}>Team Stats</div>
                {[["kda", "KDA"], ["gold", "GOLD"], ["towers", "TOWERS"], ["riftHeralds", "RIFT HERALDS"], ["dragons", "DRAGONS"], ["barons", "BARONS"], ["elderDragons", "ELDER DRAGONS"]].map(([sk, lab]) => (
                  <div key={sk} style={{ display: "flex", gap: 6, marginBottom: 4, alignItems: "center" }}>
                    <span style={{ fontSize: 11, width: 110 }}>{lab}</span>
                    <input className="input" value={(data.stats || {})[sk] || ""} onChange={(e) => update((s) => { s.postgame = s.postgame || {}; s.postgame[side] = s.postgame[side] || {}; s.postgame[side].stats = s.postgame[side].stats || {}; s.postgame[side].stats[sk] = e.target.value; return s; })} />
                  </div>
                ))}
              </div>
            ))}
            <div style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label style={{ fontSize: 12 }}>Center Logo URL
                <input className="input" value={pg.centerLogo || ""} onChange={(e) => update((s) => { s.postgame = s.postgame || {}; s.postgame.centerLogo = e.target.value; return s; })} />
              </label>
              <label style={{ fontSize: 12 }}>Footer Logo URL
                <input className="input" value={pg.footerLogo || ""} onChange={(e) => update((s) => { s.postgame = s.postgame || {}; s.postgame.footerLogo = e.target.value; return s; })} />
              </label>
            </div>
          </div>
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
                  <div style={{ fontWeight: 600, fontSize: 12, margin: "10px 0 6px" }}>Team Slots & Scores</div>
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
