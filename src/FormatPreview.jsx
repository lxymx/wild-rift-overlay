import { useMemo } from "react";

const TEAM_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TEAM_COLORS = ["#266bc5", "#da1010", "#0ac8b9", "#7b2ff7", "#e6a817", "#2e9e5b", "#d4552d", "#9b59b6"];
const KIND_LABELS = {
  single: "Single Elimination",
  double: "Double Elimination",
  roundrobin: "Round Robin",
  swiss: "Swiss Stage",
  gsl: "GSL Format",
};

export function teamTag(index) {
  return `TEAM ${TEAM_LETTERS[((index % TEAM_LETTERS.length) + TEAM_LETTERS.length) % TEAM_LETTERS.length]}`;
}

export function clampTeams(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return 8;
  return Math.max(2, Math.min(16, n));
}

export function sampleTeams(count) {
  const n = clampTeams(count);
  return Array.from({ length: n }, (_, i) => ({
    name: teamTag(i),
    tag: teamTag(i),
    color: TEAM_COLORS[i % TEAM_COLORS.length],
    logo: "",
    coach: "",
    players: ["", "", "", "", ""],
  }));
}

// Which sample layout fits this format choice.
export function previewKind(format, other = "", stageKey = "") {
  const custom = String(other || "").toLowerCase();
  if (format === "single") return "single";
  if (format === "double") return "double";
  if (format === "roundrobin" || format === "doubleround") return "roundrobin";
  if (format === "swiss" || format === "swissbo1" || format === "swissbo3") return "swiss";
  if (format === "gsl") return "gsl";
  if (format === "other") {
    if (stageKey === "playIns") return "roundrobin";
    if (custom.includes("swiss")) return "swiss";
    if (custom.includes("gsl")) return "gsl";
    if (custom.includes("double") && custom.includes("elim")) return "double";
    if (custom.includes("round") || custom.includes("robin")) return "roundrobin";
    return "single";
  }
  return "single";
}

export function formatPreviewLabel(format, other = "", stageKey = "") {
  if (format === "single") return "Single Elimination";
  if (format === "double") return "Double Elimination";
  if (format === "roundrobin") return "Round Robin";
  if (format === "doubleround") return "Double Round Robin";
  if (format === "swissbo1") return "Swiss Bo1";
  if (format === "swissbo3") return "Swiss Bo3";
  if (format === "swiss") return "Swiss Stage";
  if (format === "gsl") return "GSL Format";
  if (format === "other") {
    const custom = String(other || "").trim();
    if (custom) return custom;
    return stageKindLabel(stageKey, previewKind(format, other, stageKey));
  }
  return stageKindLabel(stageKey, previewKind(format, other, stageKey));
}

function stageKindLabel(stageKey, kind) {
  if (stageKey === "playIns" && kind === "roundrobin") return "Round Robin";
  return KIND_LABELS[kind] || "Single Elimination";
}

function match(a, b, tag, score = null, winner = "a") {
  return { a, b, tag, score, winner };
}

// ---------- Sample data builders (shared by the inline preview and full overlay) ----------

export function singleElimData(count) {
  const n = clampTeams(count);
  const size = n <= 4 ? 4 : n <= 8 ? 8 : 16;
  const prelim = size === 4 ? 0 : Math.max(0, n - size / 2);
  const t = (i) => teamTag(i % n);
  const columns = [];
  if (prelim > 0) {
    columns.push({
      label: "Round 1",
      matches: Array.from({ length: prelim }, (_, i) =>
        match(t(size / 2 + i * 2), t(size / 2 + i * 2 + 1), `R1 ${i + 1}`, [2, i % 2], i % 3 === 2 ? "b" : "a"),
      ),
    });
  }
  const all =
    size === 4
      ? [["Semifinals", 2], ["Grand Final", 1]]
      : size === 8
        ? [["Quarterfinals", 4], ["Semifinals", 2], ["Grand Final", 1]]
        : [["Round of 16", 8], ["Quarterfinals", 4], ["Semifinals", 2], ["Grand Final", 1]];
  const rounds = prelim > 0 && size > 4 ? all.slice(1) : all;
  rounds.forEach(([label, mcount], ci) => {
    const scored = ci === 0;
    const prefix = label === "Grand Final" ? "FINAL" : `${label.slice(0, 2).toUpperCase()} `;
    columns.push({
      label,
      matches: Array.from({ length: mcount }, (_, i) =>
        match(
          t(i * 2 + ci),
          t(i * 2 + 1 + ci),
          label === "Grand Final" ? "FINAL" : `${prefix}${i + 1}`,
          scored ? [2, i % 2] : null,
          i % 3 === 2 ? "b" : "a",
        ),
      ),
    });
  });
  return { columns, winner: teamTag(0) };
}

