// Shared helpers for the Schedule and Casters overlays.
// The data lives in shared state, so live and Test Mode never mix.

import { computePipeline } from "./pipeline.js";

// Matches that are not completed yet. Completed matches never appear on stream.
export function unconcludedSchedule(t) {
  const schedule = Array.isArray(t?.schedule) ? t.schedule : [];
  return schedule.filter((m) => m && m.status !== "COMPLETED");
}

// Selected match ids that are still unconcluded, in schedule order.
export function selectedScheduleMatches(t) {
  const selected = new Set(Array.isArray(t?.scheduleOverlay?.selected) ? t.scheduleOverlay.selected : []);
  return unconcludedSchedule(t).filter((m) => selected.has(m.id));
}

// Auto title: 1 checked match -> TODAY'S SCHEDULE, 2 or more -> TODAY'S MATCHES.
// A manual title override wins.
export function scheduleTitle(t) {
  const manual = String(t?.scheduleOverlay?.title || "").trim();
  if (manual) return manual.toUpperCase();
  return selectedScheduleMatches(t).length >= 2 ? "TODAY'S MATCHES" : "TODAY'S SCHEDULE";
}

// Accent strip: schedule override first, then the tournament bracket appearance.
export function scheduleAccent(t) {
  const so = t?.scheduleOverlay || {};
  if (typeof so.accentColor === "string" && /^#[0-9a-f]{6}$/i.test(so.accentColor)) {
    return {
      color: so.accentColor,
      mode: so.accentMode === "gradient" ? "gradient" : "solid",
      color2: /^#[0-9a-f]{6}$/i.test(so.accentColor2 || "") ? so.accentColor2 : "#5a2d8a",
    };
  }
  const order = computePipeline(t).order;
  const keys = [...order, ...["playIns", "group", "swiss", "playoffs"].filter((k) => !order.includes(k))];
  for (const key of keys) {
    const bm = (t?.bracketManual && t.bracketManual[key]) || {};
    if (typeof bm.accentColor === "string" && /^#[0-9a-f]{6}$/i.test(bm.accentColor)) {
      return {
        color: bm.accentColor,
        mode: bm.accentMode === "gradient" ? "gradient" : "solid",
        color2: /^#[0-9a-f]{6}$/i.test(bm.accentColor2 || "") ? bm.accentColor2 : "#5a2d8a",
      };
    }
  }
  return { color: "#331C5A", mode: "solid", color2: "#5a2d8a" };
}

export function scheduleTagline(t) {
  const custom = String(t?.scheduleOverlay?.tagline || "").trim();
  return custom || "LIVE SCHEDULE";
}

// Sub-header text: [TOURNAMENT NAME] | [TAGLINE].
export function scheduleSubHeader(t) {
  const name = String(t?.name || "").trim();
  const tagline = scheduleTagline(t);
  return name ? `${name} | ${tagline}` : tagline;
}

// Casters shown on stream. A fixed layout (1 = Solo, 2 = Duo, 3 = Trio / Desk)
// shows exactly that many slots. Without a layout, filled casters are shown.
// A placeholder keeps the bar readable while it is being set up.
export function casterList(casters) {
  const list = Array.isArray(casters?.casters) ? casters.casters : [];
  const slots = list.slice(0, 3).map((p) => ({
    role: String(p?.role || "").trim(),
    name: String(p?.name || "").trim(),
    social: String(p?.social || "").trim(),
  }));
  const layout = [1, 2, 3].includes(Number(casters?.layout)) ? Number(casters.layout) : 0;
  if (layout > 0) {
    return Array.from({ length: layout }, (_, i) => {
      const p = slots[i] || { role: "", name: "", social: "" };
      return {
        role: p.role || "CASTER",
        name: p.name || `CASTER ${i + 1}`,
        social: p.social,
      };
    });
  }
  const filled = slots.filter((p) => p.name || p.social || p.role);
  if (filled.length === 0) return [{ role: "CASTER", name: "CASTER NAME", social: "" }];
  return filled;
}

export function casterSocialText(social) {
  const clean = String(social || "").trim();
  if (!clean) return "";
  return clean.startsWith("@") ? clean : `@${clean}`;
}

export function scheduleFormatLabel(bestOf) {
  const n = Number(bestOf);
  return `BO${[1, 3, 5, 7].includes(n) ? n : 5}`;
}

export function scheduleTeamLabel(team) {
  if (!team || (!team.tag && !team.name)) return "TBD";
  return String(team.tag || team.name).toUpperCase();
}

export function scheduleTeamRegion(team, index) {
  if (!team) return "";
  const region = String(team.region || "").trim();
  if (region) return region.toUpperCase();
  return index >= 0 ? `SEED ${index + 1}` : "";
}
