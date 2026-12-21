import { computePipeline } from "../shared/pipeline.js";
import { useLiveState } from "./useLiveState.js";
import {
  clampTeams,
  doubleElimData,
  formatPreviewLabel,
  gslData,
  previewKind,
  roundRobinData,
  singleElimData,
  swissData,
} from "./FormatPreview.jsx";

const VB_W = 1000;
const VB_H = 700;

const FORMAT_LABELS = {
  single: "Single elimination",
  double: "Double elimination",
  swiss: "Swiss format",
  other: "Other format",
};
const STAGE_NAMES = [
  ["playIns", "Play-ins"],
  ["group", "Group stage"],
  ["swiss", "Swiss stage"],
  ["playoffs", "Playoffs"],
];

const STAGE_TITLES = {
  playIns: "PLAY-IN STAGE",
  group: "GROUP STAGE",
  swiss: "SWISS STAGE",
  playoffs: "PLAYOFFS",
};

function normalizeStageParam(value) {
  const v = String(value || "").toLowerCase().replace(/[^a-z]/g, "");
  if (v === "playins" || v === "playin") return "playIns";
  if (v === "group" || v === "groups" || v === "groupstage") return "group";
  if (v === "swiss" || v === "swissstage") return "swiss";
  if (v === "playoff" || v === "playoffs" || v === "knockout") return "playoffs";
  return "";
}

