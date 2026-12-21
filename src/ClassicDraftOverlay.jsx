import { DRAFT_SEQUENCE, championKey, openPickSlot } from "../shared/state.js";
import { championIcon } from "./championIcons.js";
import { useLiveState } from "./useLiveState.js";

const ROLE_ICONS = [
  "/roles/role-top.png",
  "/roles/role-jungle.png",
  "/roles/role-middle.png",
  "/roles/role-bottom.png",
  "/roles/role-utility.png",
];

// Pick/Ban %, Pick % and W-L for the champion in the active pick slot.
function championStat(state, name) {
  const repo = state.championStats || {};
  let totalPicks = 0;
  let totalBans = 0;
  for (const key of Object.keys(repo)) {
    totalPicks += repo[key].picks || 0;
    totalBans += repo[key].bans || 0;
  }
  const s = repo[championKey(name)] || { picks: 0, bans: 0, wins: 0, losses: 0 };
  const pb = totalPicks + totalBans > 0 ? ((s.picks + s.bans) / (totalPicks + totalBans)) * 100 : 0;
  const pr = totalPicks > 0 ? (s.picks / totalPicks) * 100 : 0;
  return { pb: `${pb.toFixed(1)}%`, pickRate: `${pr.toFixed(1)}%`, wl: `${s.wins}W - ${s.losses}L` };
}

function PickCard({ slot, index, activeIndex, stat }) {
  const filled = Boolean(slot.name || slot.icon);
  const art = filled ? championIcon(slot.name, "splash") || slot.icon : "";
  const isActive = activeIndex === index;
  const featured = isActive && filled;
  const label = slot.player || (filled ? slot.name : "");
  return (
    <div className={`classic-pick ${filled ? "filled" : "empty"} ${isActive ? "active" : ""} ${featured ? "featured" : ""}`}>
      {art && <img className="classic-pick-art" src={art} alt="" />}
      <div className="classic-pick-shade" />
      <img className="classic-role-icon" src={ROLE_ICONS[index]} alt="" />
      {featured && (
        <div className="classic-pick-stats">
          <div className="classic-stat-block">
            <strong>{stat.pb}</strong>
            <span>Pick/Ban</span>
          </div>
          <div className="classic-stat-block">
            <strong>{stat.pickRate}</strong>
            <span>Pick</span>
          </div>
          <div className="classic-stat-wl">{stat.wl}</div>
        </div>
      )}
      {featured && <span className="classic-champ-name">{slot.name}</span>}
      {label && <span className="classic-pick-name">{label}</span>}
    </div>
  );
}

export default function ClassicDraftOverlay() {
  const { state } = useLiveState();
  if (!state) return null;

  const visible = state.show.draft;
  const active = DRAFT_SEQUENCE[state.draft.step];
  const need = Math.ceil(state.score.bestOf / 2);
  const blue = state.teams.blue;
  const red = state.teams.red;
  const blueTag = (blue.name || "BLUE").trim();
  const redTag = (red.name || "RED").trim();

  const activePickIndex = (side) => {
    if (active.side !== side || active.phase !== "pick") return -1;
    const team = state.teams[side];
    return openPickSlot(team, state.draft.step);
  };
  const blueActive = activePickIndex("blue");
  const redActive = activePickIndex("red");

  return (
    <div className={`classic-draft ${visible ? "is-visible" : "is-hidden"}`}>
      <div className="classic-canvas">
        {/* Ban strip: 5 slots on each side, flush with the screen edges. */}
        <div className="classic-ban-strip">
          <div className="classic-bans blue">
            {blue.bans.map((slot, i) => (
              <div key={i} className={`classic-ban ${slot.icon ? "filled" : "empty"}`}>
                {slot.icon ? <img src={slot.icon} alt="" /> : <span className="classic-ban-slash" />}
              </div>
            ))}
          </div>
          <div className="classic-bans red">
            {red.bans.map((slot, i) => (
              <div key={i} className={`classic-ban ${slot.icon ? "filled" : "empty"}`}>
                {slot.icon ? <img src={slot.icon} alt="" /> : <span className="classic-ban-slash" />}
              </div>
            ))}
          </div>
        </div>

        {/* Main bottom bar: 5 player columns per side around the match center. */}
        <div className="classic-bar">
          <div className="classic-picks blue">
            {blue.picks.map((slot, i) => (
              <PickCard
                key={i}
                slot={slot}
                index={i}
                activeIndex={blueActive}
                stat={championStat(state, slot.name)}
              />
            ))}
          </div>

          <div className="classic-center">
            {state.meta.centerBg && <img className="classic-center-bg" src={state.meta.centerBg} alt="" />}
            <div className="classic-center-pips">
              <span className="classic-pip-group">
                {Array.from({ length: need }, (_, i) => (
                  <span key={i} className={`classic-pip blue ${i < state.score.blue ? "won" : ""}`} />
                ))}
              </span>
              <span className="classic-pip-group">
                {Array.from({ length: need }, (_, i) => (
                  <span key={i} className={`classic-pip red ${i < state.score.red ? "won" : ""}`} />
                ))}
              </span>
            </div>

            <div className="classic-center-mid">
              <div className="classic-center-logos">
                <span className={`classic-logo-slot ${active.side === "blue" ? "active" : ""}`}>
                  {blue.logo ? (
                    <img src={blue.logo} alt="" />
                  ) : (
                    <span className="classic-logo-fallback">{blueTag.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <span className="classic-vs">VS</span>
                <span className={`classic-logo-slot ${active.side === "red" ? "active" : ""}`}>
                  {red.logo ? (
                    <img src={red.logo} alt="" />
                  ) : (
                    <span className="classic-logo-fallback">{redTag.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
              </div>
              <span className={`classic-turn ${active.side}`} aria-hidden="true" />
            </div>

            <div className="classic-center-tags">
              <span className="classic-tag blue">{blueTag}</span>
              <span className="classic-tag red">{redTag}</span>
            </div>
          </div>

          <div className="classic-picks red">
            {red.picks.map((slot, i) => (
              <PickCard
                key={i}
                slot={slot}
                index={i}
                activeIndex={redActive}
                stat={championStat(state, slot.name)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
