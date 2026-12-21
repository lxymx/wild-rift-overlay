// Stage-to-stage qualification pipeline.
// Enabled stages always run in tournament order:
//   Play-Ins -> Group Stage (or Swiss Stage) -> Playoffs
// Winners advance automatically into the next enabled stage. Before a winner
// is known, the next stage shows a placeholder label such as "Play-In #1".
// Manual Override pins the stored teams and qualifiers for that stage.

import { autoPlayInGroups } from "./state.js";

export const PIPELINE_STAGES = ["playIns", "group", "swiss", "playoffs"];

export const PIPELINE_LABELS = {
  playIns: "Play-Ins",
  group: "Group Stage",
  swiss: "Swiss Stage",
  playoffs: "Playoffs",
};

const LETTERS = "ABCDEFGH";

function clampInt(value, min, max, fallback) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function teamCountOf(t, teams = []) {
  const list = Array.isArray(teams) ? teams : [];
  return clampInt(Math.max(list.length, Number(t?.teamCount) || 0), 2, 32, 8);
}

// True tournament order. Group Stage and Swiss Stage are both "main stage";
// Group Stage wins when both are enabled.
export function enabledStageOrder(t) {
  const on = (key) => Boolean(t?.stages?.[key]?.on);
  const order = [];
  if (on("playIns")) order.push("playIns");
  if (on("group")) order.push("group");
  else if (on("swiss")) order.push("swiss");
  if (on("playoffs")) order.push("playoffs");
  return order;
}

