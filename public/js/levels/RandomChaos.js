/**
 * MODE 4: RANDOM CHAOS — Randomly selects from 7 unique physics objects
 * and triggers synchronized fair random events across the course.
 */
export const CHAOS_OBJECTS = [
  'glass',
  'pizza_tower',
  'birthday_cake',
  'aquarium',
  'gift_box',
  'heavy_furniture',
  'fragile_sculpture'
];

export const CHAOS_EVENTS = [
  { id: 'wind_gust', name: 'Sudden Crosswind!', duration: 8, desc: 'Strong sideways wind pushes the cargo!' },
  { id: 'low_gravity', name: 'Low Gravity Surge!', duration: 8, desc: 'Everything feels floaty — watch your bounce!' },
  { id: 'slippery_floors', name: 'Oil Spill Alert!', duration: 8, desc: 'Floors turned super slippery!' },
  { id: 'seagull_swarm', name: 'Seagull Dive!', duration: 7, desc: 'Cheeky seagulls swoop past and nudge the cargo!' },
  { id: 'turbo_platforms', name: 'Overdrive Platforms!', duration: 8, desc: 'Moving platforms & elevators sped up!' },
  { id: 'twilight_shift', name: 'Storm Front!', duration: 8, desc: 'Dramatic storm lighting & swirling breeze!' }
];

export function buildRandomChaosLevel(difficulty = 'normal', seed = Date.now(), forcedObject = null) {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.8 : 1.0;
  // Deterministic PRNG from seed so server and client match
  let s = (seed >>> 0) || 12345;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const objectType = forcedObject && CHAOS_OBJECTS.includes(forcedObject)
    ? forcedObject
    : CHAOS_OBJECTS[Math.floor(rand() * CHAOS_OBJECTS.length)];

  const sections = [
    { id: 1, name: 'Chaos Launchpad', startZ: 0, endZ: -30, hint: `Random Cargo: ${objectType.replace(/_/g, ' ').toUpperCase()}! Expect surprise events!` },
    { id: 2, name: 'Shifting Gauntlet', startZ: -30, endZ: -70, hint: 'Dodge barriers and swinging beams while reacting to live events.' },
    { id: 3, name: 'Sky Elevator & Bridges', startZ: -70, endZ: -115, hint: 'Ride the lift and cross moving skybridges!' },
    { id: 4, name: 'Final Chaos Sprint', startZ: -115, endZ: -158, hint: 'Deliver the cargo intact to the rooftop finish!' }
  ];

  const platforms = [
    { id: 'rc_s1', pos: [0, -0.5, -15], size: [15, 1, 32], color: 0x3b0764, theme: 'neon' },
    { id: 'rc_s2', pos: [0, -0.5, -50], size: [14, 1, 38], color: 0x312e81, theme: 'neon' },
    { id: 'rc_s3_entry', pos: [0, -0.5, -74], size: [11, 1, 10], color: 0x475569, theme: 'steel' },
    { id: 'rc_s3_upper', pos: [0, 3.5, -104], size: [13, 1, 18], color: 0x312e81, theme: 'neon' },
    { id: 'rc_s4_floor', pos: [0, 3.5, -135], size: [14, 1, 34], color: 0x3b0764, theme: 'neon' },
    { id: 'rc_s4_finish', pos: [0, 3.5, -158], size: [16, 1, 16], color: 0x1e293b, theme: 'helipad' }
  ];

  const walls = [
    { id: 'rc_w1', pos: [-3.2, 1.1, -36], size: [4.6, 2.2, 1.4], color: 0xec4899, kind: 'barrier' },
    { id: 'rc_w2', pos: [3.2, 1.1, -48], size: [4.6, 2.2, 1.4], color: 0x8b5cf6, kind: 'barrier' },
    { id: 'rc_w3', pos: [0, 1.1, -60], size: [4.2, 2.2, 1.4], color: 0x06b6d4, kind: 'barrier' },
    { id: 'rc_w4', pos: [-3.4, 4.9, -126], size: [4.4, 2.2, 1.4], color: 0xec4899, kind: 'barrier' },
    { id: 'rc_w5', pos: [3.4, 4.9, -139], size: [4.4, 2.2, 1.4], color: 0x8b5cf6, kind: 'barrier' }
  ];

  const movingPlatforms = [
    {
      id: 'rc_elev_1',
      basePos: [0, 1.5, -86],
      size: [8.6, 1.0, 11.0],
      axis: 'y',
      amplitude: 2.0,
      speed: 0.78 * diffMult,
      phase: -Math.PI / 2,
      color: 0xa855f7,
      isElevator: true
    },
    {
      id: 'rc_mp_1',
      basePos: [0, 3.5, -115],
      size: [7.6, 1.0, 8.2],
      axis: 'x',
      amplitude: 3.2,
      speed: 1.15 * diffMult,
      phase: 0,
      color: 0x06b6d4
    }
  ];

  const swingingObstacles = [
    {
      id: 'rc_swing_1',
      pivot: [0, 6.6, -54],
      armLength: 4.9,
      size: [4.6, 1.2, 1.2],
      maxAngle: 0.85,
      speed: 1.4 * diffMult,
      phase: 0.3,
      color: 0xf43f5e
    },
    {
      id: 'rc_swing_2',
      pivot: [0, 10.6, -133],
      armLength: 4.9,
      size: [4.8, 1.2, 1.2],
      maxAngle: 0.88,
      speed: 1.55 * diffMult,
      phase: 2.1,
      color: 0xf43f5e
    }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Chaos Launchpad' },
    { id: 1, pos: [0, 0.05, -30], section: 2, name: 'Shifting Gauntlet' },
    { id: 2, pos: [0, 0.05, -72], section: 3, name: 'Sky Elevator' },
    { id: 3, pos: [0, 4.05, -120], section: 4, name: 'Final Chaos Sprint' }
  ];

  return {
    mode: 'random_chaos',
    title: 'Random Chaos',
    objectType,
    seed,
    spawnPos: [0, 0.8, -2],
    objectSpawnPos: [0, 1.35, -5.2],
    finishPos: [0, 4.05, -158],
    finishRadius: 5.5,
    fallLimitY: -12,
    totalLength: 158,
    skyTheme: 'chaos',
    enableRandomEvents: true,
    sections,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones: [],
    slipperyZones: [],
    checkpoints
  };
}
