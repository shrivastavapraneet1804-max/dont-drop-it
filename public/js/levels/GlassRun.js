/**
 * MODE 1: GLASS RUN — 10 Progressive Skyscraper Construction Sections
 * Pure deterministic level data shared between Node.js server and browser client.
 */
export const GLASS_RUN_SECTIONS = [
  { id: 1, name: 'Training Floor', startZ: 0, endZ: -26, hint: 'Press E near the glowing handles to grab the glass! Walk together to the green checkpoint.' },
  { id: 2, name: 'Narrow Corridor', startZ: -26, endZ: -54, hint: 'Tight turns ahead! Rotate smoothly and avoid scraping the concrete walls.' },
  { id: 3, name: 'Moving Platforms', startZ: -54, endZ: -84, hint: 'Time your crossing onto the sliding steel platforms.' },
  { id: 4, name: 'Construction Site', startZ: -84, endZ: -114, hint: 'Weave around pallets, beams, and safety barriers.' },
  { id: 5, name: 'Swinging Obstacles', startZ: -114, endZ: -144, hint: 'Watch the suspended steel girders — pause before rushing through!' },
  { id: 6, name: 'Wind Zone', startZ: -144, endZ: -174, hint: 'High-altitude crosswinds! Brace against gusts and keep the glass level.' },
  { id: 7, name: 'Elevator Section', startZ: -174, endZ: -206, hint: 'Step onto the construction lift, ride up, and unload carefully.' },
  { id: 8, name: 'Outdoor Edge', startZ: -206, endZ: -238, hint: 'Narrow rooftop catwalk with strong wind exposure — stay centered!' },
  { id: 9, name: 'Final Construction Floor', startZ: -238, endZ: -272, hint: 'Combined hazards: swinging beams, barriers, and gusts!' },
  { id: 10, name: 'Rooftop Finish', startZ: -272, endZ: -298, hint: 'Deliver the glass to the golden helipad zone to win!' }
];

