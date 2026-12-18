/**
 * Mode 6: CAR RACE — Vibrant 240m Rooftop Skyline Racing Circuit!
 * Full gravity & fall-off physics (zero floating loophole!), turbo boost pads,
 * jump ramps, crumbling bridges, moving barriers, Raging Bulls & Farting Cats!
 * Works in both Solo (vs 2 AI Rival Racers) and 2–4 Player Multiplayer!
 */
export function buildCarRaceLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.85 : 1.0;

  const platforms = [
    // Vibrant checkered starting grid
    { id: 'cr_start', pos: [0, -0.5, 0], size: [22, 1, 24], color: 0x0ea5e9, theme: 'concrete' },
    // Rainbow straightaway 1
    { id: 'cr_road1', pos: [0, -0.5, -36], size: [18, 1, 52], color: 0x6366f1, theme: 'steel' },
    // Split twin bridges (narrower — drive off the edge and you FALL!)
    { id: 'cr_bridge_L', pos: [-6.0, -0.5, -80], size: [6.5, 1, 38], color: 0xec4899, theme: 'steel' },
    { id: 'cr_bridge_R', pos: [6.0, -0.5, -80], size: [6.5, 1, 38], color: 0x14b8a6, theme: 'steel' },
    // Mid-race vibrant chicane plaza
    { id: 'cr_mid', pos: [0, -0.5, -124], size: [20, 1, 52], color: 0x8b5cf6, theme: 'concrete' },
    // Slippery neon ice sprint
    { id: 'cr_ice', pos: [0, -0.5, -172], size: [16, 1, 46], color: 0x38bdf8, theme: 'slippery', materialName: 'slippery' },
    // Final high-speed stretch + golden finish line
    { id: 'cr_final', pos: [0, -0.5, -222], size: [22, 1, 56], color: 0x10b981, theme: 'helipad' }
  ];

  const walls = [
    // Chicane colorful slalom barriers
    { id: 'cr_w1', pos: [-4.5, 1.1, -30], size: [6.5, 2.2, 1.6], color: 0xf97316, kind: 'barrier' },
    { id: 'cr_w2', pos: [4.5, 1.1, -48], size: [6.5, 2.2, 1.6], color: 0xfacc15, kind: 'barrier' },
    { id: 'cr_w3', pos: [0, 1.1, -118], size: [6.5, 2.2, 1.6], color: 0xf43f5e, kind: 'barrier' },
    { id: 'cr_w4', pos: [-5.2, 1.1, -138], size: [5.5, 2.2, 1.6], color: 0x22c55e, kind: 'barrier' },
    { id: 'cr_w5', pos: [5.2, 1.1, -176], size: [5.5, 2.2, 1.6], color: 0xf59e0b, kind: 'barrier' }
  ];

  const movingPlatforms = [
    { id: 'cr_mov1', basePos: [0, 1.1, -130], size: [5.0, 1.6, 1.8], axis: 'x', amplitude: 5.5, speed: 1.9 * diffMult, phase: 0, color: 0xef4444, isObstacle: true },
    { id: 'cr_mov2', basePos: [0, 1.1, -204], size: [5.2, 1.6, 1.8], axis: 'x', amplitude: 6.0, speed: 2.2 * diffMult, phase: Math.PI, color: 0xfacc15, isObstacle: true }
  ];

  // 4 Vibrant Racing Cars on the Starting Grid!
  const vehicles = [
    { id: 'race_car_0', kind: 'race_car', pos: [-6.0, 0.75, 2], size: [2.6, 1.0, 4.6], maxSpeed: 24.5, turnSpeed: 2.5, color: 0xef4444 },
    { id: 'race_car_1', kind: 'race_car', pos: [-2.0, 0.75, 2], size: [2.6, 1.0, 4.6], maxSpeed: 24.5, turnSpeed: 2.5, color: 0x3b82f6 },
    { id: 'race_car_2', kind: 'race_car', pos: [2.0, 0.75, 2], size: [2.6, 1.0, 4.6], maxSpeed: 24.5, turnSpeed: 2.5, color: 0x22c55e },
    { id: 'race_car_3', kind: 'race_car', pos: [6.0, 0.75, 2], size: [2.6, 1.0, 4.6], maxSpeed: 24.5, turnSpeed: 2.5, color: 0xfacc15 }
  ];

  const bulls = [
    {
      id: 'cr_bull_1',
      homePos: [0, 0.65, -126],
      patrolBounds: { minX: -8, maxX: 8, minZ: -144, maxZ: -108 },
      triggerRadius: 18,
      chargeSpeed: 19.0 * diffMult,
      chargeOnlyWhenCarrying: false
    }
  ];

  const fartingCats = [
    { id: 'cr_cat_1', pos: [-7.5, 0.45, -168], facing: [1, 0, 0], interval: 3.4 / diffMult, puffDuration: 1.4, radius: 5.2, force: 18 * diffMult },
    { id: 'cr_cat_2', pos: [7.5, 0.45, -184], facing: [-1, 0, 0], interval: 3.4 / diffMult, puffDuration: 1.4, radius: 5.2, force: 18 * diffMult, phaseOffset: 1.6 }
  ];

  const powerUpPads = [
    { id: 'cr_pu_1', type: 'speed', pos: [0, 0.55, -20] },
    { id: 'cr_pu_2', type: 'speed', pos: [-6, 0.55, -78] },
    { id: 'cr_pu_3', type: 'speed', pos: [6, 0.55, -78] },
    { id: 'cr_pu_4', type: 'shield', pos: [0, 0.55, -110] },
    { id: 'cr_pu_5', type: 'banana', pos: [0, 0.55, -158] },
    { id: 'cr_pu_6', type: 'speed', pos: [0, 0.55, -196] }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.1, 2], section: 1, name: 'Starting Grid' },
    { id: 1, pos: [0, 0.1, -58], section: 2, name: 'Twin Rainbow Bridges' },
    { id: 2, pos: [0, 0.1, -104], section: 3, name: 'Bull Chicane Plaza' },
    { id: 3, pos: [0, 0.1, -154], section: 4, name: 'Neon Ice Sprint' }
  ];

  const sections = [
    { id: 1, name: 'Rainbow Starting Straight', startZ: 15, endZ: -58, hint: 'Hit W + Shift to floor it! Stay on the track or you will fall!' },
    { id: 2, name: 'Twin Sky Bridges', startZ: -58, endZ: -102, hint: 'Pick Left or Right bridge — drive off the edge and you drop!' },
    { id: 3, name: 'Bull Chicane Plaza', startZ: -102, endZ: -152, hint: 'Dodge the Raging Bull & moving barriers!' },
    { id: 4, name: 'Neon Ice Sprint to Finish', startZ: -152, endZ: -250, hint: 'Watch for Farting Cats and blast across the finish line first!' }
  ];

  return {
    mode: 'car_race',
    title: 'Car Race — Rooftop Turbo GP',
    objectType: 'gift_box',
    skyTheme: 'vibrant',
    isCarRace: true,
    spawnPos: [-6.0, 1.0, 2],
    objectSpawnPos: [0, 2.0, -238], // Trophy parked at finish line
    finishPos: [0, 0.1, -236],
    finishRadius: 10.5,
    totalLength: 238,
    fallLimitY: -12,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles: [],
    windZones: [],
    slipperyZones: [{ id: 'cr_slip', bounds: { minX: -9, maxX: 9, minY: -2, maxY: 6, minZ: -195, maxZ: -149 } }],
    crumblingTiles: [],
    bulls,
    fartingCats,
    capybaras: [],
    pandas: [],
    grannies: [],
    waterZones: [],
    subwayTrains: [],
    vehicles,
    powerUpPads,
    checkpoints,
    sections
  };
}