function nextPowerOfTwo(n) {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

// Places all matches of one bracket into rounds and builds the connector lines.
function buildBracket({ teams, matches, logo, areaH, maxCard }) {
  const size = nextPowerOfTwo(Math.max(2, Math.min(32, teams.length || 2)));
  const rounds = Math.round(Math.log2(size));
  const colW = VB_W / rounds;
  const pad = Math.min(26, colW * 0.08);

  const rowFor = (idx, fallback) => {
    const team = idx >= 0 ? teams[idx] : null;
    if (team && team.name) {
      return { name: team.name, color: team.color || "#c8aa6e", logo: team.logo || logo || "", empty: false };
    }
    return { name: fallback, color: "", logo: "", empty: true };
  };

  const roundOffsets = [];
  {
    let acc = 0;
    for (let r = 0; r < rounds; r++) {
      roundOffsets.push(acc);
      acc += size / 2 ** (r + 1);
    }
  }

  const columns = [];
  const connectors = [];
  let matchIdx = 0;
  let globalIdx = 0;

  for (let r = 0; r < rounds; r++) {
    const count = size / 2 ** (r + 1);
    const prevOffset = r > 0 ? roundOffsets[r - 1] : 0;
    const round = [];
    for (let i = 0; i < count; i++) {
      const sched = matchIdx < matches.length ? matches[matchIdx] : null;
      if (sched) matchIdx++;

      const xLeft = r * colW + pad;
      const xRight = (r + 1) * colW - pad;
      const y = ((i + 0.5) / count) * VB_H;

      let rowA;
      let rowB;
      if (sched) {
        rowA = rowFor(sched.teamA, "TBD");
        rowB = rowFor(sched.teamB, "TBD");
      } else if (r === 0 && matches.length === 0) {
        rowA = rowFor(i * 2, "TBD");
        rowB = rowFor(i * 2 + 1, "TBD");
      } else {
        rowA = rowFor(-1, r > 0 ? `Winner M${prevOffset + i * 2 + 1}` : "TBD");
        rowB = rowFor(-1, r > 0 ? `Winner M${prevOffset + i * 2 + 2}` : "TBD");
      }

      const rowH = areaH / count;
      const cardH = Math.round(Math.min(maxCard, Math.max(24, rowH - 8)));
      round.push({
        id: `${r}-${i}`,
        round: r,
        index: i,
        global: globalIdx,
        xLeft,
        xRight,
        y,
        cardH,
        compact: cardH < 52,
        tiny: cardH < 43,
        rowA,
        rowB,
        match: sched || null,
        bo: sched?.bestOf || null,
        date: sched?.date || "",
        time: sched?.time || "",
      });
      globalIdx++;
    }
    columns.push(round);
  }

  for (let r = 0; r < rounds - 1; r++) {
    const count = size / 2 ** (r + 1);
    const nextCount = count / 2;
    const nextLeft = (r + 1) * colW + pad;
    for (let i = 0; i < count; i++) {
      const y = ((i + 0.5) / count) * VB_H;
      const nextY = ((Math.floor(i / 2) + 0.5) / nextCount) * VB_H;
      const xRight = (r + 1) * colW - pad;
      const xMid = (xRight + nextLeft) / 2;
      connectors.push({
        key: `${r}-${i}`,
        d: `M ${xRight} ${y} H ${xMid} V ${nextY} H ${nextLeft}`,
        round: r,
        index: i,
      });
    }
  }

  return { columns, connectors };
}

function StageBracket({ label, format, teams, matches, logo, areaH, maxCard, stageIndex, showHead }) {
  const { columns, connectors } = buildBracket({ teams, matches, logo, areaH, maxCard });
  const base = 0.25 + stageIndex * 0.4;

  return (
    <section className="bracket-stage">
      {showHead && (
        <div className="bracket-stage-head" style={{ animationDelay: `${base}s` }}>
          <span className="bracket-stage-name">{label}</span>
          {format && <span className="bracket-stage-format">{format}</span>}
        </div>
      )}
      <div className="bracket-area" style={{ height: `${areaH}px` }}>
        <svg className="bracket-lines" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" aria-hidden="true">
          {connectors.map((c) => (
            <path
              key={c.key}
              d={c.d}
              pathLength="1"
              className="bracket-line"
              style={{ animationDelay: `${base + 0.3 + c.round * 0.55 + c.index * 0.08}s` }}
            />
          ))}
        </svg>

        {columns.map((round, r) =>
          round.map((m) => (
            <div
              key={m.id}
              className={`bracket-card ${m.compact ? "compact" : ""} ${m.tiny ? "tiny" : ""}`}
              style={{
                left: `${(m.xLeft / VB_W) * 100}%`,
                width: `${((m.xRight - m.xLeft) / VB_W) * 100}%`,
                top: `${(m.y / VB_H) * 100}%`,
                height: `${m.cardH}px`,
                animationDelay: `${base + r * 0.55 + m.index * 0.09}s`,
              }}
            >
              {!m.compact && (
                <div className="bracket-card-head">
                  <span className="bracket-match-no">M{m.global + 1}</span>
                  {m.bo && <span className="bracket-bo">Bo{m.bo}</span>}
                  {(m.date || m.time) && (
                    <span className="bracket-when">{[m.date ? m.date.slice(5) : "", m.time].filter(Boolean).join(" ")}</span>
                  )}
                </div>
              )}
              <div className={`bracket-team ${m.rowA.empty ? "empty" : ""}`} style={{ opacity: (m.match?.finalScore && m.match?.winner != null && m.match?.winner !== m.match?.teamA && (parseInt((m.match.finalScore.split("-")[0]||"0").trim()) !== parseInt((m.match.finalScore.split("-")[1]||"0").trim()))) ? 0.4 : 1 }}>
                <span className="bracket-stripe" style={m.rowA.color ? { background: m.rowA.color } : undefined} />
                {m.rowA.logo ? (
                  <img className="bracket-logo" src={m.rowA.logo} alt="" />
                ) : (
                  <span className="bracket-logo empty" />
                )}
                <span className="bracket-team-name">{m.rowA.name}</span>
              </div>
              {m.match?.finalScore ? (
                <div className="bracket-score" style={{ fontFamily: "Compacta Std Bold, sans-serif", textAlign: "center", fontSize: 16, padding: "2px 0", color: "#fff" }}>{m.match.finalScore}</div>
              ) : null}
              <div className={`bracket-team ${m.rowB.empty ? "empty" : ""}`} style={{ opacity: (m.match?.finalScore && m.match?.winner != null && m.match?.winner !== m.match?.teamB && (parseInt((m.match.finalScore.split("-")[0]||"0").trim()) !== parseInt((m.match.finalScore.split("-")[1]||"0").trim()))) ? 0.4 : 1 }}>
                <span className="bracket-stripe" style={m.rowB.color ? { background: m.rowB.color } : undefined} />
                {m.rowB.logo ? (
                  <img className="bracket-logo" src={m.rowB.logo} alt="" />
                ) : (
                  <span className="bracket-logo empty" />
                )}
                <span className="bracket-team-name">{m.rowB.name}</span>
              </div>
            </div>
          )),
        )}
      </div>
    </section>
  );
}

const teamLabel = (team) => (team ? team.tag || team.name || "TBD" : "TBD");
const teamHasName = (team) => Boolean(team && (team.tag || team.name));

function matchStateOf(match, teams, currentMatchId, score) {
  const m = match || { id: "", teamA: -1, teamB: -1, bestOf: 5 };
  const teamOf = (idx) => (idx >= 0 && idx < teams.length ? teams[idx] : null);
  const a = teamOf(m.teamA);
  const b = teamOf(m.teamB);
  const isCurrent = Boolean(m.id && m.id === currentMatchId);
  let sa = 0;
  let sb = 0;
  let completed = false;
  let winner = null;
  if (m.finalScore) {
    const parts = String(m.finalScore).split(/[-:]/).map((x) => parseInt(x, 10));
    if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      sa = parts[0];
      sb = parts[1];
    }
    if (sa !== sb) {
      completed = true;
      winner = m.winner === m.teamA ? "a" : m.winner === m.teamB ? "b" : (sa > sb ? "a" : "b");
    }
  } else if (isCurrent) {
    sa = score?.blue ?? 0;
    sb = score?.red ?? 0;
    const need = Math.ceil((m.bestOf || 5) / 2);
    if (sa > 0 || sb > 0) {
      if (sa >= need && sa > sb) winner = "a";
      else if (sb >= need && sb > sa) winner = "b";
    }
  }
  const hasScore = sa > 0 || sb > 0 || completed;
  const placeholderA = !teamHasName(a) && m.feedA ? String(m.feedA) : "";
  const placeholderB = !teamHasName(b) && m.feedB ? String(m.feedB) : "";
  return { a, b, isCurrent, sa, sb, hasScore, completed, winner, placeholderA, placeholderB };
}