export function buildGlassRunLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.28 : difficulty === 'easy' ? 0.78 : 1.0;

  const platforms = [
    // Section 1: Training Floor (wide safe floor + gentle chicane)
    { id: 'gr_s1_floor', pos: [0, -0.5, -13], size: [16, 1, 28], color: 0x4b5563, theme: 'concrete' },
    // Section 2: Narrow Corridor
    { id: 'gr_s2_floor', pos: [0, -0.5, -40], size: [14, 1, 28], color: 0x52525b, theme: 'concrete' },
    // Section 3: Moving Platforms approach & exit
    { id: 'gr_s3_entry', pos: [0, -0.5, -57], size: [12, 1, 7], color: 0x475569, theme: 'steel' },
    { id: 'gr_s3_mid', pos: [0, -0.5, -70], size: [10, 1, 6], color: 0x475569, theme: 'steel' },
    { id: 'gr_s3_exit', pos: [0, -0.5, -82], size: [12, 1, 6], color: 0x475569, theme: 'steel' },
    // Section 4: Construction Site
    { id: 'gr_s4_floor', pos: [0, -0.5, -99], size: [15, 1, 30], color: 0x57534e, theme: 'construction' },
    // Section 5: Swinging Obstacles
    { id: 'gr_s5_floor', pos: [0, -0.5, -129], size: [14, 1, 30], color: 0x4b5563, theme: 'steel' },
    // Section 6: Wind Zone
    { id: 'gr_s6_floor', pos: [0, -0.5, -159], size: [11, 1, 30], color: 0x334155, theme: 'rooftop' },
    // Section 7: Elevator Section (lower landing + upper landing at y=+4.5)
    { id: 'gr_s7_lower', pos: [0, -0.5, -179], size: [12, 1, 10], color: 0x475569, theme: 'steel' },
    { id: 'gr_s7_upper', pos: [0, 4.0, -200], size: [12, 1, 13], color: 0x475569, theme: 'steel' },
    // Section 8: Outdoor Edge (narrow catwalk at y=4.0)
    { id: 'gr_s8_edge1', pos: [0, 4.0, -214], size: [6.4, 1, 15], color: 0x64748b, theme: 'catwalk' },
    { id: 'gr_s8_edge2', pos: [1.6, 4.0, -229], size: [6.4, 1, 16], color: 0x64748b, theme: 'catwalk' },
    // Section 9: Final Construction Floor
    { id: 'gr_s9_floor', pos: [0, 4.0, -255], size: [15, 1, 35], color: 0x57534e, theme: 'construction' },
    // Section 10: Rooftop Finish Helipad
    { id: 'gr_s10_finish', pos: [0, 4.0, -285], size: [18, 1, 26], color: 0x1e293b, theme: 'helipad' }
  ];

  const walls = [
    // Section 1 gentle guide rails & tutorial barrier
    { id: 'gr_s1_railL', pos: [-7.6, 0.8, -13], size: [0.6, 1.6, 26], color: 0xf59e0b, kind: 'barrier' },
    { id: 'gr_s1_railR', pos: [7.6, 0.8, -13], size: [0.6, 1.6, 26], color: 0xf59e0b, kind: 'barrier' },
    { id: 'gr_s1_turn1', pos: [-2.8, 1.2, -16], size: [5.5, 2.4, 1.2], color: 0xea580c, kind: 'wall' },

    // Section 2 Narrow Corridor (S-curve tight walls)
    { id: 'gr_s2_w1', pos: [-6.6, 1.6, -40], size: [0.8, 3.2, 28], color: 0x64748b, kind: 'wall' },
    { id: 'gr_s2_w2', pos: [6.6, 1.6, -40], size: [0.8, 3.2, 28], color: 0x64748b, kind: 'wall' },
    { id: 'gr_s2_b1', pos: [2.4, 1.6, -33], size: [7.2, 3.2, 1.2], color: 0x94a3b8, kind: 'wall' },
    { id: 'gr_s2_b2', pos: [-2.4, 1.6, -42], size: [7.2, 3.2, 1.2], color: 0x94a3b8, kind: 'wall' },
    { id: 'gr_s2_b3', pos: [2.2, 1.6, -50], size: [6.8, 3.2, 1.2], color: 0x94a3b8, kind: 'wall' },

    // Section 4 Construction Site barriers, I-beams, crates
    { id: 'gr_s4_c1', pos: [-3.5, 1.0, -90], size: [3.2, 2.0, 2.2], color: 0xd97706, kind: 'crate' },
    { id: 'gr_s4_c2', pos: [3.6, 1.0, -95], size: [3.5, 2.0, 2.2], color: 0xd97706, kind: 'crate' },
    { id: 'gr_s4_c3', pos: [0.0, 1.1, -101], size: [4.2, 2.2, 1.6], color: 0xf59e0b, kind: 'barrier' },
    { id: 'gr_s4_c4', pos: [-4.2, 1.0, -108], size: [3.8, 2.0, 2.0], color: 0xb45309, kind: 'crate' },
    { id: 'gr_s4_c5', pos: [4.0, 1.0, -109], size: [3.2, 2.0, 2.0], color: 0xd97706, kind: 'crate' },

    // Section 9 Final Construction Floor obstacles
    { id: 'gr_s9_b1', pos: [-3.8, 5.5, -245], size: [4.2, 2.2, 1.4], color: 0xf59e0b, kind: 'barrier' },
    { id: 'gr_s9_b2', pos: [3.8, 5.5, -253], size: [4.2, 2.2, 1.4], color: 0xd97706, kind: 'crate' },
    { id: 'gr_s9_b3', pos: [0, 5.5, -263], size: [4.6, 2.2, 1.4], color: 0xea580c, kind: 'barrier' }
  ];

  const movingPlatforms = [
    // Section 3 horizontal moving bridges
    {
      id: 'gr_mp_1',
      basePos: [0, -0.5, -63.5],
      size: [6.8, 1.0, 6.2],
      axis: 'x',
      amplitude: 3.4,
      speed: 1.05 * diffMult,
      phase: 0,
      color: 0x0284c7
    },
    {
      id: 'gr_mp_2',
      basePos: [0, -0.5, -76],
      size: [6.8, 1.0, 6.2],
      axis: 'x',
      amplitude: 3.6,
      speed: 1.2 * diffMult,
      phase: Math.PI,
      color: 0x0284c7
    },
    // Section 7 vertical elevator (lifts from y=-0.5 to y=4.0)
    {
      id: 'gr_elev_1',
      basePos: [0, 1.75, -189],
      size: [8.4, 1.0, 9.6],
      axis: 'y',
      amplitude: 2.25,
      speed: 0.72 * diffMult,
      phase: -Math.PI / 2,
      color: 0xf59e0b,
      isElevator: true
    }
  ];

  const swingingObstacles = [
    // Section 5 suspended swinging steel girders
    {
      id: 'gr_swing_1',
      pivot: [0, 6.5, -121],
      armLength: 4.8,
      size: [4.6, 1.2, 1.2],
      maxAngle: 0.88,
      speed: 1.35 * diffMult,
      phase: 0,
      color: 0xef4444
    },
    {
      id: 'gr_swing_2',
      pivot: [0, 6.5, -130],
      armLength: 4.8,
      size: [4.6, 1.2, 1.2],
      maxAngle: 0.92,
      speed: 1.55 * diffMult,
      phase: Math.PI * 0.7,
      color: 0xef4444
    },
    {
      id: 'gr_swing_3',
      pivot: [0, 6.5, -139],
      armLength: 4.8,
      size: [4.8, 1.2, 1.2],
      maxAngle: 0.85,
      speed: 1.45 * diffMult,
      phase: Math.PI * 1.4,
      color: 0xf97316
    },
    // Section 9 combined swinging beam
    {
      id: 'gr_swing_4',
      pivot: [0, 11.0, -258],
      armLength: 4.9,
      size: [5.0, 1.2, 1.2],
      maxAngle: 0.9,
      speed: 1.65 * diffMult,
      phase: 0.5,
      color: 0xef4444
    }
  ];

  const windZones = [
    // Section 6 Wind Zone
    {
      id: 'gr_wind_1',
      bounds: { minX: -8, maxX: 8, minY: -2, maxY: 10, minZ: -174, maxZ: -144 },
      direction: [1, 0, 0],
      baseForce: 14 * diffMult,
      gustForce: 18 * diffMult,
      gustSpeed: 1.35
    },
    // Section 8 Outdoor Edge crosswind
    {
      id: 'gr_wind_2',
      bounds: { minX: -8, maxX: 8, minY: 2, maxY: 14, minZ: -238, maxZ: -206 },
      direction: [-1, 0, 0],
      baseForce: 12 * diffMult,
      gustForce: 16 * diffMult,
      gustSpeed: 1.6
    },
    // Section 9 Final Gust
    {
      id: 'gr_wind_3',
      bounds: { minX: -8, maxX: 8, minY: 2, maxY: 14, minZ: -270, maxZ: -242 },
      direction: [0.85, 0, 0.3],
      baseForce: 10 * diffMult,
      gustForce: 14 * diffMult,
      gustSpeed: 1.8
    }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Training Floor' },
    { id: 1, pos: [0, 0.05, -26], section: 2, name: 'Narrow Corridor' },
    { id: 2, pos: [0, 0.05, -55], section: 3, name: 'Moving Platforms' },
    { id: 3, pos: [0, 0.05, -85], section: 4, name: 'Construction Site' },
    { id: 4, pos: [0, 0.05, -115], section: 5, name: 'Swinging Obstacles' },
    { id: 5, pos: [0, 0.05, -145], section: 6, name: 'Wind Zone' },
    { id: 6, pos: [0, 0.05, -176], section: 7, name: 'Elevator Section' },
    { id: 7, pos: [0, 4.55, -205], section: 8, name: 'Outdoor Edge' },
    { id: 8, pos: [0, 4.55, -240], section: 9, name: 'Final Construction Floor' },
    { id: 9, pos: [0, 4.55, -273], section: 10, name: 'Rooftop Finish' }
  ];

  return {
    mode: 'glass_run',
    title: 'Glass Run',
    objectType: 'glass',
    spawnPos: [0, 0.8, -2],
    objectSpawnPos: [0, 1.13, -4.6],
    finishPos: [0, 4.55, -287],
    finishRadius: 5.5,
    fallLimitY: -12,
    totalLength: 287,
    skyTheme: 'daylight',
    sections: GLASS_RUN_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones,
    slipperyZones: [],
    checkpoints
  };
}
