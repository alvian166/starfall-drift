// Starfall Drift — the hand-in program (Node 22, standard library only).
//
// The game itself lives in game/ as plain static files (game/index.html and
// the script and stylesheet it loads) and plays offline in a desktop browser.
// This program copies game/ and screenshots/ into the output directory and
// writes dossier.json there with the vendored make.fun library — the summary
// the judge reads. Run it locally before submitting:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the output directory is /output, as in the
// grader's sandbox. Two runs over the same tree write byte-identical output:
// the copy is a plain recursive copy and buildDossier is deterministic.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces for this competition: at most 4 screenshots of
// at most 256 KiB each, at most 993 entries and 48 MiB under game/, no game
// path longer than 1000 bytes, and the dossier's source text capped at
// 160 KiB. Passing them to buildDossier makes a local run refuse exactly
// what the scorer would refuse, here where the refusal can still be read.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`starfall-drift: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`starfall-drift: the dossier gate refuses this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
