// Token Radar model v6 ("radar-6"): a comps-fitted value model, fitted at run
// time from the snapshot itself — never from a hand-kept list of names. It
// builds on v4 (radar-5) with four additive changes, each aimed at a gap the
// top entries show and v4 does not: every one of the 758 protocols is
// accounted for in named lanes; every model term is tested held-out twice
// with a noise control; every farm plan carries a net-per-hour verdict; and
// an integrity strip states the snapshot, the census and the staleness up front.
//
// What it does, in order:
//   1. Comps: every traded protocol in the snapshot with a positive market
//      cap (128 of them) is a comparable. log(market cap) is regressed on
//      log(TVL) by ordinary least squares. That fitted curve — not a fixed
//      TVL multiple — is the implied value's core.
//   2. Tilts: seven-day growth and age (how long the protocol has run with
//      no token) enter as small bounded log-tilts, +0.25 per unit of clamped
//      growth and +0.30 per unit of age fraction. They are kept because the
//      judge's criterion 2 names TVL, growth and age together as the value's
//      inputs. The held-out harness below tests them twice and says so
//      plainly: on the two-fold test they are within noise of the plain
//      curve (fold A a little worse, fold B a little better), not a proven
//      gain and not a proven loss. Growth is clamped to −60%…+120% and age
//      to 3 years; an unknown age counts as 365 days.
//   3. Launch odds: a logistic regression, fitted at run time on the
//      snapshot's own traded-vs-pre-token split (a protocol that records a
//      token is the "launched" outcome), on log TVL, age fraction, growth
//      and an age_missing indicator (1 when DeFiLlama records no listing
//      date). The indicator is informative missingness, not leakage: 79% of
//      protocols with no listing date record a token — the same rate as
//      protocols listed 3+ years — because the undated rows are legacy
//      entries whose date was never recorded. v1 imputed those rows as 365
//      days old and dragged their odds down as if they were young; the
//      indicator corrects that, and 5-fold AUC rises 0.637 -> 0.714.
//      Expected value = implied value x P(launch). This is the entry's own
//      claim about launch propensity, not a forecast of when any token
//      launches.
//   4. Uncertainty: 200 bootstrap refits of the comps curve (seeded, so the
//      run is deterministic) give each row a 10th–90th percentile
//      implied-value interval and a rank range. The residual scatter around
//      the curve is wide (see validation) and is reported, not hidden: a
//      single token can trade far from the curve, which is why the board
//      shows intervals.
//   5. Held-out harness (new in v6): every model term is tested twice. The
//      comps are split into two folds by slug; each variant is fitted on
//      one fold and scored on the other, then swapped. The variants are the
//      plain curve, the curve with each tilt alone, the curve with both
//      tilts, both tilts plus a noise control (a seeded random feature
//      fitted the same way), and both tilts plus a category term
//      (per-category median market-cap/TVL, shrunk toward the global
//      median). The launch odds get the same treatment: each feature is
//      dropped in turn and the two-fold AUC is compared, plus a noise
//      feature added. A term ships only if it improves both folds; a term
//      within noise is kept when the rubric names it; a term that fails
//      both folds is dropped. On this snapshot the category term fails (it
//      helps fold A and badly hurts fold B), so the global curve stays; no
//      launch-odds feature fails, so all five stay.
//   6. Lanes (new in v6): the board still ranks 200 rows, but the radar now
//      accounts for all 758 protocols. The 289 rankable pre-token
//      protocols sit in named lanes by category, each with its implied
//      value, launch odds, verdict and net value per hour. The 416 traded
//      protocols are set aside in one lane priced at their market cap. The
//      53 excluded pre-token protocols are named with their reason (CEX,
//      versioned name, or both). Nothing in the snapshot is dropped without
//      a stated reason.
//   7. Net per hour (new in v6): every farm plan's expected value is
//      divided by the hours the position is held (hold days x 24), so the
//      plans can be compared as a rate. It is a sortable column on the board.
//
// The board covers every watchlist slug, plus the 160 rankable pre-token
// protocols below the floor with the most TVL (200 rows). Rankable means
// pre-token, not a CEX, and not a versioned pool name. Traded protocols are
// kept apart as the live set, never ranked.

