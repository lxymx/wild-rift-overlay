import { useState } from "react";
import { BracketFrame } from "./BracketOverlay.jsx";
import { useLiveState } from "./useLiveState.js";
import {
  scheduleAccent,
  scheduleFormatLabel,
  scheduleSubHeader,
  scheduleTeamLabel,
  scheduleTeamRegion,
  scheduleTitle,
  selectedScheduleMatches,
  unconcludedSchedule,
} from "../shared/overlays.js";

const SCHEDULE_PATH = "/overlay/schedule";

function ScheduleCanvas({ matches, t }) {
  if (matches.length === 0) {
    return <div className="sched-empty">NO MATCHES SELECTED</div>;
  }
  const dense = matches.length > 3;
  const teams = Array.isArray(t?.teams) ? t.teams : [];
  const schedule = Array.isArray(t?.schedule) ? t.schedule : [];
  return (
    <div className={`sched-canvas ${matches.length === 1 ? "single" : ""} ${dense ? "dense" : ""}`}>
      {matches.map((match) => {
        const idx = schedule.findIndex((m) => m.id === match.id);
        const number = idx >= 0 ? idx + 1 : 1;
        const a = teams[match.teamA];
        const b = teams[match.teamB];
        const tagA = scheduleTeamLabel(a, match.teamA);
        const tagB = scheduleTeamLabel(b, match.teamB);
        return (
          <div className="sched-col" key={match.id || `m-${number}`}>
            <div className="sched-col-head">
              <span className="sched-match-no">MATCH {number}</span>
              <span className="sched-format">{scheduleFormatLabel(match.bestOf)}</span>
            </div>
            <div className="sched-teams">
              <div className="sched-team">
                <div className="sched-logo-box">
                  {a?.logo || t?.logo ? (
                    <img className="sched-logo" src={a?.logo || t.logo} alt="" />
                  ) : (
                    <span className="sched-logo-empty">{tagA.slice(0, 1)}</span>
                  )}
                </div>
                <div className="sched-region">{scheduleTeamRegion(a, match.teamA)}</div>
              </div>
              <div className="sched-vs">VS</div>
              <div className="sched-team">
                <div className="sched-logo-box">
                  {b?.logo || t?.logo ? (
                    <img className="sched-logo" src={b?.logo || t.logo} alt="" />
                  ) : (
                    <span className="sched-logo-empty">{tagB.slice(0, 1)}</span>
                  )}
                </div>
                <div className="sched-region">{scheduleTeamRegion(b, match.teamB)}</div>
              </div>
            </div>
            <div className="sched-tags">
              <span className="sched-tag">{tagA}</span>
              <span className="sched-tag-vs">VS</span>
              <span className="sched-tag">{tagB}</span>
            </div>
            {(match.date || match.time) && (
              <div className="sched-when">
                {[match.date || "", match.time || ""].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ScheduleOverlay() {
  const { state } = useLiveState();
  if (!state) return null;
  const t = state.tournament || {};
  const logo = t.logo || "";
  const accent = scheduleAccent(t);
  const matches = selectedScheduleMatches(t);
  return (
    <div className="bracket-overlay playin schedule-overlay">
      <BracketFrame
        title={scheduleTitle(t)}
        tagline={scheduleSubHeader(t)}
        logo={logo}
        accentColor={accent.color}
        accentMode={accent.mode}
        accentColor2={accent.color2}
        panelClassName="schedule-canvas"
      >
        <ScheduleCanvas matches={matches} t={t} />
      </BracketFrame>
    </div>
  );
}

// ---------- Control Room: Schedule tab panel ----------

function teamLabelShort(t, index) {
  const team = (t?.teams || [])[index];
  if (!team || (!team.tag && !team.name)) return "TBD";
  return team.tag || team.name;
}

export function ScheduleControl({ state, update }) {
  const [copied, setCopied] = useState("");
  const t = state.tournament || {};
  const so = t.scheduleOverlay || {};
  const schedule = Array.isArray(t.schedule) ? t.schedule : [];
  const openMatches = unconcludedSchedule(t);
  const selectedOpen = new Set(selectedScheduleMatches(t).map((m) => m.id));
  const completedIds = new Set(schedule.filter((m) => m && m.status === "COMPLETED").map((m) => m.id));
  const testMode = new URLSearchParams(window.location.search).get("mode") === "test";
  const path = testMode ? `${SCHEDULE_PATH}?mode=test` : SCHEDULE_PATH;

  function setOverlay(patch) {
    update((s) => {
      const tr = s.tournament;
      if (!tr.scheduleOverlay || typeof tr.scheduleOverlay !== "object") {
        tr.scheduleOverlay = { selected: [], title: "", tagline: "", accentColor: "", accentMode: "solid", accentColor2: "" };
      }
      Object.assign(tr.scheduleOverlay, patch);
      return s;
    });
  }

  function setSelected(ids) {
    // Drop completed matches right away, so they can never stay on stream.
    const clean = Array.from(new Set(ids)).filter((id) => !completedIds.has(id));
    setOverlay({ selected: clean });
  }

  function toggleMatch(id) {
    const next = new Set(selectedOpen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(openMatches.filter((m) => next.has(m.id)).map((m) => m.id));
  }

  function selectAll() {
    setSelected(openMatches.map((m) => m.id));
  }

  function clearAll() {
    setSelected([]);
  }

  function openWindow() {
    window.open(path, "overlay-schedule", "width=1600,height=900");
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setCopied("schedule");
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  const accent = scheduleAccent(t);
  const title = scheduleTitle(t);
  const autoTitle = selectedOpen.size >= 2 ? "TODAY'S MATCHES" : "TODAY'S SCHEDULE";

  return (
    <div className="schedule-control">
      <div className="card-head" style={{ marginBottom: 10 }}>
        <div>
          <h2 className="other-section-title">Today&apos;s Schedule / Today&apos;s Matches Control</h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
            Pick the unconcluded matches that appear on stream. Title on overlay: <strong style={{ color: "#fff" }}>{title}</strong>
          </p>
        </div>
        <div className="card-head-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn small" onClick={openWindow}>Open window</button>
          <button type="button" className="btn small ghost" onClick={copyUrl}>Copy OBS URL</button>
        </div>
      </div>
      {copied && <p className="copied">Copied the schedule overlay link.</p>}

      <div className="schedule-control-grid">
        <div className="schedule-panel">
          <div className="schedule-panel-head">
            <strong>Matches ({selectedOpen.size} checked)</strong>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="btn small ghost" onClick={selectAll} disabled={openMatches.length === 0}>Select All</button>
              <button type="button" className="btn small ghost" onClick={clearAll} disabled={selectedOpen.size === 0}>Clear</button>
            </div>
          </div>
          {openMatches.length === 0 && (
            <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
              No unconcluded matches. Add matches in Tournament Setup.
            </p>
          )}
          <div className="schedule-check-list">
            {openMatches.map((m) => {
              const idx = schedule.findIndex((x) => x.id === m.id);
              const on = selectedOpen.has(m.id);
              return (
                <label key={m.id} className={`schedule-check-row ${on ? "is-checked" : ""}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleMatch(m.id)} />
                  <span className="schedule-check-mark" aria-hidden="true">{on ? "✓" : ""}</span>
                  <span className="slot-num">M{idx >= 0 ? idx + 1 : 1}</span>
                  <span className="schedule-check-teams">
                    {teamLabelShort(t, m.teamA)} <em>vs</em> {teamLabelShort(t, m.teamB)}
                  </span>
                  <span className="muted">{scheduleFormatLabel(m.bestOf)}</span>
                  <span className="muted">{m.status === "LIVE" ? "LIVE" : m.status || "UPCOMING"}</span>
                  <span className="muted schedule-check-when">{[m.date || "", m.time || ""].filter(Boolean).join(" ")}</span>
                </label>
              );
            })}
          </div>
          <p className="muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
            Completed matches are removed from this list and from the overlay automatically.
          </p>
        </div>

        <div className="schedule-panel">
          <strong>Overlay Appearance</strong>
          <div className="schedule-fields">
            <label style={{ fontSize: 12 }}>Title Override (optional)
              <input
                className="input"
                placeholder={`Auto: ${autoTitle}`}
                value={so.title || ""}
                onChange={(e) => setOverlay({ title: e.target.value })}
                maxLength={60}
              />
            </label>
            <label style={{ fontSize: 12 }}>Sub-Header Tagline
              <input
                className="input"
                placeholder="LIVE SCHEDULE"
                value={so.tagline || ""}
                onChange={(e) => setOverlay({ tagline: e.target.value })}
                maxLength={60}
              />
            </label>
            <label style={{ fontSize: 12 }}>Accent Bar Style
              <select
                className="input"
                value={so.accentColor ? (so.accentMode === "gradient" ? "gradient" : "solid") : accent.mode}
                onChange={(e) => setOverlay({
                  accentMode: e.target.value,
                  accentColor: so.accentColor || accent.color,
                  accentColor2: so.accentColor2 || accent.color2,
                })}
              >
                <option value="solid">Solid Color</option>
                <option value="gradient">Gradient</option>
              </select>
            </label>
            <label style={{ fontSize: 12 }}>Accent Bar Color
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                <input
                  type="color"
                  value={so.accentColor || accent.color}
                  onChange={(e) => setOverlay({ accentColor: e.target.value })}
                  style={{ width: 44, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 8, background: "transparent", cursor: "pointer" }}
                />
                <span className="muted" style={{ fontFamily: "monospace" }}>{String(so.accentColor || accent.color).toUpperCase()}</span>
              </div>
            </label>
            {(so.accentColor ? so.accentMode === "gradient" : accent.mode === "gradient") && (
              <label style={{ fontSize: 12 }}>Gradient Color 2
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                  <input
                    type="color"
                    value={so.accentColor2 || accent.color2}
                    onChange={(e) => setOverlay({ accentColor2: e.target.value })}
                    style={{ width: 44, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 8, background: "transparent", cursor: "pointer" }}
                  />
                  <span className="muted" style={{ fontFamily: "monospace" }}>{String(so.accentColor2 || accent.color2).toUpperCase()}</span>
                </div>
              </label>
            )}
          </div>
          <p className="muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
            The accent strip follows the tournament bracket color until you change it here.
          </p>
        </div>
      </div>
    </div>
  );
}