// Placeholder labels that sit in the next stage until a qualifier is known.
export function feedPlaceholder(stageKey, slotIndex) {
  const i = Math.max(0, Math.floor(Number(slotIndex) || 0));
  if (stageKey === "playIns") return `Play-In #${i + 1}`;
  if (stageKey === "group") return `Group ${LETTERS[Math.floor(i / 2) % LETTERS.length]} #${(i % 2) + 1}`;
  if (stageKey === "swiss") return i < 2 ? `Swiss 3-0 #${i + 1}` : `Swiss 3-1 #${i - 1}`;
  if (stageKey === "playoffs") return `Playoffs #${i + 1}`;
  return `${stageKey} #${i + 1}`;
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

// Play-in format: "gsl" (Opening -> Winners / Elimination -> Decider),
// "double" (Upper / Lower -> Grand Final) or "single" (Semifinals -> Final).
export function playInFormat(t) {
  const st = t?.stages?.playIns || {};
  const custom = String(st.other || "").toLowerCase();
  if (st.format === "double" || (st.format === "other" && custom.includes("double"))) return "double";
  if (st.format === "gsl" || (st.format === "other" && (custom.includes("gsl") || custom.includes("round") || custom.includes("robin")))) return "gsl";
  return "single";
}

export function playoffFormat(t) {
  const st = t?.stages?.playoffs || {};
  const custom = String(st.other || "").toLowerCase();
  if (st.format === "double" || (st.format === "other" && custom.includes("double"))) return "double";
  return "single";
}

const winFeed = (from, label) => ({ from, take: "W", label });
const loseFeed = (from, label) => ({ from, take: "L", label });

// Play-in board definitions. Each entry is one match slot.
const PLAYIN_DEFS = {
  gsl: [
    { roundLabel: "OPENING MATCH 1", phase: "upper" },
    { roundLabel: "OPENING MATCH 2", phase: "upper" },
    { roundLabel: "WINNERS' MATCH", phase: "upper", feedA: winFeed(0, "Winner Opening 1"), feedB: winFeed(1, "Winner Opening 2") },
    { roundLabel: "ELIMINATION MATCH", phase: "lower", feedA: loseFeed(0, "Loser Opening 1"), feedB: loseFeed(1, "Loser Opening 2") },
    { roundLabel: "DECIDER MATCH", phase: "lower", feedA: loseFeed(2, "Loser Winners' Match"), feedB: winFeed(3, "Winner Elimination") },
  ],
  single: [
    { roundLabel: "SEMIFINAL 1", phase: "upper" },
    { roundLabel: "SEMIFINAL 2", phase: "upper" },
    { roundLabel: "QUALIFYING FINAL", phase: "upper", feedA: winFeed(0, "Winner Semifinal 1"), feedB: winFeed(1, "Winner Semifinal 2") },
  ],
  double: [
    { roundLabel: "UPPER ROUND 1", phase: "upper" },
    { roundLabel: "UPPER ROUND 1", phase: "upper" },
    { roundLabel: "UPPER FINAL", phase: "upper", feedA: winFeed(0, "Winner Upper R1 #1"), feedB: winFeed(1, "Winner Upper R1 #2") },
    { roundLabel: "LOWER ROUND 1", phase: "lower", feedA: loseFeed(0, "Loser Upper R1 #1"), feedB: loseFeed(1, "Loser Upper R1 #2") },
    { roundLabel: "LOWER FINAL", phase: "lower", feedA: loseFeed(2, "Loser Upper Final"), feedB: winFeed(3, "Winner Lower R1") },
    { roundLabel: "GRAND FINAL", phase: "upper", feedA: winFeed(2, "Winner Upper Final"), feedB: winFeed(4, "Winner Lower Final") },
  ],
};

// Which matches decide the play-in QUALIFIED slots.
const PLAYIN_QUALIFIER_SOURCES = {
  gsl: [{ match: 2, take: "W" }, { match: 4, take: "W" }],
  single: [{ match: 2, take: "W" }, { match: 2, take: "L" }],
  double: [{ match: 5, take: "W" }, { match: 5, take: "L" }],
};

export function playInDefs(format) {
  return PLAYIN_DEFS[format] || PLAYIN_DEFS.gsl;
}

export function playInQualifierSources(format) {
  return PLAYIN_QUALIFIER_SOURCES[format] || PLAYIN_QUALIFIER_SOURCES.gsl;
}

// Champions League style 4-team play-in: 2 opening matches, winners' match,
// elimination match and decider match. Two teams qualify.
function playInBase(t, teams, mode, scheduleMatches) {
  const tc = teamCountOf(t, teams);
  const groups = Array.isArray(t?.playIns?.groups) ? t.playIns.groups : autoPlayInGroups(tc);
  const g0 = Array.isArray(groups[0]) ? groups[0] : [0, 1, 2, 3];
  const seed = (idx) => (Number.isInteger(idx) && idx >= 0 && idx < tc ? idx : -1);
  const defs = playInDefs(mode);
  const list = defs.map((def) => ({ ...emptyPipelineMatch("playIns"), roundLabel: def.roundLabel, phase: def.phase, autoBoard: true }));
  if (Array.isArray(scheduleMatches) && scheduleMatches.length > 0) {
    scheduleMatches.slice(0, defs.length).forEach((raw, i) => {
      list[i] = {
        ...list[i],
        ...raw,
        autoBoard: false,
        teamA: seed(raw.teamA),
        teamB: seed(raw.teamB),
        roundLabel: raw.roundLabel && String(raw.roundLabel).trim() ? raw.roundLabel : defs[i].roundLabel,
      };
    });
  } else {
    // Seed the first four teams of the first play-in group into the opening matches.
    list[0] = { ...list[0], teamA: seed(g0[0]), teamB: seed(g0[1]) };
    list[1] = { ...list[1], teamA: seed(g0[2]), teamB: seed(g0[3]) };
  }
  return list;
}

const GROUP_PAIRS = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];

function groupBoard(t, teams) {
  const tc = teamCountOf(t, teams);
  const groupCount = Math.max(1, Math.ceil(tc / 4));
  const out = [];
  for (let g = 0; g < groupCount; g++) {
    const letter = LETTERS[g % LETTERS.length];
    const slots = [0, 1, 2, 3].map((s) => {
      const idx = g * 4 + s;
      return idx < tc ? idx : -1;
    });
    GROUP_PAIRS.forEach(([sa, sb], pi) => {
      out.push({
        ...emptyPipelineMatch("group"),
        id: `group-${letter}-${pi + 1}`,
        roundLabel: `GROUP ${letter} · MATCH ${pi + 1}`,
        group: letter,
        matchNo: pi + 1,
        teamA: slots[sa],
        teamB: slots[sb],
        bestOf: 3,
      });
    });
  }
  return out;
}