function QualifiedBox({ team, label, logo, teams, style, inline }) {
  const has = teamHasName(team);
  const idx = team ? teams.indexOf(team) : -1;
  return (
    <div className={inline ? "pi-qualified pi-qualified-inline" : "pi-qualified"} style={style}>
      <div className={`pi-qualified-header ${label === "CHAMPION" ? "champion" : ""}`}>{label}</div>
      <div className="pi-qualified-body">
        {has ? (
          <div className="pi-qualified-team">
            <span className="pi-team-color" style={{ background: team.color || "#9a9a9a" }} />
            {team.logo || logo ? (
              <img className="pi-logo" src={team.logo || logo} alt="" />
            ) : (
              <span className="pi-logo empty" />
            )}
            <span className="pi-name">{teamLabel(team)}</span>
            <span className="pi-seed">{idx >= 0 ? idx + 1 : ""}</span>
          </div>
        ) : (
          <div className="pi-tbd-center">TBD</div>
        )}
      </div>
    </div>
  );
}

// A single play-in match box (module-level so React keeps it stable).
function PlayInMatchBox({ ms, style, roundLabel, logo, teams }) {
  const { a, b, sa, sb, hasScore, completed, winner, placeholderA, placeholderB } = ms;
  const aEmpty = !teamHasName(a);
  const bEmpty = !teamHasName(b);
  const showSides = !aEmpty || !bEmpty || Boolean(placeholderA) || Boolean(placeholderB);
  const seedOf = (team) => {
    const idx = teams.indexOf(team);
    return idx >= 0 ? idx + 1 : "";
  };
  return (
    <div className="pi-match-wrap" style={style}>
      <div className="pi-round-label">{roundLabel}</div>
      <div className="pi-match-box">
        {!showSides ? (
          <div className="pi-tbd-center">TBD</div>
        ) : (
          <div className="pi-match-line">
            <div className={`pi-side pi-left ${completed && winner !== "a" ? "pi-loser" : ""}`}>
              <span className="pi-seed">{aEmpty ? "" : seedOf(a)}</span>
              <span className="pi-name">{aEmpty ? (placeholderA || "TBD") : teamLabel(a)}</span>
              {!aEmpty && (a.logo || logo) ? (
                <img className="pi-logo" src={a.logo || logo} alt="" />
              ) : (
                !aEmpty && <span className="pi-logo empty" />
              )}
            </div>
            <div className="pi-center">
              {completed || hasScore ? (
                <span className="pi-score">{sa} - {sb}</span>
              ) : (
                <span className="pi-vs">VS</span>
              )}
            </div>
            <div className={`pi-side pi-right ${completed && winner !== "b" ? "pi-loser" : ""}`}>
              {!bEmpty && (b.logo || logo) ? (
                <img className="pi-logo" src={b.logo || logo} alt="" />
              ) : (
                !bEmpty && <span className="pi-logo empty" />
              )}
              <span className="pi-name">{bEmpty ? (placeholderB || "TBD") : teamLabel(b)}</span>
              <span className="pi-seed">{bEmpty ? "" : seedOf(b)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Shared 1920x1080 multi-bar frame: header, accent strip, sub-header strip, main panel.
// Used by both the Bracket overlay and the Schedule overlay.
export function BracketFrame({ title, tagline, logo, accentColor, accentMode, accentColor2, panelClassName, children }) {
  const accentBg = accentMode === "gradient"
    ? `linear-gradient(90deg, ${accentColor || "#331C5A"}, ${accentColor2 || "#5a2d8a"})`
    : (accentColor || "#331C5A");
  const showTagline = Boolean(tagline && String(tagline).trim());
  return (
    <div className="pi-canvas">
      {/* Top Header Bar */}
      <div className="pi-header" style={{ left: 30, top: 30 }}>
        <div className="pi-header-inner">
          <div className="pi-logo-slot">
            {logo ? <img className="pi-logo-img" src={logo} alt="" /> : <span className="pi-logo-placeholder" />}
          </div>
          <h1 className="pi-title">{String(title || "").trim().toUpperCase()}</h1>
        </div>
      </div>

      {/* Editable Accent Strip */}
      <div className="pi-accent-strip" style={{ left: 30, top: 230, background: accentBg }} />

      {/* Sub-Header Strip */}
      <div className="pi-sub-bar" style={{ left: 30, top: 282 }}>
        {showTagline && <span className="pi-tagline">{String(tagline).trim().toUpperCase()}</span>}
      </div>

      {/* Main Panel: transparent so the OBS video background shows behind the tree */}
      <div className={`pi-bracket-container ${panelClassName || ""}`} style={{ left: 30, top: 330 }}>{children}</div>
    </div>
  );
}

// Play-in layouts. GSL: Opening -> Winners / Elimination -> Decider.
// Single: Semifinals -> Qualifying Final. Double: Upper / Lower -> Grand Final.
const PLAYIN_LAYOUTS = {
  gsl: {
    boxes: [
      { left: 60, top: 120 },
      { left: 60, top: 390 },
      { left: 440, top: 120 },
      { left: 440, top: 390 },
      { left: 840, top: 390 },
    ],
    quals: [
      { left: 1240, top: 120 },
      { left: 1240, top: 390 },
    ],
    lines: [
      "M 360 183 H 440",
      "M 360 453 H 400 V 183 H 440",
      "M 360 198 H 415 V 438 H 440",
      "M 360 468 H 430 V 453 H 440",
      "M 740 183 H 800 V 194 H 1240",
      "M 740 200 H 815 V 453 H 840",
      "M 740 453 H 840",
      "M 1140 453 H 1200 V 464 H 1240",
    ],
  },
  single: {
    boxes: [
      { left: 60, top: 130 },
      { left: 60, top: 400 },
      { left: 500, top: 265 },
    ],
    quals: [
      { left: 1080, top: 130 },
      { left: 1080, top: 400 },
    ],
    lines: [
      "M 360 193 H 430 V 328 H 500",
      "M 360 463 H 430 V 328 H 500",
      "M 800 328 H 920 V 204 H 1080",
      "M 800 345 H 950 V 474 H 1080",
    ],
  },
  double: {
    boxes: [
      { left: 60, top: 90 },
      { left: 60, top: 300 },
      { left: 430, top: 200 },
      { left: 430, top: 470 },
      { left: 800, top: 400 },
      { left: 1180, top: 230 },
    ],
    quals: [
      { left: 1180, top: 430 },
      { left: 1180, top: 550 },
    ],
    lines: [
      "M 360 153 H 395 V 263 H 430",
      "M 360 363 H 395 V 263 H 430",
      "M 360 170 H 410 V 533 H 430",
      "M 360 380 H 415 V 548 H 430",
      "M 730 263 H 765 V 293 H 1180",
      "M 730 280 H 775 V 463 H 800",
      "M 730 533 H 760 V 463 H 800",
      "M 1100 463 H 1140 V 293 H 1180",
    ],
  },
};

function PlayInBoard({ stage, teams, logo, currentMatchId, score }) {
  const format = stage.format === "double" ? "double" : stage.format === "gsl" ? "gsl" : "single";
  const layout = PLAYIN_LAYOUTS[format];
  const list = Array.isArray(stage.matches) ? stage.matches : [];
  const quals = (stage.qualifiers || []).map((q) => (q.team >= 0 && q.team < teams.length ? teams[q.team] : null));
  while (quals.length < 2) quals.push(null);
  return (
    <>
      {layout.boxes.map((pos, i) => (
        <PlayInMatchBox
          key={i}
          ms={matchStateOf(list[i], teams, currentMatchId, score)}
          style={{ left: pos.left, top: pos.top }}
          roundLabel={(list[i] && list[i].roundLabel) || ""}
          logo={logo}
          teams={teams}
        />
      ))}
      {quals.slice(0, layout.quals.length).map((team, qi) => (
        <QualifiedBox
          key={qi}
          team={team}
          label={`QUALIFIED #${qi + 1}`}
          logo={logo}
          teams={teams}
          style={{ left: layout.quals[qi].left, top: layout.quals[qi].top }}
        />
      ))}
      <svg className="pi-lines" viewBox="0 0 1860 710" preserveAspectRatio="none" aria-hidden="true">
        {layout.lines.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    </>
  );
}

function GeneralMatchBox({ ms, logo }) {
  const { a, b, sa, sb, hasScore, completed, winner, placeholderA, placeholderB } = ms;
  const aEmpty = !teamHasName(a);
  const bEmpty = !teamHasName(b);
  const showSides = !aEmpty || !bEmpty || Boolean(placeholderA) || Boolean(placeholderB);
  return (
    <div className="pi-match-box pi-general-box">
      {!showSides ? (
        <div className="pi-tbd-center">TBD</div>
      ) : (
        <div className="pi-match-line">
          <div className={`pi-side pi-left ${completed && winner !== "a" ? "pi-loser" : ""}`}>
            <span className="pi-name">{aEmpty ? (placeholderA || "TBD") : teamLabel(a)}</span>
            {!aEmpty && (a.logo || logo) ? (
              <img className="pi-logo" src={a.logo || logo} alt="" />
            ) : (
              !aEmpty && <span className="pi-logo empty" />
            )}
          </div>
          <div className="pi-center">
            {completed || hasScore ? <span className="pi-score">{sa} - {sb}</span> : <span className="pi-vs">VS</span>}
          </div>
          <div className={`pi-side pi-right ${completed && winner !== "b" ? "pi-loser" : ""}`}>
            {!bEmpty && (b.logo || logo) ? (
              <img className="pi-logo" src={b.logo || logo} alt="" />
            ) : (
              !bEmpty && <span className="pi-logo empty" />
            )}
            <span className="pi-name">{bEmpty ? (placeholderB || "TBD") : teamLabel(b)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Group Stage: one card per group with standings (Rank, Team, W-L, Pts), status
// tags (ADVANCES TO PLAYOFFS / ELIMINATED) and its matchup rows.
function GroupStageBoard({ stage, teams, logo, currentMatchId, score }) {
  const groups = Array.isArray(stage.groups) ? stage.groups : [];
  return (
    <div className={`pi-groups ${groups.length > 2 ? "many" : ""}`}>
      {groups.map((g) => (
        <section className="pi-group-card" key={g.letter}>
          <div className="pi-group-title">{g.name}</div>
          <div className="pi-group-table">
            <div className="pi-group-row head">
              <span>Rank</span>
              <span>Team</span>
              <span>W-L</span>
              <span>Pts</span>
              <span>Status</span>
            </div>
            {g.rows.length === 0 && (
              <div className="pi-group-row empty">
                <span>–</span><span>TBD</span><span>0-0</span><span>0</span><span>–</span>
              </div>
            )}
            {g.rows.map((row) => {
              const team = teams[row.team];
              const has = teamHasName(team);
              return (
                <div className={`pi-group-row ${row.status}`} key={row.team}>
                  <span className="pi-group-rank">{row.rank}</span>
                  <span className="pi-group-team">
                    <span className="pi-team-color" style={{ background: has ? (team.color || "#9a9a9a") : "#555" }} />
                    {has && (team.logo || logo) ? (
                      <img className="pi-logo" src={team.logo || logo} alt="" />
                    ) : (
                      <span className="pi-logo empty" />
                    )}
                    <b>{has ? teamLabel(team) : "TBD"}</b>
                  </span>
                  <span>{row.wl}</span>
                  <span>{row.points}</span>
                  <span className="pi-group-status">{row.status === "advances" ? "ADVANCES TO PLAYOFFS" : "ELIMINATED"}</span>
                </div>
              );
            })}
          </div>
          <div className="pi-group-matches">
            {g.matches.slice(0, 6).map((m, i) => {
              const ms = matchStateOf(m, teams, currentMatchId, score);
              return (
                <div className="pi-group-match" key={m.id || i}>
                  <span className="pi-group-match-tag">{teamHasName(ms.a) ? teamLabel(ms.a) : (ms.placeholderA || "TBD")}</span>
                  <span className={`pi-group-match-score ${ms.completed ? "done" : ""}`}>
                    {ms.completed || ms.hasScore ? `${ms.sa} - ${ms.sb}` : "VS"}
                  </span>
                  <span className="pi-group-match-tag right">{teamHasName(ms.b) ? teamLabel(ms.b) : (ms.placeholderB || "TBD")}</span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// Swiss Stage: vertical record-pool columns (0-0 -> 1-0 / 0-1 -> 2-0 / 1-1 / 0-2)
// with QUALIFIED and ELIMINATED zones.
function SwissStageBoard({ stage, teams, logo, currentMatchId, score }) {
  const swiss = stage.swiss || { columns: [], qualified: [], eliminated: [] };
  const qualTeams = (swiss.qualified || []).map((idx) => teams[idx]).filter((tm) => tm && teamHasName(tm));
  const elimTeams = (swiss.eliminated || []).map((idx) => teams[idx]).filter((tm) => tm && teamHasName(tm));
  return (
    <div className="pi-swiss">
      {swiss.columns.map((col, ci) => (
        <div className="pi-swiss-col" key={`${col.label}-${ci}`}>
          <div className="pi-general-col-head">{col.label}</div>
          <div className="pi-swiss-col-body">
            {col.pools.map((pool, pi) => (
              <div className={`pi-swiss-pool ${pool.status || ""}`} key={`${pool.record}-${pi}`}>
                <div className="pi-swiss-pool-head">
                  <span>{pool.record}</span>
                  {pool.status && <em>{pool.status === "qualified" ? "QUALIFIED" : "ELIMINATED"}</em>}
                </div>
                <div className="pi-swiss-pool-body">
                  {pool.matches.map((m, mi) => (
                    <GeneralMatchBox key={m.id || `${pi}-${mi}`} ms={matchStateOf(m, teams, currentMatchId, score)} logo={logo} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <aside className="pi-swiss-zones">
        <div className="pi-swiss-zone qualified">
          <div className="pi-swiss-zone-head">QUALIFIED</div>
          {qualTeams.length ? qualTeams.map((tm, i) => (
            <div className="pi-swiss-zone-team" key={i}>
              <span className="pi-team-color" style={{ background: tm.color || "#22c55e" }} />
              <b>{teamLabel(tm)}</b>
            </div>
          )) : <div className="pi-swiss-zone-empty">TBD</div>}
        </div>
        <div className="pi-swiss-zone eliminated">
          <div className="pi-swiss-zone-head">ELIMINATED</div>
          {elimTeams.length ? elimTeams.map((tm, i) => (
            <div className="pi-swiss-zone-team" key={i}>
              <span className="pi-team-color" style={{ background: "#6b7280" }} />
              <b>{teamLabel(tm)}</b>
            </div>
          )) : <div className="pi-swiss-zone-empty">TBD</div>}
        </div>
      </aside>
    </div>
  );
}

function groupMatchRounds(matches, format = "") {
  const labeled = matches.some((m) => m && m.roundLabel && String(m.roundLabel).trim());
  if (labeled) {
    const order = [];
    const map = new Map();
    for (const m of matches) {
      const raw = m && m.roundLabel && String(m.roundLabel).trim();
      const label = raw ? raw.toUpperCase() : "MATCHES";
      if (!map.has(label)) {
        map.set(label, []);
        order.push(label);
      }
      map.get(label).push(m);
    }
    return order.map((label) => ({ label, matches: map.get(label) }));
  }
  const n = matches.length;
  if (n === 0) return [];
  const elimination = !format || format === "single" || format === "double";
  if (!elimination) {
    const cols = [];
    for (let i = 0; i < n; i += 4) {
      cols.push({ label: `ROUND ${cols.length + 1}`, matches: matches.slice(i, i + 4) });
    }
    return cols;
  }
  if (n === 1) return [{ label: "GRAND FINAL", matches }];
  if (n === 3) return [{ label: "SEMIFINALS", matches: matches.slice(0, 2) }, { label: "GRAND FINAL", matches: matches.slice(2) }];
  if (n === 7) return [{ label: "QUARTERFINALS", matches: matches.slice(0, 4) }, { label: "SEMIFINALS", matches: matches.slice(4, 6) }, { label: "GRAND FINAL", matches: matches.slice(6) }];
  if (n === 15) return [{ label: "ROUND OF 16", matches: matches.slice(0, 8) }, { label: "QUARTERFINALS", matches: matches.slice(8, 12) }, { label: "SEMIFINALS", matches: matches.slice(12, 14) }, { label: "GRAND FINAL", matches: matches.slice(14) }];
  const cols = [];
  for (let i = 0; i < n; i += 4) cols.push({ label: `ROUND ${cols.length + 1}`, matches: matches.slice(i, i + 4) });
  return cols;
}

// Knockout stage: Quarterfinals -> Semifinals -> Grand Final -> CHAMPION.
// Double elimination adds Upper / Lower rounds before the Grand Final.
function KnockoutBoard({ stage, teams, logo, currentMatchId, score }) {
  const matches = Array.isArray(stage.matches) ? stage.matches : [];
  const auto = matches.some((m) => m.autoBoard);
  let rounds;
  if (auto) {
    const order = [];
    const map = new Map();
    for (const m of matches) {
      const key = stage.format === "double" ? (m.roundHeader || m.roundLabel || "ROUND") : `R${m.round || 0}`;
      const label = stage.format === "double" ? (m.roundHeader || m.roundLabel || "ROUND") : (m.roundHeader || `ROUND ${(m.round || 0) + 1}`);
      if (!map.has(key)) {
        map.set(key, { label, matches: [] });
        order.push(key);
      }
      map.get(key).matches.push(m);
    }
    rounds = order.map((k) => map.get(k));
  } else {
    rounds = groupMatchRounds(matches, stage.format || "single");
  }
  const championIdx = stage.qualifiers && stage.qualifiers[0] ? stage.qualifiers[0].team : -1;
  const champion = Number.isInteger(championIdx) && championIdx >= 0 ? teams[championIdx] : null;
  if (rounds.length === 0) {
    return <div className="pi-general"><div className="pi-general-empty">NO MATCHES YET</div></div>;
  }
  const maxCol = Math.max(1, ...rounds.map((r) => r.matches.length));
  const dense = maxCol > 4 || rounds.length > 4;
  return (
    <div className={`pi-general knockout ${dense ? "dense" : ""}`}>
      {rounds.map((round, ri) => {
        const isLast = ri === rounds.length - 1;
        return (
          <div className={`pi-general-col ${isLast ? "is-last" : ""}`} key={`${round.label}-${ri}`}>
            <div className="pi-general-col-head">{round.label}</div>
            <div className="pi-general-col-body">
              {round.matches.map((m, mi) => (
                <GeneralMatchBox key={m.id || `${ri}-${mi}`} ms={matchStateOf(m, teams, currentMatchId, score)} logo={logo} />
              ))}
            </div>
            {isLast && (
              <QualifiedBox team={champion} label="CHAMPION" logo={logo} teams={teams} inline />
            )}
          </div>
        );
      })}
    </div>
  );
}

function GeneralBracket({ matches, teams, logo, currentMatchId, score, format }) {
  const rounds = groupMatchRounds(matches, format);
  if (rounds.length === 0) {
    return <div className="pi-general"><div className="pi-general-empty">NO MATCHES YET</div></div>;
  }
  const maxCol = Math.max(1, ...rounds.map((r) => r.matches.length));
  const dense = maxCol > 5 || rounds.length > 4;
  return (
    <div className={`pi-general ${dense ? "dense" : ""}`}>
      {rounds.map((round, ri) => (
        <div className="pi-general-col" key={`${round.label}-${ri}`}>
          <div className="pi-general-col-head">{round.label}</div>
          <div className="pi-general-col-body">
            {round.matches.map((m, mi) => (
              <GeneralMatchBox key={(m && m.id) || `${ri}-${mi}`} ms={matchStateOf(m, teams, currentMatchId, score)} logo={logo} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- ?preview=true sample overlay (no saved data is read or written) ----------

function SpMatch({ m }) {
  const played = Array.isArray(m.score);
  return (
    <div className="sp-match">
      <div className="sp-match-top">
        <span>{m.tag}</span>
        <span className={`sp-result ${played ? "done" : ""}`}>{played ? `${m.score[0]} - ${m.score[1]}` : "VS"}</span>
      </div>
      <div className={`sp-team ${played && m.winner === "a" ? "win" : played ? "lose" : ""}`}>
        <span>{m.a}</span>
        {played && <b>{m.score[0]}</b>}
      </div>
      <div className={`sp-team ${played && m.winner === "b" ? "win" : played ? "lose" : ""}`}>
        <span>{m.b}</span>
        {played && <b>{m.score[1]}</b>}
      </div>
    </div>
  );
}

function SampleColumns({ columns }) {
  return (
    <div className="sample-columns">
      {columns.map((col) => (
        <div className="sample-col" key={col.label}>
          <div className="sample-col-head">{col.label}</div>
          <div className="sample-col-body">
            {col.matches.map((m, i) => (
              <SpMatch key={`${col.label}-${i}`} m={m} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SampleBracketOverlay({ params }) {
  const rawFormat = params.get("format") || "";
  const stageKey = params.get("stage") || "";
  const kind = ["single", "double", "roundrobin", "swiss", "gsl"].includes(rawFormat)
    ? rawFormat
    : previewKind(rawFormat, "", stageKey);
  const count = clampTeams(params.get("teams"));
  const label = params.get("label") || formatPreviewLabel(rawFormat, "", stageKey);
  const doubleRound = params.get("double") === "1" || /double round robin/i.test(label);

  let body = null;
  if (kind === "single") {
    const data = singleElimData(count);
    body = (
      <div className="sample-single">
        <SampleColumns columns={data.columns} />
        <div className="sample-winner-col">
          <div className="sample-col-head">Winner</div>
          <div className="sample-winner">
            <strong>{data.winner}</strong>
            <span>Champion</span>
          </div>
        </div>
      </div>
    );
  } else if (kind === "double") {
    const data = doubleElimData(count);
    body = (
      <div className="sample-de">
        <div className="sample-de-main">
          <section className="sample-de-section">
            <div className="sample-sec-label">Upper Bracket</div>
            <SampleColumns columns={data.upper} />
          </section>
          <section className="sample-de-section">
            <div className="sample-sec-label">Lower Bracket</div>
            <SampleColumns columns={data.lower} />
          </section>
        </div>
        <aside className="sample-de-side">
          <div className="sample-col-head">Grand Final</div>
          <SpMatch m={data.grandFinal} />
          <div className="sample-qualified">
            <div className="sample-qualified-head">Qualified</div>
            <div className="sample-qualified-team">{data.qualified}</div>
          </div>
        </aside>
      </div>
    );
  } else if (kind === "roundrobin") {
    const data = roundRobinData(count, doubleRound);
    const pills = data.matchups.flatMap((m) =>
      doubleRound
        ? [{ ...m, tag: `${m.tag} (H)` }, { tag: `${m.tag} (A)`, a: m.b, b: m.a }]
        : [m],
    );
    body = (
      <div className="sample-rr">
        <div className="sample-rr-table">
          <div className="sample-rr-row head">
            <span>Rank</span>
            <span>Team</span>
            <span>W-L</span>
            <span>Points</span>
          </div>
          {data.rows.map((row) => (
            <div className="sample-rr-row" key={row.team}>
              <span>{row.rank}</span>
              <span>{row.team}</span>
              <span>{row.wl}</span>
              <span>{row.points}</span>
            </div>
          ))}
        </div>
        <aside className="sample-rr-side">
          <div className="sample-col-head">{doubleRound ? "Sample Matchups · Home & Away" : "Sample Matchups"}</div>
          <div className="sample-pills">
            {pills.map((m) => (
              <div className="sample-pill" key={m.tag}>
                <span>{m.a}</span>
                <em>VS</em>
                <span>{m.b}</span>
              </div>
            ))}
          </div>
          {doubleRound && <p className="sample-rr-note">Double round robin: every pair plays twice.</p>}
        </aside>
      </div>
    );
  } else if (kind === "swiss") {
    const data = swissData(count);
    body = (
      <div className="sample-swiss">
        {data.columns.map((col) => (
          <div className="sample-swiss-col" key={col.label}>
            <div className="sample-col-head">{col.label}</div>
            {col.pools.map((pool) => (
              <div className={`sample-pool ${pool.status || ""}`} key={pool.record}>
                <div className="sample-pool-head">
                  <span>{pool.record}</span>
                  {pool.status && <em>{pool.status === "qualified" ? "QUALIFIED" : "ELIMINATED"}</em>}
                </div>
                <div className="sample-pool-body">
                  {pool.matches.map((m, i) => (
                    <SpMatch key={`${pool.record}-${i}`} m={m} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  } else {
    const data = gslData();
    body = (
      <div className="sample-gsl">
        <div className="sample-gsl-col">
          <div className="sample-col-head">Opening Matches</div>
          <div className="sample-gsl-body">
            {data.opening.map((m, i) => (
              <SpMatch key={i} m={m} />
            ))}
          </div>
        </div>
        <div className="sample-gsl-col">
          <div className="sample-col-head">Winners' Match</div>
          <div className="sample-gsl-body">
            <SpMatch m={data.winners} />
            <div className="sample-badge green">1st Seed · {data.firstSeed} · QUALIFIED</div>
          </div>
        </div>
        <div className="sample-gsl-col">
          <div className="sample-col-head">Elimination Match</div>
          <div className="sample-gsl-body">
            <SpMatch m={data.elimination} />
            <div className="sample-badge red">{data.eliminated} · ELIMINATED</div>
          </div>
        </div>
        <div className="sample-gsl-col">
          <div className="sample-col-head">Decider Match</div>
          <div className="sample-gsl-body">
            <SpMatch m={data.decider} />
            <div className="sample-badge green">2nd Seed · {data.secondSeed} · QUALIFIED</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bracket-overlay sample-overlay">
      <span className="sample-note">Sample Preview · Not Saved</span>
      <header className="bracket-head">
        <div className="bracket-title-wrap">
          <span className="bracket-kicker">Sample Overlay Preview</span>
          <h1 className="bracket-title">
            {label} · {count} Teams
          </h1>
        </div>
      </header>
      <div className="sample-body">{body}</div>
    </div>
  );
}

export default function BracketOverlay() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("preview") === "true") return <SampleBracketOverlay params={params} />;
  return <LiveBracketOverlay />;
}

function LiveBracketOverlay() {
  const { state } = useLiveState();
  if (!state) return null;

  const t = state.tournament || {};
  const teams = Array.isArray(t.teams) ? t.teams : [];
  const schedule = Array.isArray(t.schedule) ? t.schedule : [];
  const currentMatchId = t.currentMatchId || "";
  const score = state.score;

  const pipeline = computePipeline(t);
  const activeKeys = pipeline.order;
  const rawParam = new URLSearchParams(window.location.search).get("stage") || "";
  const wanted = normalizeStageParam(rawParam);
  const knownWanted = STAGE_NAMES.some(([key]) => key === wanted) ? wanted : "";
  const stageKey = activeKeys.includes(wanted) ? wanted : activeKeys[0] || knownWanted;
  const stageInfo = STAGE_NAMES.find(([key]) => key === stageKey) || null;

  const manual = (stageKey && t.bracketManual && t.bracketManual[stageKey]) || {};
  const stageResult = stageKey ? pipeline.stages[stageKey] : null;
  const logo = manual.logo || t.logo || "";
  const accentColor = manual.accentColor || "#331C5A";
  const accentColor2 = manual.accentColor2 || "#5a2d8a";
  const accentMode = manual.accentMode === "gradient" ? "gradient" : "solid";
  const taglineOf = (fallback) => (manual.tagline !== undefined && manual.tagline !== null ? manual.tagline : fallback);

  // No stage chosen yet (or no stage enabled): show the schedule as one board.
  if (!stageInfo || !stageResult) {
    const matches = stageResult ? stageResult.matches : schedule;
    const title = String(manual.title || t.name || state.meta?.event || "TOURNAMENT BRACKET").toUpperCase();
    return (
      <div className="bracket-overlay playin">
        <BracketFrame title={title} tagline={taglineOf("")} logo={logo} accentColor={accentColor} accentColor2={accentColor2} accentMode={accentMode}>
          <GeneralBracket matches={matches} teams={teams} logo={logo} currentMatchId={currentMatchId} score={score} format="" />
        </BracketFrame>
      </div>
    );
  }

  const key = stageInfo[0];
  const title = String(manual.title || STAGE_TITLES[key] || "TOURNAMENT BRACKET").trim().toUpperCase();
  let body = null;
  let taglineFallback = "";

  if (key === "playIns") {
    body = <PlayInBoard stage={stageResult} teams={teams} logo={logo} currentMatchId={currentMatchId} score={score} />;
    taglineFallback = `TOP ${stageResult.qualifyCount} ADVANCE`;
  } else if (key === "group") {
    body = <GroupStageBoard stage={stageResult} teams={teams} logo={logo} currentMatchId={currentMatchId} score={score} />;
    taglineFallback = "TOP 2 ADVANCE TO PLAYOFFS";
  } else if (key === "swiss") {
    body = <SwissStageBoard stage={stageResult} teams={teams} logo={logo} currentMatchId={currentMatchId} score={score} />;
    taglineFallback = "3 WINS QUALIFY · 3 LOSSES ELIMINATE";
  } else {
    body = <KnockoutBoard stage={stageResult} teams={teams} logo={logo} currentMatchId={currentMatchId} score={score} />;
    taglineFallback = "ROAD TO CHAMPION";
  }

  return (
    <div className={`bracket-overlay playin stage-${key}`}>
      <BracketFrame title={title} tagline={taglineOf(taglineFallback)} logo={logo} accentColor={accentColor} accentColor2={accentColor2} accentMode={accentMode}>
        {body}
      </BracketFrame>
    </div>
  );
}
