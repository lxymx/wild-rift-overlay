import { autoPlayInGroups } from "../shared/state.js";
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

// A single play-in match box (module-level so React keeps it stable).
function PlayInMatchBox({ ms, style, roundLabel, logo, teams }) {
  const { a, b, sa, sb, hasScore, completed, winner } = ms;
  const aEmpty = !a || !a.name;
  const bEmpty = !b || !b.name;
  const seedOf = (team) => {
    const idx = teams.indexOf(team);
    return idx >= 0 ? idx + 1 : "";
  };
  return (
    <div className="pi-match-wrap" style={style}>
      <div className="pi-round-label">{roundLabel}</div>
      <div className="pi-match-box">
        {aEmpty && bEmpty ? (
          <div className="pi-tbd-center">TBD</div>
        ) : (
          <div className="pi-match-line">
            <div className={`pi-side pi-left ${completed && winner !== "a" ? "pi-loser" : ""}`}>
              <span className="pi-seed">{aEmpty ? "" : seedOf(a)}</span>
              <span className="pi-name">{aEmpty ? "TBD" : a.name}</span>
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
              <span className="pi-name">{bEmpty ? "TBD" : b.name}</span>
              <span className="pi-seed">{bEmpty ? "" : seedOf(b)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Play-ins: broadcast-style double-elimination bracket (4 teams).
// Match slots: [r1a, r1b, r2upper, r2lower, r3lower, r4final]
function PlayInBracket({ matches, teams, logo, currentMatchId, score, tagline, title, qualifiedOverride, accentColor, accentMode, accentColor2 }) {
  const m = (i) => matches[i] || { id: "", teamA: -1, teamB: -1, bestOf: 5 };
  const teamOf = (idx) => (idx >= 0 && idx < teams.length ? teams[idx] : null);

  function matchState(match) {
    const a = teamOf(match.teamA);
    const b = teamOf(match.teamB);
    const isCurrent = Boolean(match.id && match.id === currentMatchId);
    let sa = 0;
    let sb = 0;
    let completed = false;
    let winner = null;
    if (match.finalScore) {
      const parts = String(match.finalScore).split(/[-:]/).map((x) => parseInt(x, 10));
      if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        sa = parts[0];
        sb = parts[1];
      }
      if (sa !== sb) {
        completed = true;
        winner = match.winner === match.teamA ? "a" : match.winner === match.teamB ? "b" : (sa > sb ? "a" : "b");
      }
    } else if (isCurrent) {
      sa = score?.blue ?? 0;
      sb = score?.red ?? 0;
      const hasScore = sa > 0 || sb > 0;
      const need = Math.ceil((match.bestOf || 5) / 2);
      if (hasScore) {
        if (sa >= need && sa > sb) winner = "a";
        else if (sb >= need && sb > sa) winner = "b";
      }
      completed = winner !== null;
    }
    const hasScore = sa > 0 || sb > 0 || completed;
    return { a, b, isCurrent, sa, sb, hasScore, completed, winner };
  }

  const slots = [0, 1, 2, 3, 4, 5].map((i) => matchState(m(i)));
  const finalState = slots[5];
  let qualifiedTeam = null;
  if (qualifiedOverride && qualifiedOverride >= 0 && qualifiedOverride < teams.length) {
    qualifiedTeam = teams[qualifiedOverride];
  } else if (finalState.completed) {
    qualifiedTeam = finalState.winner === "a" ? finalState.a : finalState.b;
  }

  const showTagline = Boolean(tagline && String(tagline).trim());

  return (
    <div className="pi-canvas">
      {/* Top Header Bar */}
      <div className="pi-header" style={{ left: 30, top: 30 }}>
        <div className="pi-header-inner">
          {logo ? <img className="pi-logo-big" src={logo} alt="" /> : null}
          <h1 className="pi-title">{title || "PLAY-IN STAGE"}</h1>
        </div>
      </div>

      {/* Accent Strip */}
      <div className="pi-accent-strip" style={{ left: 30, top: 230, background: accentMode === "gradient" ? `linear-gradient(90deg, ${accentColor || "#331C5A"}, ${accentColor2 || "#5a2d8a"})` : (accentColor || "#331C5A") }}>
        {showTagline && <span className="pi-accent-text">{String(tagline).trim().toUpperCase()}</span>}
      </div>

      {/* Secondary Sub-Bar */}
      <div className="pi-sub-bar" style={{ left: 30, top: 282 }} />

      {/* Main Bracket Container */}
      <div className="pi-bracket-container" style={{ left: 30, top: 330 }}>
        <PlayInMatchBox ms={slots[0]} style={{ left: 84, top: 132 }} roundLabel="ROUND 1 UPPER BRACKET" logo={logo} teams={teams} />
        <PlayInMatchBox ms={slots[1]} style={{ left: 84, top: 232 }} roundLabel="ROUND 1 UPPER BRACKET" logo={logo} teams={teams} />
        <PlayInMatchBox ms={slots[2]} style={{ left: 464, top: 182 }} roundLabel="ROUND 2 UPPER BRACKET" logo={logo} teams={teams} />
        <PlayInMatchBox ms={slots[3]} style={{ left: 84, top: 470 }} roundLabel="ROUND 2 LOWER BRACKET" logo={logo} teams={teams} />
        <PlayInMatchBox ms={slots[4]} style={{ left: 464, top: 470 }} roundLabel="ROUND 3 LOWER BRACKET" logo={logo} teams={teams} />
        <PlayInMatchBox ms={slots[5]} style={{ left: 844, top: 280 }} roundLabel="ROUND 4 UPPER BRACKET FINAL" logo={logo} teams={teams} />

        <div className="pi-qualified" style={{ left: 1224, top: 280 }}>
          <div className="pi-qualified-header">QUALIFIED</div>
          <div className="pi-qualified-body">
            {qualifiedTeam && qualifiedTeam.name ? (
              <div className="pi-qualified-team">
                {qualifiedTeam.logo || logo ? (
                  <img className="pi-logo" src={qualifiedTeam.logo || logo} alt="" />
                ) : (
                  <span className="pi-logo empty" />
                )}
                <span className="pi-name">{qualifiedTeam.name}</span>
                <span className="pi-seed">{teams.indexOf(qualifiedTeam) >= 0 ? teams.indexOf(qualifiedTeam) + 1 : ""}</span>
              </div>
            ) : (
              <div className="pi-tbd-center">TBD</div>
            )}
          </div>
        </div>

        <svg className="pi-lines" viewBox="0 0 1860 710" preserveAspectRatio="none" aria-hidden="true">
          <path d="M 384 195 H 424 V 245 H 464" />
          <path d="M 384 295 H 424 V 245" />
          <path d="M 764 245 H 804 V 343 H 844" />
          <path d="M 384 533 H 464" />
          <path d="M 764 533 H 804 V 343" />
          <path d="M 1144 343 H 1224" />
        </svg>
      </div>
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
  const title = t.name || state.meta?.event || "Tournament Bracket";

  const activeStages = STAGE_NAMES.filter(([key]) => t.stages?.[key]?.on);
  const activeKeys = activeStages.map(([key]) => key);
  const param = new URLSearchParams(window.location.search).get("stage") || "";
  const stageKey = activeKeys.includes(param) ? param : activeKeys[0] || "";
  const stageInfo = STAGE_NAMES.find(([key]) => key === stageKey);

  const head = (
    <header className="bracket-head">
      <div className="bracket-title-wrap">
        <span className="bracket-kicker">Tournament Bracket</span>
        <h1 className="bracket-title">{title}</h1>
      </div>
    </header>
  );

  // No stage chosen yet (test mode): show all matches as one bracket.
  if (!stageInfo) {
    return (
      <div className="bracket-overlay">
        {head}
        <StageBracket
          label="Bracket"
          format=""
          teams={teams}
          matches={schedule}
          logo={t.logo || ""}
          areaH={640}
          maxCard={74}
          stageIndex={0}
          showHead={false}
        />
      </div>
    );
  }

  const [key, label] = stageInfo;
  const st = t.stages[key];
  const format = st.format === "other" && st.other ? st.other : FORMAT_LABELS[st.format] || "Other format";
  const manual = (t.bracketManual && t.bracketManual[key]) || {};
  const useManual = Boolean(manual.override && Array.isArray(manual.matches));
  const matches = useManual ? manual.matches : schedule.filter((m) => m.stage === key || (key === activeKeys[0] && !m.stage));
  const displayLabel = useManual && manual.title ? manual.title : label;

  if (key === "playIns") {
    const manual = (t.bracketManual && t.bracketManual.playIns) || {};
    const useManual = Boolean(manual.override && Array.isArray(manual.matches));
    let playInMatches = useManual ? manual.matches : schedule.filter((m) => m.stage === "playIns");
    if (!useManual && playInMatches.length === 0) {
      const groups = Array.isArray(t.playIns?.groups) ? t.playIns.groups : autoPlayInGroups(teams.length || t.teamCount || 0);
      const g = groups[0] || [0, 1, 2, 3];
      playInMatches = [
        { id: "", teamA: g[0] ?? -1, teamB: g[1] ?? -1, bestOf: 5 },
        { id: "", teamA: g[2] ?? -1, teamB: g[3] ?? -1, bestOf: 5 },
        { id: "", teamA: -1, teamB: -1, bestOf: 5 },
        { id: "", teamA: -1, teamB: -1, bestOf: 5 },
        { id: "", teamA: -1, teamB: -1, bestOf: 5 },
        { id: "", teamA: -1, teamB: -1, bestOf: 5 },
      ];
    }
    // chunk into 6-match brackets
    const chunks = [];
    for (let i = 0; i < playInMatches.length; i += 6) {
      const chunk = playInMatches.slice(i, i + 6);
      while (chunk.length < 6) chunk.push({ id: "", teamA: -1, teamB: -1, bestOf: 5 });
      chunks.push(chunk);
    }
    if (chunks.length === 0) chunks.push(Array.from({ length: 6 }, () => ({ id: "", teamA: -1, teamB: -1, bestOf: 5 })));

    const advance = Math.max(1, Math.min(3, Math.floor(Number(t.playIns?.advance) || 2)));
    const tagline = `TOP ${advance} ADVANCE`;

    return (
      <div className="bracket-overlay playin">
        <PlayInBracket
          matches={chunks[0]}
          teams={teams}
          logo={manual.logo || t.logo || ""}
          currentMatchId={t.currentMatchId || ""}
          score={state.score}
          tagline={useManual ? (manual.tagline || tagline) : tagline}
          title={useManual ? (manual.title || "PLAY-IN STAGE") : "PLAY-IN STAGE"}
          qualifiedOverride={useManual ? (manual.qualified ?? -1) : -1}
          accentColor={useManual ? (manual.accentColor || "#331C5A") : "#331C5A"}
          accentMode={useManual ? (manual.accentMode || "solid") : "solid"}
          accentColor2={useManual ? (manual.accentColor2 || "#5a2d8a") : "#5a2d8a"}
        />
      </div>
    );
  }

  return (
    <div className="bracket-overlay">
      {head}
      <StageBracket
        label={displayLabel}
        format={format}
        teams={teams}
        matches={matches}
        logo={t.logo || ""}
        areaH={640}
        maxCard={74}
        stageIndex={0}
        showHead
      />
    </div>
  );
}