function shapeGroupSchedule(t, teams, filtered) {
  const tc = teamCountOf(t, teams);
  const groupCount = Math.max(1, Math.ceil(tc / 4));
  const perGroup = Math.max(1, Math.ceil(filtered.length / groupCount));
  return filtered.map((raw, i) => {
    const letter = raw.group && /^[A-H]$/i.test(String(raw.group))
      ? String(raw.group).toUpperCase()
      : Number.isInteger(raw.teamA) && raw.teamA >= 0
        ? LETTERS[Math.min(groupCount - 1, Math.floor(raw.teamA / 4)) % LETTERS.length]
        : LETTERS[Math.min(groupCount - 1, Math.floor(i / perGroup)) % LETTERS.length];
    const n = filtered.slice(0, i + 1).filter((x) => {
      const g = x.group && /^[A-H]$/i.test(String(x.group))
        ? String(x.group).toUpperCase()
        : Number.isInteger(x.teamA) && x.teamA >= 0
          ? LETTERS[Math.min(groupCount - 1, Math.floor(x.teamA / 4)) % LETTERS.length]
          : LETTERS[Math.min(groupCount - 1, Math.floor(filtered.indexOf(x) / perGroup)) % LETTERS.length];
      return g === letter;
    }).length;
    return {
      ...emptyPipelineMatch("group"),
      ...raw,
      group: letter,
      matchNo: n,
      roundLabel: raw.roundLabel && String(raw.roundLabel).trim() ? raw.roundLabel : `GROUP ${letter} · MATCH ${n}`,
    };
  });
}

// Swiss 8-team 3-round board: 0-0 -> 1-0 / 0-1 -> 2-0 / 1-1 / 0-2.
function swissDefs() {
  return [
    { round: 1, pool: "0-0", roundLabel: "ROUND 1" },
    { round: 1, pool: "0-0", roundLabel: "ROUND 1" },
    { round: 1, pool: "0-0", roundLabel: "ROUND 1" },
    { round: 1, pool: "0-0", roundLabel: "ROUND 1" },
    { round: 2, pool: "1-0", roundLabel: "ROUND 2", feedA: winFeed(0, "Winner R1 M1"), feedB: winFeed(1, "Winner R1 M2") },
    { round: 2, pool: "1-0", roundLabel: "ROUND 2", feedA: winFeed(2, "Winner R1 M3"), feedB: winFeed(3, "Winner R1 M4") },
    { round: 2, pool: "0-1", roundLabel: "ROUND 2", feedA: loseFeed(0, "Loser R1 M1"), feedB: loseFeed(1, "Loser R1 M2") },
    { round: 2, pool: "0-1", roundLabel: "ROUND 2", feedA: loseFeed(2, "Loser R1 M3"), feedB: loseFeed(3, "Loser R1 M4") },
    { round: 3, pool: "2-0", poolStatus: "qualified", roundLabel: "ROUND 3", feedA: winFeed(4, "Winner 1-0 M1"), feedB: winFeed(5, "Winner 1-0 M2") },
    { round: 3, pool: "1-1", roundLabel: "ROUND 3", feedA: loseFeed(4, "Loser 1-0 M1"), feedB: winFeed(6, "Winner 0-1 M1") },
    { round: 3, pool: "1-1", roundLabel: "ROUND 3", feedA: loseFeed(5, "Loser 1-0 M2"), feedB: winFeed(7, "Winner 0-1 M2") },
    { round: 3, pool: "0-2", poolStatus: "eliminated", roundLabel: "ROUND 3", feedA: loseFeed(6, "Loser 0-1 M1"), feedB: loseFeed(7, "Loser 0-1 M2") },
  ];
}

function swissBoard(t, teams) {
  const tc = teamCountOf(t, teams);
  const defs = swissDefs();
  const list = defs.map((def, i) => ({
    ...emptyPipelineMatch("swiss"),
    id: `swiss-${i + 1}`,
    round: def.round,
    pool: def.pool,
    poolStatus: def.poolStatus || "",
    roundLabel: def.roundLabel,
    autoBoard: true,
    bestOf: 3,
  }));
  // Round 1 opens with the first 8 teams; later rounds fill from results.
  [0, 1, 2, 3].forEach((mi) => {
    const a = mi * 2;
    const b = mi * 2 + 1;
    list[mi].teamA = a < tc ? a : -1;
    list[mi].teamB = b < tc ? b : -1;
  });
  return list;
}

function shapeSwissSchedule(filtered) {
  const n = filtered.length;
  return filtered.map((raw, i) => {
    let round = Number.isInteger(raw.round) && raw.round >= 1 ? raw.round : 0;
    if (!round) {
      const m = String(raw.roundLabel || "").match(/round\s*(\d+)/i);
      if (m) round = Number(m[1]);
      else round = n >= 9 ? (i < 4 ? 1 : i < 8 ? 2 : 3) : (i < Math.ceil(n / 2) ? 1 : 2);
    }
    return {
      ...emptyPipelineMatch("swiss"),
      ...raw,
      round,
      pool: raw.pool || (round === 1 ? "0-0" : ""),
      poolStatus: raw.poolStatus || "",
      roundLabel: raw.roundLabel && String(raw.roundLabel).trim() ? raw.roundLabel : `ROUND ${round}`,
    };
  });
}

