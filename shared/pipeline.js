// Stage-to-stage qualification pipeline.
// Enabled stages run in a fixed order. Qualifiers from one stage fill the first
// slots of the next enabled stage as placeholders, then as teams.

import { autoPlayInGroups } from "./state.js";

export const PIPELINE_STAGES = ["playIns", "group", "swiss", "playoffs"];

export const PIPELINE_LABELS = {
  playIns: "Play-Ins",
  group: "Group Stage",
  swiss: "Swiss Stage",
  playoffs: "Playoffs / Knockout",
};

const FEED_PREFIX = {
  playIns: "Play-In",
  group: "Group A",
  swiss: "Swiss 3-0",
  playoffs: "Playoffs",
};

export function feedPlaceholder(stageKey, slotIndex) {
  return `${FEED_PREFIX[stageKey] || stageKey} #${slotIndex + 1}`;
}

export function enabledStageOrder(t) {
  return PIPELINE_STAGES.filter((key) => Boolean(t?.stages?.[key]?.on));
}

export function emptyPipelineMatch(stage = "") {
  return {
    id: "",
    date: "",
    time: "",
    teamA: -1,
    teamB: -1,
    bestOf: 5,
    stage,
    status: "UPCOMING",
    winner: -1,
    finalScore: "",
    roundLabel: "",
  };
}

export function emptyStageMatches(stage = "") {
  return Array.from({ length: 6 }, () => emptyPipelineMatch(stage));
}

// Play-ins groups: 4 teams per group. Falls back to the stored group list.
function playInBoard(t, teams, scheduleMatches) {
  let list = scheduleMatches;
  if (list.length === 0) {
    const groups = Array.isArray(t?.playIns?.groups) ? t.playIns.groups : autoPlayInGroups(teams.length || t?.teamCount || 0);
    const g = groups[0] || [0, 1, 2, 3];
    list = [
      { ...emptyPipelineMatch("playIns"), teamA: g[0] ?? -1, teamB: g[1] ?? -1 },
      { ...emptyPipelineMatch("playIns"), teamA: g[2] ?? -1, teamB: g[3] ?? -1 },
      emptyPipelineMatch("playIns"),
      emptyPipelineMatch("playIns"),
      emptyPipelineMatch("playIns"),
      emptyPipelineMatch("playIns"),
    ];
  }
  const out = list.slice(0, 6);
  while (out.length < 6) out.push(emptyPipelineMatch("playIns"));
  return out;
}

// Stored matches for one stage, before any upstream qualifiers are applied.
// Manual Override matches win over the schedule.
export function baseStageMatches(t, stageKey, teams = []) {
  const manual = (t?.bracketManual && t.bracketManual[stageKey]) || {};
  const schedule = Array.isArray(t?.schedule) ? t.schedule : [];
  if (manual.override && Array.isArray(manual.matches)) return manual.matches;
  const firstEnabled = enabledStageOrder(t)[0];
  const filtered = schedule.filter((m) => m && (m.stage === stageKey || (stageKey !== "playIns" && firstEnabled === stageKey && !m.stage)));
  if (stageKey === "playIns") return playInBoard(t, teams, filtered);
  if (filtered.length === 0) return emptyStageMatches(stageKey);
  return filtered;
}

// Winner team index of a completed match, or -1 when it has no result yet.
export function completedWinner(match) {
  if (!match || !match.finalScore) return -1;
  const parts = String(match.finalScore).split(/[-:]/).map((x) => parseInt(x, 10));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return -1;
  const [sa, sb] = parts;
  if (sa === sb) return -1;
  if (Number.isInteger(match.winner) && match.winner >= 0) {
    if (match.winner === match.teamA) return match.teamA;
    if (match.winner === match.teamB) return match.teamB;
  }
  const winner = sa > sb ? match.teamA : match.teamB;
  return Number.isInteger(winner) && winner >= 0 ? winner : -1;
}

export function resolveQualifyCount(t, stageKey, isFinal) {
  if (isFinal) return 1;
  const raw = Math.floor(Number(t?.pipeline?.[stageKey]?.qualifyCount));
  if (Number.isFinite(raw) && raw >= 1) return Math.min(8, raw);
  if (stageKey === "playIns") {
    const adv = Math.floor(Number(t?.playIns?.advance));
    return Number.isFinite(adv) ? Math.max(1, Math.min(4, adv)) : 2;
  }
  return 2;
}

export function computePipeline(t) {
  const teams = Array.isArray(t?.teams) ? t.teams : [];
  const order = enabledStageOrder(t);
  const manualRoot = t && t.bracketManual && typeof t.bracketManual === "object" ? t.bracketManual : {};
  const stages = {};
  let previous = null;

  for (let oi = 0; oi < order.length; oi++) {
    const key = order[oi];
    const isFinal = oi === order.length - 1;
    const prevKey = oi > 0 ? order[oi - 1] : "";
    const nextKey = isFinal ? "" : order[oi + 1];
    const manual = manualRoot[key] || {};
    const base = baseStageMatches(t, key, teams);
    const qualifyCount = resolveQualifyCount(t, key, isFinal);
    const feedCount = previous ? previous.qualifiers.length : 0;

    // Apply upstream qualifiers to the first slots of this stage.
    const matches = base.map((raw, mi) => {
      const m = { ...raw };
      const applySlot = (field, pos) => {
        if (pos >= feedCount) return "";
        const label = feedPlaceholder(previous.key, pos);
        const storedTeam = raw[field];
        const pinned = Boolean(manual.override && Array.isArray(manual.matches) && storedTeam >= 0);
        if (pinned) return "";
        const qualifier = previous.qualifiers[pos];
        if (qualifier && qualifier.team >= 0) m[field] = qualifier.team;
        return label;
      };
      m.feedA = applySlot("teamA", mi * 2);
      m.feedB = applySlot("teamB", mi * 2 + 1);
      return m;
    });

    // Work out this stage's qualifiers from its source matches (or manual pins).
    const sourceCfg = Array.isArray(t?.pipeline?.[key]?.sources) ? t.pipeline[key].sources : [];
    const manualList = Array.isArray(manual.qualifiedList) ? manual.qualifiedList : [];
    const qualifiers = [];
    for (let i = 0; i < qualifyCount; i++) {
      let sourceMatch = -1;
      if (matches.length > 0) {
        const cfg = sourceCfg[i];
        sourceMatch = Number.isInteger(cfg) && cfg >= 0 && cfg < matches.length ? cfg : Math.max(0, matches.length - 1 - i);
      }
      const pinRaw = i === 0 ? manual.qualified : manualList[i];
      const pin = Number.isInteger(pinRaw) && pinRaw >= 0 && pinRaw < teams.length ? pinRaw : -1;
      let team = -1;
      let pinned = false;
      if (pin >= 0) {
        team = pin;
        pinned = true;
      } else if (sourceMatch >= 0) {
        team = completedWinner(matches[sourceMatch]);
      }
      const alreadyIn = team >= 0 && qualifiers.some((q) => q.team === team);
      qualifiers.push({ team: alreadyIn && !pinned ? -1 : team, pinned, sourceMatch });
    }

    stages[key] = {
      key,
      prevKey,
      nextKey,
      isFinal,
      qualifyCount,
      baseMatches: base,
      matches,
      qualifiers,
    };
    previous = { key, qualifiers };
  }

  return { order, stages };
}
