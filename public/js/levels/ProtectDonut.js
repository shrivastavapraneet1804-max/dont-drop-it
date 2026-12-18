/**
 * MODE: PROTECT YOUR DONUT (v8) — Longer, Harder PvP / Solo Tug-of-War Donut Brawl!
 * A Giant Pink Sprinkled Donut spawns in the center arena (z = 0).
 *   - RED TEAM / PLAYER 1 Base is at z = -114 (North)
 *   - BLUE TEAM / RIVAL Base is at z = +114 (South)
 * Full weapons enabled ([1] Pan, [2] Slingshot Blaster, [3] Mega Hammer)!
 * Harder obstacles: crumbling mid-bridges, sweeping wrecking beams, 2 Raging Bulls,
 * 2 Farting Cats, 2 Laser Capybaras, 2 Momo Pandas, and slippery soap decks!
 */
export const PROTECT_DONUT_SECTIONS = [
  { id: 1, name: 'Donut Brawl Arena — Extended', startZ: 125, endZ: -125, hint: 'Grab the Giant Donut [E], Fight with [1-3]+[V], and deliver it 114m to YOUR base first!' }
];

export function buildProtectDonutLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.28 : difficulty === 'easy' ? 0.85 : 1.05;

  const platforms = [
    // Center Donut Arena
    { id: 'dn_center', pos: [0, -0.5, 0], size: [24, 1, 56], color: 0x312e81, theme: 'rooftop' },
    // North Extended Gauntlet (to Red / Player 1 Base at z = -114)
    { id: 'dn_north_bridge_1', pos: [0, -0.5, -46], size: [14, 1, 38], color: 0x7f1d1d, theme: 'steel' },
    { id: 'dn_north_ice', pos: [0, -0.5, -82], size: [15, 1, 34], color: 0x67e8f9, theme: 'ice', materialName: 'ice' },
    { id: 'dn_red_base', pos: [0, -0.5, -112], size: [22, 1, 26], color: 0xdc2626, theme: 'helipad' },
    // South Extended Gauntlet (to Blue / Rival Base at z = +114)
    { id: 'dn_south_bridge_1', pos: [0, -0.5, 46], size: [14, 1, 38], color: 0x1e3a8a, theme: 'steel' },
    { id: 'dn_south_ice', pos: [0, -0.5, 82], size: [15, 1, 34], color: 0x67e8f9, theme: 'ice', materialName: 'ice' },
    { id: 'dn_blue_base', pos: [0, -0.5, 112], size: [22, 1, 26], color: 0x2563eb, theme: 'helipad' }
  ];

  const walls = [
    // Arena tactical cover pillars
    { id: 'dn_p1', pos: [-6.5, 1.2, -13], size: [2.6, 2.6, 2.6], color: 0xec4899, kind: 'crate' },
    { id: 'dn_p2', pos: [6.5, 1.2, -13], size: [2.6, 2.6, 2.6], color: 0xec4899, kind: 'crate' },
    { id: 'dn_p3', pos: [-6.5, 1.2, 13], size: [2.6, 2.6, 2.6], color: 0x38bdf8, kind: 'crate' },
    { id: 'dn_p4', pos: [6.5, 1.2, 13], size: [2.6, 2.6, 2.6], color: 0x38bdf8, kind: 'crate' },
    // North slalom barriers
    { id: 'dn_ng1', pos: [-3.4, 1.2, -38], size: [5.6, 2.4, 1.3], color: 0xf97316, kind: 'barrier' },
    { id: 'dn_ng2', pos: [3.4, 1.2, -54], size: [5.6, 2.4, 1.3], color: 0xf97316, kind: 'barrier' },
    { id: 'dn_ng3', pos: [-3.2, 1.2, -88], size: [5.8, 2.4, 1.3], color: 0xf43f5e, kind: 'barrier' },
    // South slalom barriers
    { id: 'dn_sg1', pos: [3.4, 1.2, 38], size: [5.6, 2.4, 1.3], color: 0x0ea5e9, kind: 'barrier' },
    { id: 'dn_sg2', pos: [-3.4, 1.2, 54], size: [5.6, 2.4, 1.3], color: 0x0ea5e9, kind: 'barrier' },
    { id: 'dn_sg3', pos: [3.2, 1.2, 88], size: [5.8, 2.4, 1.3], color: 0x3b82f6, kind: 'barrier' }
  ];

  const movingPlatforms = [
    {
      id: 'dn_sweep_n1',
      basePos: [0, 0.85, -31],
      size: [4.8, 1.5, 1.6],
      axis: 'x',
      amplitude: 5.2,
      speed: 1.9 * diffMult,
      phase: 0,
      color: 0xf43f5e,
      isObstacle: true
    },
    {
      id: 'dn_sweep_n2',
      basePos: [0, 0.85, -72],
      size: [4.8, 1.5, 1.6],
      axis: 'x',
      amplitude: 5.2,
      speed: 2.1 * diffMult,
      phase: Math.PI,
      color: 0xf97316,
      isObstacle: true
    },
    {
      id: 'dn_sweep_s1',
      basePos: [0, 0.85, 31],
      size: [4.8, 1.5, 1.6],
      axis: 'x',
      amplitude: 5.2,
      speed: 1.9 * diffMult,
      phase: Math.PI,
      color: 0x3b82f6,
      isObstacle: true
    },
    {
      id: 'dn_sweep_s2',
      basePos: [0, 0.85, 72],
      size: [4.8, 1.5, 1.6],
      axis: 'x',
      amplitude: 5.2,
      speed: 2.1 * diffMult,
      phase: 0,
      color: 0x06b6d4,
      isObstacle: true
    }
  ];

  const swingingObstacles = [
    { id: 'dn_swing_n', pivot: [0, 8.2, -62], armLength: 6.0, size: [4.5, 1.2, 1.2], maxAngle: 0.9, speed: 1.85 * diffMult, phase: 0, color: 0xfacc15 },
    { id: 'dn_swing_s', pivot: [0, 8.2, 62], armLength: 6.0, size: [4.5, 1.2, 1.2], maxAngle: 0.9, speed: 1.85 * diffMult, phase: Math.PI, color: 0x38bdf8 }
  ];

  const slipperyZones = [
    {
      id: 'dn_slip_n',
      pos: [0, 0.1, -82],
      size: [15, 1.4, 34],
      bounds: { minX: -7.5, maxX: 7.5, minY: -0.6, maxY: 0.8, minZ: -99, maxZ: -65 }
    },
    {
      id: 'dn_slip_s',
      pos: [0, 0.1, 82],
      size: [15, 1.4, 34],
      bounds: { minX: -7.5, maxX: 7.5, minY: -0.6, maxY: 0.8, minZ: 65, maxZ: 99 }
    }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -8], section: 1, name: 'Donut Center' }
  ];

  return {
    mode: 'protect_donut',
    title: 'Protect Your Donut — Extended Brawl',
    objectType: 'donut',
    isDonutBattle: true,
    redBasePos: [0, 0.05, -114],
    blueBasePos: [0, 0.05, 114],
    baseRadius: 6.2,
    spawnPos: [0, 0.8, -8],
    objectSpawnPos: [0, 0.55, 0],
    finishPos: [0, 0.05, -114],
    finishRadius: 6.2,
    fallLimitY: -12,
    totalLength: 114,
    skyTheme: 'chaos',
    sections: PROTECT_DONUT_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones: [],
    slipperyZones,
    crumblingTiles: [],
    grannies: [],
    extraAnimals: [],
    cartoonHazards: [],
    waterZones: [],
    subwayTrains: [],
    overheadSigns: [],
    coins: [],
    vehicles: [],
    checkpoints,
    powerUpPads: [
      { id: 'dn_pu_1', type: 'speed', pos: [-8.0, 0.55, 0] },
      { id: 'dn_pu_2', type: 'shove', pos: [8.0, 0.55, 0] },
      { id: 'dn_pu_3', type: 'shield', pos: [0, 0.55, -24] },
      { id: 'dn_pu_4', type: 'banana', pos: [0, 0.55, 24] },
      { id: 'dn_pu_5', type: 'speed', pos: [0, 0.55, -78] },
      { id: 'dn_pu_6', type: 'speed', pos: [0, 0.55, 78] }
    ],
    bulls: [
      {
        id: 'dn_bull_n',
        homePos: [8.5, 0.65, -10],
        patrolBounds: { minX: -10.5, maxX: 10.5, minZ: -26, maxZ: 6 },
        triggerRadius: 20,
        chargeSpeed: 19.8 * diffMult,
        chargeOnlyWhenCarrying: false,
        maxHp: 140
      },
      {
        id: 'dn_bull_s',
        homePos: [-8.5, 0.65, 10],
        patrolBounds: { minX: -10.5, maxX: 10.5, minZ: -6, maxZ: 26 },
        triggerRadius: 20,
        chargeSpeed: 19.8 * diffMult,
        chargeOnlyWhenCarrying: false,
        maxHp: 140
      }
    ],
    fartingCats: [
      {
        id: 'dn_cat_n',
        pos: [-6.0, 0.45, -46],
        facing: [1, 0, 0],
        interval: 3.3 / diffMult,
        puffDuration: 1.6,
        radius: 5.0,
        force: 22 * diffMult,
        maxHp: 90
      },
      {
        id: 'dn_cat_s',
        pos: [6.0, 0.45, 46],
        facing: [-1, 0, 0],
        interval: 3.3 / diffMult,
        puffDuration: 1.6,
        radius: 5.0,
        force: 22 * diffMult,
        maxHp: 90
      }
    ],
    capybaras: [
      {
        id: 'dn_capy_n',
        pos: [6.2, 0.5, -82],
        facing: [-1, 0, 0],
        interval: 3.6 / diffMult,
        beamDuration: 1.5,
        range: 13,
        maxHp: 110
      },
      {
        id: 'dn_capy_s',
        pos: [-6.2, 0.5, 82],
        facing: [1, 0, 0],
        interval: 3.6 / diffMult,
        beamDuration: 1.5,
        range: 13,
        maxHp: 110
      }
    ],
    pandas: [
      {
        id: 'dn_panda_n',
        pos: [-8.5, 1.4, -20],
        interval: 2.3 / diffMult,
        range: 20,
        momoSpeed: 16.5 * diffMult,
        maxHp: 120
      },
      {
        id: 'dn_panda_s',
        pos: [8.5, 1.4, 20],
        interval: 2.3 / diffMult,
        range: 20,
        momoSpeed: 16.5 * diffMult,
        maxHp: 120
      }
    ]
  };
}