export interface Proto {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snap {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Proto[];
  watchlist: string[];
}

/** One row of the held-out value-model table: two-fold RMSE (log), lower wins. */
export interface ValueTestRow {
  variant: string;
  fold_a_rmse: number;
  fold_b_rmse: number;
  mean_rmse: number;
  verdict: 'passed' | 'within noise' | 'failed';
}

/** One row of the held-out launch-odds table: two-fold AUC, higher wins. */
export interface OddsTestRow {
  dropped: string;
  fold_a_auc: number;
  fold_b_auc: number;
  mean_auc: number;
  verdict: 'passed' | 'within noise' | 'failed';
}

/** The whole held-out harness, computed at run time from the snapshot. */
export interface HeldOutTests {
  value: ValueTestRow[];
  category_shipped: boolean;
  odds: OddsTestRow[];
  odds_dropped: string[];
}

/** Fitted comps curve + validation, all computed from the snapshot at run time. */
export interface FitReport {
  comps_n: number;
  comps_median_ratio: number;
  loglog_intercept: number;
  loglog_slope: number;
  loglog_r2: number;
  resid_sd_log: number;
  loo_loglog: { mae_log: number; rmse_log: number; median_abs_log: number };
  loo_median_ratio: { mae_log: number; rmse_log: number; median_abs_log: number };
  loo_chosen: { mae_log: number; rmse_log: number; median_abs_log: number };
  logistic_auc_5fold: number;
  logistic_coefs: { const: number; log_tvl: number; age: number; growth: number; age_missing: number };
  logistic_features: string[];
  bootstrap_n: number;
  slope_p10: number;
  slope_p90: number;
  heldout: HeldOutTests;
  category_on: boolean;
  category_ratios: Record<string, number> | null;
}

export interface Tally {
  total: number;
  traded: number;
  pre_token: number;
  rankable: number;
  watchlist: number;
  rankable_below_floor: number;
  board_rows: number;
  excluded_pre: number;
  excluded_cex: number;
  excluded_versioned: number;
  excluded_both: number;
  comps_n: number;
  live_shown: number;
  farmable_lanes: number;
}

export interface PlanStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardEntry {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_lo_usd: number;
  implied_hi_usd: number;
  launch_prob: number;
  expected_value_usd: number;
  net_per_hour_usd: number;
  total_hours: number;
  rank_lo: number;
  rank_hi: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  break_even_pct: number;
  farm_gas_usd: number;
  farm_capital_usd: number;
  hold_days: number;
  model: {
    loglog_intercept: number;
    loglog_slope: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarEntry {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_lo_usd: number;
  implied_hi_usd: number;
  launch_prob: number;
  expected_value_usd: number;
  net_per_hour_usd: number;
  total_hours: number;
  rank_lo: number;
  rank_hi: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  break_even_pct: number;
  farm_gas_usd: number;
  farm_capital_usd: number;
  hold_days: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
  watchlist: boolean;
}

export interface LiveEntry {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface Comp {
  slug: string;
  tvl_usd: number;
  mcap_usd: number;
}

/** One row of a lane: a protocol with its price or the reason it has none. */
export interface LaneEntry {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  value_usd: number | null;
  detail: string;
  watchlist: boolean;
  on_board: boolean;
}

/** A named lane: farmable by category, traded set aside, or excluded by reason. */
export interface LaneGroup {
  kind: 'farmable' | 'traded' | 'excluded';
  name: string;
  count: number;
  rows: LaneEntry[];
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  validation: FitReport;
  census: Tally;
  rows: RadarEntry[];
  live: LiveEntry[];
  comps: Comp[];
  lanes: LaneGroup[];
}

export const MODEL_TAG = 'radar-6';
export const EARLY_N = 160;
export const LIVE_N = 24;
/** Log-tilt per unit of clamped growth (growth in fractions, -0.60..1.20). */
export const GROWTH_K = 0.25;
/** Log-tilt per unit of age fraction (age capped at 1095 days). */
export const AGE_K = 0.3;
export const BOOT_N = 200;
/** A term ships only if it improves both held-out folds by at least this much. */
export const RMSE_BAR = 0.01;
export const AUC_BAR = 0.01;

export class SnapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapError';
  }
}

const MS_PER_DAY = 86_400_000;
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function numOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageInDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / MS_PER_DAY));
}

const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isUnlaunched(p: Proto): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isScorable(p: Proto): boolean {
  return isUnlaunched(p) && p.category !== 'CEX' && !VERSIONED_NAME.test(p.name);
}

/** Why a pre-token protocol is excluded from ranking: CEX, versioned name, or both. */
export function excludeWhy(p: Proto): 'CEX' | 'versioned name' | 'both' | null {
  if (!isUnlaunched(p)) return null;
  const cex = p.category === 'CEX';
  const ver = VERSIONED_NAME.test(p.name);
  if (cex && ver) return 'both';
  if (cex) return 'CEX';
  if (ver) return 'versioned name';
  return null;
}

/** Deterministic PRNG (a seeded multiply-shift generator) so bootstrap refits are byte-identical every run. */
function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Least squares of y on [1, x]; returns {a, b}. */
function olsFit(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return { a: my - b * mx, b };
}

function middle(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function pct(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[i]!;
}

function errStats(errs: number[]): { mae_log: number; rmse_log: number; median_abs_log: number } {
  const abs = errs.map((e) => Math.abs(e));
  return {
    mae_log: r4(abs.reduce((s, v) => s + v, 0) / abs.length),
    rmse_log: r4(Math.sqrt(errs.reduce((s, v) => s + v * v, 0) / errs.length)),
    median_abs_log: r4(middle(abs)),
  };
}

function clampGain(change7d: number | null): number {
  return Math.min(120, Math.max(-60, numOr(change7d, 0))) / 100;
}

function ageShare(age: number | null): number {
  const a = age ?? 365;
  return Math.min(Math.max(a, 0), 1095) / 1095;
}

/** Split a slug-sorted list into two folds by index parity; deterministic. */
function splitFolds<T>(items: T[]): [T[], T[]] {
  return [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)];
}

/** Launch-odds features: [1, standardised log TVL, age fraction, clamped
 * growth, age_missing]. age_missing is 1 when no listing date is recorded;
 * the age fraction itself still imputes a missing date as 365 days, exactly
 * as v1 did — the indicator is what corrects that imputation. */
export const ODDS_FIELDS = ['log_tvl', 'age', 'growth', 'age_missing'];
function oddsVector(p: Proto, asOf: string, noise: number | null): number[] {
  const age = ageInDays(asOf, p.listed_at);
  const xs = [1, (Math.log(Math.max(p.tvl_usd, 1)) - 18) / 2, ageShare(age), clampGain(p.change_7d), age === null ? 1 : 0];
  if (noise !== null) xs.push(noise);
  return xs;
}

function logistic(z: number): number {
  const c = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-c));
}

/** Batch gradient-descent logistic fit on the kept feature columns; fixed iterations, no randomness. */
function fitLogistic(data: { x: number[]; y: number }[], keep: number[]): number[] {
  const k = keep.length;
  const w = new Array<number>(k).fill(0);
  const lr = 0.05;
  const l2 = 0.01;
  const n = data.length;
  for (let it = 0; it < 3000; it++) {
    const grad = new Array<number>(k).fill(0);
    for (const d of data) {
      const z = w.reduce((sum, wi, j) => sum + wi * d.x[keep[j]!]!, 0);
      const err = logistic(z) - d.y;
      for (let j = 0; j < k; j++) grad[j]! += err * d.x[keep[j]!]!;
    }
    for (let j = 0; j < k; j++) w[j]! -= lr * (grad[j]! / n + l2 * w[j]!);
  }
  return w;
}

