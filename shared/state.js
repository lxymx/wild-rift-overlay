// Shared state model. Used by the server and by the browser.

// Wild Rift elemental dragons: Infernal, Ocean and Mountain.
// Pick the one that is about to spawn. `buff` is the text for the overlay bar.
export const DRAGON_TYPES = [
  {
    id: "infernal",
    name: "Infernal",
    icon: "/objectives/infernaldrake.png",
    color: "#ff5b2e",
    buff: "Grants 4% Attack Damage and Ability Power to the team what slays it.",
  },
  {
    id: "ocean",
    name: "Ocean",
    icon: "/objectives/oceandrake.png",
    color: "#2aa9a2",
    buff: "The team that slays it restore 2.8% of their missing health every 5 seconds",
  },
  {
    id: "mountain",
    name: "Mountain",
    icon: "/objectives/mountainedrake.png",
    color: "#c9854a",
    buff: "Grants 4+3% Armor and Magic Resist to the team that slays it.",
  },
];

export function dragonOf(type) {
  return DRAGON_TYPES.find((d) => d.id === type) || DRAGON_TYPES[0];
}

// Wild Rift has no Voidgrubs. Rift Herald at 6:00, Dragon at 6:00, Baron at 11:00.
// The herald leaves the pit at 11:30. The dragon leaves the pit at 18:30.
// Each dragon kill starts a new 4:15 counter. Elder dragon comes at 19:00 and
// restarts every 4:30 after a kill.
export const OBJECTIVE_DEFS = [
  { id: "dragon", name: "Dragon", short: "DR", icon: "/objectives/dragon.png", firstSpawnSec: 360, respawnSec: 255, despawnSec: 1110, maxKills: 3, color: "#ff5b2e" },
  { id: "herald", name: "Rift Herald", short: "RH", icon: "/objectives/riftherald.png", firstSpawnSec: 360, respawnSec: 240, despawnSec: 690, maxKills: 1, color: "#a874f0" },
  { id: "baron", name: "Baron", short: "BN", icon: "/objectives/baronnashor.png", firstSpawnSec: 660, respawnSec: 210, maxKills: 99, color: "#9d5cf0" },
  { id: "elder", name: "Elder", short: "ED", icon: "/objectives/elderdrake.png", firstSpawnSec: 1140, respawnSec: 270, maxKills: 99, color: "#7f9dff" },
];

// Standard competitive draft: 6 bans, 6 picks, 4 bans, 4 picks.
export const DRAFT_SEQUENCE = [
  ["blue", "ban"],
  ["red", "ban"],
  ["blue", "ban"],
  ["red", "ban"],
  ["blue", "ban"],
  ["red", "ban"],
  ["blue", "pick"],
  ["red", "pick"],
  ["red", "pick"],
  ["blue", "pick"],
  ["blue", "pick"],
  ["red", "pick"],
  ["red", "ban"],
  ["blue", "ban"],
  ["red", "ban"],
  ["blue", "ban"],
  ["red", "pick"],
  ["blue", "pick"],
  ["blue", "pick"],
  ["red", "pick"],
].map(([side, phase]) => ({ side, phase }));

export function draftStepOf(value) {
  const step = Math.floor(Number(value) || 0);
  return Math.max(0, Math.min(DRAFT_SEQUENCE.length - 1, step));
}

// Slot (0 = P1 or B1) that belongs to a step for one side. Each side's picks
// go to P1, P2, P3, P4, P5 in turn, so the 4th pick of a side goes to P4.
// Returns -1 when the step is not for that phase.
function slotOfStep(step, phase) {
  const turn = DRAFT_SEQUENCE[step];
  if (!turn || turn.phase !== phase) return -1;
  let count = 0;
  for (let i = 0; i <= step; i++) {
    const t = DRAFT_SEQUENCE[i];
    if (t.side === turn.side && t.phase === phase) count++;
  }
  return count - 1;
}

export function pickSlotOfStep(step) {
  return slotOfStep(step, "pick");
}

