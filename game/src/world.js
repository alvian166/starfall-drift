'use strict';
/*
 * world.js — the Vesper Reach itself: the sector's size, the fourteen named
 * worlds and what each kind of world holds (fuel crystals, archives,
 * artifacts, storms, ruins, barren rock), and buildWorld(), which generates
 * a whole sector — station, planets, starfield, nebulae — from one seed.
 */

const WORLD = 6400;              // the sector is a square this many units wide
const PLANET_COUNT = 14;
const ARTIFACT_TOTAL = 5;

const PLANET_NAMES = [
  'Vesper Prime', 'Khalo', 'Ianthe', 'Morvain', 'Tessell', 'Orison', 'Pell',
  'Yara Minor', 'Cobalt Verge', 'Nym', 'Halloway', 'Siv', 'Aurel', 'Dross',
];

// One flavour line per world, read out when you land (or scan a barren rock).
const PLANET_NOTES = {
  crystals: [
    'Veins of starlight ice run through the cliffs — volatile, and gloriously flammable.',
    'The crystals hum at 40 hertz. The fuel converter hums back, happily.',
    'A frozen geyser field. Every plume is refined fuel, gift-wrapped by geology.',
  ],
  data: [
    'A pre-Collapse listening post, still transcribing the dark between stars.',
    'Black-box archives drift in a slow halo. Someone wanted this remembered.',
    'The ruins spell out star charts in a language of pure mathematics.',
  ],
  artifact: [
    'It was waiting under the regolith, warm as a held hand. The Starfall Artifact.',
    'Older than the sector, patient as stone. The Artifact rises into the cargo light.',
    'The Artifact sings one low note as the clamps close. Nobody taught it that note.',
  ],
  storm: [
    'The sky here is a weapon. Lightning walks the plains like it owns them.',
    'Glass storms scour the landing field to a mirror shine — and scour the hull too.',
  ],
  ruins: [
    'Toppled arches on a dead shore. Whoever built them left in a hurry, long ago.',
    'A garden of stone instruments, all pointed at a star that no longer exists.',
  ],
  barren: [
    'Dust, patience, and very little else. The log notes it and moves on.',
    'A honest rock. Nothing to take, nothing to fear, nothing to write home about.',
  ],
};

const KIND_STYLE = {
  crystals: { label: 'Crystal Fields', base: '#59d8c9', glow: 'rgba(89,216,201,' },
  data:     { label: 'Archive World',  base: '#7fa8ff', glow: 'rgba(127,168,255,' },
  artifact: { label: 'Unknown Signal', base: '#f2c14e', glow: 'rgba(242,193,78,' },
  storm:    { label: 'Storm Giant',    base: '#c07fe8', glow: 'rgba(192,127,232,' },
  ruins:    { label: 'Ruined World',   base: '#d99a5b', glow: 'rgba(217,154,91,' },
  barren:   { label: 'Barren Rock',    base: '#9aa3ad', glow: 'rgba(154,163,173,' },
};

// Builds a fresh sector for `seed`: the home station, the fourteen worlds and
// the starfield layers. Pure function of the seed — same seed, same Reach.
function buildWorld(seed) {
  const rnd = mulberry32(seed);
  const home = { x: WORLD / 2, y: WORLD / 2 };
  const planets = [];
  const kinds = [
    'artifact', 'artifact', 'artifact', 'artifact', 'artifact',
    'crystals', 'crystals', 'crystals',
    'data', 'data', 'data',
    'storm', 'storm',
    'ruins',
  ];
  // Shuffle the kinds so the artifacts hide somewhere new every sector.
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = kinds[i]; kinds[i] = kinds[j]; kinds[j] = tmp;
  }
  let guard = 0;
  while (planets.length < PLANET_COUNT && guard++ < 4000) {
    const x = 420 + rnd() * (WORLD - 840);
    const y = 420 + rnd() * (WORLD - 840);
    if (dist2(x, y, home.x, home.y) < 620 * 620) continue;
    let ok = true;
    for (const p of planets) if (dist2(x, y, p.x, p.y) < 560 * 560) { ok = false; break; }
    if (!ok) continue;
    const kind = kinds[planets.length];
    const notes = PLANET_NOTES[kind];
    planets.push({
      id: planets.length,
      name: PLANET_NAMES[planets.length],
      x, y,
      r: 34 + rnd() * 30,
      kind,
      hueShift: rnd() * 0.16 - 0.08,
      spin: rnd() * Math.PI * 2,
      spinRate: (rnd() - 0.5) * 0.05,
      bands: 3 + Math.floor(rnd() * 3),
      note: notes[Math.floor(rnd() * notes.length)],
      fuelYield: 34 + Math.floor(rnd() * 18),
      dataYield: 120 + Math.floor(rnd() * 150),
      stormDamage: 12 + Math.floor(rnd() * 11),
      scanned: false,
      visited: false,
      looted: false,
    });
  }
  // Starfield: three depths, stored in world space, drawn with parallax.
  const layers = [];
  const counts = [420, 300, 180];
  for (let L = 0; L < 3; L++) {
    const stars = [];
    for (let i = 0; i < counts[L]; i++) {
      stars.push({ x: rnd() * WORLD, y: rnd() * WORLD, r: 0.6 + rnd() * (0.7 + L * 0.55), tw: rnd() * Math.PI * 2 });
    }
    layers.push(stars);
  }
  // Nebula clouds: a handful of soft colour washes.
  const nebulae = [];
  const nebCols = ['rgba(64,52,160,', 'rgba(20,90,140,', 'rgba(140,44,110,', 'rgba(16,110,96,', 'rgba(90,60,180,'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rnd() * WORLD, y: rnd() * WORLD,
      r: 700 + rnd() * 900,
      col: nebCols[Math.floor(rnd() * nebCols.length)],
    });
  }
  return { home, planets, layers, nebulae };
}