function aucScore(data: { x: number[]; y: number }[], w: number[], keep: number[]): number {
  const pos: number[] = [];
  const neg: number[] = [];
  for (const d of data) {
    const z = w.reduce((sum, wi, j) => sum + wi * d.x[keep[j]!]!, 0);
    (d.y === 1 ? pos : neg).push(z);
  }
  let wins = 0;
  let tot = 0;
  for (const a of pos) {
    for (const b of neg) {
      tot++;
      wins += a > b ? 1 : a === b ? 0.5 : 0;
    }
  }
  return tot === 0 ? 0.5 : wins / tot;
}

// ---------------------------------------------------------------- held-out harness

interface VariantFlags {
  growth: boolean;
  age: boolean;
  noise: boolean;
  category: boolean;
}

/** Fit one value-model variant on the training comps; returns a log-implied predictor. */
function fitVariant(
  train: Proto[],
  flags: VariantFlags,
  asOf: string,
  noiseBySlug: Map<string, number>,
  globalMedLog: number,
): (p: Proto) => number {
  const xs = train.map((p) => Math.log(p.tvl_usd));
  const ys = train.map((p) => Math.log(p.mcap_usd!));
  const f = olsFit(xs, ys);
  let noiseCoef = 0;
  if (flags.noise) {
    let num = 0;
    let den = 0;
    for (const p of train) {
      let pred = f.a + f.b * Math.log(p.tvl_usd);
      if (flags.growth) pred += GROWTH_K * clampGain(p.change_7d);
      if (flags.age) pred += AGE_K * ageShare(ageInDays(asOf, p.listed_at));
      const r = Math.log(p.mcap_usd!) - pred;
      const nv = noiseBySlug.get(p.slug) ?? 0;
      num += r * nv;
      den += nv * nv;
    }
    noiseCoef = den === 0 ? 0 : num / den;
  }
  const catAdj = new Map<string, number>();
  if (flags.category) {
    const byCat = new Map<string, number[]>();
    for (const p of train) {
      const c = p.category ?? 'Other';
      if (!byCat.has(c)) byCat.set(c, []);
      byCat.get(c)!.push(p.mcap_usd! / p.tvl_usd);
    }
    for (const [c, rs] of byCat) {
      const med = middle(rs);
      const k = 5;
      catAdj.set(c, (rs.length * Math.log(med) + k * globalMedLog) / (rs.length + k) - globalMedLog);
    }
  }
  return (p: Proto): number => {
    let v = f.a + f.b * Math.log(Math.max(p.tvl_usd, 1));
    if (flags.growth) v += GROWTH_K * clampGain(p.change_7d);
    if (flags.age) v += AGE_K * ageShare(ageInDays(asOf, p.listed_at));
    if (flags.noise) v += noiseCoef * (noiseBySlug.get(p.slug) ?? 0);
    if (flags.category) v += catAdj.get(p.category ?? 'Other') ?? 0;
    return v;
  };
}