function nextPowerOfTwo(n) {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

const SINGLE_ROUND_NAMES = {
  2: ["GRAND FINAL"],
  4: ["SEMIFINALS", "GRAND FINAL"],
  8: ["QUARTERFINALS", "SEMIFINALS", "GRAND FINAL"],
  16: ["ROUND OF 16", "QUARTERFINALS", "SEMIFINALS", "GRAND FINAL"],
};

// Single-elimination tree. Matches are ordered by round: round 0 first, final last.
function playoffSingleDefs(size) {
  const rounds = Math.round(Math.log2(size));
  const names = SINGLE_ROUND_NAMES[size] || SINGLE_ROUND_NAMES[8];
  const defs = [];
  const offsets = [];
  let offset = 0;
  for (let r = 0; r < rounds; r++) {
    offsets.push(offset);
    const count = size / 2 ** (r + 1);
    const header = names[r] || `ROUND ${r + 1}`;
    for (let i = 0; i < count; i++) {
      const def = {
        round: r,
        roundHeader: header,
        roundLabel: header === "GRAND FINAL" ? "GRAND FINAL" : `${header} ${i + 1}`,
      };
      if (r > 0) {
        const prevOffset = offsets[r - 1];
        const prevHeader = names[r - 1] || `ROUND ${r}`;
        const short = prevHeader === "GRAND FINAL" ? "FINAL" : prevHeader === "SEMIFINALS" ? "SF" : prevHeader === "QUARTERFINALS" ? "QF" : "R16";
        def.feedA = winFeed(prevOffset + i * 2, `Winner ${short} ${i * 2 + 1}`);
        def.feedB = winFeed(prevOffset + i * 2 + 1, `Winner ${short} ${i * 2 + 2}`);
      }
      defs.push(def);
    }
    offset += count;
  }
  return { defs, rounds, offsets };
}

const PLAYOFF_DOUBLE_DEFS = [
  { round: 0, roundHeader: "UPPER SEMIFINAL", roundLabel: "UPPER SEMIFINAL 1", phase: "upper" },
  { round: 0, roundHeader: "UPPER SEMIFINAL", roundLabel: "UPPER SEMIFINAL 2", phase: "upper" },
  { round: 1, roundHeader: "UPPER FINAL", roundLabel: "UPPER FINAL", phase: "upper", feedA: winFeed(0, "Winner UB SF 1"), feedB: winFeed(1, "Winner UB SF 2") },
  { round: 1, roundHeader: "LOWER ROUND 1", roundLabel: "LOWER ROUND 1", phase: "lower", feedA: loseFeed(0, "Loser UB SF 1"), feedB: loseFeed(1, "Loser UB SF 2") },
  { round: 2, roundHeader: "LOWER FINAL", roundLabel: "LOWER FINAL", phase: "lower", feedA: loseFeed(2, "Loser Upper Final"), feedB: winFeed(3, "Winner Lower R1") },
  { round: 3, roundHeader: "GRAND FINAL", roundLabel: "GRAND FINAL", phase: "upper", feedA: winFeed(2, "Winner Upper Final"), feedB: winFeed(4, "Winner Lower Final") },
];

function playoffBase(t, teams, prevQualifierCount) {
  const tc = teamCountOf(t, teams);
  const format = playoffFormat(t);
  const seed = (idx) => (Number.isInteger(idx) && idx >= 0 && idx < tc ? idx : -1);
  if (format === "double") {
    const list = PLAYOFF_DOUBLE_DEFS.map((def) => ({
      ...emptyPipelineMatch("playoffs"),
      round: def.round,
      roundHeader: def.roundHeader,
      roundLabel: def.roundLabel,
      phase: def.phase,
      autoBoard: true,
      bestOf: 5,
    }));
    if (prevQualifierCount <= 0) {
      list[0].teamA = seed(0);
      list[0].teamB = seed(1);
      list[1].teamA = seed(2);
      list[1].teamB = seed(3);
    }
    return list;
  }
  const target = prevQualifierCount > 0 ? prevQualifierCount : tc;
  const size = Math.max(4, Math.min(8, nextPowerOfTwo(Math.max(2, target))));
  const { defs } = playoffSingleDefs(size);
  const list = defs.map((def) => ({
    ...emptyPipelineMatch("playoffs"),
    round: def.round,
    roundHeader: def.roundHeader,
    roundLabel: def.roundLabel,
    autoBoard: true,
    bestOf: 5,
  }));
  if (prevQualifierCount <= 0) {
    const firstRoundCount = size / 2;
    for (let i = 0; i < firstRoundCount; i++) {
      list[i].teamA = seed(i * 2);
      list[i].teamB = seed(i * 2 + 1);
    }
  }
  return list;
}

function shapePlayoffSchedule(filtered) {
  const n = filtered.length;
  return filtered.map((raw, i) => {
    let round = Number.isInteger(raw.round) && raw.round >= 0 ? raw.round : 0;
    if (!Number.isInteger(raw.round)) {
      const m = String(raw.roundLabel || "").match(/round\s*(\d+)/i);
      if (m) round = Math.max(0, Number(m[1]) - 1);
      else round = 0;
    }
    return {
      ...emptyPipelineMatch("playoffs"),
      ...raw,
      round,
      roundHeader: raw.roundHeader || raw.roundLabel || "KNOCKOUT",
      roundLabel: raw.roundLabel && String(raw.roundLabel).trim() ? raw.roundLabel : `ROUND ${round + 1}`,
    };
  });
}

// Raw matches for one stage, before upstream qualifiers are applied.
// Manual matches win; schedule matches are next; then the generated board.
export function baseStageMatches(t, stageKey, teams = []) {
  const manual = (t?.bracketManual && t.bracketManual[stageKey]) || {};
  const schedule = Array.isArray(t?.schedule) ? t.schedule : [];
  const filtered = schedule.filter((m) => m && m.stage === stageKey);
  const tc = teamCountOf(t, teams);
  const mode = stageKey === "playIns" ? playInFormat(t) : "";
  let list;
  if (stageKey === "playIns") {
    list = playInBase(t, teams, mode, Array.isArray(manual.matches) && manual.matches.length ? null : filtered);
    if (Array.isArray(manual.matches) && manual.matches.length) {
      const defs = playInDefs(mode);
      list = manual.matches.slice(0, defs.length).map((raw, i) => ({
        ...list[i],
        ...raw,
        roundLabel: raw.roundLabel && String(raw.roundLabel).trim() ? raw.roundLabel : defs[i].roundLabel,
      }));
      while (list.length < defs.length) list.push({ ...emptyPipelineMatch("playIns"), roundLabel: defs[list.length].roundLabel });
    }
  } else if (stageKey === "group") {
    if (Array.isArray(manual.matches) && manual.matches.length) list = manual.matches.map((m) => ({ ...m }));
    else if (filtered.length > 0) list = shapeGroupSchedule(t, teams, filtered);
    else list = groupBoard(t, teams);
  } else if (stageKey === "swiss") {
    if (Array.isArray(manual.matches) && manual.matches.length) list = manual.matches.map((m) => ({ ...m }));
    else if (filtered.length > 0) list = shapeSwissSchedule(filtered);
    else list = swissBoard(t, teams);
  } else if (stageKey === "playoffs") {
    if (Array.isArray(manual.matches) && manual.matches.length) list = manual.matches.map((m) => ({ ...m }));
    else if (filtered.length > 0) list = shapePlayoffSchedule(filtered);
    else {
      // Count incoming qualifiers so the bracket size fits the previous stage.
      const order = enabledStageOrder(t);
      const prevKey = order.indexOf(stageKey) > 0 ? order[order.indexOf(stageKey) - 1] : "";
      const prevDefault = prevKey === "playIns" ? clampInt(t?.playIns?.advance, 1, 4, 2) : prevKey === "group" ? Math.ceil(tc / 4) * 2 : prevKey === "swiss" ? 1 : 0;
      list = playoffBase(t, teams, prevDefault);
    }
  } else {
    list = [];
  }
  // Keep bracket results in sync with the schedule when the same match id exists.
  if (!manual.override && schedule.length > 0) {
    const byId = new Map(schedule.filter((m) => m && m.id).map((m) => [m.id, m]));
    list = list.map((m) => {
      const sc = m && m.id ? byId.get(m.id) : null;
      if (!sc) return m;
      return { ...m, status: sc.status, finalScore: sc.finalScore, winner: sc.winner };
    });
  }
  return list;
}

// Result of a completed match: { done, winner, loser }.
export function matchResult(match) {
  if (!match || typeof match !== "object") return { done: false, winner: -1, loser: -1 };
  const a = Number.isInteger(match.teamA) ? match.teamA : -1;
  const b = Number.isInteger(match.teamB) ? match.teamB : -1;
  if (a < 0 || b < 0 || a === b) return { done: false, winner: -1, loser: -1 };
  const done = match.status === "COMPLETED" || Boolean(match.finalScore);
  if (!done) return { done: false, winner: -1, loser: -1 };
  let win = -1;
  if (Number.isInteger(match.winner) && (match.winner === a || match.winner === b)) win = match.winner;
  else if (match.finalScore) {
    const parts = String(match.finalScore).split(/[-:]/).map((x) => parseInt(x, 10));
    if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1]) && parts[0] !== parts[1]) {
      win = parts[0] > parts[1] ? a : b;
    }
  }
  if (win !== a && win !== b) return { done: false, winner: -1, loser: -1 };
  return { done: true, winner: win, loser: win === a ? b : a };
}

