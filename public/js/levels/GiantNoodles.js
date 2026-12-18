/**
 * MODE 7: GIANT BOWL OF NOODLES — Cooperative Slosh & Spill Delivery!
 * Carry a massive steaming Giant Bowl of Noodles (broth, noodles, chopsticks, egg)
 * together across a long tricky restaurant-to-rooftop obstacle course without spilling!
 */
export const GIANT_NOODLES_SECTIONS = [
  { id: 1, name: 'Ramen Kitchen Dock', startZ: 0, endZ: -30, hint: 'Grab the Giant Noodle Bowl (E)! Tilting spills hot broth — keep it level!' },
  { id: 2, name: 'Bamboo Chopstick Gates', startZ: -30, endZ: -68, hint: 'Weave gently through the tight bamboo gates without splashing soup!' },
  { id: 3, name: 'Steamy Wok Ramps & Slopes', startZ: -68, endZ: -110, hint: 'Smooth throttle up and down the slopes — sudden stops slosh the broth!' },
  { id: 4, name: 'Soy-Sauce Slippery Bridge', startZ: -110, endZ: -152, hint: 'Careful! Spilled soy sauce makes this bridge ultra-slippery!' },
  { id: 5, name: 'VIP Noodle Penthouse', startZ: -152, endZ: -192, hint: 'Ride the lift up and deliver the steaming Giant Bowl of Noodles!' }
];

export function buildGiantNoodlesLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.8 : 1.0;

  const platforms = [
    { id: 'nd_s1', pos: [0, -0.5, -15], size: [16, 1, 32], color: 0x7c2d12, theme: 'brick' },
    { id: 'nd_s2', pos: [0, -0.5, -49], size: [15, 1, 38], color: 0x57534e, theme: 'concrete' },
    // Ramps
    { id: 'nd_s3_up', pos: [0, 0.45, -77], size: [12, 1, 18], rot: [0.105, 0, 0], color: 0x78716c, theme: 'concrete' },
    { id: 'nd_s3_top', pos: [0, 1.4, -91], size: [13, 1, 12], color: 0x57534e, theme: 'concrete' },
    { id: 'nd_s3_down', pos: [0, 0.45, -104], size: [12, 1, 17], rot: [-0.108, 0, 0], color: 0x78716c, theme: 'concrete' },
    // Slippery Soy-Sauce Bridge
    { id: 'nd_s4_slip', pos: [0, -0.5, -131], size: [13, 1, 40], color: 0x38bdf8, theme: 'slippery', materialName: 'slippery' },
    // Upper VIP Penthouse
    { id: 'nd_s5_upper', pos: [0, 3.5, -172], size: [17, 1, 28], color: 0x991b1b, theme: 'rooftop' },
    { id: 'nd_s5_finish', pos: [0, 3.5, -194], size: [18, 1, 20], color: 0x1e293b, theme: 'helipad' }
  ];

  const walls = [
    { id: 'nd_g1_l', pos: [-5.1, 1.9, -38], size: [4.8, 3.8, 1.0], color: 0xd97706, kind: 'wall' },
    { id: 'nd_g1_r', pos: [5.1, 1.9, -38], size: [4.8, 3.8, 1.0], color: 0xd97706, kind: 'wall' },
    { id: 'nd_g2', pos: [-3.4, 1.6, -54], size: [6.8, 3.2, 1.2], color: 0xf59e0b, kind: 'wall' },
    { id: 'nd_g3', pos: [3.4, 1.6, -63], size: [6.8, 3.2, 1.2], color: 0xf59e0b, kind: 'wall' },
    { id: 'nd_s4_b1', pos: [-3.2, 1.0, -126], size: [4.6, 2.0, 1.3], color: 0xfacc15, kind: 'barrier' },
    { id: 'nd_s4_b2', pos: [3.2, 1.0, -140], size: [4.6, 2.0, 1.3], color: 0xfacc15, kind: 'barrier' }
  ];

  const movingPlatforms = [
    {
      id: 'nd_elev_1',
      basePos: [0, 1.5, -155.5],
      size: [9.0, 1.0, 10.5],
      axis: 'y',
      amplitude: 2.0,
      speed: 0.72 * diffMult,
      phase: -Math.PI / 2,
      color: 0xf59e0b,
      isElevator: true
    }
  ];

  const swingingObstacles = [
    {
      id: 'nd_swing_1',
      pivot: [0, 6.6, -133],
      armLength: 4.8,
      size: [4.8, 1.2, 1.2],
      maxAngle: 0.9,
      speed: 1.45 * diffMult,
      phase: 0.2,
      color: 0xef4444
    }
  ];

  const slipperyZones = [
    { id: 'nd_slip_zone', bounds: { minX: -8, maxX: 8, minY: -2, maxY: 4, minZ: -152, maxZ: -111 } }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Ramen Kitchen' },
    { id: 1, pos: [0, 0.05, -31], section: 2, name: 'Bamboo Gates' },
    { id: 2, pos: [0, 1.95, -91], section: 3, name: 'Wok Summit' },
    { id: 3, pos: [0, 0.05, -150], section: 4, name: 'Service Lift' },
    { id: 4, pos: [0, 4.05, -165], section: 5, name: 'Noodle Penthouse' }
  ];

  return {
    mode: 'giant_noodles',
    title: 'Giant Bowl of Noodles',
    objectType: 'noodle_bowl',
    spawnPos: [0, 0.8, -2],
    objectSpawnPos: [0, 0.55, -4.8],
    finishPos: [0, 4.05, -194],
    finishRadius: 5.5,
    fallLimitY: -12,
    totalLength: 194,
    skyTheme: 'sunset',
    sections: GIANT_NOODLES_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones: [],
    slipperyZones,
    checkpoints
  };
}