export function banSlotOfStep(step) {
  return slotOfStep(step, "ban");
}

// Slot index for the active step, where the user is typing the pick now.
// If the user typed the pick in a later slot, that slot is the active one.
export function openPickSlot(team, step) {
  const target = pickSlotOfStep(step);
  if (target < 0) return -1;
  const picks = team.picks;
  if (picks[target].locked) return -1;
  for (let i = target + 1; i < picks.length; i++) {
    if (!picks[i].locked && picks[i].name) return i;
  }
  return target;
}

const SLOTS = 5;
const ICON_PATH = /^\/(icons|champions)\/[A-Za-z0-9._-]+$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export function emptySlot() {
  return { name: "", icon: "", player: "", locked: false };
}

export function emptySlots() {
  return Array.from({ length: SLOTS }, () => emptySlot());
}

function slot(input) {
  if (typeof input === "string") return { name: input.slice(0, 24), icon: "", player: "", locked: false };
  const name = typeof input?.name === "string" ? input.name.slice(0, 24) : "";
  const icon = typeof input?.icon === "string" && ICON_PATH.test(input.icon) ? input.icon : "";
  const player = typeof input?.player === "string" ? input.player.slice(0, 16) : "";
  return { name, icon, player, locked: Boolean(input?.locked) };
}

