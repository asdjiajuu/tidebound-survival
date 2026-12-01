// Tidebound — dossier builder (entrypoint).
// Node 22 stdlib only. Reads screenshots/*.jpg and writes dossier.json
// to $MAKEFUN_OUTPUT_DIR (the grader's /output) or out/ for local runs,
// in the makefun/dossier/v1 shape (see the kit's contracts/dossier.ts):
//   { schema: "makefun/dossier/v1", cover: <index>, text: <string>,
//     images: [{ name, media_type, sha256, base64 }] }
// Deterministic: fixed text, fixed image order, fixed JSON layout — two runs
// on the same screenshots produce byte-identical output.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));

const SHOTS: Array<{ name: string; caption: string }> = [
  { name: '1-start.jpg', caption: 'Title screen over the living island at mid-morning.' },
  { name: '2-gather.jpg', caption: 'Chopping a palm for wood — HUD shows vitals, inventory and crafting.' },
  { name: '3-night.jpg', caption: 'Night: campfire glow and torch light hold the dark — and the crabs — back.' },
  { name: '4-win.jpg', caption: 'Victory: the raft is finished and the castaway sails home at dawn.' },
];

const TEXT = [
  'Tidebound — a tropical-island castaway survival game for make.fun\'s "Make the best survival game" bounty.',
  '',
  'You wash ashore with nothing on a palm island ringed by sea. Chop palms for wood, mine rocks, strip bushes for fibre, pick coconuts, and fish at the shoreline with a crafted rod. Hunger and thirst drain steadily; night cold bites unless you are near firelight, a torch, or a shelter; storms roll in with wind and rain — rain fills the rain catcher, but being caught out in a storm chills you. Crabs hunt after dark and fear firelight; sharks own the deep water.',
  '',
  'Craft a campfire, fishing rod, torch, rain catcher and shelter, then build a raft in three stages — frame, sail, provisions — and sail away at dawn. Score from days survived, resources gathered, crabs beaten and fish caught, plus a 2000-point rescue bonus. Best score is kept in localStorage.',
  '',
  'Controls: WASD/arrows move, E gather and fish, SPACE fight, F eat and drink, 1-8 craft, P pause, M mute, R restart. Touch: virtual joystick plus E/attack/eat buttons.',
  '',
  'Tech: top-down canvas, static files, no build step, no external assets. All art is drawn in code; all sound effects are synthesized with WebAudio. Logic is a seeded, deterministic pure module (game/src/world.js) covered by 26 node:test tests (tests/logic.test.mjs).',
  '',
  'Run: open game/index.html in a browser, or serve the game/ folder (python3 -m http.server --directory game 8000).',
  '',
  'Screenshots:',
  ...SHOTS.map((s, i) => `${i + 1}. ${s.name} — ${s.caption}`),
].join('\n');

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function main(): void {
  const images = SHOTS.map((shot) => {
    const bytes = readFileSync(join(ROOT, 'screenshots', shot.name));
    return {
      name: shot.name,
      media_type: 'image/jpeg' as const,
      sha256: sha256Hex(bytes),
      base64: bytes.toString('base64'),
    };
  });
  const dossier = {
    schema: 'makefun/dossier/v1' as const,
    cover: 0,
    text: TEXT,
    images,
  };
  // Grader runs with /bot read-only and cwd /: never write next to the
  // entrypoint. The grader provides MAKEFUN_OUTPUT_DIR=/output (empty,
  // writable, mode 0777); fall back to a local out/ dir only for dev runs.
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(ROOT, 'out');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'dossier.json');
  const json = JSON.stringify(dossier, null, 2) + '\n';
  // The grader reads /output as another user: files must be 0644.
  // writeFileSync's mode is masked by umask, so chmod explicitly.
  writeFileSync(outPath, json, { encoding: 'utf8', mode: 0o644 });
  chmodSync(outPath, 0o644);
  console.log(`wrote ${outPath} (${json.length} bytes)`);
  console.log(`sha256 ${sha256Hex(Buffer.from(json, 'utf8'))}`);
}

main();