// Winner team index of a completed match, or -1 when it has no result yet.
export function completedWinner(match) {
  return matchResult(match).winner;
}

// Fill each match from earlier results inside one stage (winners / losers).
// Manual Override keeps a stored team in the fed slot.
function resolveInternalFeeds(matches, defs, pinned) {
  const out = matches.map((m) => ({ ...m }));
  for (let i = 0; i < out.length; i++) {
    const def = defs[i];
    if (!def) continue;
    const m = out[i];
    for (const side of ["A", "B"]) {
      const spec = side === "A" ? def.feedA : def.feedB;
      if (!spec) continue;
      const field = side === "A" ? "teamA" : "teamB";
      const feedKey = side === "A" ? "feedA" : "feedB";
      const baseVal = Number.isInteger(m[field]) && m[field] >= 0 ? m[field] : -1;
      const src = out[spec.from];
      const res = matchResult(src);
      const team = res.done ? (spec.take === "L" ? res.loser : res.winner) : -1;
      m[feedKey] = spec.label;
      if (pinned && baseVal >= 0) continue;
      if (team >= 0) m[field] = team;
      else if (!pinned) m[field] = baseVal; // keep explicit base team or -1 placeholder
    }
  }
  return out;
}

function perGroupAdvance() {
  return 2;
}