export function doubleElimData(count) {
  const n = clampTeams(count);
  const size = n <= 4 ? 4 : n <= 8 ? 8 : 16;
  const t = (i) => teamTag(i % n);
  const ubCounts = size === 4 ? [2, 1] : size === 8 ? [4, 2, 1] : [8, 4, 2, 1];
  const ubLabels =
    size === 4
      ? ["Upper Semifinal", "Upper Final"]
      : size === 8
        ? ["Upper Quarterfinal", "Upper Semifinal", "Upper Final"]
        : ["Upper Round 1", "Upper Quarterfinal", "Upper Semifinal", "Upper Final"];
  const upper = ubCounts.map((c, ci) => ({
    label: ubLabels[ci],
    matches: Array.from({ length: c }, (_, i) =>
      match(t(i * 2 + ci), t(i * 2 + 1 + ci), `UB ${i + 1}`, ci === 0 ? [2, i % 2] : null, i % 3 === 2 ? "b" : "a"),
    ),
  }));
  const lbCounts = size === 4 ? [1, 1] : size === 8 ? [2, 2, 1] : [4, 4, 2, 1];
  const lower = lbCounts.map((c, ci) => ({
    label: ci === lbCounts.length - 1 ? "Lower Final" : `Lower Round ${ci + 1}`,
    matches: Array.from({ length: c }, (_, i) =>
      match(
        t(i * 2 + 1 + ci),
        t(i * 2 + 2 + ci),
        `LB ${i + 1}`,
        ci === 0 ? [2, (i + 1) % 2] : null,
        (i + 1) % 3 === 0 ? "b" : "a",
      ),
    ),
  }));
  return {
    upper,
    lower,
    grandFinal: match(t(0), t(1), "Grand Final", null, "a"),
    qualified: t(0),
  };
}

export function roundRobinData(count, doubleRound = false) {
  const n = clampTeams(count);
  const t = (i) => teamTag(i % n);
  const games = Math.max(1, n - 1);
  const rows = Array.from({ length: n }, (_, i) => {
    const wins = Math.max(0, Math.round(games * (1 - i / Math.max(1, n - 1))));
    const losses = Math.max(0, games - wins);
    return { team: t(i), wins, losses, wl: `${wins}-${losses}`, points: wins * 3 };
  })
    .sort((a, b) => b.points - a.points || b.wins - a.wins)
    .map((row, i) => ({ ...row, rank: i + 1 }));
  const total = Math.max(2, Math.min(4, Math.ceil(n / 2)));
  const matchups = Array.from({ length: total }, (_, i) => ({
    tag: `Match ${i + 1}`,
    a: t(i * 2),
    b: t(i * 2 + 1),
  }));
  return { rows, matchups, doubleRound };
}

export function swissData(count) {
  const n = clampTeams(count);
  const t = (i) => teamTag(i % n);
  const m0 = n <= 4 ? 2 : 4;
  const m1 = Math.max(1, Math.ceil(m0 / 2));
  const m2 = Math.max(1, Math.ceil(m1 / 2));
  const mk = (prefix, num, offset) =>
    Array.from({ length: num }, (_, i) =>
      match(t(offset + i * 2), t(offset + i * 2 + 1), `${prefix} ${i + 1}`, null, "a"),
    );
  return {
    columns: [
      { label: "Round 1", pools: [{ record: "0-0", matches: mk("R1", m0, 0) }] },
      {
        label: "Round 2",
        pools: [
          { record: "1-0", matches: mk("R2", m1, 0) },
          { record: "0-1", matches: mk("R2", m1, 1) },
        ],
      },
      {
        label: "Round 3",
        pools: [
          { record: "2-0", matches: mk("R3", m2, 0), status: "qualified" },
          { record: "1-1", matches: mk("R3", m1, 1) },
          { record: "0-2", matches: mk("R3", m2, n - 2), status: "eliminated" },
        ],
      },
    ],
  };
}

