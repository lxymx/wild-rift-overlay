import { useLiveState } from "./useLiveState.js";

const ROLES = ["Top", "Jungle", "Mid", "Dragon", "Support"];

function RoleIcon({ index }) {
  const icons = [
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" strokeWidth="2"><path d="M4 20 L12 4 L20 20 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" strokeWidth="2"><circle cx="12" cy="12" r="8" /><path d="M12 4 V20 M4 12 H20" /></svg>,
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" strokeWidth="2"><rect x="6" y="6" width="12" height="12" /></svg>,
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" strokeWidth="2"><path d="M4 12 C4 6 20 6 20 12 C20 18 4 18 4 12 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" strokeWidth="2"><path d="M12 3 L15 9 L21 9 L16 13 L18 19 L12 15 L6 19 L8 13 L3 9 L9 9 Z" /></svg>,
  ];
  return <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", filter: "drop-shadow(0 0 2px #000)" }}>{icons[index]}</span>;
}

export default function PostGameOverlay() {
  const { state } = useLiveState();
  if (!state) return null;

  const pg = state.postgame || {};
  const blue = pg.blue || {};
  const red = pg.red || {};
  const bluePlayers = Array.isArray(blue.players) ? blue.players : [];
  const redPlayers = Array.isArray(red.players) ? red.players : [];
  const blueBans = Array.isArray(blue.bans) ? blue.bans : [];
  const redBans = Array.isArray(red.bans) ? red.bans : [];

  const damages = [];
  for (let i = 0; i < 5; i++) {
    damages.push(Number(bluePlayers[i]?.damage) || 0);
    damages.push(Number(redPlayers[i]?.damage) || 0);
  }
  const maxDamage = Math.max(1, ...damages);

  const centerLogo = pg.centerLogo || state.tournament?.logo || "";

  const stats = [
    { label: "KDA", blue: blue.stats?.kda || "0/0/0", red: red.stats?.kda || "0/0/0" },
    { label: "GOLD", blue: blue.stats?.gold || "0", red: red.stats?.gold || "0" },
    { label: "TOWERS", blue: blue.stats?.towers || "0", red: red.stats?.towers || "0" },
    { label: "RIFT HERALDS", blue: blue.stats?.riftHeralds || "0", red: red.stats?.riftHeralds || "0" },
    { label: "DRAGONS", blue: blue.stats?.dragons || "0", red: red.stats?.dragons || "0" },
    { label: "BARONS", blue: blue.stats?.barons || "0", red: red.stats?.barons || "0" },
    { label: "ELDER DRAGONS", blue: blue.stats?.elderDragons || "0", red: red.stats?.elderDragons || "0" },
  ];

  const shadow = "0 2px 4px rgba(0,0,0,0.8)";

  return (
    <div style={{ width: 1920, height: 1080, overflow: "hidden", background: "transparent", color: "#fff", fontFamily: '"Compacta Std Bold", Compacta, sans-serif' }}>
      {/* Top header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 60, padding: "20px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {blue.logo ? <img src={blue.logo} alt="" style={{ width: 80, height: 80, objectFit: "contain" }} /> : null}
          <span style={{ fontSize: 64, textShadow: shadow }}>{blue.tag || "BLUE"} {blue.result || "LOSS"}</span>
          <span style={{ fontSize: 64, textShadow: shadow }}>{blue.score ?? 0}</span>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 20, letterSpacing: 3, textShadow: shadow }}>GAME TIME</div>
          <div style={{ fontSize: 64, textShadow: shadow }}>{blue.gameTime || red.gameTime || "00:00"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontSize: 64, textShadow: shadow }}>{red.score ?? 0}</span>
          <span style={{ fontSize: 64, textShadow: shadow }}>{red.tag || "RED"} {red.result || "WIN"}</span>
          {red.logo ? <img src={red.logo} alt="" style={{ width: 80, height: 80, objectFit: "contain" }} /> : null}
        </div>
      </div>

      {/* Two columns */}
      <div style={{ display: "flex", gap: 40, padding: "0 80px", height: 900 }}>
        {/* Left: Damage Deal */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ textAlign: "center", fontSize: 34, letterSpacing: 6, marginBottom: 10, textShadow: shadow }}>DAMAGE DEAL</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {ROLES.map((role, i) => {
              const bp = bluePlayers[i] || {};
              const rp = redPlayers[i] || {};
              const bd = Number(bp.damage) || 0;
              const rd = Number(rp.damage) || 0;
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* Blue */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, justifyContent: "flex-end" }}>
                    {bp.champion ? <img src={bp.champion} alt="" style={{ width: 64, height: 64, objectFit: "cover" }} /> : <div style={{ width: 64, height: 64, background: "#222" }} />}
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 16, opacity: 0.85, textTransform: "uppercase", textShadow: shadow }}>{bp.ign || "PLAYER"}</div>
                      <div style={{ fontSize: 28, textShadow: shadow }}>{bd}</div>
                    </div>
                    <div style={{ width: 260, height: 12, background: "rgba(255,255,255,0.15)", borderRadius: 4, overflow: "hidden", display: "flex", justifyContent: "flex-end" }}>
                      <div style={{ width: `${(bd / maxDamage) * 100}%`, height: "100%", background: "#1e90ff" }} />
                    </div>
                  </div>
                  <RoleIcon index={i} />
                  {/* Red */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                    <div style={{ width: 260, height: 12, background: "rgba(255,255,255,0.15)", borderRadius: 4, overflow: "hidden" }}>
                      <div style={{ width: `${(rd / maxDamage) * 100}%`, height: "100%", background: "#ff4655" }} />
                    </div>
                    <div style={{ textAlign: "left" }}>
                      <div style={{ fontSize: 16, opacity: 0.85, textTransform: "uppercase", textShadow: shadow }}>{rp.ign || "PLAYER"}</div>
                      <div style={{ fontSize: 28, textShadow: shadow }}>{rd}</div>
                    </div>
                    {rp.champion ? <img src={rp.champion} alt="" style={{ width: 64, height: 64, objectFit: "cover" }} /> : <div style={{ width: 64, height: 64, background: "#222" }} />}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Bans */}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
            <div>
              <div style={{ fontSize: 18, marginBottom: 6, textShadow: shadow }}>BANS</div>
              <div style={{ display: "flex", gap: 6 }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ width: 50, height: 50, background: "#222", overflow: "hidden" }}>
                    {blueBans[i] ? <img src={blueBans[i]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                  </div>
                ))}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 18, marginBottom: 6, textShadow: shadow }}>BANS</div>
              <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ width: 50, height: 50, background: "#222", overflow: "hidden" }}>
                    {redBans[i] ? <img src={redBans[i]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Center logo */}
        <div style={{ width: 120, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 10 }}>
          {centerLogo ? <img src={centerLogo} alt="" style={{ width: 140, height: 140, objectFit: "contain" }} /> : null}
        </div>

        {/* Right: Game Stats */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ textAlign: "center", fontSize: 34, letterSpacing: 6, marginBottom: 10, textShadow: shadow }}>GAME STATS</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
            {stats.map((st, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 32, textShadow: shadow }}>{st.blue}</span>
                <span style={{ fontSize: 24, letterSpacing: 3, opacity: 0.9, textShadow: shadow }}>{st.label}</span>
                <span style={{ fontSize: 32, textShadow: shadow }}>{st.red}</span>
              </div>
            ))}
          </div>
          {/* Footer branding */}
          <div style={{ marginTop: "auto", textAlign: "center", paddingBottom: 10 }}>
            {pg.footerLogo ? <img src={pg.footerLogo} alt="" style={{ width: 140, height: 140, objectFit: "contain" }} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