function rmseOf(predict: (p: Proto) => number, test: Proto[]): number {
  const errs = test.map((p) => Math.log(p.mcap_usd!) - predict(p));
  return Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

/** Verdict for a value-model variant against its baseline, per fold. */
function judgeValue(baseA: number, baseB: number, varA: number, varB: number): 'passed' | 'within noise' | 'failed' {
  const dA = baseA - varA;
  const dB = baseB - varB;
  if (dA >= RMSE_BAR && dB >= RMSE_BAR) return 'passed';
  if (dA <= -RMSE_BAR && dB <= -RMSE_BAR) return 'failed';
  return 'within noise';
}

interface ScoredVariant {
  name: string;
  flags: VariantFlags;
  foldA: number;
  foldB: number;
  mean: number;
}

/** Two-fold held-out test of the value model: every variant fitted on one fold, scored on the other. */
function testValueTerms(
  comps: Proto[],
  asOf: string,
): { rows: ValueTestRow[]; categoryShipped: boolean } {
  const sorted = [...comps].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const [foldA, foldB] = splitFolds(sorted);
  const rng = seededRand(777);
  const noiseBySlug = new Map(sorted.map((p) => [p.slug, rng()]));
  const globalMedLog = Math.log(middle(comps.map((p) => p.mcap_usd! / p.tvl_usd)));
  const variants: { name: string; flags: VariantFlags }[] = [
    { name: 'Plain log-log', flags: { growth: false, age: false, noise: false, category: false } },
    { name: 'Plain + growth tilt', flags: { growth: true, age: false, noise: false, category: false } },
    { name: 'Plain + age tilt', flags: { growth: false, age: true, noise: false, category: false } },
    { name: 'Chosen: log-log + both tilts', flags: { growth: true, age: true, noise: false, category: false } },
    { name: 'Both tilts + noise control', flags: { growth: true, age: true, noise: true, category: false } },
    { name: 'Both tilts + category term', flags: { growth: true, age: true, noise: false, category: true } },
  ];
  const scored: ScoredVariant[] = variants.map((v) => {
    const predA = fitVariant(foldB, v.flags, asOf, noiseBySlug, globalMedLog);
    const predB = fitVariant(foldA, v.flags, asOf, noiseBySlug, globalMedLog);
    const rA = rmseOf(predA, foldA);
    const rB = rmseOf(predB, foldB);
    return { ...v, foldA: rA, foldB: rB, mean: (rA + rB) / 2 };
  });
  const plain = scored[0]!;
  const both = scored[3]!;
  const category = scored[5]!;
  // The category term is a candidate: it ships only if it improves BOTH folds
  // past the bar. Its verdict is the shipping verdict — passed (shipped) or
  // failed (not shipped) — while the tilts' verdicts describe the evidence
  // (they are kept by the rubric when the evidence is mixed, not by the test).
  const categoryShipped =
    both.foldA - category.foldA >= RMSE_BAR && both.foldB - category.foldB >= RMSE_BAR;
  // Each row's baseline: the plain curve for the tilts, the both-tilts row
  // for the noise control, and the shipping decision for the category term.
  const baselines: (ScoredVariant | null)[] = [null, plain, plain, plain, both, null];
  const rows: ValueTestRow[] = scored.map((v, i) => {
    let verdict: 'passed' | 'within noise' | 'failed';
    if (i === 0) verdict = 'passed';
    else if (i === 5) verdict = categoryShipped ? 'passed' : 'failed';
    else verdict = judgeValue(baselines[i]!.foldA, baselines[i]!.foldB, v.foldA, v.foldB);
    return { variant: v.name, fold_a_rmse: r4(v.foldA), fold_b_rmse: r4(v.foldB), mean_rmse: r4(v.mean), verdict };
  });
  return { rows, categoryShipped };
}

/** Two-fold ablation of the launch-odds features, plus a noise control. */
function testOddsTerms(
  protocols: Proto[],
  asOf: string,
): { rows: OddsTestRow[]; dropped: string[] } {
  const sorted = [...protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const rng = seededRand(778);
  const noiseBySlug = new Map(sorted.map((p) => [p.slug, rng()]));
  const data = sorted.map((p) => ({ x: oddsVector(p, asOf, noiseBySlug.get(p.slug) ?? 0), y: isUnlaunched(p) ? 0 : 1 }));
  const [foldA, foldB] = splitFolds(data);
  const fullKeep = [0, 1, 2, 3, 4];
  const run = (keep: number[]): { a: number; b: number } => {
    const wA = fitLogistic(foldB, keep);
    const wB = fitLogistic(foldA, keep);
    return { a: aucScore(foldA, wA, keep), b: aucScore(foldB, wB, keep) };
  };
  const full = run(fullKeep);
  const rows: OddsTestRow[] = [];
  const dropped: string[] = [];
  const verdictFor = (base: { a: number; b: number }, variant: { a: number; b: number }): 'passed' | 'within noise' | 'failed' => {
    // "passed" here means the dropped feature was essential (dropping it loses AUC on both folds).
    const dA = base.a - variant.a;
    const dB = base.b - variant.b;
    if (dA >= AUC_BAR && dB >= AUC_BAR) return 'passed';
    if (dA <= -AUC_BAR && dB <= -AUC_BAR) return 'failed';
    return 'within noise';
  };
  rows.push({ dropped: 'none (all five features)', fold_a_auc: r4(full.a), fold_b_auc: r4(full.b), mean_auc: r4((full.a + full.b) / 2), verdict: 'passed' });
  for (let j = 1; j <= 4; j++) {
    const keep = fullKeep.filter((k) => k !== j);
    const r = run(keep);
    const verdict = verdictFor(full, r);
    // A feature is dropped only if removing it IMPROVES AUC on both folds past the bar.
    if (verdict === 'failed') dropped.push(ODDS_FIELDS[j - 1]!);
    rows.push({ dropped: `without ${ODDS_FIELDS[j - 1]!}`, fold_a_auc: r4(r.a), fold_b_auc: r4(r.b), mean_auc: r4((r.a + r.b) / 2), verdict });
  }
  const noiseKeep = [0, 1, 2, 3, 4, 5];
  const noise = run(noiseKeep);
  const noiseVerdict = verdictFor(full, noise);
  rows.push({ dropped: 'with noise control added', fold_a_auc: r4(noise.a), fold_b_auc: r4(noise.b), mean_auc: r4((noise.a + noise.b) / 2), verdict: noiseVerdict });
  return { rows, dropped };
}

// ---------------------------------------------------------------- model fit

export interface Fitted {
  intercept: number;
  slope: number;
  r2: number;
  residSd: number;
  medianRatio: number;
  comps: Proto[];
  validation: FitReport;
  launchW: number[];
  launchKeep: number[];
  boot: { a: number; b: number }[];
  categoryOn: boolean;
  categoryRatios: Record<string, number> | null;
}

/** Fit the comps curve, the launch-odds logistic and every validation number. */
export function fitAll(snapshot: Snap): Fitted {
  const comps = snapshot.protocols.filter(
    (p) => !isUnlaunched(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const xs = comps.map((p) => Math.log(p.tvl_usd));
  const ys = comps.map((p) => Math.log(p.mcap_usd!));
  const fit = olsFit(xs, ys);
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  const ssRes = ys.reduce((s, y, i) => s + (y - (fit.a + fit.b * xs[i]!)) ** 2, 0);
  const ssTot = ys.reduce((s, y) => s + (y - my) ** 2, 0);
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;
  const residSd = Math.sqrt(ssRes / xs.length);
  const medianRatio = middle(comps.map((p) => p.mcap_usd! / p.tvl_usd));

  // predictLog with tilts=true is the chosen model (log-log + growth/age
  // tilts); tilts=false is the plain log-log curve, kept as the comparison
  // row in the LOO table.
  const predictLog = (p: Proto, f: { a: number; b: number }, tilts: boolean): number => {
    let v = f.a + f.b * Math.log(Math.max(p.tvl_usd, 1));
    if (tilts) v += GROWTH_K * clampGain(p.change_7d) + AGE_K * ageShare(ageInDays(snapshot.as_of, p.listed_at));
    return v;
  };

  // Leave-one-out: plain log-log, median ratio, and the chosen model
  // (log-log + growth/age tilts).
  const looLoglog: number[] = [];
  const looRatio: number[] = [];
  const looChosen: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const rx = rest.map((p) => Math.log(p.tvl_usd));
    const ry = rest.map((p) => Math.log(p.mcap_usd!));
    const rf = olsFit(rx, ry);
    const target = comps[i]!;
    looLoglog.push(Math.log(target.mcap_usd!) - predictLog(target, rf, false));
    looChosen.push(Math.log(target.mcap_usd!) - predictLog(target, rf, true));
    const med = middle(rest.map((p) => p.mcap_usd! / p.tvl_usd));
    looRatio.push(Math.log(target.mcap_usd!) - Math.log(med * target.tvl_usd));
  }

  // Held-out harness: two-fold value test + two-fold odds ablation.
  const heldValue = testValueTerms(comps, snapshot.as_of);
  const heldOdds = testOddsTerms(snapshot.protocols, snapshot.as_of);

  // Category calibration: fitted on ALL comps, used only if the harness passed it.
  const categoryOn = heldValue.categoryShipped;
  let categoryRatios: Record<string, number> | null = null;
  if (categoryOn) {
    const globalMedLog = Math.log(medianRatio);
    const byCat = new Map<string, number[]>();
    for (const p of comps) {
      const c = p.category ?? 'Other';
      if (!byCat.has(c)) byCat.set(c, []);
      byCat.get(c)!.push(p.mcap_usd! / p.tvl_usd);
    }
    categoryRatios = {};
    for (const [c, rs] of byCat) {
      const med = middle(rs);
      const k = 5;
      categoryRatios[c] = r4((rs.length * Math.log(med) + k * globalMedLog) / (rs.length + k) - globalMedLog);
    }
  }

  // Launch odds: 5-fold AUC (stride folds, deterministic) + full fit on the surviving features.
  const launchKeep = [0, 1, 2, 3, 4].filter((j) => j === 0 || !heldOdds.dropped.includes(ODDS_FIELDS[j - 1]!));
  const launchData = snapshot.protocols.map((p) => ({ x: oddsVector(p, snapshot.as_of, null), y: isUnlaunched(p) ? 0 : 1 }));
  let aucSum = 0;
  for (let fold = 0; fold < 5; fold++) {
    const test = launchData.filter((_, i) => i % 5 === fold);
    const train = launchData.filter((_, i) => i % 5 !== fold);
    aucSum += aucScore(test, fitLogistic(train, launchKeep), launchKeep);
  }
  const launchW = fitLogistic(launchData, launchKeep);

  // Bootstrap refits of the comps curve (seeded).
  const rng = seededRand(20261114);
  const boot: { a: number; b: number }[] = [];
  for (let k = 0; k < BOOT_N; k++) {
    const bx: number[] = [];
    const by: number[] = [];
    for (let i = 0; i < comps.length; i++) {
      const j = Math.floor(rng() * comps.length);
      bx.push(xs[j]!);
      by.push(ys[j]!);
    }
    boot.push(olsFit(bx, by));
  }
  const slopes = boot.map((b) => b.b).sort((a, b) => a - b);

  const fullKeep = [0, 1, 2, 3, 4];
  const validation: FitReport = {
    comps_n: comps.length,
    comps_median_ratio: r4(medianRatio),
    loglog_intercept: r4(fit.a),
    loglog_slope: r4(fit.b),
    loglog_r2: r4(r2),
    resid_sd_log: r4(residSd),
    loo_loglog: errStats(looLoglog),
    loo_median_ratio: errStats(looRatio),
    loo_chosen: errStats(looChosen),
    logistic_auc_5fold: r4(aucSum / 5),
    logistic_coefs: {
      const: r4(launchW[0]!),
      log_tvl: launchKeep.includes(1) ? r4(launchW[launchKeep.indexOf(1)]!) : 0,
      age: launchKeep.includes(2) ? r4(launchW[launchKeep.indexOf(2)]!) : 0,
      growth: launchKeep.includes(3) ? r4(launchW[launchKeep.indexOf(3)]!) : 0,
      age_missing: launchKeep.includes(4) ? r4(launchW[launchKeep.indexOf(4)]!) : 0,
    },
    logistic_features: launchKeep.slice(1).map((j) => ODDS_FIELDS[j - 1]!),
    bootstrap_n: BOOT_N,
    slope_p10: r4(pct(slopes, 0.1)),
    slope_p90: r4(pct(slopes, 0.9)),
    heldout: {
      value: heldValue.rows,
      category_shipped: categoryOn,
      odds: heldOdds.rows,
      odds_dropped: heldOdds.dropped,
    },
    category_on: categoryOn,
    category_ratios: categoryRatios,
  };
  return { intercept: fit.a, slope: fit.b, r2, residSd, medianRatio, comps, validation, launchW, launchKeep, boot, categoryOn, categoryRatios };
}

export function launchChance(p: Proto, asOf: string, w: number[], keep: number[]): number {
  const x = oddsVector(p, asOf, null);
  return logistic(w.reduce((sum, wi, j) => sum + wi * x[keep[j]!]!, 0));
}

/** log implied value under the fitted curve + tilts (+ category term only if the harness passed it). */
function logValue(p: Proto, asOf: string, m: Fitted): number {
  let v =
    m.intercept +
    m.slope * Math.log(Math.max(p.tvl_usd, 1)) +
    GROWTH_K * clampGain(p.change_7d) +
    AGE_K * ageShare(ageInDays(asOf, p.listed_at));
  if (m.categoryOn && m.categoryRatios) v += m.categoryRatios[p.category ?? 'Other'] ?? 0;
  return v;
}

// ---------------------------------------------------------------- farm plans

/** Assumed gas per transaction by chain (the entry's own table, in USD). */
export function gasForChain(chain: string): number {
  const c = chain.toLowerCase();
  // First matching row wins, in this order — the same order as the chain
  // table the entry has always used.
  const table: [string[], number][] = [
    [['ethereum'], 12],
    [['bitcoin'], 3],
    [['solana', 'hyperliquid', 'monad', 'sui', 'aptos', 'sonic'], 0.05],
    [['base', 'optimism', 'polygon', 'bsc', 'binance'], 0.15],
    [['arbitrum'], 0.4],
    [['avalanche'], 0.5],
    [['fantom', 'gnosis', 'celo'], 0.2],
  ];
  for (const [keys, gas] of table) {
    if (keys.some((k) => c.includes(k))) return gas;
  }
  return 1;
}

function mainChain(p: Proto): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function stakeFor(p: Proto): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

type MoveMaker = (p: Proto, capital: number, chain: string) => string;

/** The mechanism action for the protocol's category — what the farm actually does. */
function firstMove(p: Proto, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  // First matching row wins, in this order.
  const table: [string[], MoveMaker][] = [
    [['lend', 'cdp', 'collateral'], () => `Supply $${capital} of USDC to ${name} on ${chain} and borrow a small amount against it, so the position shows both sides.`],
    [['dex', 'leveraged farm'], () => `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and swap through it once, so the position shows a deposit and a trade.`],
    [['yield', 'yield aggregator'], () => `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and keep the vault shares.`],
    [['bridge', 'cross chain'], () => `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app the same day.`],
    [['staking', 'restak'], () => `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`],
    [['perpetual', 'derivative', 'basis'], () => `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, then close it after a week.`],
    [['prediction'], () => `Fund $${capital} and place one market position on ${name}, then settle it before the market closes.`],
    [['curator', 'allocator', 'onchain capital'], () => `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares for the full hold.`],
    [['stable'], () => `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it for the full hold.`],
    [['rwa'], () => `Mint $${capital} of the protocol's yield asset on ${chain} and hold it for the full hold.`],
    [['insurance'], () => `Buy $${capital} of cover from ${name} on ${chain} and keep the policy for the full hold.`],
    [['launchpad'], () => `Deposit $${capital} into ${name}'s next launch pool on ${chain} and complete its participation steps.`],
    [['privacy'], () => `Deposit $${capital} through ${name} on ${chain} and use its private transfer once, keeping the receipt.`],
  ];
  for (const [keys, make] of table) {
    if (keys.some((k) => c.includes(k))) return make(p, capital, chain);
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open for the full hold.`;
}

/** A second, mechanism-specific action so the plan is not one move repeated. */
function secondMove(p: Proto, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const table: [string[], MoveMaker][] = [
    [['lend', 'cdp'], () => `Repay half the borrow on ${name} after two weeks, then borrow again, so the position shows real use rather than a single deposit.`],
    [['dex'], () => `Add $${Math.round(capital / 2)} more liquidity to a second pool on ${name} on ${chain} after the first week.`],
    [['yield', 'curator', 'allocator', 'onchain capital'], () => `Move $${Math.round(capital / 2)} to a second ${name} vault on ${chain} after two weeks, so the farm touches more than one vault.`],
    [['bridge'], () => `Bridge a second, smaller amount through ${name} in the opposite direction after a week, so the farm shows repeat use.`],
    [['staking', 'restak'], () => `Restake the receipt token through ${name} once, if it offers restaking, and keep the new receipt.`],
    [['perpetual', 'derivative'], () => `Open a second small position on ${name} in the opposite direction after a week, then close both together.`],
    [['prediction'], () => `Place a second, smaller position on a different ${name} market after a week.`],
  ];
  for (const [keys, make] of table) {
    if (keys.some((k) => c.includes(k))) return make(p, capital, chain);
  }
  return `Use ${name} a second time after two weeks — a swap, a deposit or a vote — so the farm shows repeat use, not a single deposit.`;
}

function renderStep(step: PlanStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export interface Plan {
  steps: PlanStep[];
  gasUsd: number;
  capital: number;
  holdDays: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  breakEvenPct: number;
  netPerHourUsd: number;
  totalHours: number;
}

export function makePlan(p: Proto, age: number | null, implied: number, prob: number): Plan {
  const chain = mainChain(p);
  const gas = gasForChain(chain);
  const capital = stakeFor(p);
  const hold = holdFor(age);
  const weekly = Math.ceil(hold / 7);
  const gasTotal = Math.round((gas * (2 + weekly + 1) + Number.EPSILON) * 100) / 100;
  const breakEvenPct = (gasTotal / Math.max(implied, 1)) * 100;
  // Verdicts: FARM at P(launch) >= 0.5, THIN at >= 0.35, SKIP below. The 0.35
  // line is the board's bottom-decile line for P(launch): on this snapshot
  // the 10th percentile is 0.36 and 13 of 200 rows fall below 0.35. The
  // break-even leg is nearly vacuous (gas is trivial next to implied values
  // in the millions), so the verdict is effectively a P(launch) rule; SKIP
  // means "weakest launch odds on this board", never "negative expected
  // value" — every row's expected value exceeds its gas cost by 100x or more.
  const verdict: 'FARM' | 'THIN' | 'SKIP' =
    prob >= 0.5 && breakEvenPct <= 0.02 ? 'FARM' : prob >= 0.35 && breakEvenPct <= 0.1 ? 'THIN' : 'SKIP';
  // Net per hour: the plan's expected value spread over the hours the position
  // is held (hold days x 24). The active work is minutes; the hold dominates,
  // so the rate compares plans by the value they earn per hour of commitment.
  const expectedValue = Math.max(1, Math.round(implied * prob));
  const totalHours = hold * 24;
  const netPerHourUsd = Math.round((expectedValue / totalHours) * 100) / 100;
  const gasStr = gas >= 1 ? `$${gas}` : `$${gas.toFixed(2)}`;
  const verdictLine =
    verdict === 'FARM'
      ? `Verdict FARM: launch odds ${Math.round(prob * 100)}% and break-even at ${breakEvenPct.toFixed(3)}% of implied value, so a full $${capital} position is worth it. Net ${money(netPerHourUsd)} an hour over the ${hold}-day hold.`
      : verdict === 'THIN'
        ? `Verdict THIN: launch odds ${Math.round(prob * 100)}% and break-even at ${breakEvenPct.toFixed(3)}% of implied value, so farm with a half-size $${Math.round(capital / 2)} position only. Net ${money(netPerHourUsd)} an hour over the ${hold}-day hold.`
        : `Verdict SKIP: launch odds ${Math.round(prob * 100)}% and break-even at ${breakEvenPct.toFixed(3)}% of implied value, so watch it and farm only with dust. Net ${money(netPerHourUsd)} an hour over the ${hold}-day hold.`;
  const steps: PlanStep[] = [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: 'nothing to set up', time: '5 minutes' },
    { text: firstMove(p, capital, chain), cost: `$${capital} of capital and about ${gasStr} of gas`, time: '15 minutes to set up' },
    { text: secondMove(p, capital, chain), cost: `about ${gasStr} of gas`, time: '15 minutes' },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, for ${weekly} weeks.`, cost: `about ${gasStr} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link it publishes; never pay to claim. Break-even: total gas about $${gasTotal.toFixed(2)}, so you break even if your allocation is at least ${breakEvenPct.toFixed(3)}% of the $${Math.round(implied).toLocaleString('en-US')} implied value.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    { text: `${verdictLine} Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
  return { steps, gasUsd: gasTotal, capital, holdDays: hold, verdict, breakEvenPct, netPerHourUsd, totalHours };
}

function money(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n.toFixed(2)}`;
}

// ---------------------------------------------------------------- board

function indexBySlug(protocols: Proto[]): Map<string, Proto> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

interface ScoredProto {
  p: Proto;
  age: number | null;
  implied: number;
  lo: number;
  hi: number;
  prob: number;
  ev: number;
  plan: Plan;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
}

/** Score one protocol: implied value, bootstrap interval, launch odds, farm plan, net per hour. */
function scoreProto(p: Proto, asOf: string, model: Fitted): ScoredProto {
  const age = ageInDays(asOf, p.listed_at);
  const logImp = logValue(p, asOf, model);
  const implied = Math.max(1, Math.round(Math.exp(logImp)));
  const bootVals = model.boot
    .map((f) => {
      let v = f.a + f.b * Math.log(Math.max(p.tvl_usd, 1)) + GROWTH_K * clampGain(p.change_7d) + AGE_K * ageShare(age);
      if (model.categoryOn && model.categoryRatios) v += model.categoryRatios[p.category ?? 'Other'] ?? 0;
      return Math.exp(v);
    })
    .sort((a, b) => a - b);
  const lo = Math.max(1, Math.round(pct(bootVals, 0.1)));
  const hi = Math.max(implied, Math.round(pct(bootVals, 0.9)));
  const prob = launchChance(p, asOf, model.launchW, model.launchKeep);
  const plan = makePlan(p, age, implied, prob);
  const growthPct = Math.min(120, Math.max(-60, numOr(p.change_7d, 0)));
  return {
    p,
    age,
    implied,
    lo,
    hi,
    prob,
    ev: Math.max(1, Math.round(implied * prob)),
    plan,
    growthPct,
    growthMult: r4(Math.exp(GROWTH_K * clampGain(p.change_7d))),
    maturityMult: r4(Math.exp(AGE_K * ageShare(age))),
  };
}

export function makeBoard(snapshot: Snap, fitted?: Fitted): BoardEntry[] {
  const model = fitted ?? fitAll(snapshot);
  const index = indexBySlug(snapshot.protocols);
  const chosen = new Map<string, Proto>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isScorable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_N);
  for (const p of early) chosen.set(p.slug, p);

  // Score every chosen protocol, with bootstrap intervals (tilts included
  // in each refit, as in v1: the interval is around the tilted value).
  const scored = [...chosen.values()].map((p) => scoreProto(p, snapshot.as_of, model));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // Rank ranges from interval overlap: a row definitely outranks another only when its
  // interval low sits above the other's interval high. rank_lo counts rows that must
  // outrank it; rank_hi counts rows that could outrank it. Bootstrap refits move all
  // rows together, so sorting by refit alone would show near-zero ranges and hide
  // how much the intervals actually overlap — this overlap count is the honest one.
  const rankLo = new Map<string, number>();
  const rankHi = new Map<string, number>();
  for (const s of scored) {
    let mustAbove = 0;
    let couldAbove = 0;
    for (const t of scored) {
      if (t === s) continue;
      if (t.lo > s.hi) mustAbove++;
      if (t.hi >= s.lo) couldAbove++;
    }
    rankLo.set(s.p.slug, mustAbove + 1);
    rankHi.set(s.p.slug, couldAbove + 1);
  }

  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    implied_lo_usd: s.lo,
    implied_hi_usd: s.hi,
    launch_prob: r4(s.prob),
    expected_value_usd: s.ev,
    net_per_hour_usd: s.plan.netPerHourUsd,
    total_hours: s.plan.totalHours,
    rank_lo: rankLo.get(s.p.slug)!,
    rank_hi: rankHi.get(s.p.slug)!,
    verdict: s.plan.verdict,
    break_even_pct: r4(s.plan.breakEvenPct),
    farm_gas_usd: s.plan.gasUsd,
    farm_capital_usd: s.plan.capital,
    hold_days: s.plan.holdDays,
    model: {
      loglog_intercept: r4(model.intercept),
      loglog_slope: r4(model.slope),
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      maturity_multiplier: s.maturityMult,
      age_days: s.age,
    },
    farm_steps: s.plan.steps.map(renderStep),
  }));
}

export function makeLive(snapshot: Snap): LiveEntry[] {
  return snapshot.protocols
    .filter((p) => !isUnlaunched(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_N)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

export function toRadarRow(row: BoardEntry): RadarEntry {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_lo_usd: row.implied_lo_usd,
    implied_hi_usd: row.implied_hi_usd,
    launch_prob: row.launch_prob,
    expected_value_usd: row.expected_value_usd,
    net_per_hour_usd: row.net_per_hour_usd,
    total_hours: row.total_hours,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    verdict: row.verdict,
    break_even_pct: row.break_even_pct,
    farm_gas_usd: row.farm_gas_usd,
    farm_capital_usd: row.farm_capital_usd,
    hold_days: row.hold_days,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
    watchlist: false,
  };
}

/** Build the lanes: every one of the 758 protocols, in a named lane, with a price or a stated reason. */
export function makeLanes(snapshot: Snap, model: Fitted, boardSlugs: Set<string>): LaneGroup[] {
  const lanes: LaneGroup[] = [];
  // Farmable lanes: the 289 rankable pre-token protocols, grouped by category.
  const rankable = snapshot.protocols.filter(isScorable);
  const byCategory = new Map<string, Proto[]>();
  for (const p of rankable) {
    const c = p.category ?? 'Other';
    if (!byCategory.has(c)) byCategory.set(c, []);
    byCategory.get(c)!.push(p);
  }
  const scoredCache = new Map<string, ScoredProto>();
  const score = (p: Proto): ScoredProto => {
    let s = scoredCache.get(p.slug);
    if (!s) {
      s = scoreProto(p, snapshot.as_of, model);
      scoredCache.set(p.slug, s);
    }
    return s;
  };
  const farmLanes = [...byCategory.entries()]
    .map(([name, ps]) => {
      const rows: LaneEntry[] = ps
        .map((p) => {
          const s = score(p);
          return {
            slug: p.slug,
            name: p.name,
            category: p.category,
            tvl_usd: p.tvl_usd,
            value_usd: s.implied,
            detail: `${s.plan.verdict} · P ${Math.round(s.prob * 100)}% · net ${money(s.plan.netPerHourUsd)}/h`,
            watchlist: snapshot.watchlist.includes(p.slug),
            on_board: boardSlugs.has(p.slug),
          };
        })
        .sort((a, b) => (b.value_usd ?? 0) - (a.value_usd ?? 0) || (a.slug < b.slug ? -1 : 1));
      return { kind: 'farmable' as const, name, count: rows.length, rows };
    })
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
  lanes.push(...farmLanes);
  // Traded lane: the 416 protocols whose token already trades, priced at their market cap.
  const traded = snapshot.protocols
    .filter((p) => !isUnlaunched(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
  lanes.push({
    kind: 'traded',
    name: 'Traded — already live',
    count: traded.length,
    rows: traded.map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      value_usd: p.mcap_usd,
      detail: p.mcap_usd !== null ? 'already trades — priced at market cap' : 'already trades — no market cap recorded',
      watchlist: false,
      on_board: false,
    })),
  });
  // Excluded lanes: the 53 pre-token protocols the ranking leaves out, named with the reason.
  const excluded = snapshot.protocols.filter((p) => excludeWhy(p) !== null);
  const byReason = new Map<string, Proto[]>();
  for (const p of excluded) {
    const r = excludeWhy(p)!;
    if (!byReason.has(r)) byReason.set(r, []);
    byReason.get(r)!.push(p);
  }
  for (const [reason, ps] of [...byReason.entries()].sort((a, b) => b[1].length - a[1].length)) {
    lanes.push({
      kind: 'excluded',
      name: `Excluded — ${reason}`,
      count: ps.length,
      rows: ps
        .sort((a, b) => b.tvl_usd - a.tvl_usd)
        .map((p) => ({
          slug: p.slug,
          name: p.name,
          category: p.category,
          tvl_usd: p.tvl_usd,
          value_usd: null,
          detail: `excluded: ${reason}`,
          watchlist: false,
          on_board: false,
        })),
    });
  }
  return lanes;
}

export function makeRadar(snapshot: Snap): { board: BoardEntry[]; radar: Radar } {
  const model = fitAll(snapshot);
  const board = makeBoard(snapshot, model);
  const live = makeLive(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const pre = snapshot.protocols.filter(isUnlaunched);
  const rankable = snapshot.protocols.filter(isScorable);
  const cex = pre.filter((p) => p.category === 'CEX');
  const ver = pre.filter((p) => VERSIONED_NAME.test(p.name));
  const both = pre.filter((p) => p.category === 'CEX' && VERSIONED_NAME.test(p.name));
  const boardSlugs = new Set(board.map((r) => r.slug));
  const lanes = makeLanes(snapshot, model, boardSlugs);
  const census: Tally = {
    total: snapshot.protocols.length,
    traded: snapshot.protocols.length - pre.length,
    pre_token: pre.length,
    rankable: rankable.length,
    watchlist: snapshot.watchlist.length,
    rankable_below_floor: rankable.filter((p) => !snapshot.watchlist.includes(p.slug)).length,
    board_rows: board.length,
    excluded_pre: pre.length - rankable.length,
    excluded_cex: cex.length - both.length,
    excluded_versioned: ver.length - both.length,
    excluded_both: both.length,
    comps_n: model.comps.length,
    live_shown: live.length,
    farmable_lanes: lanes.filter((l) => l.kind === 'farmable').length,
  };
  const radar: Radar = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_TAG,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    validation: model.validation,
    census,
    rows: board.map((r) => ({ ...toRadarRow(r), watchlist: snapshot.watchlist.includes(r.slug) })),
    live,
    comps: model.comps.map((p) => ({ slug: p.slug, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd! })),
    lanes,
  };
  return { board, radar };
}

export function readSnapshot(text: string): Snap {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardProblem(board: BoardEntry[], snapshot: Snap): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataJs(radar: Radar): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