// Champion stats are counted automatically from locked picks and bans.
// Key: champion name with only lowercase letters and numbers.
export function championKey(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function championStatsOf(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  const count = (value) => Math.max(0, Math.min(1000000, Math.floor(Number(value) || 0)));
  for (const [key, value] of Object.entries(input).slice(0, 400)) {
    const k = championKey(key).slice(0, 32);
    if (!k || !value || typeof value !== "object") continue;
    out[k] = {
      picks: count(value.picks),
      bans: count(value.bans),
      wins: count(value.wins),
      losses: count(value.losses),
    };
  }
  return out;
}

function slots(list) {
  const out = [];
  for (let i = 0; i < SLOTS; i++) out.push(slot(list?.[i]));
  return out;
}

function team(input, fallback) {
  return {
    name: typeof input?.name === "string" ? input.name.slice(0, 20) : fallback.name,
    coach: typeof input?.coach === "string" ? input.coach.slice(0, 24) : "",
    logo: typeof input?.logo === "string" && ICON_PATH.test(input.logo) ? input.logo : "",
    banColor: typeof input?.banColor === "string" && HEX.test(input.banColor) ? input.banColor : fallback.banColor,
    picks: slots(input?.picks),
    bans: slots(input?.bans),
  };
}

// Tournament setup: mode selection, stages, teams and schedule.
const TEAM_COLORS = ["#266bc5", "#da1010", "#0ac8b9", "#7b2ff7", "#e6a817", "#2e9e5b", "#d4552d", "#9b59b6"];

export function emptyTournamentTeam(index = 0) {
  return {
    name: "",
    tag: "",
    color: TEAM_COLORS[index % TEAM_COLORS.length],
    logo: "",
    region: "",
    coach: "",
    players: ["", "", "", "", ""],
  };
}

export function emptyScheduleOverlay() {
  return { selected: [], title: "", tagline: "", accentColor: "", accentMode: "solid", accentColor2: "" };
}

export function emptyTournamentMatch(id = "", stage = "") {
  return { id, date: "", time: "", teamA: -1, teamB: -1, bestOf: 5, stage, status: "UPCOMING", winner: -1, finalScore: "" };
}

export function newTournamentId() {
  return `t${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}

// A brand new tournament, before the setup wizard is filled in.
// Play-ins groups: 4 teams per group, in team list order.
export function autoPlayInGroups(teamCount) {
  const count = Math.max(1, Math.ceil(teamCount / 4));
  return Array.from({ length: count }, (_, g) =>
    Array.from({ length: 4 }, (_, s) => {
      const idx = g * 4 + s;
      return idx < teamCount ? idx : -1;
    }),
  );
}

export function emptyTournament(id = newTournamentId(), mode = "tournament") {
  return {
    id,
    mode,
    setupDone: false,
    name: "",
    logo: "",
    stages: {
      playIns: { on: false, format: "single", other: "" },
      group: { on: false, format: "swiss", other: "" },
      swiss: { on: false, format: "swiss", other: "" },
      playoffs: { on: false, format: "single", other: "" },
    },
    teamCount: 8,
    teams: [],
    schedule: [],
    playIns: { advance: 2, groups: autoPlayInGroups(8) },
    pipeline: {},
    scheduleOverlay: emptyScheduleOverlay(),
    currentMatchId: "",
    startDate: "",
    endDate: "",
  };
}

function teamIndexOf(value, teamCount) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 && n < teamCount ? n : -1;
}

// Each stage has its own format. "other" lets the user type a custom format.
const STAGE_FORMATS = {
  playIns: ["gsl", "single", "double", "other"],
  group: ["single", "double", "swiss", "other"],
  swiss: ["single", "double", "swiss", "other"],
  playoffs: ["single", "double", "other"],
};
const STAGE_DEFAULT_FORMAT = { playIns: "single", group: "swiss", swiss: "swiss", playoffs: "single" };

function stageOf(input, key, legacyElimination) {
  const raw = input && typeof input === "object" ? input[key] : undefined;
  const isObj = raw && typeof raw === "object";
  const on = isObj ? Boolean(raw.on) : Boolean(raw);
  let format = STAGE_DEFAULT_FORMAT[key];
  if (isObj && STAGE_FORMATS[key].includes(raw.format)) format = raw.format;
  else if (!isObj && legacyElimination === "double") format = "double";
  const other = isObj && typeof raw.other === "string" ? raw.other.slice(0, 40) : "";
  return { on, format, other };
}

function pipelineOf(input) {
  const out = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const key of ["playIns", "group", "swiss", "playoffs"]) {
    const raw = input[key];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = {};
    const q = Math.floor(Number(raw.qualifyCount));
    if (Number.isFinite(q) && q >= 1) entry.qualifyCount = Math.min(8, q);
    if (Array.isArray(raw.sources)) {
      entry.sources = raw.sources.slice(0, 8).map((v) => (Number.isInteger(v) && v >= 0 ? Math.min(63, v) : -1));
    }
    out[key] = entry;
  }
  return out;
}

function scheduleOverlayOf(input) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const selected = (Array.isArray(src.selected) ? src.selected : [])
    .filter((id) => typeof id === "string" && id)
    .slice(0, 64)
    .map((id) => id.slice(0, 24));
  return {
    selected: Array.from(new Set(selected)),
    title: typeof src.title === "string" ? src.title.slice(0, 60) : "",
    tagline: typeof src.tagline === "string" ? src.tagline.slice(0, 60) : "",
    accentColor: typeof src.accentColor === "string" && HEX.test(src.accentColor) ? src.accentColor : "",
    accentMode: src.accentMode === "gradient" ? "gradient" : "solid",
    accentColor2: typeof src.accentColor2 === "string" && HEX.test(src.accentColor2) ? src.accentColor2 : "",
  };
}

export function defaultCasters() {
  return {
    on: false,
    idleMode: "bar",
    autoHide: 0,
    accent: "#2563EB",
    logo: "",
    shownAt: 0,
    casters: Array.from({ length: 3 }, () => ({ role: "", name: "", social: "" })),
  };
}

function casterLogo(value) {
  if (typeof value !== "string") return "";
  const clean = value.trim();
  if (ICON_PATH.test(clean)) return clean;
  if (/^https?:\/\/\S+$/i.test(clean)) return clean.slice(0, 300);
  return "";
}

function castersOf(input) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const list = Array.isArray(src.casters) ? src.casters : [];
  const autoHide = Number(src.autoHide);
  const layout = Number(src.layout);
  return {
    on: Boolean(src.on),
    idleMode: src.idleMode === "hidden" ? "hidden" : "bar",
    autoHide: [0, 8, 10, 15].includes(autoHide) ? autoHide : 0,
    layout: [1, 2, 3].includes(layout) ? layout : 0,
    accent: typeof src.accent === "string" && HEX.test(src.accent) ? src.accent : "#2563EB",
    logo: casterLogo(src.logo),
    shownAt: Number.isFinite(Number(src.shownAt)) ? Math.max(0, Number(src.shownAt)) : 0,
    casters: Array.from({ length: 3 }, (_, i) => {
      const p = list[i] && typeof list[i] === "object" ? list[i] : {};
      return {
        role: typeof p.role === "string" ? p.role.slice(0, 20) : "",
        name: typeof p.name === "string" ? p.name.slice(0, 28) : "",
        social: typeof p.social === "string" ? p.social.slice(0, 24) : "",
      };
    }),
  };
}

function tournamentOf(input) {
  const src = input && typeof input === "object" ? input : {};
  const mode = src.mode === "test" || src.mode === "tournament" ? src.mode : "";
  const rawCount = Math.floor(Number(src.teamCount));
  const teamCount = Number.isFinite(rawCount) ? Math.max(2, Math.min(32, rawCount)) : 8;
  const rawTeams = Array.isArray(src.teams) ? src.teams : [];
  const teams = rawTeams.slice(0, teamCount).map((raw, i) => {
    const t = raw && typeof raw === "object" ? raw : {};
    const fallback = emptyTournamentTeam(i);
    return {
      name: typeof t.name === "string" ? t.name.slice(0, 24) : "",
      tag: typeof t.tag === "string" ? t.tag.slice(0, 4).toUpperCase() : "",
      color: typeof t.color === "string" && HEX.test(t.color) ? t.color : fallback.color,
      logo: typeof t.logo === "string" && ICON_PATH.test(t.logo) ? t.logo : "",
      region: typeof t.region === "string" ? t.region.slice(0, 24) : "",
      coach: typeof t.coach === "string" ? t.coach.slice(0, 24) : "",
      players: Array.from({ length: 5 }, (_, p) => (typeof t.players?.[p] === "string" ? t.players[p].slice(0, 16) : "")),
    };
  });
  // Play-ins groups: stored groups win; missing groups come from the team list order.
  const defaultGroups = autoPlayInGroups(teamCount);
  const rawGroups = Array.isArray(src.playIns?.groups) ? src.playIns.groups : null;
  const groups = Array.from({ length: defaultGroups.length }, (_, g) => {
    const stored = Array.isArray(rawGroups?.[g]) ? rawGroups[g] : null;
    return Array.from({ length: 4 }, (_, s) => (stored ? teamIndexOf(stored[s], teamCount) : defaultGroups[g][s]));
  });
  const advanceRaw = Math.floor(Number(src.playIns?.advance));
  const advance = Number.isFinite(advanceRaw) ? Math.max(1, Math.min(3, advanceRaw)) : 2;

  const schedule = (Array.isArray(src.schedule) ? src.schedule : []).slice(0, 64).map((m, i) => {
    const raw = m && typeof m === "object" ? m : {};
    const bestOf = [3, 5, 7].includes(Number(raw.bestOf)) ? Number(raw.bestOf) : 5;
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 24) : `m${i + 1}`,
      date: typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : "",
      time: typeof raw.time === "string" && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : "",
      teamA: teamIndexOf(raw.teamA, teamCount),
      teamB: teamIndexOf(raw.teamB, teamCount),
      bestOf,
      stage: ["playIns", "group", "swiss", "playoffs"].includes(raw.stage) ? raw.stage : "",
      status: ["UPCOMING", "LIVE", "COMPLETED"].includes(raw.status) ? raw.status : "UPCOMING",
      winner: Number.isInteger(raw.winner) ? raw.winner : -1,
      finalScore: typeof raw.finalScore === "string" ? raw.finalScore.slice(0, 12) : "",
    };
  });
  return {
    id: typeof src.id === "string" ? src.id.slice(0, 32) : "",
    mode,
    setupDone: Boolean(src.setupDone),
    name: typeof src.name === "string" ? src.name.slice(0, 40) : "",
    logo: typeof src.logo === "string" && ICON_PATH.test(src.logo) ? src.logo : "",
    stages: {
      playIns: stageOf(src.stages, "playIns", src.elimination),
      group: stageOf(src.stages, "group", src.elimination),
      swiss: stageOf(src.stages, "swiss", src.elimination),
      playoffs: stageOf(src.stages, "playoffs", src.elimination),
    },
    teamCount,
    teams,
    schedule,
    playIns: { advance, groups },
    bracketManual: src.bracketManual && typeof src.bracketManual === "object" && !Array.isArray(src.bracketManual) ? src.bracketManual : {},
    pipeline: pipelineOf(src.pipeline),
    scheduleOverlay: scheduleOverlayOf(src.scheduleOverlay),
    currentMatchId: typeof src.currentMatchId === "string" ? src.currentMatchId.slice(0, 24) : "",
    startDate: typeof src.startDate === "string" ? src.startDate.slice(0, 24) : "",
    endDate: typeof src.endDate === "string" ? src.endDate.slice(0, 24) : "",
    createdAt: Number.isFinite(Number(src.createdAt)) && Number(src.createdAt) > 0 ? Number(src.createdAt) : 0,
  };
}

export function defaultState() {
  return {
    rev: 0,
    updatedAt: Date.now(),
    meta: { event: "Practice Hub", gameNo: 1, centerImage: "", centerBg: "", patch: "26.20", sponsors: [], draftVersion: "v26" },
    teams: {
      blue: { name: "BLUE", coach: "", logo: "", banColor: "#0ac8b9", picks: emptySlots(), bans: emptySlots() },
      red: { name: "RED", coach: "", logo: "", banColor: "#e06a63", picks: emptySlots(), bans: emptySlots() },
    },
    clock: { baseMs: 0, startedAt: null },
    objectives: OBJECTIVE_DEFS.map((def) => ({
      ...def,
      kills: 0,
      killTimes: [],
      killWallTimes: [],
      killSides: [],
      dragonTypes: [],
    })),
    dragonType: "infernal",
    timer: { durationMs: 30000, baseMs: 30000, remainingMs: 30000, endsAt: null, running: false },
    draft: { step: 0 },
    score: { blue: 0, red: 0, bestOf: 5 },
    show: { draft: true, game: true, bracket: true, postgame: true },
    isDraftLocked: false,
    championStats: {},
    casters: defaultCasters(),
    tournament: tournamentOf({}),
    tournaments: [],
  };
}

export function normalizeState(input) {
  const base = defaultState();
  if (!input || typeof input !== "object") return base;

  const gameNo = Number(input.meta?.gameNo);
  return {
    rev: Number.isFinite(Number(input.rev)) ? Number(input.rev) : 0,
    updatedAt: Number(input.updatedAt) || Date.now(),
    meta: {
      event: typeof input.meta?.event === "string" ? input.meta.event.slice(0, 40) : base.meta.event,
      gameNo: Number.isFinite(gameNo) && gameNo > 0 ? Math.floor(gameNo) : 1,
      centerImage:
        typeof input.meta?.centerImage === "string" && ICON_PATH.test(input.meta.centerImage)
          ? input.meta.centerImage
          : "",
      centerBg:
        typeof input.meta?.centerBg === "string" && ICON_PATH.test(input.meta.centerBg)
          ? input.meta.centerBg
          : "",
      patch: typeof input.meta?.patch === "string" ? input.meta.patch.slice(0, 12) : base.meta.patch,
      sponsors: (Array.isArray(input.meta?.sponsors) ? input.meta.sponsors : [])
        .filter((url) => typeof url === "string" && ICON_PATH.test(url))
        .slice(0, 4),
      draftVersion: input.meta?.draftVersion === "classic" ? "classic" : "v26",
    },
    teams: {
      blue: team(input.teams?.blue, base.teams.blue),
      red: team(input.teams?.red, base.teams.red),
    },
    clock: {
      baseMs: Math.max(0, Number(input.clock?.baseMs) || 0),
      startedAt: Number(input.clock?.startedAt) || null,
    },
    timer: timerOf(input.timer),
    draft: { step: draftStepOf(input.draft?.step) },
    score: scoreOf(input.score),
    show: {
      draft: input.show?.draft !== false,
      game: input.show?.game !== false,
      bracket: input.show?.bracket !== false,
      postgame: input.show?.postgame !== false,
    },
    isDraftLocked: Boolean(input.isDraftLocked),
    seriesNumber: Number.isFinite(Number(input.seriesNumber)) ? Math.max(1, Math.floor(Number(input.seriesNumber))) : 1,
    gameNumber: Number.isFinite(Number(input.gameNumber)) ? Math.max(1, Math.floor(Number(input.gameNumber))) : 1,
    postgame: input.postgame && typeof input.postgame === "object" && !Array.isArray(input.postgame) ? input.postgame : {},
    selectedMatchId: typeof input.selectedMatchId === "string" ? input.selectedMatchId.slice(0, 40) : "",
    matchGames: input.matchGames && typeof input.matchGames === "object" && !Array.isArray(input.matchGames) ? input.matchGames : {},
    casters: castersOf(input.casters),
    dragonType: DRAGON_TYPES.some((d) => d.id === input.dragonType) ? input.dragonType : base.dragonType,
    objectives: base.objectives.map((def) => {
      const found = (Array.isArray(input.objectives) ? input.objectives : []).find((o) => o && o.id === def.id);
      const kills = Math.max(0, Math.min(def.maxKills, Math.floor(Number(found?.kills) || 0)));
      // Game time of each kill. The next spawn starts one respawn interval after a kill.
      const killTimes = (Array.isArray(found?.killTimes) ? found.killTimes : [])
        .map((t) => Math.max(0, Math.round(Number(t) || 0)))
        .slice(0, kills);
      // Real clock time (ms) of each kill. Used for the short dragon buff bar.
      const killWallTimes = (Array.isArray(found?.killWallTimes) ? found.killWallTimes : [])
        .map((t) => Math.max(0, Math.round(Number(t) || 0)))
        .slice(0, kills);
      // Team that got each kill: "blue", "red" or "" when not known.
      const killSides = (Array.isArray(found?.killSides) ? found.killSides : [])
        .map((side) => (side === "blue" || side === "red" ? side : ""))
        .slice(0, kills);
      // Dragon type of each dragon kill.
      const dragonTypes = (Array.isArray(found?.dragonTypes) ? found.dragonTypes : [])
        .map((type) => (def.id === "dragon" && DRAGON_TYPES.some((d) => d.id === type) ? type : ""))
        .slice(0, kills);
      while (killWallTimes.length < kills) killWallTimes.push(0);
      while (killSides.length < kills) killSides.push("");
      while (dragonTypes.length < kills) dragonTypes.push("");
      return { ...def, kills, killTimes, killWallTimes, killSides, dragonTypes };
    }),
    championStats: championStatsOf(input.championStats),
    tournament: tournamentOf(input.tournament),
    // Saved copies of the other tournaments, with their own champion stats.
    tournaments: (Array.isArray(input.tournaments) ? input.tournaments : []).slice(0, 50).map((entry) => ({
      ...tournamentOf(entry),
      championStats: championStatsOf(entry?.championStats),
    })),
  };
}

export function gameMs(clock, now = Date.now()) {
  const base = Math.max(0, Number(clock?.baseMs) || 0);
  const startedAt = Number(clock?.startedAt) || null;
  return base + (startedAt ? Math.max(0, now - startedAt) : 0);
}

export function scoreOf(input) {
  const bestOf = [1, 3, 5, 7].includes(Number(input?.bestOf)) ? Number(input.bestOf) : 5;
  const need = Math.ceil(bestOf / 2);
  const clamp = (value) => Math.max(0, Math.min(need, Math.floor(Number(value) || 0)));
  return { blue: clamp(input?.blue), red: clamp(input?.red), bestOf };
}

function timerOf(input) {
  const durationMs = Math.min(600000, Math.max(1000, Number(input?.durationMs) || 30000));
  // The picked draft length. The bar uses 60 s for the pick-switch phase at the end.
  const baseMs = Math.min(600000, Math.max(1000, Number(input?.baseMs) || durationMs));
  const rawRemaining = Number(input?.remainingMs);
  const remainingMs = Number.isFinite(rawRemaining)
    ? Math.min(durationMs, Math.max(0, rawRemaining))
    : durationMs;
  return {
    durationMs,
    baseMs,
    remainingMs,
    running: Boolean(input?.running),
    endsAt: Number(input?.endsAt) || null,
  };
}

// Time for one draft step. The last step (switch phase) gives 60 s to change picks.
export const PICK_SWITCH_MS = 60000;

export function draftStepMs(step, timer) {
  if (draftStepOf(step) === DRAFT_SEQUENCE.length - 1) return PICK_SWITCH_MS;
  const base = Math.floor(Number(timer?.baseMs));
  const ms = Number.isFinite(base) && base > 0 ? base : 30000;
  return Math.min(600000, Math.max(1000, ms));
}

// The bar only counts down after "Start the game". Until then it shows the full time.</dev>
export function timerRemaining(timer, now = Date.now()) {
  const endsAt = Number(timer?.endsAt) || null;
  if (timer?.running && endsAt) return Math.max(0, endsAt - now);
  const remaining = Number(timer?.remainingMs);
  if (Number.isFinite(remaining)) return Math.max(0, remaining);
  return Math.max(0, Number(timer?.durationMs) || 0);
}

export function clockText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Next spawn time in game ms. After a kill the clock restarts, so a dragon that
// lives 2 min extra moves the next spawn 2 min later too.
export function nextSpawnMs(obj) {
  const times = Array.isArray(obj.killTimes) ? obj.killTimes : [];
  const last = times.length ? times[times.length - 1] : null;
  if (last === null) return obj.firstSpawnSec * 1000;
  return Math.max(obj.firstSpawnSec * 1000, last + obj.respawnSec * 1000);
}

export function nextSpawnSec(obj) {
  return nextSpawnMs(obj) / 1000;
}

// Elder dragon spawns at 19:00. After a kill it restarts with its own timer.
export function spawnTimeMs(obj) {
  return nextSpawnMs(obj);
}

export function objectiveStatus(obj, ms, ctx = {}) {
  // In Wild Rift the Baron pit is empty until the Rift Herald is killed.
  if (obj.id === "baron" && !ctx.heraldKilled) return { kind: "hidden", label: "AFTER RIFT HERALD" };
  // In Wild Rift 3 dragons spawn, and Elder comes only after the third one.
  if (obj.id === "elder" && !ctx.dragonsDone) return { kind: "hidden", label: "AFTER 3 DRAGONS" };
  if (obj.kills >= obj.maxKills) return { kind: "gone", label: "GONE" };
  const sec = ms / 1000;
  const next = spawnTimeMs(obj) / 1000;
  // The dragon leaves the pit at 18:30, so a later spawn never happens.
  if (obj.despawnSec && (sec >= obj.despawnSec || next >= obj.despawnSec)) {
    return { kind: "gone", label: "GONE" };
  }
  if (sec < next) {
    return { kind: obj.kills > 0 ? "waiting" : "pre", nextInMs: (next - sec) * 1000, label: `SPAWN ${clockText((next - sec) * 1000)}` };
  }
  return { kind: "alive", label: "ALIVE" };
}

export function parseClock(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const parts = raw.split(":");
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0 || s >= 60) return null;
    return Math.round((m * 60 + s) * 1000);
  }
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : null;
}
