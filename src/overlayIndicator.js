export function matchIndicator(state) {
  const t = state?.tournament || {};
  const matchId = state?.selectedMatchId || t.currentMatchId || "";
  const schedule = Array.isArray(t.schedule) ? t.schedule : [];
  const match = schedule.find((m) => m.id === matchId);
  const tagOf = (idx, fallbackName) => {
    const team = Array.isArray(t.teams) ? t.teams[idx] : null;
    return team?.tag || (team?.name || fallbackName || "TBD").slice(0, 4).toUpperCase();
  };
  const blueTag = match ? tagOf(match.teamA, state?.teams?.blue?.name) : (state?.teams?.blue?.name || "BLUE").slice(0, 4).toUpperCase();
  const redTag = match ? tagOf(match.teamB, state?.teams?.red?.name) : (state?.teams?.red?.name || "RED").slice(0, 4).toUpperCase();
  const gameNo = state?.gameNumber || 1;
  return `GAME ${gameNo} · ${blueTag} vs ${redTag}`;
}
