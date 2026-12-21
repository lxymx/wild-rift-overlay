// shared/state.js
const DRAGON_TYPES = [
	{
		id: "infernal",
		name: "Infernal",
		icon: "/objectives/infernaldrake.png",
		color: "#ff5b2e",
		buff: "Grants 4% Attack Damage and Ability Power to the team what slays it."
	},
	{
		id: "ocean",
		name: "Ocean",
		icon: "/objectives/oceandrake.png",
		color: "#2aa9a2",
		buff: "The team that slays it restore 2.8% of their missing health every 5 seconds"
	},
	{
		id: "mountain",
		name: "Mountain",
		icon: "/objectives/mountainedrake.png",
		color: "#c9854a",
		buff: "Grants 4+3% Armor and Magic Resist to the team that slays it."
	}
];
const OBJECTIVE_DEFS = [
	{
		id: "dragon",
		name: "Dragon",
		short: "DR",
		icon: "/objectives/dragon.png",
		firstSpawnSec: 360,
		respawnSec: 255,
		despawnSec: 1110,
		maxKills: 3,
		color: "#ff5b2e"
	},
	{
		id: "herald",
		name: "Rift Herald",
		short: "RH",
		icon: "/objectives/riftherald.png",
		firstSpawnSec: 360,
		respawnSec: 240,
		despawnSec: 690,
		maxKills: 1,
		color: "#a874f0"
	},
	{
		id: "baron",
		name: "Baron",
		short: "BN",
		icon: "/objectives/baronnashor.png",
		firstSpawnSec: 660,
		respawnSec: 210,
		maxKills: 99,
		color: "#9d5cf0"
	},
	{
		id: "elder",
		name: "Elder",
		short: "ED",
		icon: "/objectives/elderdrake.png",
		firstSpawnSec: 1140,
		respawnSec: 270,
		maxKills: 99,
		color: "#7f9dff"
	}
];
const DRAFT_SEQUENCE = [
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
	["red", "pick"]
].map(([side, phase]) => ({
	side,
	phase
}));
function draftStepOf(value) {
	const step = Math.floor(Number(value) || 0);
	return Math.max(0, Math.min(DRAFT_SEQUENCE.length - 1, step));
}
const SLOTS = 5;
const ICON_PATH = /^\/(icons|champions)\/[A-Za-z0-9._-]+$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
function emptySlot() {
	return {
		name: "",
		icon: "",
		player: "",
		locked: false
	};
}
function emptySlots() {
	return Array.from({ length: SLOTS }, () => emptySlot());
}
function slot(input) {
	if (typeof input === "string") return {
		name: input.slice(0, 24),
		icon: "",
		player: "",
		locked: false
	};
	return {
		name: typeof input?.name === "string" ? input.name.slice(0, 24) : "",
		icon: typeof input?.icon === "string" && ICON_PATH.test(input.icon) ? input.icon : "",
		player: typeof input?.player === "string" ? input.player.slice(0, 16) : "",
		locked: Boolean(input?.locked)
	};
}
function championKey(name) {
	return String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function championStatsOf(input) {
	const out = {};
	if (!input || typeof input !== "object") return out;
	const count = (value) => Math.max(0, Math.min(1e6, Math.floor(Number(value) || 0)));
	for (const [key, value] of Object.entries(input).slice(0, 400)) {
		const k = championKey(key).slice(0, 32);
		if (!k || !value || typeof value !== "object") continue;
		out[k] = {
			picks: count(value.picks),
			bans: count(value.bans),
			wins: count(value.wins),
			losses: count(value.losses)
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
		bans: slots(input?.bans)
	};
}
const TEAM_COLORS = [
	"#266bc5",
	"#da1010",
	"#0ac8b9",
	"#7b2ff7",
	"#e6a817",
	"#2e9e5b",
	"#d4552d",
	"#9b59b6"
];
function emptyTournamentTeam(index = 0) {
	return {
		name: "",
		color: TEAM_COLORS[index % TEAM_COLORS.length],
		logo: "",
		coach: "",
		players: [
			"",
			"",
			"",
			"",
			""
		]
	};
}
function autoPlayInGroups(teamCount) {
	const count = Math.max(1, Math.ceil(teamCount / 4));
	return Array.from({ length: count }, (_, g) => Array.from({ length: 4 }, (_, s) => {
		const idx = g * 4 + s;
		return idx < teamCount ? idx : -1;
	}));
}
function teamIndexOf(value, teamCount) {
	const n = Math.floor(Number(value));
	return Number.isFinite(n) && n >= 0 && n < teamCount ? n : -1;
}
const STAGE_FORMATS = {
	playIns: [
		"single",
		"double",
		"other"
	],
	group: [
		"single",
		"double",
		"swiss",
		"other"
	],
	swiss: [
		"single",
		"double",
		"swiss",
		"other"
	],
	playoffs: [
		"single",
		"double",
		"other"
	]
};
const STAGE_DEFAULT_FORMAT = {
	playIns: "single",
	group: "swiss",
	swiss: "swiss",
	playoffs: "single"
};
function stageOf(input, key, legacyElimination) {
	const raw = input && typeof input === "object" ? input[key] : void 0;
	const isObj = raw && typeof raw === "object";
	const on = isObj ? Boolean(raw.on) : Boolean(raw);
	let format = STAGE_DEFAULT_FORMAT[key];
	if (isObj && STAGE_FORMATS[key].includes(raw.format)) format = raw.format;
	else if (!isObj && legacyElimination === "double") format = "double";
	const other = isObj && typeof raw.other === "string" ? raw.other.slice(0, 40) : "";
	return {
		on,
		format,
		other
	};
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
		if (Array.isArray(raw.sources)) entry.sources = raw.sources.slice(0, 8).map((v) => (Number.isInteger(v) && v >= 0 ? Math.min(63, v) : -1));
		out[key] = entry;
	}
	return out;
}
function scheduleOverlayOf(input) {
	const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
	const selected = (Array.isArray(src.selected) ? src.selected : []).filter((id) => typeof id === "string" && id).slice(0, 64).map((id) => id.slice(0, 24));
	return {
		selected: Array.from(new Set(selected)),
		title: typeof src.title === "string" ? src.title.slice(0, 60) : "",
		tagline: typeof src.tagline === "string" ? src.tagline.slice(0, 60) : "",
		accentColor: typeof src.accentColor === "string" && HEX.test(src.accentColor) ? src.accentColor : "",
		accentMode: src.accentMode === "gradient" ? "gradient" : "solid",
		accentColor2: typeof src.accentColor2 === "string" && HEX.test(src.accentColor2) ? src.accentColor2 : ""
	};
}
function defaultCasters() {
	return {
		on: false,
		idleMode: "bar",
		autoHide: 0,
		accent: "#2563EB",
		logo: "",
		shownAt: 0,
		casters: Array.from({ length: 3 }, () => ({
			role: "",
			name: "",
			social: ""
		}))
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
		autoHide: [
			0,
			8,
			10,
			15
		].includes(autoHide) ? autoHide : 0,
		layout: [1, 2, 3].includes(layout) ? layout : 0,
		accent: typeof src.accent === "string" && HEX.test(src.accent) ? src.accent : "#2563EB",
		logo: casterLogo(src.logo),
		shownAt: Number.isFinite(Number(src.shownAt)) ? Math.max(0, Number(src.shownAt)) : 0,
		casters: Array.from({ length: 3 }, (_, i) => {
			const p = list[i] && typeof list[i] === "object" ? list[i] : {};
			return {
				role: typeof p.role === "string" ? p.role.slice(0, 20) : "",
				name: typeof p.name === "string" ? p.name.slice(0, 28) : "",
				social: typeof p.social === "string" ? p.social.slice(0, 24) : ""
			};
		})
	};
}
function tournamentOf(input) {
	const src = input && typeof input === "object" ? input : {};
	const mode = src.mode === "test" || src.mode === "tournament" ? src.mode : "";
	const rawCount = Math.floor(Number(src.teamCount));
	const teamCount = Number.isFinite(rawCount) ? Math.max(2, Math.min(32, rawCount)) : 8;
	const rawTeams = Array.isArray(src.teams) ? src.teams : [];
	const teams = Array.from({ length: teamCount }, (_, i) => {
		const t = rawTeams[i] && typeof rawTeams[i] === "object" ? rawTeams[i] : {};
		const fallback = emptyTournamentTeam(i);
		return {
			name: typeof t.name === "string" ? t.name.slice(0, 24) : "",
			tag: typeof t.tag === "string" ? t.tag.slice(0, 4).toUpperCase() : "",
			color: typeof t.color === "string" && HEX.test(t.color) ? t.color : fallback.color,
			logo: typeof t.logo === "string" && ICON_PATH.test(t.logo) ? t.logo : "",
			region: typeof t.region === "string" ? t.region.slice(0, 24) : "",
			coach: typeof t.coach === "string" ? t.coach.slice(0, 24) : "",
			players: Array.from({ length: 5 }, (_, p) => typeof t.players?.[p] === "string" ? t.players[p].slice(0, 16) : "")
		};
	});
	const defaultGroups = autoPlayInGroups(teamCount);
	const rawGroups = Array.isArray(src.playIns?.groups) ? src.playIns.groups : null;
	const groups = Array.from({ length: defaultGroups.length }, (_, g) => {
		const stored = Array.isArray(rawGroups?.[g]) ? rawGroups[g] : null;
		return Array.from({ length: 4 }, (_, s) => stored ? teamIndexOf(stored[s], teamCount) : defaultGroups[g][s]);
	});
	const advanceRaw = Math.floor(Number(src.playIns?.advance));
	const advance = Number.isFinite(advanceRaw) ? Math.max(1, Math.min(3, advanceRaw)) : 2;
	const schedule = (Array.isArray(src.schedule) ? src.schedule : []).slice(0, 64).map((m, i) => {
		const raw = m && typeof m === "object" ? m : {};
		const bestOf = [
			3,
			5,
			7
		].includes(Number(raw.bestOf)) ? Number(raw.bestOf) : 5;
		return {
			id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 24) : `m${i + 1}`,
			date: typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : "",
			time: typeof raw.time === "string" && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : "",
			teamA: teamIndexOf(raw.teamA, teamCount),
			teamB: teamIndexOf(raw.teamB, teamCount),
			bestOf,
			stage: [
				"playIns",
				"group",
				"swiss",
				"playoffs"
			].includes(raw.stage) ? raw.stage : "",
			status: ["UPCOMING", "LIVE", "COMPLETED"].includes(raw.status) ? raw.status : "UPCOMING",
			winner: Number.isInteger(raw.winner) ? raw.winner : -1,
			finalScore: typeof raw.finalScore === "string" ? raw.finalScore.slice(0, 12) : ""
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
			playoffs: stageOf(src.stages, "playoffs", src.elimination)
		},
		bracketManual: (src.bracketManual && typeof src.bracketManual === "object") ? src.bracketManual : {},
		pipeline: pipelineOf(src.pipeline),
		scheduleOverlay: scheduleOverlayOf(src.scheduleOverlay),
		teamCount,
		teams,
		schedule,
		playIns: {
			advance,
			groups
		},
		currentMatchId: typeof src.currentMatchId === "string" ? src.currentMatchId.slice(0, 24) : "",
		createdAt: Number.isFinite(Number(src.createdAt)) && Number(src.createdAt) > 0 ? Number(src.createdAt) : 0
	};
}
function defaultState() {
	return {
		rev: 0,
		updatedAt: Date.now(),
		seriesNumber: 1,
		gameNumber: 1,
		meta: {
			event: "Practice Hub",
			gameNo: 1,
			centerImage: "",
			centerBg: "",
			patch: "26.20",
			sponsors: []
		},
		teams: {
			blue: {
				name: "BLUE",
				coach: "",
				logo: "",
				banColor: "#0ac8b9",
				picks: emptySlots(),
				bans: emptySlots()
			},
			red: {
				name: "RED",
				coach: "",
				logo: "",
				banColor: "#e06a63",
				picks: emptySlots(),
				bans: emptySlots()
			}
		},
		clock: {
			baseMs: 0,
			startedAt: null
		},
		objectives: OBJECTIVE_DEFS.map((def) => ({
			...def,
			kills: 0,
			killTimes: [],
			killWallTimes: [],
			killSides: [],
			dragonTypes: []
		})),
		dragonType: "infernal",
		timer: {
			durationMs: 3e4,
			baseMs: 3e4,
			remainingMs: 3e4,
			endsAt: null,
			running: false
		},
		draft: { step: 0 },
		score: {
			blue: 0,
			red: 0,
			bestOf: 5
		},
		show: {
			draft: true,
			game: true
		},
		isDraftLocked: false,
		championStats: {},
		casters: defaultCasters(),
		tournament: tournamentOf({}),
		tournaments: []
	};
}
function normalizeState(input) {
	const base = defaultState();
	if (!input || typeof input !== "object") return base;
	const gameNo = Number(input.meta?.gameNo);
	return {
		rev: Number.isFinite(Number(input.rev)) ? Number(input.rev) : 0,
		updatedAt: Number(input.updatedAt) || Date.now(),
		meta: {
			event: typeof input.meta?.event === "string" ? input.meta.event.slice(0, 40) : base.meta.event,
			gameNo: Number.isFinite(gameNo) && gameNo > 0 ? Math.floor(gameNo) : 1,
			centerImage: typeof input.meta?.centerImage === "string" && ICON_PATH.test(input.meta.centerImage) ? input.meta.centerImage : "",
			centerBg: typeof input.meta?.centerBg === "string" && ICON_PATH.test(input.meta.centerBg) ? input.meta.centerBg : "",
			patch: typeof input.meta?.patch === "string" ? input.meta.patch.slice(0, 12) : base.meta.patch,
			sponsors: (Array.isArray(input.meta?.sponsors) ? input.meta.sponsors : []).filter((url) => typeof url === "string" && ICON_PATH.test(url)).slice(0, 4)
		},
		teams: {
			blue: team(input.teams?.blue, base.teams.blue),
			red: team(input.teams?.red, base.teams.red)
		},
		clock: {
			baseMs: Math.max(0, Number(input.clock?.baseMs) || 0),
			startedAt: Number(input.clock?.startedAt) || null
		},
		timer: timerOf(input.timer),
		draft: { step: draftStepOf(input.draft?.step) },
		score: scoreOf(input.score),
		show: {
			draft: input.show?.draft !== false,
			game: input.show?.game !== false,
			bracket: input.show?.bracket !== false,
			postgame: input.show?.postgame !== false
		},
		isDraftLocked: Boolean(input.isDraftLocked),
		seriesNumber: Number.isFinite(Number(input.seriesNumber)) ? Math.max(1, Math.floor(Number(input.seriesNumber))) : 1,
		gameNumber: Number.isFinite(Number(input.gameNumber)) ? Math.max(1, Math.floor(Number(input.gameNumber))) : 1,
		postgame: (input.postgame && typeof input.postgame === "object") ? input.postgame : {},
		selectedMatchId: typeof input.selectedMatchId === "string" ? input.selectedMatchId.slice(0, 40) : "",
		matchGames: (input.matchGames && typeof input.matchGames === "object" && !Array.isArray(input.matchGames)) ? input.matchGames : {},
		dragonType: DRAGON_TYPES.some((d) => d.id === input.dragonType) ? input.dragonType : base.dragonType,
		objectives: base.objectives.map((def) => {
			const found = (Array.isArray(input.objectives) ? input.objectives : []).find((o) => o && o.id === def.id);
			const kills = Math.max(0, Math.min(def.maxKills, Math.floor(Number(found?.kills) || 0)));
			const killTimes = (Array.isArray(found?.killTimes) ? found.killTimes : []).map((t) => Math.max(0, Math.round(Number(t) || 0))).slice(0, kills);
			const killWallTimes = (Array.isArray(found?.killWallTimes) ? found.killWallTimes : []).map((t) => Math.max(0, Math.round(Number(t) || 0))).slice(0, kills);
			const killSides = (Array.isArray(found?.killSides) ? found.killSides : []).map((side) => side === "blue" || side === "red" ? side : "").slice(0, kills);
			const dragonTypes = (Array.isArray(found?.dragonTypes) ? found.dragonTypes : []).map((type) => def.id === "dragon" && DRAGON_TYPES.some((d) => d.id === type) ? type : "").slice(0, kills);
			while (killWallTimes.length < kills) killWallTimes.push(0);
			while (killSides.length < kills) killSides.push("");
			while (dragonTypes.length < kills) dragonTypes.push("");
			return {
				...def,
				kills,
				killTimes,
				killWallTimes,
				killSides,
				dragonTypes
			};
		}),
		championStats: championStatsOf(input.championStats),
		casters: castersOf(input.casters),
		tournament: tournamentOf(input.tournament),
		tournaments: (Array.isArray(input.tournaments) ? input.tournaments : []).slice(0, 50).map((entry) => ({
			...tournamentOf(entry),
			championStats: championStatsOf(entry?.championStats)
		}))
	};
}
function scoreOf(input) {
	const bestOf = [
		3,
		5,
		7
	].includes(Number(input?.bestOf)) ? Number(input.bestOf) : 5;
	const need = Math.ceil(bestOf / 2);
	const clamp = (value) => Math.max(0, Math.min(need, Math.floor(Number(value) || 0)));
	return {
		blue: clamp(input?.blue),
		red: clamp(input?.red),
		bestOf
	};
}
function timerOf(input) {
	const durationMs = Math.min(6e5, Math.max(1e3, Number(input?.durationMs) || 3e4));
	const baseMs = Math.min(6e5, Math.max(1e3, Number(input?.baseMs) || durationMs));
	const rawRemaining = Number(input?.remainingMs);
	return {
		durationMs,
		baseMs,
		remainingMs: Number.isFinite(rawRemaining) ? Math.min(durationMs, Math.max(0, rawRemaining)) : durationMs,
		running: Boolean(input?.running),
		endsAt: Number(input?.endsAt) || null
	};
}
// worker.js
const KEY = "live";
const POLL_MS = 1500;
async function setup(env) {
	await env.DB.prepare("CREATE TABLE IF NOT EXISTS state (id TEXT PRIMARY KEY, json TEXT NOT NULL, rev INTEGER NOT NULL)").run();
}
async function readState(env, key) {
	await setup(env);
	const row = await env.DB.prepare("SELECT json FROM state WHERE id = ?").bind(key).first();
	if (!row) return defaultState();
	try {
		return normalizeState(JSON.parse(row.json));
	} catch {
		return defaultState();
	}
}
async function writeState(env, state, key) {
	await setup(env);
	await env.DB.prepare("INSERT INTO state (id, json, rev) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, rev = excluded.rev").bind(key, JSON.stringify(state), state.rev).run();
}
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json",
			"Cache-Control": "no-store"
		}
	});
}
var worker_default = { async fetch(request, env) {
	const url = new URL(request.url);
	const KEY = url.searchParams.get("mode") === "test" ? "overlay_hub_test_state" : "live";
	if (url.pathname === "/api/state") {
		if (request.method === "POST") {
			const body = await request.json().catch(() => null);
			if (!body || typeof body !== "object") return json({ error: "Bad JSON." }, 400);
			const current = await readState(env, KEY);
			const next = normalizeState({
				...body,
				rev: (current.rev || 0) + 1,
				updatedAt: Date.now()
			});
			await writeState(env, next, KEY);
			return json({
				ok: true,
				rev: next.rev
			});
		}
		return json(await readState(env, KEY));
	}
	if (url.pathname === "/api/events") {
		const encoder = new TextEncoder();
		let closed = false;
		const send = (controller, state) => controller.enqueue(encoder.encode(`data: ${JSON.stringify({
			state,
			serverNow: Date.now()
		})}\n\n`));
		const stream = new ReadableStream({
			async start(controller) {
				controller.enqueue(encoder.encode("retry: 2000\n"));
				let last = -1;
				const tick = async () => {
					if (closed) return;
					try {
						const state = await readState(env, KEY);
						if (state.rev !== last) {
							last = state.rev;
							send(controller, state);
						}
					} catch {}
				};
				await tick();
				const timer = setInterval(tick, POLL_MS);
				request.signal.addEventListener("abort", () => {
					closed = true;
					clearInterval(timer);
				});
			},
			cancel() {
				closed = true;
			}
		});
		return new Response(stream, { headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache, no-transform",
			"X-Accel-Buffering": "no"
		} });
	}
	if (url.pathname === "/api/icon") return json({ error: "Icon upload is off in the demo." }, 503);
	return env.ASSETS.fetch(request);
} };
export { worker_default as default };
