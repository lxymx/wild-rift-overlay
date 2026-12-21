import { useLiveState } from "./useLiveState.js";

const ROLES = ["Top", "Jungle", "Mid", "Dragon", "Support"];

function RoleIcon({ index }) {
  const icons = [
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M4 20 L12 4 L20 20 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 2 C7 7 5 11 5 14 a7 7 0 0 0 14 0 C19 11 17 7 12 2 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 L20 12 L12 21 L4 12 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 C5 3 3 10 6 16 C8 19 16 19 18 16 C21 10 19 3 12 3 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 L15 9 L21 9 L16 13 L18 19 L12 15 L6 19 L8 13 L3 9 L9 9 Z" /></svg>,
  ];
  return <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{icons[index]}</span>;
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
  const footerLogo = pg.footerLogo || "";

  const stats = [
    { label: "KDA", blue: blue.stats?.kda || "0/0/0", red: red.stats?.kda || "0/0/0" },
    { label: "GOLD", blue: blue.stats?.gold || "0", red: red.stats?.gold || "0" },
    { label: "TOWERS", blue: blue.stats?.towers || "0", red: red.stats?.towers || "0" },
    { label: "RIFT HERALDS", blue: blue.stats?.riftHeralds || "0", red: red.stats?.riftHeralds || "0" },
    { label: "DRAGONS", blue: blue.stats?.dragons || "0", red: red.stats?.dragons || "0" },
    { label: "BARONS", blue: blue.stats?.barons || "0", red: red.stats?.barons || "0" },
    { label: "ELDER DRAGONS", blue: blue.stats?.elderDragons || "0", red: red.stats?.elderDragons || "0" },
  ];

  const font = '"Compacta Std Bold", Compacta, sans-serif';
  const whiteShadow = "0 2px 4px rgba(0,0,0,0.45)";

  return (
    <div style={{ width: 1920, height: 1080, overflow: "hidden", position: "relative", background: "#F48FB1", fontFamily: font, color: "#fff" }}>
      {/* Background pattern */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 30% 20%, #F9A8C4 0%, #F48FB1 45%, #EE6F99 100%)" }} />
      <div style={{ position: "absolute", left: 0, top: 150, width: 520, height: 900, background: "#F7CB8B", clipPath: "polygon(0 0, 60% 0, 100% 18%, 60% 30%, 95% 48%, 50% 60%, 85% 78%, 45% 88%, 70% 100%, 0 100%)", opacity: 0.9 }} />
      <div style={{ position: "absolute", right: 0, top: 150, width: 520, height: 900, background: "#F7CB8B", clipPath: "polygon(100% 0, 40% 0, 0 18%, 40% 30%, 5% 48%, 50% 60%, 15% 78%, 55% 88%, 30% 100%, 100% 100%)", opacity: 0.9 }} />

      {/* Side borders */}
      <div style={{ position: "absolute", left: 0, top: 0, width: 52, height: 1080, background: "#4A2B2B", zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", padding: "24px 0", boxSizing: "border-box" }}>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 18, letterSpacing: 3, color: "#F48FB1" }}>WRL-A OPEN QUALIFIER</div>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 26, letterSpacing: 4, color: "#F48FB1" }}>2023</div>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 18, letterSpacing: 3, color: "#F48FB1" }}>WRL-A OPEN QUALIFIER</div>
      </div>
      <div style={{ position: "absolute", right: 0, top: 0, width: 52, height: 1080, background: "#4A2B2B", zIndex: 5 }} />

      <div style={{ position: "absolute", left: 52, right: 52, top: 0, bottom: 0, display: "flex", flexDirection: "column" }}>
        {/* Header */}
        <div style={{ display: "flex", height: 160, flexShrink: 0 }}>
          {/* Left panel */}
          <div style={{ flex: 1, background: "linear-gradient(90deg, #F7D9A0 0%, #F6C27A 100%)", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 28, padding: "0 40px", color: "#2A1A1A" }}>
            {blue.logo ? <img src={blue.logo} alt="" style={{ width: 96, height: 96, objectFit: "contain" }} /> : null}
            <span style={{ fontSize: 84, lineHeight: 1 }}>{blue.tag || "BLUE"} {blue.result || "LOSS"}</span>
            <span style={{ fontSize: 110, lineHeight: 1 }}>{blue.score ?? 0}</span>
          </div>
          {/* Center */}
          <div style={{ width: 260, background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#1A1A1A" }}>
            <div style={{ fontSize: 30, letterSpacing: 1 }}>GAME TIME</div>
            <div style={{ fontSize: 92, lineHeight: 1 }}>{blue.gameTime || red.gameTime || "00:00"}</div>
          </div>
          {/* Right panel */}
          <div style={{ flex: 1, background: "linear-gradient(90deg, #F6C27A 0%, #F48FB1 100%)", display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 28, padding: "0 40px", color: "#2A1A1A" }}>
            <span style={{ fontSize: 110, lineHeight: 1 }}>{red.score ?? 0}</span>
            <span style={{ fontSize: 84, lineHeight: 1 }}>{red.tag || "RED"} {red.result || "WIN"}</span>
            {red.logo ? <img src={red.logo} alt="" style={{ width: 96, height: 96, objectFit: "contain" }} /> : null}
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, display: "flex", padding: "28px 24px 0", gap: 0, position: "relative" }}>
          {/* Left: Damage Deal */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", paddingRight: 24 }}>
            <div style={{ textAlign: "center", fontSize: 56, letterSpacing: 1, textShadow: whiteShadow, marginBottom: 14 }}>DAMAGE DEAL</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {ROLES.map((role, i) => {
                const bp = bluePlayers[i] || {};
                const rp = redPlayers[i] || {};
                const bd = Number(bp.damage) || 0;
                const rd = Number(rp.damage) || 0;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    {/* Blue side */}
                    <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <div style={{ width: 84, height: 84, background: "#222", overflow: "hidden", flexShrink: 0 }}>
                        {bp.champion ? <img src={bp.champion} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 20, letterSpacing: 1, textShadow: whiteShadow }}>{bp.ign || "PLAYER"}</div>
                        <div style={{ fontSize: 40, lineHeight: 1, textShadow: whiteShadow }}>{bd}</div>
                        <div style={{ width: "100%", height: 12, marginTop: 3 }}>
                          <div style={{ width: `${(bd / maxDamage) * 100}%`, height: "100%", background: "#F7D9A0" }} />
                        </div>
                      </div>
                    </div>
                    <div style={{ width: 40, display: "flex", justifyContent: "center" }}><RoleIcon index={i} /></div>
                    {/* Red side */}
                    <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 20, letterSpacing: 1, textAlign: "right", textShadow: whiteShadow }}>{rp.ign || "PLAYER"}</div>
                        <div style={{ fontSize: 40, lineHeight: 1, textAlign: "right", textShadow: whiteShadow }}>{rd}</div>
                        <div style={{ width: "100%", height: 12, marginTop: 3 }}>
                          <div style={{ width: `${(rd / maxDamage) * 100}%`, height: "100%", background: "#C62828", marginLeft: "auto" }} />
                        </div>
                      </div>
                      <div style={{ width: 84, height: 84, background: "#222", overflow: "hidden", flexShrink: 0 }}>
                        {rp.champion ? <img src={rp.champion} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Bans */}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
              <div>
                <div style={{ fontSize: 22, letterSpacing: 1, textShadow: whiteShadow, marginBottom: 4 }}>BANS</div>
                <div style={{ display: "flex", gap: 4 }}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} style={{ width: 54, height: 54, background: "#333", overflow: "hidden" }}>
                      {blueBans[i] ? <img src={blueBans[i]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 22, letterSpacing: 1, textShadow: whiteShadow, marginBottom: 4 }}>BANS</div>
                <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} style={{ width: 54, height: 54, background: "#333", overflow: "hidden" }}>
                      {redBans[i] ? <img src={redBans[i]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Center divider + logo */}
          <div style={{ width: 90, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
            {centerLogo ? <img src={centerLogo} alt="" style={{ width: 78, height: 78, objectFit: "contain", marginTop: -10 }} /> : null}
            <div style={{ width: 2, flex: 1, background: "rgba(255,255,255,0.85)", marginTop: 8 }} />
          </div>

          {/* Right: Game Stats */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", paddingLeft: 24 }}>
            <div style={{ textAlign: "center", fontSize: 56, letterSpacing: 1, textShadow: whiteShadow, marginBottom: 14 }}>GAME STATS</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 22, marginTop: 10 }}>
              {stats.map((st, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center" }}>
                  <span style={{ flex: 1, textAlign: "right", fontSize: 42, textShadow: whiteShadow }}>{st.blue}</span>
                  <span style={{ width: 260, textAlign: "center", fontSize: 34, letterSpacing: 1, textShadow: whiteShadow }}>{st.label}</span>
                  <span style={{ flex: 1, textAlign: "left", fontSize: 42, textShadow: whiteShadow }}>{st.red}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ height: 92, background: "#F7CB8B", display: "flex", alignItems: "center", justifyContent: "center", gap: 16, flexShrink: 0 }}>
          {footerLogo ? <img src={footerLogo} alt="" style={{ height: 64, objectFit: "contain" }} /> : null}
          <span style={{ fontSize: 20, color: "#4A2B2B", letterSpacing: 1 }}>LEAGUE OF LEGENDS WILD RIFT · RIOT GAMES</span>
        </div>
      </div>
    </div>
  );
}