export function gslData() {
  return {
    opening: [
      match("TEAM A", "TEAM B", "Opening 1", [2, 0], "a"),
      match("TEAM C", "TEAM D", "Opening 2", [2, 1], "a"),
    ],
    winners: match("TEAM A", "TEAM C", "Winners' Match", null, "a"),
    elimination: match("TEAM B", "TEAM D", "Elimination Match", null, "a"),
    decider: match("TEAM C", "TEAM B", "Decider Match", null, "a"),
    firstSeed: "TEAM A",
    secondSeed: "TEAM C",
    eliminated: "TEAM D",
  };
}

// ---------- Inline preview pieces ----------

function FpMatch({ m }) {
  const played = Array.isArray(m.score);
  return (
    <div className="fp-match">
      <div className="fp-match-top">
        <span>{m.tag}</span>
        <span className={`fp-result ${played ? "done" : ""}`}>{played ? `${m.score[0]} - ${m.score[1]}` : "VS"}</span>
      </div>
      <div className={`fp-team ${played && m.winner === "a" ? "win" : played ? "lose" : ""}`}>
        <span>{m.a}</span>
        {played && <b>{m.score[0]}</b>}
      </div>
      <div className={`fp-team ${played && m.winner === "b" ? "win" : played ? "lose" : ""}`}>
        <span>{m.b}</span>
        {played && <b>{m.score[1]}</b>}
      </div>
    </div>
  );
}

