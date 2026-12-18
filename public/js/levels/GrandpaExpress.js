/**
 * MODE 3: GRANDPA EXPRESS — Transport sleeping Grandpa on a physical stretcher
 * through hospital corridors, narrow doors, moving beds, slippery floors,
 * elevators, and construction areas without waking him!
 */
export const GRANDPA_EXPRESS_SECTIONS = [
  { id: 1, name: 'Hospital Ward', startZ: 0, endZ: -28, hint: 'Grab the stretcher handles (E) gently — keep Grandpa snoring!' },
  { id: 2, name: 'Narrow Hospital Doors & Moving Beds', startZ: -28, endZ: -64, hint: 'Dodge rolling hospital beds and squeeze smoothly through narrow doors.' },
  { id: 3, name: 'Freshly Mopped Slippery Hall', startZ: -64, endZ: -98, hint: 'Watch out! Wet hospital floors make sudden turns super slippery!' },
  { id: 4, name: 'Hospital Wing Construction & Lift', startZ: -98, endZ: -138, hint: 'Navigate the renovation zone and ride the service elevator smoothly.' },
  { id: 5, name: 'VIP Recovery Suite', startZ: -138, endZ: -172, hint: 'Cross the moving bridge and deliver Grandpa asleep to the VIP Suite!' }
];

export function buildGrandpaExpressLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.8 : 1.0;

  const platforms = [
    // Section 1: Hospital Ward
    { id: 'gp_s1', pos: [0, -0.5, -14], size: [15, 1, 30], color: 0xe2e8f0, theme: 'hospital' },
    // Section 2: Hospital Corridors & Moving Beds
    { id: 'gp_s2', pos: [0, -0.5, -46], size: [14, 1, 34], color: 0xcbd5e1, theme: 'hospital' },
    // Section 3: Slippery Mopped Floor
    { id: 'gp_s3', pos: [0, -0.5, -81], size: [14, 1, 36], color: 0x38bdf8, theme: 'slippery', materialName: 'slippery' },
    // Section 4: Construction Area
    { id: 'gp_s4', pos: [0, -0.5, -112], size: [14, 1, 26], color: 0x64748b, theme: 'construction' },
    // Section 5: Upper VIP Wing
    { id: 'gp_s5_mid', pos: [0, 3.5, -142], size: [12, 1, 12], color: 0xe2e8f0, theme: 'hospital' },
    { id: 'gp_s5_finish', pos: [0, 3.5, -166], size: [16, 1, 20], color: 0x0f766e, theme: 'helipad' }
  ];

  const walls = [
    // Narrow hospital doorway
    { id: 'gp_d1_l', pos: [-4.5, 1.8, -32], size: [4.8, 3.6, 0.9], color: 0x94a3b8, kind: 'wall' },
    { id: 'gp_d1_r', pos: [4.5, 1.8, -32], size: [4.8, 3.6, 0.9], color: 0x94a3b8, kind: 'wall' },
    // Slippery floor wet-floor cones / dividers
    { id: 'gp_wet_1', pos: [-2.8, 0.9, -76], size: [4.4, 1.8, 1.2], color: 0xfacc15, kind: 'barrier' },
    { id: 'gp_wet_2', pos: [2.8, 0.9, -89], size: [4.4, 1.8, 1.2], color: 0xfacc15, kind: 'barrier' },
    // Hospital construction barriers
    { id: 'gp_con_1', pos: [-3.2, 1.0, -106], size: [4.5, 2.0, 1.4], color: 0xf97316, kind: 'barrier' },
    { id: 'gp_con_2', pos: [3.2, 1.0, -115], size: [4.5, 2.0, 1.4], color: 0xf97316, kind: 'barrier' }
  ];

  const movingPlatforms = [
    // Rolling hospital beds (act as horizontal moving obstacles across corridor!)
    {
      id: 'gp_bed_1',
      basePos: [0, 0.85, -43],
      size: [3.6, 1.5, 2.0],
      axis: 'x',
      amplitude: 4.0,
      speed: 1.35 * diffMult,
      phase: 0,
      color: 0xf8fafc,
      isObstacle: true,
      label: 'bed'
    },
    {
      id: 'gp_bed_2',
      basePos: [0, 0.85, -55],
      size: [3.6, 1.5, 2.0],
      axis: 'x',
      amplitude: 4.0,
      speed: 1.5 * diffMult,
      phase: Math.PI,
      color: 0xf8fafc,
      isObstacle: true,
      label: 'bed'
    },
    // Hospital service elevator
    {
      id: 'gp_elev_1',
      basePos: [0, 1.5, -130.5],
      size: [8.5, 1.0, 10.5],
      axis: 'y',
      amplitude: 2.0,
      speed: 0.72 * diffMult,
      phase: -Math.PI / 2,
      color: 0x14b8a6,
      isElevator: true
    },
    // Final moving bridge
    {
      id: 'gp_mp_1',
      basePos: [0, 3.5, -152],
      size: [7.2, 1.0, 8.2],
      axis: 'x',
      amplitude: 2.8,
      speed: 0.95 * diffMult,
      phase: 0.4,
      color: 0x0ea5e9
    }
  ];

  const slipperyZones = [
    { id: 'gp_slip_1', bounds: { minX: -8, maxX: 8, minY: -2, maxY: 4, minZ: -99, maxZ: -63 } }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Hospital Ward' },
    { id: 1, pos: [0, 0.05, -28], section: 2, name: 'Moving Beds Corridor' },
    { id: 2, pos: [0, 0.05, -64], section: 3, name: 'Slippery Hall' },
    { id: 3, pos: [0, 0.05, -100], section: 4, name: 'Renovation Wing' },
    { id: 4, pos: [0, 4.05, -140], section: 5, name: 'VIP Suite Approach' }
  ];

  return {
    mode: 'grandpa_express',
    title: 'Grandpa Express',
    objectType: 'grandpa',
    spawnPos: [0, 0.8, -2],
    objectSpawnPos: [0, 0.22, -4.6],
    finishPos: [0, 4.05, -168],
    finishRadius: 5.5,
    fallLimitY: -12,
    totalLength: 168,
    skyTheme: 'hospital',
    sections: GRANDPA_EXPRESS_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles: [],
    windZones: [],
    slipperyZones,
    checkpoints
  };
}
