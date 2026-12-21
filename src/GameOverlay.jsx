import { clockText, dragonOf, gameMs, objectiveStatus } from "../shared/state.js";
import { useLiveState } from "./useLiveState.js";
import { matchIndicator } from "./overlayIndicator.js";
import { useNow } from "./useNow.js";

// Baron buff lasts 2 minutes on the team that got the Baron.
const BARON_BUFF_MS = 120000;

// The dragon buff bar shows for 6 seconds after the kill, then fades out in 0.5 s.
const DRAGON_BAR_MS = 6000;
const DRAGON_OUT_MS = 500;

// Spawn timer text in the esports style: 7:27, not 07:27.
function spawnText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function GameOverlay() {
  const { state } = useLiveState();
  const now = useNow(250);

  if (!state) return null;

  const ms = gameMs(state.clock, now);
  const visible = state.show.game;
  const heraldKilled = (state.objectives.find((o) => o.id === "herald")?.kills || 0) > 0;
  const dragonsDone = (state.objectives.find((o) => o.id === "dragon")?.kills || 0) >= 3;
  const dragonObj = state.objectives.find((o) => o.id === "dragon");
  const ctx = { heraldKilled, dragonsDone, dragon: dragonObj };
  const dragon = dragonOf(state.dragonType);

  // Dragons taken by each team. Shown on the centre clock: blue on the left,
  // red on the right, using the dragon type that team slew.
  const dragonKillSides = dragonObj?.killSides || [];
  const killTypes = dragonObj?.dragonTypes || [];
  const dragonMarkers = { blue: [], red: [] };
  for (let i = 0; i < (dragonObj?.kills || 0); i++) {
    const side = dragonKillSides[i];
    if (side !== "blue" && side !== "red") continue;
    dragonMarkers[side].push(dragonOf(killTypes[i] || state.dragonType));
  }

  // Series score pips under the team name: 3 pips for Bo5, 2 for Bo3, 4 for Bo7.
  const need = Math.ceil((state.score?.bestOf || 5) / 2);
  const pips = (side) => {
    const won = Math.min(need, Math.max(0, state.score?.[side] || 0));
    return Array.from({ length: need }, (_, i) => i < won);
  };

  // The team that slays the Baron gets a 2 minute countdown in a box that
  // slides in beside the team panel: to the left for blue, to the right for red.
  // The box slides back out when the 2 minutes are over.
  const baronObj = state.objectives.find((o) => o.id === "baron");
  const baronLastMs = { blue: null, red: null };
  const baronSides = baronObj?.killSides || [];
  const baronTimes = baronObj?.killTimes || [];
  for (let i = 0; i < (baronObj?.kills || 0); i++) {
    const side = baronSides[i];
    if (side === "blue" || side === "red") {
      baronLastMs[side] = Number(baronTimes[i]) || 0;
    }
  }
  const baronLeft = { blue: 0, red: 0 };
  for (const side of ["blue", "red"]) {
    if (baronLastMs[side] === null) continue;
    const left = baronLastMs[side] + BARON_BUFF_MS - ms;
    baronLeft[side] = left > 0 ? Math.ceil(left / 1000) : 0;
  }
  const hasBaron = { blue: baronSides.includes("blue"), red: baronSides.includes("red") };

  // Dragons taken by each team. The buff bar shows for 6 seconds of real time
  // after the kill, then fades out. It does not depend on the game clock.
  const wallNow = Date.now();
  const dragonBuffs = { blue: [], red: [] };
  const dragonSides = dragonObj?.killSides || [];
  const dragonTypes = dragonObj?.dragonTypes || [];
  const dragonWalls = dragonObj?.killWallTimes || [];
  for (let i = 0; i < (dragonObj?.kills || 0); i++) {
    const side = dragonSides[i];
    const type = dragonTypes[i];
    const wall = Number(dragonWalls[i]) || 0;
    const age = wall > 0 ? wallNow - wall : Number.POSITIVE_INFINITY;
    if ((side === "blue" || side === "red") && type && age >= 0 && age < DRAGON_BAR_MS + DRAGON_OUT_MS) {
      dragonBuffs[side].push({ drake: dragonOf(type), out: age >= DRAGON_BAR_MS });
    }
  }

  const renderBuffs = (side) =>
    dragonBuffs[side].map(({ drake, out }, i) => (
      <div
        className={`game-buff ${out ? "is-out" : ""}`}
        key={`${side}-${drake.id}-${i}`}
        style={{ "--drake": drake.color }}
      >
        <img src={drake.icon} alt="" />
        <span>{drake.buff}</span>
      </div>
    ));

  const renderTeamInfo = (side) => (
    <div className="game-team-info">
      <div className="game-team-main">
        <span className="game-team-name">{state.teams[side].name}</span>
        {state.teams[side].logo && (
          <img className="game-team-logo" src={state.teams[side].logo} alt="" />
        )}
      </div>
      <div className="game-team-pips">
        {pips(side).map((on, i) => (
          <span className={`game-pip ${on ? "on" : ""}`} key={i} />
        ))}
      </div>
    </div>
  );

  return (
    <div className={`game-overlay ${visible ? "is-visible" : "is-hidden"}`}>
      <div style={{ position: "absolute", top: 12, left: 16, zIndex: 60, background: "rgba(0,0,0,0.6)", color: "#fff", padding: "4px 12px", borderRadius: 6, fontSize: 14, fontWeight: 700, letterSpacing: 1, fontFamily: "sans-serif" }}>{matchIndicator(state)}</div>
      {/* Objective spawn timers: stand alone in the top-left corner. */}
      <div className="game-objectives">
        {state.objectives.map((obj) => {
          const status = objectiveStatus(obj, ms, ctx);
          // Hidden and gone boxes stay in the row so they can shrink and slide out.
          const alive = status.kind === "alive";
          const isDragon = obj.id === "dragon";
          const name = isDragon ? `${dragon.name} Dragon` : obj.name;
          return (
            <div
              className={`game-obj ${status.kind}`}
              key={obj.id}
              style={{ "--obj-color": isDragon ? dragon.color : obj.color }}
              title={`${name} — ${alive ? "alive" : status.label}`}
            >
              <span className="game-obj-icon">
                <img src={isDragon ? dragon.icon : obj.icon} alt={name} />
              </span>
              <span className="game-obj-state">{alive ? "" : spawnText(status.nextInMs || 0)}</span>
            </div>
          );
        })}
      </div>

      {/* Team overlay: blue team panel, clock, red team panel at top center. */}
      <div className="game-team blue">
        {renderTeamInfo("blue")}
      </div>

      {/* Baron countdown box slides in beside the team panel: left for blue. */}
      {hasBaron.blue && (
        <div className={`game-baron-box blue ${baronLeft.blue > 0 ? "is-in" : "is-out"}`}>
          <img src="/objectives/baronnashor.png" alt="" />
          <span className="game-baron-time">{spawnText(baronLeft.blue * 1000)}</span>
        </div>
      )}

      {/* Centre game clock, with dragon kill markers on each side. */}
      <div className="game-clockbox-wrap">
        <span className="game-clockbox-kills blue">
          {dragonMarkers.blue.map((drake, i) => (
            <img key={i} src={drake.icon} alt={drake.name} />
          ))}
        </span>
        <div className="game-clockbox">{clockText(ms)}</div>
        <span className="game-clockbox-kills red">
          {dragonMarkers.red.map((drake, i) => (
            <img key={i} src={drake.icon} alt={drake.name} />
          ))}
        </span>
      </div>

      <div className="game-team red">
        {renderTeamInfo("red")}
      </div>

      {/* Baron countdown box slides in beside the team panel: right for red. */}
      {hasBaron.red && (
        <div className={`game-baron-box red ${baronLeft.red > 0 ? "is-in" : "is-out"}`}>
          <img src="/objectives/baronnashor.png" alt="" />
          <span className="game-baron-time">{spawnText(baronLeft.red * 1000)}</span>
        </div>
      )}

      {(dragonBuffs.blue.length > 0 || dragonBuffs.red.length > 0) && (
        <div className="game-buffs">
          <div className="game-buffs-side blue">{renderBuffs("blue")}</div>
          <div className="game-buffs-side red">{renderBuffs("red")}</div>
        </div>
      )}
    </div>
  );
}
