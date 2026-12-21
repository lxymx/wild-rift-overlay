import { ScheduleControl } from "./ScheduleOverlay.jsx";
import { CastersPanel } from "./CastersOverlay.jsx";

// Control panels for secondary / non-match overlays live here, so the Overlays
// tab stays focused on the live preview cards.
export function OtherControl({ state, update }) {
  return (
    <div className="other-panel">
      <section className="card span-2 other-card">
        <ScheduleControl state={state} update={update} />
      </section>
      <CastersPanel state={state} update={update} />
    </div>
  );
}
