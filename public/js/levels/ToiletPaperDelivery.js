/**
 * NEW MODE: 🚽 TOILET PAPER DELIVERY (v7)!
 * Carry a giant stacked tower of Toilet Paper Rolls across 10 colorful bathroom & supermarket sections:
 *  1. Supermarket Aisle Launch
 *  2. Rolling TP Avalanche
 *  3. Giant Soap Bar Slip Zone
 *  4. Moving Toilet-Seat Platforms
 *  5. Swinging Plunger Gauntlet
 *  6. Restroom Conveyor Belt
 *  7. Rubber Duck Splash Pool
 *  8. Smiling Cartoon Poop Hazard Plaza
 *  9. Timed Bathroom Doors & Turbo Fans
 * 10. Golden Restroom Sanctuary (Triggers Synchronized Grandpa Dance → Fly → Fart Finale!)
 */
export function buildToiletPaperDeliveryLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.85 : 1.0;

  const platforms = [
    { id: 'tp_s1', pos: [0, -0.5, -6], size: [18, 1, 24], color: 0x38bdf8, theme: 'tile' },
    { id: 'tp_s2', pos: [0, -0.5, -32], size: [16, 1, 28], color: 0xf472b6, theme: 'tile' },
    { id: 'tp_s3', pos: [0, -0.5, -58], size: [16, 1, 24], color: 0x67e8f9, theme: 'ice', materialName: 'ice' },
    { id: 'tp_s4_edge', pos: [0, -0.5, -88], size: [14, 1, 10], color: 0x818cf8, theme: 'tile' },
    { id: 'tp_s5', pos: [0, -0.5, -110], size: [16, 1, 32], color: 0xfbbf24, theme: 'tile' },
    { id: 'tp_s6', pos: [0, -0.5, -138], size: [15, 1, 26], color: 0x34d399, theme: 'tile' },
    { id: 'tp_s7', pos: [0, -0.5, -164], size: [18, 1, 26], color: 0x22d3ee, theme: 'tile' },
    { id: 'tp_s8', pos: [0, -0.5, -190], size: [18, 1, 26], color: 0xfb7185, theme: 'tile' },
    { id: 'tp_s9', pos: [0, -0.5, -216], size: [16, 1, 24], color: 0xa78bfa, theme: 'tile' },
    { id: 'tp_s10', pos: [0, -0.5, -242], size: [22, 1, 28], color: 0xfacc15, theme: 'helipad' }
  ];

  const walls = [
    // Supermarket aisle shelves
    { id: 'tp_w1', pos: [-8.5, 1.2, -10], size: [1, 2.4, 16], color: 0xf59e0b, kind: 'wall' },
    { id: 'tp_w2', pos: [8.5, 1.2, -10], size: [1, 2.4, 16], color: 0xf59e0b, kind: 'wall' },
    // Giant pastel soap bar obstacles
    { id: 'tp_soap1', pos: [-3.5, 0.65, -53], size: [3.2, 1.2, 2.0], color: 0xf9a8d4, kind: 'soap_bar' },
    { id: 'tp_soap2', pos: [3.5, 0.65, -62], size: [3.2, 1.2, 2.0], color: 0x86efac, kind: 'soap_bar' },
    // Golden Restroom Booth walls framing the finish!
    { id: 'tp_booth_l', pos: [-5.5, 2.6, -248], size: [0.8, 5.2, 6], color: 0xf59e0b, kind: 'restroom_wall' },
    { id: 'tp_booth_r', pos: [5.5, 2.6, -248], size: [0.8, 5.2, 6], color: 0xf59e0b, kind: 'restroom_wall' },
    { id: 'tp_booth_b', pos: [0, 2.6, -251], size: [11.8, 5.2, 0.8], color: 0xd97706, kind: 'restroom_wall' },
    { id: 'tp_booth_top', pos: [0, 5.3, -248], size: [12.0, 0.6, 6.4], color: 0xfef08a, kind: 'restroom_wall' }
  ];

  const movingPlatforms = [
    // Section 2: Rolling TP Avalanche boulders sweeping across!
    { id: 'tp_roll_1', basePos: [0, 1.0, -26], size: [2.4, 2.2, 2.4], axis: 'x', amplitude: 6.2, speed: 1.9 * diffMult, phase: 0, color: 0xffffff, isObstacle: true, theme: 'tp_roll' },
    { id: 'tp_roll_2', basePos: [0, 1.0, -37], size: [2.4, 2.2, 2.4], axis: 'x', amplitude: 6.2, speed: 2.2 * diffMult, phase: Math.PI, color: 0xfef9c3, isObstacle: true, theme: 'tp_roll' },
    // Section 4: Moving Toilet-Seat Platforms!
    { id: 'tp_seat_1', basePos: [0, -0.5, -75], size: [7.5, 0.8, 6.5], axis: 'x', amplitude: 4.2, speed: 1.15 * diffMult, phase: 0, color: 0xf8fafc, isObstacle: false, theme: 'toilet_seat' },
    { id: 'tp_seat_2', basePos: [0, -0.5, -82], size: [7.5, 0.8, 6.5], axis: 'x', amplitude: 4.2, speed: 1.3 * diffMult, phase: Math.PI, color: 0xe0f2fe, isObstacle: false, theme: 'toilet_seat' },
    // Section 6: Restroom Conveyor Belt pushers
    { id: 'tp_conv_1', basePos: [0, 0.7, -135], size: [4.2, 1.4, 2.0], axis: 'x', amplitude: 5.0, speed: 1.65 * diffMult, phase: 0.4, color: 0x06b6d4, isObstacle: true },
    // Section 9: Timed Bathroom Doors opening & closing!
    { id: 'tp_door_l', basePos: [-4.0, 2.0, -214], size: [6.8, 4.0, 0.9], axis: 'x', amplitude: 3.4, speed: 1.25 * diffMult, phase: 0, color: 0x3b82f6, isObstacle: true },
    { id: 'tp_door_r', basePos: [4.0, 2.0, -220], size: [6.8, 4.0, 0.9], axis: 'x', amplitude: 3.4, speed: 1.25 * diffMult, phase: Math.PI, color: 0xec4899, isObstacle: true }
  ];

  // Section 5: Giant Swinging Plungers!
  const swingingObstacles = [
    { id: 'tp_plunger_1', pivot: [0, 8.2, -104], armLength: 6.2, size: [2.2, 2.2, 2.2], maxAngle: 0.9, speed: 1.65 * diffMult, phase: 0, color: 0xef4444, theme: 'plunger' },
    { id: 'tp_plunger_2', pivot: [0, 8.2, -116], armLength: 6.2, size: [2.2, 2.2, 2.2], maxAngle: 0.95, speed: 1.85 * diffMult, phase: Math.PI, color: 0xdc2626, theme: 'plunger' }
  ];

  // Section 6 & 9: Bathroom exhaust fans
  const windZones = [
    {
      id: 'tp_fan_1',
      pos: [0, 1.8, -140],
      size: [15, 4, 18],
      bounds: { minX: -7.5, maxX: 7.5, minY: -0.2, maxY: 3.8, minZ: -149, maxZ: -131 },
      force: [13.5 * diffMult, 0, 0]
    },
    {
      id: 'tp_fan_2',
      pos: [0, 1.8, -216],
      size: [15, 4, 16],
      bounds: { minX: -7.5, maxX: 7.5, minY: -0.2, maxY: 3.8, minZ: -224, maxZ: -208 },
      force: [-14.5 * diffMult, 0, 0]
    }
  ];

  const slipperyZones = [
    {
      id: 'tp_slip_soap',
      pos: [0, 0.1, -58],
      size: [16, 1.4, 24],
      bounds: { minX: -8, maxX: 8, minY: -0.6, maxY: 0.8, minZ: -70, maxZ: -46 }
    }
  ];

  // Section 7: Rubber Duck Splash Pool
  const waterZones = [
    {
      id: 'tp_water_1',
      pos: [0, 0.05, -164],
      size: [17, 0.8, 22],
      surfaceY: 0.35,
      bounds: { minX: -8.5, maxX: 8.5, minY: -1.0, maxY: 1.5, minZ: -175, maxZ: -153 },
      current: [4.5 * diffMult, 0, 0],
      flowForce: [4.5 * diffMult, 0, 0]
    }
  ];

  // Section 7 & 8: Bouncing Rubber Ducks & Harmless Smiling Cartoon Poop Hazards!
  const cartoonHazards = [
    { id: 'tp_duck_1', kind: 'rubber_duck', pos: [-4.5, 0.7, -159], basePos: [-4.5, 0.7, -159], radius: 1.25, speed: 2.2, phase: 0 },
    { id: 'tp_duck_2', kind: 'rubber_duck', pos: [4.5, 0.7, -168], basePos: [4.5, 0.7, -168], radius: 1.25, speed: 2.5, phase: 1.5 },
    { id: 'tp_poop_1', kind: 'cartoon_poop', pos: [-4.2, 0.55, -184], radius: 1.25 },
    { id: 'tp_poop_2', kind: 'cartoon_poop', pos: [0.0, 0.55, -190], radius: 1.25 },
    { id: 'tp_poop_3', kind: 'cartoon_poop', pos: [4.2, 0.55, -196], radius: 1.25 },
    { id: 'tp_poop_4', kind: 'cartoon_poop', pos: [-2.8, 0.55, -200], radius: 1.25 }
  ];

  const powerUpPads = [
    { id: 'tp_pu_1', type: 'speed', pos: [0, 0.55, -16] },
    { id: 'tp_pu_2', type: 'shield', pos: [0, 0.55, -90] },
    { id: 'tp_pu_3', type: 'speed', pos: [0, 0.55, -150] },
    { id: 'tp_pu_4', type: 'shove', pos: [0, 0.55, -205] }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.1, 2], section: 1, name: 'Supermarket Aisle' },
    { id: 1, pos: [0, 0.1, -48], section: 3, name: 'Soap Bar Slipway' },
    { id: 2, pos: [0, 0.1, -90], section: 5, name: 'Plunger Gauntlet' },
    { id: 3, pos: [0, 0.1, -150], section: 7, name: 'Rubber Duck Pool' },
    { id: 4, pos: [0, 0.1, -204], section: 9, name: 'Timed Bathroom Doors' }
  ];

  const sections = [
    { id: 1, name: 'Supermarket Aisle', startZ: 10, endZ: -18, hint: 'Grab the Giant Toilet Paper Stack [E] — Grandpa urgently needs it!' },
    { id: 2, name: 'Rolling TP Avalanche', startZ: -18, endZ: -46, hint: 'Dodge the rolling giant toilet paper rolls!' },
    { id: 3, name: 'Giant Soap Bar Slipway', startZ: -46, endZ: -70, hint: 'Soapy floor! Steer carefully around the giant soap bars!' },
    { id: 4, name: 'Moving Toilet-Seat Platforms', startZ: -70, endZ: -94, hint: 'Time your crossing onto the sliding toilet-seat platforms!' },
    { id: 5, name: 'Swinging Plunger Gauntlet', startZ: -94, endZ: -126, hint: 'Watch out for the swinging giant plungers!' },
    { id: 6, name: 'Restroom Conveyor & Fan', startZ: -126, endZ: -151, hint: 'Lean into the bathroom exhaust fan!' },
    { id: 7, name: 'Rubber Duck Splash Pool', startZ: -151, endZ: -177, hint: 'Splash past bouncing rubber ducks without soaking the TP!' },
    { id: 8, name: 'Cartoon Poop Plaza', startZ: -177, endZ: -203, hint: 'Avoid the smiling cartoon poop hazards — they make you slip & bounce!' },
    { id: 9, name: 'Timed Bathroom Doors', startZ: -203, endZ: -229, hint: 'Dash through the timed bathroom doors before they slam shut!' },
    { id: 10, name: 'Golden Restroom Sanctuary', startZ: -229, endZ: -260, hint: 'Deliver the Toilet Paper to Grandpa at the Golden Restroom!' }
  ];

  return {
    mode: 'toilet_paper_delivery',
    title: 'Toilet Paper Delivery — Emergency!',
    objectType: 'toilet_paper',
    skyTheme: 'vibrant',
    hasGoldenRestroom: true,
    spawnPos: [0, 1.0, 2],
    objectSpawnPos: [0, 1.35, -3.5],
    finishPos: [0, 0.1, -244],
    finishRadius: 6.5,
    totalLength: 246,
    fallLimitY: -12,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones,
    slipperyZones,
    crumblingTiles: [],
    grannies: [],
    bulls: [],
    fartingCats: [],
    capybaras: [],
    pandas: [],
    extraAnimals: [],
    cartoonHazards,
    waterZones,
    subwayTrains: [],
    overheadSigns: [],
    coins: [],
    vehicles: [],
    powerUpPads,
    checkpoints,
    sections
  };
}
