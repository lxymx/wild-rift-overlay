import champions from "./champions.json";

const normalize = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const byName = new Map(champions.map((champ) => [normalize(champ.name), champ]));

export const CHAMPION_NAMES = champions.map((champ) => champ.name);

// kind: "splash" for the wide centered splash art, "square" for the icon.
export function championIcon(name, kind = "square") {
  const champ = byName.get(normalize(name));
  if (!champ) return "";
  return kind === "splash" ? champ.splash : champ.square;
}