function FpColumns({ columns }) {
  return (
    <div className="fp-bracket">
      {columns.map((col) => (
        <div className="fp-col" key={col.label}>
          <div className="fp-col-head">{col.label}</div>
          <div className="fp-col-body">
            {col.matches.map((m, i) => (
              <FpMatch key={`${col.label}-${i}`} m={m} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SingleElimPreview({ count }) {
  const data = useMemo(() => singleElimData(count), [count]);
  return (
    <div className="fp-bracket">
      <FpColumns columns={data.columns} />
      <div className="fp-col fp-winner-col">
        <div className="fp-col-head">Winner</div>
        <div className="fp-winner">
          <strong>{data.winner}</strong>
          <span>Champion</span>
        </div>
      </div>
    </div>
  );
}

function DoubleElimPreview({ count }) {
  const data = useMemo(() => doubleElimData(count), [count]);
  return (
    <div className="fp-stack">
      <div>
        <div className="fp-section-label">Upper Bracket</div>
        <FpColumns columns={data.upper} />
      </div>
      <div>
        <div className="fp-section-label">Lower Bracket</div>
        <FpColumns columns={data.lower} />
      </div>
      <div className="fp-de-finals">
        <div className="fp-col">
          <div className="fp-col-head">Grand Final</div>
          <div className="fp-col-body">
            <FpMatch m={data.grandFinal} />
          </div>
        </div>
        <div className="fp-qualified">
          <strong>QUALIFIED</strong>
          <span>{data.qualified}</span>
        </div>
      </div>
    </div>
  );
}

function RoundRobinPreview({ count, doubleRound }) {
  const data = useMemo(() => roundRobinData(count, doubleRound), [count, doubleRound]);
  return (
    <div className="fp-rr">
      <div className="fp-rr-table">
        <div className="fp-rr-row fp-rr-head">
          <span>Rank</span>
          <span>Team</span>
          <span>W-L</span>
          <span>Points</span>
        </div>
        {data.rows.map((row) => (
          <div className="fp-rr-row" key={row.team}>
            <span>{row.rank}</span>
            <span>{row.team}</span>
            <span>{row.wl}</span>
            <span>{row.points}</span>
          </div>
        ))}
      </div>
      <div className="fp-rr-side">
        <div className="fp-section-label">{doubleRound ? "Sample Matchups · Home & Away" : "Sample Matchups"}</div>
        <div className="fp-pills">
          {data.matchups.map((m) => (
            <div className="fp-pill" key={m.tag}>
              <span>{m.a}</span>
              <em>VS</em>
              <span>{m.b}</span>
            </div>
          ))}
          {doubleRound &&
            data.matchups.map((m) => (
              <div className="fp-pill" key={`${m.tag}-return`}>
                <span>{m.b}</span>
                <em>VS</em>
                <span>{m.a}</span>
              </div>
            ))}
        </div>
        {doubleRound && <div className="fp-note">Every pair plays twice.</div>}
      </div>
    </div>
  );
}

function SwissPreview({ count }) {
  const data = useMemo(() => swissData(count), [count]);
  return (
    <div className="fp-swiss">
      {data.columns.map((col) => (
        <div className="fp-swiss-col" key={col.label}>
          <div className="fp-col-head">{col.label}</div>
          {col.pools.map((pool) => (
            <div className={`fp-pool ${pool.status || ""}`} key={pool.record}>
              <div className="fp-pool-head">
                <span>{pool.record}</span>
                {pool.status && <em>{pool.status === "qualified" ? "QUALIFIED" : "ELIMINATED"}</em>}
              </div>
              <div className="fp-pool-body">
                {pool.matches.map((m, i) => (
                  <FpMatch key={`${pool.record}-${i}`} m={m} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function GslPreview() {
  const data = useMemo(() => gslData(), []);
  return (
    <div className="fp-gsl">
      <div className="fp-gsl-col">
        <div className="fp-col-head">Opening Matches</div>
        <div className="fp-gsl-body">
          {data.opening.map((m) => (
            <FpMatch key={m.tag} m={m} />
          ))}
        </div>
      </div>
      <div className="fp-gsl-col">
        <div className="fp-col-head">Winners' Match</div>
        <div className="fp-gsl-body">
          <FpMatch m={data.winners} />
          <div className="fp-badge green">1st Seed · {data.firstSeed} · QUALIFIED</div>
        </div>
      </div>
      <div className="fp-gsl-col">
        <div className="fp-col-head">Elimination Match</div>
        <div className="fp-gsl-body">
          <FpMatch m={data.elimination} />
          <div className="fp-badge red">{data.eliminated} · ELIMINATED</div>
        </div>
      </div>
      <div className="fp-gsl-col">
        <div className="fp-col-head">Decider Match</div>
        <div className="fp-gsl-body">
          <FpMatch m={data.decider} />
          <div className="fp-badge green">2nd Seed · {data.secondSeed} · QUALIFIED</div>
        </div>
      </div>
    </div>
  );
}

// Compact live preview panel shown under the format dropdown of each active stage.
export function FormatPreview({ stageKey, format = "single", other = "", teamCount = 8 }) {
  const count = clampTeams(teamCount);
  const kind = previewKind(format, other, stageKey);
  const label = formatPreviewLabel(format, other, stageKey);
  const doubleRound = format === "doubleround" || /double/i.test(String(other || ""));

  function openSample() {
    const params = new URLSearchParams({
      preview: "true",
      stage: stageKey,
      format: kind,
      teams: String(count),
      label,
      double: doubleRound ? "1" : "0",
    });
    window.open(`/overlay/bracket?${params.toString()}`, "sample-bracket-overlay", "width=1920,height=1080");
  }

  return (
    <div className="fp-card">
      <div className="fp-head">
        <div className="fp-head-left">
          <span className="fp-title">Preview Bracket</span>
          <span className="fp-chip">
            {label} · {count} teams
          </span>
        </div>
        <button type="button" className="btn small fp-open-btn" onClick={openSample}>
          Open Sample Overlay
        </button>
      </div>
      <div className="fp-body">
        {kind === "single" && <SingleElimPreview count={count} />}
        {kind === "double" && <DoubleElimPreview count={count} />}
        {kind === "roundrobin" && <RoundRobinPreview count={count} doubleRound={doubleRound} />}
        {kind === "swiss" && <SwissPreview count={count} />}
        {kind === "gsl" && <GslPreview />}
      </div>
    </div>
  );
}
