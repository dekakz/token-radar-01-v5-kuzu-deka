// A working token-radar-01 entry (Node 22, standard library only).
//
// It reads the sealed snapshot from /input/snapshot.json (or --input
// <file|dir>), scores every pre-token protocol with the model in lib/model.ts,
// writes the ranked board to /output/board.json, and copies this repository's
// dashboard/ and screenshots/ into /output. Finally it writes
// /output/dossier.json — the summary the judge reads — with the vendored
// make.fun library.
//
// The dashboard is a static page with no framework and no network:
// dashboard/index.html, dashboard/app.css and dashboard/app.js read
// /output/data.js, which this program writes from the same board. A starting
// point, not a winner: it covers the watchlist, states the model, and gives
// every protocol a farm plan. Change the model, the page or the plan; keep
// the gate's shape.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardProblem, dataJs, makeRadar, readSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Pull --name <value> out of the arguments, or fall back. */
function flagValue(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (withEquals === undefined) return fallback;
  return withEquals.slice(name.length + 3);
}

const inputOpt = flagValue('input', '/input');
const snapshotPath = inputOpt.endsWith('.json') ? inputOpt : join(inputOpt, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  process.stderr.write(`token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const outDir = flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snap = readSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = makeRadar(snap);
const problem = boardProblem(board, snap);
if (problem !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${problem}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataJs(radar));

/** Copy one directory's regular files into `to`, skipping dot-names. Returns the names copied. */
function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyDir(join(root, 'dashboard'), join(outDir, 'dashboard'));
const shotNames = copyDir(join(root, 'screenshots'), join(outDir, 'screenshots'));
if (shotNames.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shotNames.length} image${shotNames.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shotNames) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const laneTotal = radar.lanes.reduce((s, l) => s + l.count, 0);
const heldOut = radar.validation.heldout;
const categoryRow = heldOut.value.find((r) => r.variant.includes('category'));
process.stdout.write(
  `token radar: ${snap.protocols.length} protocols, ${snap.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: radar-6 log-log comps fit with growth/age tilts on ${radar.validation.comps_n} traded protocols: log(mcap) = ${radar.validation.loglog_intercept} + ${radar.validation.loglog_slope} x log(TVL), R2 ${radar.validation.loglog_r2}, LOO RMSE log ${radar.validation.loo_chosen.rmse_log} (plain log-log ${radar.validation.loo_loglog.rmse_log}), launch-odds v2 5-fold AUC ${radar.validation.logistic_auc_5fold}\n` +
    `token radar: census ${radar.census.total} scanned -> ${radar.census.pre_token} pre-token -> ${radar.census.rankable} rankable -> ${radar.census.watchlist} watchlist\n` +
    `token radar: lanes ${laneTotal} accounted for in ${radar.lanes.length} lanes (${radar.census.farmable_lanes} farmable by category, ${radar.census.traded} traded set aside, ${radar.census.excluded_pre} excluded with reasons)\n` +
    `token radar: held-out value: both tilts ${heldOut.value[3]!.verdict} (fold A ${heldOut.value[3]!.fold_a_rmse} / fold B ${heldOut.value[3]!.fold_b_rmse} vs plain ${heldOut.value[0]!.fold_a_rmse} / ${heldOut.value[0]!.fold_b_rmse}); category term ${categoryRow!.verdict} (fold A ${categoryRow!.fold_a_rmse} / fold B ${categoryRow!.fold_b_rmse}) -> ${heldOut.category_shipped ? 'SHIPPED' : 'not shipped, global curve kept'}; odds features dropped: ${heldOut.odds_dropped.length === 0 ? 'none' : heldOut.odds_dropped.join(', ')}\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shotNames.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