// Group standings from resolved matches. Top 2 advance, the rest are eliminated.
function buildGroups(matches, teams, tc) {
  const map = new Map();
  let order = 0;
  const ensure = (letter) => {
    if (!map.has(letter)) map.set(letter, { letter, order: order++, matches: [] });
    return map.get(letter);
  };
  const groupCount = Math.max(1, Math.ceil(tc / 4));
  matches.forEach((m, i) => {
    const letter = m.group && /^[A-H]$/i.test(String(m.group)) ? String(m.group).toUpperCase() : LETTERS[Math.min(groupCount - 1, Math.floor(i / 6)) % LETTERS.length];
    ensure(letter).matches.push(m);
  });
  if (map.size === 0) {
    for (let g = 0; g < groupCount; g++) ensure(LETTERS[g % LETTERS.length]);
  }
  const groups = Array.from(map.values()).sort((a, b) => a.order - b.order).map((g) => {
    const stats = new Map();
    const touch = (idx) => {
      if (!Number.isInteger(idx) || idx < 0 || idx >= tc) return null;
      if (!stats.has(idx)) stats.set(idx, { team: idx, wins: 0, losses: 0, points: 0 });
      return stats.get(idx);
    };
    g.matches.forEach((m) => {
      touch(m.teamA);
      touch(m.teamB);
      const res = matchResult(m);
      if (!res.done) return;
      const w = stats.get(res.winner);
      const l = stats.get(res.loser);
      if (w) { w.wins += 1; w.points += 3; }
      if (l) { l.losses += 1; }
    });
    const rows = Array.from(stats.values())
      .sort((a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses || a.team - b.team)
      .map((row, i) => ({
        ...row,
        rank: i + 1,
        wl: `${row.wins}-${row.losses}`,
        status: i < perGroupAdvance() ? "advances" : "eliminated",
      }));
    const validMatches = g.matches.filter((m) => m.teamA >= 0 && m.teamB >= 0 && m.teamA !== m.teamB);
    const complete = validMatches.length > 0 && validMatches.every((m) => matchResult(m).done);
    return { name: `Group ${g.letter}`, letter: g.letter, rows, matches: g.matches, complete };
  });
  return groups;
}

// Swiss pools and status zones from resolved matches.
function buildSwiss(matches) {
  const hasPools = matches.some((m) => m && m.pool);
  const columns = [];
  const qualified = [];
  const eliminated = [];
  if (hasPools) {
    const rounds = new Map();
    matches.forEach((m, i) => {
      const round = Number.isInteger(m.round) && m.round >= 1 ? m.round : 1;
      if (!rounds.has(round)) rounds.set(round, { label: `ROUND ${round}`, pools: new Map() });
      const col = rounds.get(round);
      const record = m.pool || "0-0";
      const key = `${record}|${m.poolStatus || ""}`;
      if (!col.pools.has(key)) col.pools.set(key, { record, status: m.poolStatus || "", matches: [] });
      col.pools.get(key).matches.push({ m, i });
    });
    for (const round of Array.from(rounds.keys()).sort((a, b) => a - b)) {
      const col = rounds.get(round);
      columns.push({
        label: col.label,
        pools: Array.from(col.pools.values()).map((p) => ({
          record: p.record,
          status: p.status,
          matches: p.matches.map(({ m }) => m),
        })),
      });
    }
    // 2-0 pool winner reaches 3-0 and qualifies. 0-2 pool loser is eliminated.
    matches.forEach((m) => {
      const res = matchResult(m);
      if (!res.done) return;
      if (m.pool === "2-0" && res.winner >= 0) qualified.push(res.winner);
      if (m.pool === "0-2" && res.loser >= 0) eliminated.push(res.loser);
    });
  } else {
    // Schedule-driven Swiss: group by round label / round number.
    const byRound = new Map();
    matches.forEach((m, i) => {
      const round = Number.isInteger(m.round) && m.round >= 0 ? m.round : 0;
      const key = m.roundLabel && String(m.roundLabel).trim() ? String(m.roundLabel).trim().toUpperCase() : `ROUND ${round + 1}`;
      if (!byRound.has(key)) byRound.set(key, []);
      byRound.get(key).push(m);
    });
    for (const [label, list] of byRound.entries()) {
      const half = Math.ceil(list.length / 2);
      const pools = [{ record: label, status: "", matches: list }];
      if (list.length >= 4) {
        const last = list[list.length - 1];
        pools[0] = { record: "MAIN", status: "", matches: list.slice(0, list.length - 1) };
        pools.push({ record: "DECIDER", status: "", matches: [last] });
      }
      columns.push({ label, pools, _half: half });
    }
    // Records decide status zones for scheduled matches.
    const stats = new Map();
    matches.forEach((m) => {
      const res = matchResult(m);
      if (!res.done) return;
      stats.set(res.winner, (stats.get(res.winner) || 0) + 1);
    });
    for (const [team, wins] of stats.entries()) if (wins >= 3) qualified.push(team);
  }
  return { columns, qualified, eliminated };
}

function resolveQualifyCountFor(t, stageKey, isFinal, ctx = {}) {
  if (isFinal) return 1;
  const raw = Math.floor(Number(t?.pipeline?.[stageKey]?.qualifyCount));
  if (Number.isFinite(raw) && raw >= 1) return Math.min(8, raw);
  if (stageKey === "playIns") {
    const adv = Math.floor(Number(t?.playIns?.advance));
    return Number.isFinite(adv) ? clampInt(adv, 1, 4, 2) : 2;
  }
  if (stageKey === "group") return (ctx.groupCount || 1) * perGroupAdvance();
  if (stageKey === "swiss") return 1;
  return 2;
}

export function resolveQualifyCount(t, stageKey, isFinal) {
  return resolveQualifyCountFor(t, stageKey, isFinal, { groupCount: Math.max(1, Math.ceil(teamCountOf(t, t?.teams) / 4)) });
}

export function computePipeline(t) {
  const teams = Array.isArray(t?.teams) ? t.teams : [];
  const tc = teamCountOf(t, teams);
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
    const pinned = Boolean(manual.override);
    const base = baseStageMatches(t, key, teams);
    const format = key === "playIns" ? playInFormat(t) : key === "playoffs" ? playoffFormat(t) : "";
    const isAutoBoard = base.some((m) => m && m.autoBoard);
    let defs = [];
    if (key === "playIns") defs = playInDefs(format);
    else if (key === "swiss" && isAutoBoard) defs = swissDefs();
    else if (key === "playoffs" && isAutoBoard) {
      if (format === "double") defs = PLAYOFF_DOUBLE_DEFS;
      else {
        const firstRound = base.filter((m) => (m.round || 0) === 0).length;
        defs = playoffSingleDefs(Math.max(4, Math.min(8, firstRound * 2))).defs;
      }
    }

    // 1. Apply qualifiers from the previous stage to the first slots.
    const feedCount = previous ? previous.qualifiers.length : 0;
    let matches = base.map((raw, mi) => {
      const m = { ...raw };
      const applySlot = (field, pos) => {
        if (pos >= feedCount) return;
        const feedKey = field === "teamA" ? "feedA" : "feedB";
        const label = feedPlaceholder(previous.key, pos);
        m[feedKey] = label;
        const stored = Number.isInteger(raw[field]) && raw[field] >= 0 ? raw[field] : -1;
        if (pinned && stored >= 0) return;
        const qualifier = previous.qualifiers[pos];
        m[field] = qualifier && qualifier.team >= 0 ? qualifier.team : -1;
      };
      applySlot("teamA", mi * 2);
      applySlot("teamB", mi * 2 + 1);
      return m;
    });

    // 2. Fill internal bracket feeds (winners / losers inside this stage).
    if (defs.length > 0) matches = resolveInternalFeeds(matches, defs, pinned);

    // Stage-specific boards used by the overlay and the control room.
    const groups = key === "group" ? buildGroups(matches, teams, tc) : null;
    const swiss = key === "swiss" ? buildSwiss(matches) : null;
    const groupCount = groups ? groups.length : Math.max(1, Math.ceil(tc / 4));
    const qualifyCount = resolveQualifyCountFor(t, key, isFinal, { groupCount });

    // 3. Work out this stage's qualifiers.
    const sourceCfg = Array.isArray(t?.pipeline?.[key]?.sources) ? t.pipeline[key].sources : [];
    const manualList = Array.isArray(manual.qualifiedList) ? manual.qualifiedList : [];
    const validPin = (v) => (Number.isInteger(v) && v >= 0 && v < tc ? v : -1);

    const autoTeam = (slot) => {
      if (key === "playIns") {
        const sources = playInQualifierSources(format);
        const cfg = sources[slot];
        if (!cfg) return -1;
        const m = matches[cfg.match];
        const res = matchResult(m);
        if (!res.done) return -1;
        return cfg.take === "L" ? res.loser : res.winner;
      }
      if (key === "group" && groups) {
        const per = perGroupAdvance();
        const gi = Math.floor(slot / per);
        const rank = slot % per;
        const grp = groups[gi];
        if (!grp || !grp.complete) return -1;
        const row = grp.rows[rank];
        return row ? row.team : -1;
      }
      if (key === "swiss") {
        if (swiss && swiss.qualified.length > slot) return swiss.qualified[slot];
        // Generated board: the 2-0 match winner reaches 3-0.
        const m = matches.find((x) => x && x.pool === "2-0");
        if (m) {
          const res = matchResult(m);
          if (res.done && slot === 0) return res.winner;
        }
        return -1;
      }
      if (key === "playoffs") {
        if (slot > 0 || matches.length === 0) return -1;
        const finalMatch = matches[matches.length - 1];
        const res = matchResult(finalMatch);
        return res.done ? res.winner : -1;
      }
      return -1;
    };

    const qualifiers = [];
    for (let i = 0; i < qualifyCount; i++) {
      let sourceMatch = -1;
      let team = -1;
      let isPinned = false;
      const pinRaw = i === 0 ? manual.qualified : manualList[i];
      const pin = validPin(pinRaw);
      const cfg = sourceCfg[i];
      if (pin >= 0) {
        team = pin;
        isPinned = true;
      } else if (Number.isInteger(cfg) && cfg >= 0 && cfg < matches.length) {
        sourceMatch = cfg;
        team = completedWinner(matches[cfg]);
      } else {
        team = autoTeam(i);
      }
      if (team >= 0 && qualifiers.some((q) => q.team === team) && !isPinned) team = -1;
      qualifiers.push({ team, pinned: isPinned, sourceMatch });
    }

    stages[key] = {
      key,
      prevKey,
      nextKey,
      isFinal,
      format,
      qualifyCount,
      baseMatches: base,
      matches,
      qualifiers,
      groups,
      swiss,
    };
    previous = { key, qualifiers };
  }

  return { order, stages };
}
