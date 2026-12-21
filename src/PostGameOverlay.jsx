import { useLiveState } from "./useLiveState.js";
import { championIcon } from "./championIcons.js";

const ROLES = ["Top", "Jungle", "Mid", "Dragon", "Support"];

// Champion name -> portrait URL, the same lookup the Draft overlay uses.
// Plain URLs pass through. Keeps old saved states with champion names working.
function portrait(value, kind = "square") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^(\/|https?:\/\/|data:image\/)/i.test(raw)) return raw;
  return championIcon(raw, kind);
}

function RoleIcon({ index }) {
  const icons = [
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M4 20 L12 4 L20 20 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 2 C7 7 5 11 5 14 a7 7 0 0 0 14 0 C19 11 17 7 12 2 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 L20 12 L12 21 L4 12 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 C5 3 3 10 6 16 C8 19 16 19 18 16 C21 10 19 3 12 3 Z" /></svg>,
    <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 3 L15 9 L21 9 L16 13 L18 19 L12 15 L6 19 L8 13 L3 9 L9 9 Z" /></svg>,
  ];
  return <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.8))" }}>{icons[index]}</span>;
}

export default function PostGameOverlay() {
  const { state } = useLiveState();
  if (!state) return null;

  const visible = state.show?.postgame !== false;
  const pg = state.postgame || {};
  const blue = pg.blue || {};
  const red = pg.red || {};
  const bluePlayers = Array.isArray(blue.players) ? blue.players : [];
  const redPlayers = Array.isArray(red.players) ? red.players : [];
  const blueBans = Array.isArray(blue.bans) ? blue.bans : [];
  const redBans = Array.isArray(red.bans) ? red.bans : [];

  const values = [];
  for (let i = 0; i < 5; i++) {
    values.push(Number(bluePlayers[i]?.damage) || 0);
    values.push(Number(redPlayers[i]?.damage) || 0);
  }
  const maxValue = Math.max(1, ...values);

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
  const shadow = "0 2px 6px rgba(0, 0, 0, 0.8)";
  const blueColor = blue.color || "#1e90ff";
  const redColor = red.color || "#ff4655";

  return (
    <div style={{ width: 1920, height: 1080, overflow: "hidden", position: "relative", background: "transparent", fontFamily: font, color: "#fff", opacity: visible ? 1 : 0, visibility: visible ? "visible" : "hidden", transition: "opacity 0.3s ease" }}>
      <style>{`html, body, #root { background: transparent !important; }`}</style>

      {/* Solid top header bar (full width) */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 150, display: "flex", alignItems: "stretch", zIndex: 10 }}>
        {/* Left team panel */}
        <div style={{ flex: 1, background: "linear-gradient(90deg, #F7D9A0 0%, #F6C27A 100%)", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 24, padding: "0 32px", color: "#2A1A1A" }}>
          {blue.logo ? <img src={blue.logo} alt="" style={{ width: 96, height: 96, objectFit: "contain" }} /> : null}
          <span style={{ fontSize: 88, lineHeight: 1 }}>{blue.tag || "BLUE"} {blue.result || "LOSS"}</span>
          <span style={{ fontSize: 110, lineHeight: 1 }}>{blue.score ?? 0}</span>
        </div>
        {/* Center white box */}
        <div style={{ width: 260, background: "#fff", color: "#1A1A1A", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: 28, letterSpacing: 2 }}>GAME TIME</div>
          <div style={{ fontSize: 92, lineHeight: 1 }}>{blue.gameTime || red.gameTime || "00:00"}</div>
        </div>
        {/* Right team panel */}
        <div style={{ flex: 1, background: "linear-gradient(90deg, #F6C27A 0%, #F48FB1 100%)", display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 24, padding: "0 32px", color: "#2A1A1A" }}>
          <span style={{ fontSize: 110, lineHeight: 1 }}>{red.score ?? 0}</span>
          <span style={{ fontSize: 88, lineHeight: 1 }}>{red.tag || "RED"} {red.result || "WIN"}</span>
          {red.logo ? <img src={red.logo} alt="" style={{ width: 96, height: 96, objectFit: "contain" }} /> : null}
        </div>
      </div>

      {/* Transparent body below header */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 150, bottom: 0, display: "flex", flexDirection: "column", padding: "24px 60px", boxSizing: "border-box", background: "transparent" }}>
        <div style={{ flex: 1, display: "flex" }}>
          {/* Left: GOLD */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", paddingRight: 24 }}>
            <div style={{ textAlign: "center", fontSize: 56, letterSpacing: 1, textShadow: shadow, marginBottom: 14 }}>GOLD</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {ROLES.map((role, i) => {
                const bp = bluePlayers[i] || {};
                const rp = redPlayers[i] || {};
                const bv = Number(bp.damage) || 0;
                const rv = Number(rp.damage) || 0;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    {/* Blue side */}
                    <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <div style={{ width: 84, height: 84, overflow: "hidden", flexShrink: 0, filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }}>
                        {portrait(bp.champion, "splash") ? <img src={portrait(bp.champion, "splash")} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 20, letterSpacing: 1, textShadow: shadow }}>{bp.ign || "PLAYER"}</div>
                        <div style={{ fontSize: 40, lineHeight: 1, textShadow: shadow }}>{bv}</div>
                        <div style={{ width: "100%", height: 9, marginTop: 3, background: "rgba(255, 255, 255, 0.15)", borderRadius: 0, overflow: "hidden" }}>
                          <div style={{ width: `${(bv / maxValue) * 100}%`, height: "100%", background: blueColor, borderRadius: 0 }} />
                        </div>
                      </div>
                    </div>
                    <div style={{ width: 40, display: "flex", justifyContent: "center" }}><RoleIcon index={i} /></div>
                    {/* Red side */}
                    <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 20, letterSpacing: 1, textAlign: "right", textShadow: shadow }}>{rp.ign || "PLAYER"}</div>
                        <div style={{ fontSize: 40, lineHeight: 1, textAlign: "right", textShadow: shadow }}>{rv}</div>
                        <div style={{ width: "100%", height: 9, marginTop: 3, background: "rgba(255, 255, 255, 0.15)", borderRadius: 0, overflow: "hidden", display: "flex", justifyContent: "flex-end" }}>
                          <div style={{ width: `${(rv / maxValue) * 100}%`, height: "100%", background: redColor, borderRadius: 0 }} />
                        </div>
                      </div>
                      <div style={{ width: 84, height: 84, overflow: "hidden", flexShrink: 0, filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }}>
                        {portrait(rp.champion, "splash") ? <img src={portrait(rp.champion, "splash")} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Bans */}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
              <div>
                <div style={{ fontSize: 22, letterSpacing: 1, textShadow: shadow, marginBottom: 4 }}>BANS</div>
                <div style={{ display: "flex", gap: 4 }}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} style={{ width: 54, height: 54, overflow: "hidden", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }}>
                      {portrait(blueBans[i], "square") ? <img src={portrait(blueBans[i], "square")} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 22, letterSpacing: 1, textShadow: shadow, marginBottom: 4 }}>BANS</div>
                <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} style={{ width: 54, height: 54, overflow: "hidden", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }}>
                      {portrait(redBans[i], "square") ? <img src={portrait(redBans[i], "square")} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Center logo (no divider line) */}
          <div style={{ width: 90, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
            {centerLogo ? <img src={centerLogo} alt="" style={{ width: 78, height: 78, objectFit: "contain", marginTop: -10, filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }} /> : null}
          </div>

          {/* Right: Game Stats */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", paddingLeft: 24 }}>
            <div style={{ textAlign: "center", fontSize: 56, letterSpacing: 1, textShadow: shadow, marginBottom: 14 }}>GAME STATS</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 24, marginTop: 10 }}>
              {stats.map((st, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center" }}>
                  <span style={{ flex: 1, textAlign: "right", fontSize: 42, textShadow: shadow }}>{st.blue}</span>
                  <span style={{ width: 280, textAlign: "center", fontSize: 34, letterSpacing: 1, textShadow: shadow }}>{st.label}</span>
                  <span style={{ flex: 1, textAlign: "left", fontSize: 42, textShadow: shadow }}>{st.red}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Optional footer logo (no text) */}
        {footerLogo ? (
          <div style={{ height: 70, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <img src={footerLogo} alt="" style={{ height: 60, objectFit: "contain", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))" }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
