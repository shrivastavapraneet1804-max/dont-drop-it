/**
 * STANDALONE & TOURNAMENT MODE: 🚇 SUBWAY SURFER EXPRESS (v8)!
 * High-speed 3-lane subway dash (Lanes: Left -3.2, Center 0, Right +3.2) across 12 sections!
 * ZERO SIDE-EDGE LOOPHOLE: Guardrails sit flush at x = ±5.15 with full-lane obstacles & trains!
 * Controls:
 *  - [A]/[D] Switch lanes
 *  - [SPACE] Jump + DOUBLE JUMP (press SPACE again mid-air to leap over oncoming trains!)
 *  - [S]/[Down]/[Ctrl] SLIDE under overhead subway signs!
 */
export function buildSubwaySurferLevel(difficulty = 'normal', seed = 12345) {
  const diffMult = difficulty === 'hard' ? 1.22 : difficulty === 'easy' ? 0.85 : 1.0;
  let s = (Number(seed) || 12345) >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Tight 3-lane track with ZERO side-edge gap!
  const lanes = [-3.2, 0, 3.2];
  const platforms = [
    { id: 'sub_track_main', pos: [0, -0.5, -160], size: [10.4, 1, 345], color: 0x334155, theme: 'steel' },
    { id: 'sub_finish_pad', pos: [0, -0.5, -340], size: [14, 1, 22], color: 0xfacc15, theme: 'helipad' }
  ];

  // Tall flush side tunnel guardrails so players CANNOT run outside the 3 lanes!
  const walls = [
    { id: 'sub_rail_l', pos: [-5.5, 2.2, -160], size: [1.0, 5.2, 345], color: 0x0ea5e9, kind: 'wall' },
    { id: 'sub_rail_r', pos: [5.5, 2.2, -160], size: [1.0, 5.2, 345], color: 0xf43f5e, kind: 'wall' }
  ];

  const subwayTrains = [];
  const overheadSigns = [];
  const coins = [];
  const powerUpPads = [];

  // Build 12 dense sections from z = -22 down to z = -325, cycling every lane so NO single lane is safe!
  for (let sec = 0; sec < 12; sec++) {
    const zBase = -22 - sec * 26;

    // 1. Low jump barrier across 2 lanes (jump with SPACE!)
    const lowLaneA = lanes[sec % 3];
    const lowLaneB = lanes[(sec + 1) % 3];
    walls.push({
      id: `sub_low_${sec}_a`,
      pos: [lowLaneA, 0.55, zBase],
      size: [3.25, 1.1, 0.9],
      color: 0xf97316,
      kind: 'low_barrier'
    });
    if (sec % 2 === 0) {
      walls.push({
        id: `sub_low_${sec}_b`,
        pos: [lowLaneB, 0.55, zBase],
        size: [3.25, 1.1, 0.9],
        color: 0xf97316,
        kind: 'low_barrier'
      });
    }

    // 2. Overhead Subway Sign (SLIDE under with S/Down/Ctrl!)
    const signLane = lanes[(sec + 2) % 3];
    overheadSigns.push({
      id: `sub_sign_${sec}`,
      pos: [signLane, 1.85, zBase - 8.5],
      size: [3.35, 1.35, 0.7],
      clearanceY: 1.15
    });

    // 3. Tall construction barrier blocking a lane (must dodge or double-jump!)
    const constrLane = lanes[(sec + 1) % 3];
    walls.push({
      id: `sub_const_${sec}`,
      pos: [constrLane, 1.35, zBase - 17],
      size: [3.25, 2.7, 1.3],
      color: 0xef4444,
      kind: 'construction_barrier'
    });

    // 4. Express Subway Train streaking down a lane (DOUBLE-JUMP [SPACE x2] over it or switch lanes!)
    const trainLane = lanes[sec % 3];
    subwayTrains.push({
      id: `sub_express_${sec}`,
      laneX: trainLane,
      y: 1.4,
      size: [3.2, 2.6, 13],
      length: 13,
      startZ: zBase - 68,
      endZ: zBase + 34,
      speed: (24 + sec * 1.2) * diffMult,
      phaseOffset: sec * 0.85,
      color: sec % 2 === 0 ? 0xf59e0b : 0x3b82f6
    });

    // 5. Coin line along an alternating lane
    const coinLane = lanes[Math.floor(rng() * 3)];
    for (let c = 0; c < 4; c++) {
      coins.push({
        id: `sub_coin_${sec}_${c}`,
        pos: [coinLane, 0.9, zBase - c * 4.0],
        collected: false
      });
    }

    if (sec % 2 === 1) {
      powerUpPads.push({
        id: `sub_pu_${sec}`,
        type: sec % 4 === 1 ? 'speed' : 'shield',
        pos: [lanes[(sec + 2) % 3], 0.55, zBase - 12.5]
      });
    }
  }

  const checkpoints = [
    { id: 0, pos: [0, 0.1, 2], section: 1, name: 'Station Alpha' },
    { id: 1, pos: [0, 0.1, -110], section: 4, name: 'Midtown Express' },
    { id: 2, pos: [0, 0.1, -225], section: 8, name: 'Turbo Tunnel' }
  ];

  const sections = [
    { id: 1, name: 'Station Alpha Launch', startZ: 10, endZ: -65, hint: '[A/D] Switch Lanes • [SPACE x2] DOUBLE JUMP over trains • [S/Ctrl] Slide under signs!' },
    { id: 2, name: 'Express Track Rush', startZ: -65, endZ: -135, hint: 'Double-jump over oncoming express trains or weave between lanes!' },
    { id: 3, name: 'Midtown Overhead Gauntlet', startZ: -135, endZ: -205, hint: 'Slide under low overhead signs & grab coins!' },
    { id: 4, name: 'Construction Chaos', startZ: -205, endZ: -275, hint: 'No safe lanes — weave, slide & double-jump!' },
    { id: 5, name: 'Grand Central Sprint', startZ: -275, endZ: -355, hint: 'Final stretch to the Grand Central Finish Pad!' }
  ];

  return {
    mode: 'subway_surfer',
    title: 'Subway Surfer Express — 3-Lane Dash!',
    objectType: 'donut',
    skyTheme: 'sunset',
    isSubwaySurfer: true,
    laneClampX: 4.55,
    spawnPos: [0, 1.0, 2],
    objectSpawnPos: [0, -50, 0],
    finishPos: [0, 0.1, -338],
    finishRadius: 7.5,
    totalLength: 340,
    fallLimitY: -12,
    platforms,
    walls,
    movingPlatforms: [],
    swingingObstacles: [],
    windZones: [],
    slipperyZones: [],
    crumblingTiles: [],
    grannies: [],
    bulls: [],
    fartingCats: [],
    capybaras: [],
    pandas: [],
    extraAnimals: [],
    cartoonHazards: [],
    waterZones: [],
    subwayTrains,
    overheadSigns,
    coins,
    vehicles: [],
    powerUpPads,
    checkpoints,
    sections
  };
}
