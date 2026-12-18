/**
 * NEW MODE: 🐷 PIG RACE — BULL CHASE DERBY (v8)!
 * Sit on a turbo 3D Pig and race down a 260m vibrant obstacle derby track while
 * aggressive Raging Bulls CHASE YOU FROM BEHIND!
 * Controls:
 *  - [W/A/S/D] Steer & gallop on your Pig
 *  - [SHIFT] Oink Turbo Boost
 *  - [SPACE] Pig Jump over hay bales & mud hurdles!
 * Real gravity & edge fall-off (no floating loophole!).
 */
export const PIG_RACE_SECTIONS = [
  { id: 1, name: 'Barnyard Starting Gate', startZ: 20, endZ: -55, hint: '🐷 Ride your Pig [WASD], [SHIFT] Turbo Boost, [SPACE] Jump — Raging Bulls are chasing behind you!' },
  { id: 2, name: 'Hay Bale Hurdles & Mud Pit', startZ: -55, endZ: -125, hint: 'Jump over hay bales [SPACE] and avoid mud puddles so the Bulls do not catch up!' },
  { id: 3, name: 'Twin Farm Bridges', startZ: -125, endZ: -195, hint: 'Stay on the twin bridges — edges drop into the void!' },
  { id: 4, name: 'Bull Stampede Final Sprint', startZ: -195, endZ: -275, hint: 'Final dash to the Golden Barn Finish Line!' }
];

