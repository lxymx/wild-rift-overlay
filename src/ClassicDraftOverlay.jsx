import { Fragment } from "react";
import { DRAFT_SEQUENCE, banSlotOfStep, openPickSlot, timerRemaining, draftStepMs } from "../shared/state.js";
import { useLiveState } from "./useLiveState.js";
import { useNow } from "./useNow.js";

export default function ClassicDraftOverlay() {
  const { state } = useLiveState();
  if (!state) return null;
  const visible = state.show.draft;
  const active = DRAFT_SEQUENCE[state.draft.step];
  const need = Math.ceil(state.score.bestOf / 2);

  const roleIcons = ["/roles/role-top.png", "/roles/role-jungle.png", "/roles/role-middle.png", "/roles/role-bottom.png", "/roles/role-utility.png"];

  return (
    <div className={`classic-draft ${visible ? "is-visible" : "is-hidden"}`}>
      <div className="classic-canvas">
        {/* Ban strip */}
        <div className="classic-ban-strip">
          <div className="classic-bans blue">
            {state.teams.blue.bans.map((slot, i) => (
              <div key={i} className={`classic-ban ${slot.icon ? "filled" : "empty"}`}>
                {slot.icon ? (
                  <img src={slot.icon} alt="" />
                ) : (
                  <span className="classic-ban-slash">\</span>
                )}
              </div>
            ))}
          </div>
          <div className="classic-bans red">
            {state.teams.red.bans.map((slot, i) => (
              <div key={i} className={`classic-ban ${slot.icon ? "filled" : "empty"}`}>
                {slot.icon ? (
                  <img src={slot.icon} alt="" />
                ) : (
                  <span className="classic-ban-slash">\</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Main bottom pick bar */}
        <div className="classic-bar">
          {/* Blue picks */}
          <div className="classic-picks blue">
            {state.teams.blue.picks.map((slot, i) => {
              const isActive = active.side === "blue" && active.phase === "pick" && openPickSlot(state.teams.blue, state.draft.step) === i;
              return (
                <div key={i} className={`classic-pick ${slot.icon ? "filled" : "empty"} ${isActive ? "active" : ""}`}>
                  {slot.icon ? (
                    <img className="classic-pick-art" src={slot.icon} alt="" />
                  ) : (
                    <div className="classic-pick-empty">
                      <img className="classic-role-icon" src={roleIcons[i]} alt="" />
                    </div>
                  )}
                  <span className="classic-pick-name">{slot.player || slot.name}</span>
                  {isActive && slot.name && (
                    <div className="classic-pick-stats">
                      <strong className="classic-pct">59.6%</strong>
                      <span className="classic-stat-label">Pick/Ban</span>
                      <span className="classic-champ-name">{slot.name}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Center */}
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
            <div className="classic-center-logos">
              <span className="classic-logo-slot">
                {state.teams.blue.logo && <img src={state.teams.blue.logo} alt="" />}
              </span>
              <span className="classic-vs">VS</span>
              <span className="classic-logo-slot">
                {state.teams.red.logo && <img src={state.teams.red.logo} alt="" />}
              </span>
            </div>
            <span className={`classic-arrow ${active.side}`}>{active.side === "blue" ? "◀" : "▶"}</span>
            <div className="classic-center-tags">
              <span className="classic-tag blue">{state.teams.blue.name}</span>
              <span className="classic-tag red">{state.teams.red.name}</span>
            </div>
          </div>

          {/* Red picks */}
          <div className="classic-picks red">
            {state.teams.red.picks.map((slot, i) => {
              const isActive = active.side === "red" && active.phase === "pick" && openPickSlot(state.teams.red, state.draft.step) === i;
              return (
                <div key={i} className={`classic-pick ${slot.icon ? "filled" : "empty"} ${isActive ? "active" : ""}`}>
                  {slot.icon ? (
                    <img className="classic-pick-art" src={slot.icon} alt="" />
                  ) : (
                    <div className="classic-pick-empty">
                      <img className="classic-role-icon" src={roleIcons[i]} alt="" />
                    </div>
                  )}
                  <span className="classic-pick-name">{slot.player || slot.name}</span>
                  {isActive && slot.name && (
                    <div className="classic-pick-stats">
                      <strong className="classic-pct">59.6%</strong>
                      <span className="classic-stat-label">Pick/Ban</span>
                      <span className="classic-champ-name">{slot.name}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}