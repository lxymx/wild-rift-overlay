// Global preset teams library. Kept in its own localStorage key, separate
// from the official and Test Mode state.

export const PRESET_TEAMS_KEY = "overlay_hub_preset_teams";
export const ROSTER_ROLES = ["Baron / Top", "Jungle", "Mid", "Dragon / ADC", "Support"];
const HEX = /^#[0-9a-fA-F]{6}$/;
const TEAM_COLORS = ["#266bc5", "#da1010", "#0ac8b9", "#7b2ff7", "#e6a817", "#2e9e5b", "#d4552d", "#9b59b6"];

export function newPresetId() {
  return `p${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}

export function emptyPresetTeam() {
  return {
    id: "",
    name: "",
    tag: "",
    logo: "",
    color: "#266bc5",
    region: "",
    coach: "",
    players: ROSTER_ROLES.map((role) => ({ ign: "", role })),
  };
}

export function normalizePreset(raw, index = 0) {
  const src = raw && typeof raw === "object" ? raw : {};
  const rawPlayers = Array.isArray(src.players) ? src.players : [];
  const players = ROSTER_ROLES.map((role, i) => {
    const p = rawPlayers[i];
    if (typeof p === "string") return { ign: p.slice(0, 16), role };
    return {
      ign: typeof p?.ign === "string" ? p.ign.slice(0, 16) : "",
      role: typeof p?.role === "string" && p.role ? p.role.slice(0, 20) : role,
    };
  });
  const logo = typeof src.logo === "string" ? src.logo.trim().slice(0, 300000) : "";
  return {
    id: typeof src.id === "string" && src.id ? src.id.slice(0, 32) : newPresetId(),
    name: typeof src.name === "string" ? src.name.slice(0, 24) : "",
    tag: typeof src.tag === "string" ? src.tag.toUpperCase().slice(0, 4) : "",
    logo,
    color: typeof src.color === "string" && HEX.test(src.color) ? src.color : TEAM_COLORS[index % TEAM_COLORS.length],
    region: typeof src.region === "string" ? src.region.slice(0, 24) : "",
    coach: typeof src.coach === "string" ? src.coach.slice(0, 24) : "",
    players,
  };
}

export function loadPresetTeams() {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = JSON.parse(localStorage.getItem(PRESET_TEAMS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 200).map((p, i) => normalizePreset(p, i));
  } catch {
    return [];
  }
}

export function savePresetTeams(list) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(PRESET_TEAMS_KEY, JSON.stringify(Array.isArray(list) ? list.slice(0, 200) : []));
  } catch {
    /* storage is full or blocked; keep the in-memory list */
  }
}

// Copy a preset into a tournament team. Always a fresh copy, so edits in one
// tournament never change the saved preset or another tournament.
export function presetToTeam(preset) {
  const players = ROSTER_ROLES.map((_, i) => {
    const p = preset?.players?.[i];
    const ign = typeof p === "string" ? p : (p?.ign || "");
    return ign.slice(0, 16);
  });
  return {
    name: String(preset?.name || "").slice(0, 24),
    tag: String(preset?.tag || "").toUpperCase().slice(0, 4),
    color: HEX.test(preset?.color || "") ? preset.color : "#266bc5",
    logo: String(preset?.logo || ""),
    region: String(preset?.region || "").slice(0, 24),
    coach: String(preset?.coach || "").slice(0, 24),
    players,
  };
}

// A tournament already has this preset when a team has the same tag, or the
// same name when the tag is empty.
export function presetInTeams(preset, teams) {
  const list = Array.isArray(teams) ? teams : [];
  const tag = String(preset?.tag || "").toUpperCase();
  const name = String(preset?.name || "").toLowerCase();
  return list.some((team) => {
    if (!team) return false;
    if (tag && String(team.tag || "").toUpperCase() === tag) return true;
    return !tag && name !== "" && String(team.name || "").toLowerCase() === name;
  });
}
