// Aurelia Vale — entrypoint (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with the
// vendored make.fun library, unchanged from the kit.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Pre-flight the screenshots so a local run names the exact file that would
// break the dossier caps (3-4 images, each at most 256 KiB) before grading.
const shotNames = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter(n => /\.(png|jpe?g)$/i.test(n)).sort()
  : [];
if (shotNames.length < 3 || shotNames.length > 4) {
  console.error(`screenshots/: expected 3 or 4 images, found ${shotNames.length}`);
  process.exitCode = 1;
}
for (const name of shotNames) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  if (bytes > caps.screenshots.max_bytes) {
    console.error(`screenshots/${name}: ${bytes} bytes exceeds ${caps.screenshots.max_bytes}`);
    process.exitCode = 1;
  }
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const total = shotNames.reduce((sum, n) => sum + statSync(join(here, 'screenshots', n)).size, 0);
  console.log(`Aurelia Vale dossier written; ${shotNames.length} screenshots (${total} bytes): ${shotNames.join(', ')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