export function buildPigRaceLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.22 : difficulty === 'easy' ? 0.85 : 1.0;

  const platforms = [
    // Section 1: Wide Barnyard Straightaway
    { id: 'pr_s1', pos: [0, -0.5, -22], size: [22, 1, 74], color: 0x22c55e, theme: 'concrete' },
    // Section 2: Mud & Hay Hurdle Stretch
    { id: 'pr_s2', pos: [0, -0.5, -90], size: [20, 1, 66], color: 0x84cc16, theme: 'concrete' },
    // Section 3: Twin Sky Farm Bridges (falling off center gap or edges drops you!)
    { id: 'pr_br_l', pos: [-6.4, -0.5, -158], size: [7.4, 1, 72], color: 0xf59e0b, theme: 'steel' },
    { id: 'pr_br_r', pos: [6.4, -0.5, -158], size: [7.4, 1, 72], color: 0xec4899, theme: 'steel' },
    // Section 4: Final Stampede Runway & Golden Barn Finish
    { id: 'pr_s4', pos: [0, -0.5, -224], size: [22, 1, 64], color: 0x10b981, theme: 'concrete' },
    { id: 'pr_finish', pos: [0, -0.5, -266], size: [24, 1, 24], color: 0xfacc15, theme: 'helipad' }
  ];

  // Jumpable Hay Bale hurdles & farm fences
  const walls = [
    { id: 'pr_hay_1', pos: [-4.5, 0.55, -26], size: [6.2, 1.1, 1.2], color: 0xeab308, kind: 'low_barrier' },
    { id: 'pr_hay_2', pos: [4.5, 0.55, -44], size: [6.2, 1.1, 1.2], color: 0xeab308, kind: 'low_barrier' },
    { id: 'pr_hay_3', pos: [0, 0.55, -72], size: [8.0, 1.1, 1.2], color: 0xd97706, kind: 'low_barrier' },
    { id: 'pr_hay_4', pos: [-5.0, 0.55, -98], size: [6.5, 1.1, 1.2], color: 0xeab308, kind: 'low_barrier' },
    { id: 'pr_hay_5', pos: [5.0, 0.55, -112], size: [6.5, 1.1, 1.2], color: 0xd97706, kind: 'low_barrier' },
    { id: 'pr_hay_6', pos: [-6.4, 0.55, -152], size: [5.8, 1.1, 1.2], color: 0xeab308, kind: 'low_barrier' },
    { id: 'pr_hay_7', pos: [6.4, 0.55, -168], size: [5.8, 1.1, 1.2], color: 0xeab308, kind: 'low_barrier' },
    { id: 'pr_hay_8', pos: [0, 0.55, -214], size: [9.0, 1.1, 1.2], color: 0xf59e0b, kind: 'low_barrier' },
    { id: 'pr_hay_9', pos: [-5.5, 0.55, -238], size: [6.5, 1.1, 1.2], color: 0xd97706, kind: 'low_barrier' },
    { id: 'pr_hay_10', pos: [5.5, 0.55, -238], size: [6.5, 1.1, 1.2], color: 0xd97706, kind: 'low_barrier' }
  ];

  // Sweeping farm gates
  const movingPlatforms = [
    {
      id: 'pr_gate_1',
      basePos: [0, 0.9, -84],
      size: [5.5, 1.6, 1.2],
      axis: 'x',
      amplitude: 6.2,
      speed: 1.75 * diffMult,
      phase: 0,
      color: 0xf43f5e,
      isObstacle: true
    },
    {
      id: 'pr_gate_2',
      basePos: [0, 0.9, -226],
      size: [6.0, 1.6, 1.2],
      axis: 'x',
      amplitude: 6.5,
      speed: 2.0 * diffMult,
      phase: Math.PI,
      color: 0xf97316,
      isObstacle: true
    }
  ];

  // Slippery mud patches
  const slipperyZones = [
    {
      id: 'pr_mud_1',
      pos: [0, 0.1, -90],
      size: [18, 1.4, 24],
      bounds: { minX: -9, maxX: 9, minY: -0.6, maxY: 0.8, minZ: -102, maxZ: -78 }
    }
  ];

  // 4 Rideable Racing Pigs at the Starting Gate!
  const vehicles = [
    { id: 'race_pig_0', kind: 'pig', pos: [-5.4, 0.75, 2], size: [1.5, 1.1, 2.3], maxSpeed: 23.5, color: 0xf472b6 },
    { id: 'race_pig_1', kind: 'pig', pos: [-1.8, 0.75, 2], size: [1.5, 1.1, 2.3], maxSpeed: 23.5, color: 0xfb7185 },
    { id: 'race_pig_2', kind: 'pig', pos: [1.8, 0.75, 2], size: [1.5, 1.1, 2.3], maxSpeed: 23.5, color: 0xfda4af },
    { id: 'race_pig_3', kind: 'pig', pos: [5.4, 0.75, 2], size: [1.5, 1.1, 2.3], maxSpeed: 23.5, color: 0xf9a8d4 }
  ];

  // CHASING RAGING BULLS that pursue the Pig Racers down the entire track!
  const bulls = [
    {
      id: 'pr_chaser_bull_1',
      homePos: [-4.5, 0.65, 11],
      patrolBounds: { minX: -10.5, maxX: 10.5, minZ: -260, maxZ: 14 },
      triggerRadius: 85,
      chargeSpeed: 18.2 * diffMult,
      chargeOnlyWhenCarrying: false,
      chaseRiders: true,
      maxHp: 300
    },
    {
      id: 'pr_chaser_bull_2',
      homePos: [4.5, 0.65, 12],
      patrolBounds: { minX: -10.5, maxX: 10.5, minZ: -260, maxZ: 14 },
      triggerRadius: 85,
      chargeSpeed: 18.8 * diffMult,
      chargeOnlyWhenCarrying: false,
      chaseRiders: true,
      maxHp: 300
    },
    {
      id: 'pr_mid_bull_3',
      homePos: [0, 0.65, -108],
      patrolBounds: { minX: -9.5, maxX: 9.5, minZ: -255, maxZ: -60 },
      triggerRadius: 48,
      chargeSpeed: 19.6 * diffMult,
      chargeOnlyWhenCarrying: false,
      chaseRiders: true,
      maxHp: 300
    },
    {
      id: 'pr_final_bull_4',
      homePos: [0, 0.65, -206],
      patrolBounds: { minX: -10.0, maxX: 10.0, minZ: -262, maxZ: -192 },
      triggerRadius: 45,
      chargeSpeed: 20.5 * diffMult,
      chargeOnlyWhenCarrying: false,
      chaseRiders: true,
      maxHp: 300
    }
  ];

  const powerUpPads = [
    { id: 'pr_pu_1', type: 'speed', pos: [0, 0.55, -18] },
    { id: 'pr_pu_2', type: 'shield', pos: [-5.5, 0.55, -62] },
    { id: 'pr_pu_3', type: 'speed', pos: [5.5, 0.55, -106] },
    { id: 'pr_pu_4', type: 'speed', pos: [-6.4, 0.55, -142] },
    { id: 'pr_pu_5', type: 'speed', pos: [6.4, 0.55, -142] },
    { id: 'pr_pu_6', type: 'shield', pos: [0, 0.55, -202] }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.1, 2], section: 1, name: 'Barnyard Gate' },
    { id: 1, pos: [0, 0.1, -60], section: 2, name: 'Mud Pit Mile' },
    { id: 2, pos: [-6.4, 0.1, -130], section: 3, name: 'Twin Bridges' },
    { id: 3, pos: [0, 0.1, -198], section: 4, name: 'Final Stampede' }
  ];

  return {
    mode: 'pig_race',
    title: 'Pig Race — Bull Chase Derby!',
    objectType: 'donut',
    isPigRace: true,
    isCarRace: false,
    spawnPos: [-5.4, 1.1, 2],
    objectSpawnPos: [0, -50, 0],
    finishPos: [0, 0.1, -262],
    finishRadius: 9.0,
    totalLength: 264,
    fallLimitY: -12,
    skyTheme: 'vibrant',
    sections: PIG_RACE_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles: [],
    windZones: [],
    slipperyZones,
    crumblingTiles: [],
    grannies: [],
    bulls,
    fartingCats: [],
    capybaras: [],
    pandas: [],
    extraAnimals: [],
    cartoonHazards: [],
    waterZones: [],
    subwayTrains: [],
    overheadSigns: [],
    coins: [],
    vehicles,
    powerUpPads,
    checkpoints
  };
}
