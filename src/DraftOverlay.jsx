import { Fragment, useEffect, useRef, useState } from "react";
import { DRAFT_SEQUENCE, banSlotOfStep, championKey, draftStepMs, openPickSlot, timerRemaining } from "../shared/state.js";
import { useLiveState } from "./useLiveState.js";
import { matchIndicator } from "./overlayIndicator.js";
import ClassicDraftOverlay from "./ClassicDraftOverlay.jsx";
import { useNow } from "./useNow.js";

function rgba(hex, alpha) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex : "#0ac8b9";
  const n = parseInt(clean.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export default function DraftOverlay() {
  const { state } = useLiveState();
  const [flash, setFlash] = useState(null);
  const prevLocks = useRef(null);

  // When a pick gets locked, show its stats for 2 seconds, then shrink back.
  useEffect(() => {
    if (!state) return;
    const locks = {};
    for (const side of ["blue", "red"]) {
      state.teams[side].picks.forEach((slot, i) => {
        locks[`${side}-p-${i}`] = slot.locked && slot.name ? slot.name : "";
      });
    }
    const prev = prevLocks.current;
    prevLocks.current = locks;
    if (prev === null) return;
    const turned = Object.keys(locks).filter((key) => locks[key] && locks[key] !== prev[key]);
    if (turned.length > 0) setFlash({ key: turned[turned.length - 1], until: Date.now() + 2000, closing: false });
  }, [state]);

  // After 2 seconds the card plays the shrink animation, then goes back to normal.
  useEffect(() => {
    if (!flash) return;
    if (!flash.closing) {
      const timer = setTimeout(
        () => setFlash((f) => (f ? { ...f, closing: true } : f)),
        Math.max(0, flash.until - Date.now()),
      );
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setFlash(null), 420);
    return () => clearTimeout(timer);
  }, [flash]);

  if (!state) return null;
  const urlVersion = new URLSearchParams(window.location.search).get("version");
  const version = urlVersion === "classic" || urlVersion === "v26" ? urlVersion : (state.meta?.draftVersion || "v26");
  if (version === "classic") return <ClassicDraftOverlay />;
  const visible = state.show.draft;

  // Champion stats: computed from all locked picks and bans in the Hub.
  const statRepo = state.championStats || {};
  let totalPicks = 0;
  let totalBans = 0;
  for (const key of Object.keys(statRepo)) {
    totalPicks += statRepo[key].picks || 0;
    totalBans += statRepo[key].bans || 0;
  }
  const champStats = (name) => {
    const s = statRepo[championKey(name)] || { picks: 0, bans: 0, wins: 0, losses: 0 };
    const pb = totalPicks + totalBans > 0 ? ((s.picks + s.bans) / (totalPicks + totalBans)) * 100 : 0;
    const pr = totalPicks > 0 ? (s.picks / totalPicks) * 100 : 0;
    return { pb: `${pb.toFixed(1)}%`, pickRate: `${pr.toFixed(1)}%`, wl: `${s.wins}W-${s.losses}L` };
  };
  const sponsors = state.meta.sponsors.filter(Boolean);

  const active = DRAFT_SEQUENCE[state.draft.step];
  const turnTeam = state.teams[active.side];
  const barColor = active.phase === "ban" ? rgba(turnTeam.banColor, 0.5) : turnTeam.banColor;
  // Last step: 60 s to change picks. The bar mixes both team colours.
  const switchPhase = state.draft.step === DRAFT_SEQUENCE.length - 1;
  const barBackground = switchPhase
    ? `linear-gradient(90deg, ${state.teams.blue.banColor} 50%, ${state.teams.red.banColor} 50%)`
    : barColor;

  return (
    <div className={`draft-overlay ${visible ? "is-visible" : "is-hidden"}`}>
      <div className="draft-scrim" />
      <div style={{ position: "absolute", top: 12, left: 16, zIndex: 60, background: "rgba(0,0,0,0.6)", color: "#fff", padding: "4px 12px", borderRadius: 6, fontSize: 14, fontWeight: 700, letterSpacing: 1, fontFamily: "sans-serif" }}>{matchIndicator(state)}</div>

      {sponsors.length > 0 && (
        <div className="draft-topbar">
          {sponsors.map((src, i) => (
            <Fragment key={`${src}-${i}`}>
              {i > 0 && <span className="draft-topbar-sep" />}
              <img className="draft-topbar-logo" src={src} alt="" />
            </Fragment>
          ))}
        </div>
      )}

              <div className={`draft-strip ${active.phase === "ban" ? "is-banning" : ""}`}>
        <div className="draft-toprow">
          <TeamTop side="blue" team={state.teams.blue} active={active} step={state.draft.step} />
          <div className="draft-top-gap" />
          <TeamTop side="red" team={state.teams.red} active={active} step={state.draft.step} />
        </div>

        <TimerBar step={state.draft.step} timer={state.timer} background={barBackground} />

        <div className="draft-botrow">
          <TeamPicks
            side="blue"
            team={state.teams.blue}
            active={active}
            step={state.draft.step}
            flash={flash}
            champStats={champStats}
          />
          <Center state={state} active={active} />
          <TeamPicks
            side="red"
            team={state.teams.red}
            active={active}
            step={state.draft.step}
            flash={flash}
            champStats={champStats}
          />
        </div>
      </div>
    </div>
  );
}

// Timer bar. While the timer runs, the fill drains with a CSS animation over the
// step time, so it stays smooth and in sync with the pick timer.
function TimerBar({ step, timer, background }) {
  const now = useNow(100);
  const running = Boolean(timer.running && timer.endsAt);
  const duration = draftStepMs(step, timer);
  const remaining = timerRemaining(timer, now);
  const pct = Math.max(0, Math.min(100, (remaining / duration) * 100));
  return (
    <div className="draft-timerbar">
      {running ? (
        <TimerFill
          key={`${step}-${timer.endsAt}`}
          duration={duration}
          remaining={remaining}
          background={background}
        />
      ) : (
        <div className="draft-timerbar-fill" style={{ width: `${pct}%`, background }} />
      )}
    </div>
  );
}

// Mounted again (new key) when the step or the run start changes.
// The start position is fixed on mount, so later ticks do not restart the animation.
function TimerFill({ duration, remaining, background }) {
  const [startDelay] = useState(() => Math.max(0, Math.min(duration, duration - remaining)));
  return (
    <div
      className="draft-timerbar-fill is-running"
      style={{ background, animationDuration: `${duration}ms`, animationDelay: `-${startDelay}ms` }}
    />
  );
}

function tint(team) {
  return {
    "--ban-a": rgba(team.banColor, 0.55),
    "--ban-b": rgba(team.banColor, 0.12),
    "--ban-fill": rgba(team.banColor, 0.3),
    "--ban-bg": rgba(team.banColor, 1),
    "--ban-line": rgba(team.banColor, 0.6),
  };
}

// The slot that the active side has to fill at this step.
function nextOpen(team, kind, active, side, step) {
  if (active.side !== side || active.phase !== kind) return -1;
  if (kind === "pick") return openPickSlot(team, step);
  const index = banSlotOfStep(step);
  if (index < 0 || team.bans[index].locked) return -1;
  return index;
}

function TeamTop({ side, team, active, step }) {
  const nextBan = nextOpen(team, "ban", active, side, step);
  return (
    <div className={`draft-side-top ${side}`} style={tint(team)}>
      {team.coach && (
        <div className="draft-coach">
          <span>Coach:</span>
          <strong>{team.coach}</strong>
        </div>
      )}

      <div className="draft-bans">
        {team.bans.map((slot, i) => (
          <div
            className={`draft-ban ${slot.icon ? "filled" : ""} ${i === nextBan ? "awaiting" : ""}`}
            key={`b-${i}`}
            style={{ "--i": i }}
            title={slot.name || ""}
          >
            {slot.icon && <img className="draft-ban-icon" src={slot.icon} alt="" />}
            {slot.icon && !(active.side === side && active.phase === "ban") && <span className="draft-ban-slant" />}
            {!slot.icon && slot.name && <span className="draft-ban-name">{slot.name}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function TeamPicks({ side, team, active, step, flash, champStats }) {
  const nextPick = nextOpen(team, "pick", active, side, step);
  return (
    <div className={`draft-picks ${side}`} style={tint(team)}>
      {team.picks.map((slot, i) => {
        // Stats show only when the pick is locked, for 2 seconds, then the card shrinks back.
        const isFlash = flash?.key === `${side}-p-${i}` && slot.locked && Boolean(slot.name);
        const showStats = isFlash;
        const closing = isFlash && Boolean(flash.closing);
        const stats = showStats ? champStats(slot.name) : null;
        return (
          <div
            className={`draft-pick ${slot.name ? "filled" : ""} ${i === nextPick ? "awaiting" : "locked"} ${closing ? "stats-closing" : showStats ? "stats-open" : ""}`}
            key={`p-${i}`}
            style={{ "--i": i }}
            title={slot.name || ""}
          >
            {slot.icon ? <img className="draft-pick-art" src={slot.icon} alt="" /> : <div className="draft-pick-empty" />}
            <div className="draft-pick-lock" />
            <img className="draft-pick-role" src={["/roles/role-top.png", "/roles/role-jungle.png", "/roles/role-middle.png", "/roles/role-bottom.png", "/roles/role-utility.png"][i]} alt="" />
            <span className="draft-pick-name">{slot.player || slot.name}</span>
            {showStats && (
              <div className="draft-pick-stats">
                <div className="draft-stat-row">
                  <span>Pick / Ban</span>
                  <strong>{stats.pb}</strong>
                </div>
                <div className="draft-stat-row">
                  <span>Pick Rate</span>
                  <strong>{stats.pickRate}</strong>
                </div>
                <div className="draft-stat-wl">{stats.wl}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Center({ state, active }) {
  // Bo3 = 2 bars, Bo5 = 3 bars, Bo7 = 4 bars on each side.
  const need = Math.ceil(state.score.bestOf / 2);
  const bars = (side) =>
    Array.from({ length: need }, (_, i) => (
      <span
        key={`${side}-${i}`}
        className={`draft-center-bar ${side} ${i < state.score[side] ? "won" : ""}`}
      />
    ));

  return (
    <div className="draft-center">
      {state.meta.centerBg && <img className="draft-center-bg" src={state.meta.centerBg} alt="" />}
      <div className="draft-center-bars">
        <span className="draft-bar-group">{bars("blue")}</span>
        <span className="draft-bar-group">{bars("red")}</span>
      </div>

      <div className="draft-center-logos">
        <span className="draft-logo-slot blue">
          {state.teams.blue.logo && <img src={state.teams.blue.logo} alt="" />}
        </span>

        <span className="draft-logo-slot mid">
          {state.meta.centerImage && <img src={state.meta.centerImage} alt="" />}
        </span>

        <span className="draft-logo-slot red">
          {state.teams.red.logo && <img src={state.teams.red.logo} alt="" />}
        </span>
      </div>

      <div className="draft-center-names">
        <span className="blue">{state.teams.blue.name}</span>
        <span className="red">{state.teams.red.name}</span>
        <span className="draft-center-turn">
          <i className={`draft-turn-arrow ${active.side}`} />
        </span>
      </div>

      <div className="draft-center-patch">PATCH {state.meta.patch}</div>
    </div>
  );
}
