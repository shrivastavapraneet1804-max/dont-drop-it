/**
 * MODE 2: PIZZA PANIC — Deliver a 50-Pizza Tower across narrow doors, slopes,
 * moving platforms, wind zones, elevators, and sharp turns.
 * Tuned for both Solo Practice and 2–4 Player Cooperative playability!
 */
export const PIZZA_PANIC_SECTIONS = [
  { id: 1, name: 'Pizzeria Loading Dock', startZ: 0, endZ: -26, hint: 'Grab the delivery tray (E) and keep the 50-pizza tower balanced!' },
  { id: 2, name: 'Narrow Delivery Doors', startZ: -26, endZ: -56, hint: 'Ease gently through the doorways — sudden stops tip the stack!' },
  { id: 3, name: 'Ramp & Slopes', startZ: -56, endZ: -94, hint: 'Climb and descend the ramps smoothly so the top pizzas do not slide off.' },
  { id: 4, name: 'Skybridge Platforms & Wind', startZ: -94, endZ: -126, hint: 'Cross the moving platform together while countering crosswinds.' },
  { id: 5, name: 'Service Elevator & Sharp Turns', startZ: -126, endZ: -172, hint: 'Ride the lift up and steer smoothly around the final penthouse corners!' }
];

export function buildPizzaPanicLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.22 : difficulty === 'easy' ? 0.8 : 1.0;

  const platforms = [
    // Section 1: Loading Dock
    { id: 'pp_s1', pos: [0, -0.5, -13], size: [15, 1, 28], color: 0x7c2d12, theme: 'brick' },
    // Section 2: Narrow Doors Hall
    { id: 'pp_s2', pos: [0, -0.5, -41], size: [15, 1, 30], color: 0x57534e, theme: 'concrete' },
    // Section 3: Smooth Up-Slope, Summit, and Down-Slope (seamless joints!)
    { id: 'pp_s3_rampUp', pos: [0, 0.38, -64.5], size: [11.5, 1, 18], rot: [0.098, 0, 0], color: 0x78716c, theme: 'concrete' },
    { id: 'pp_s3_top', pos: [0, 1.25, -78.5], size: [12, 1, 11], color: 0x57534e, theme: 'concrete' },
    { id: 'pp_s3_rampDown', pos: [0, 0.38, -91.5], size: [11.5, 1, 17], rot: [-0.102, 0, 0], color: 0x78716c, theme: 'concrete' },
    // Section 4: Skybridge & Moving Platform landings
    { id: 'pp_s4_entry', pos: [0, -0.5, -103], size: [12, 1, 8], color: 0x475569, theme: 'steel' },
    { id: 'pp_s4_exit', pos: [0, -0.5, -123], size: [13, 1, 10], color: 0x475569, theme: 'steel' },
    // Section 5: Upper Penthouse & Sharp Turns
    { id: 'pp_s5_upper', pos: [0, 3.5, -149], size: [16, 1, 22], color: 0x991b1b, theme: 'rooftop' },
    { id: 'pp_s5_finish', pos: [0, 3.5, -169], size: [16, 1, 20], color: 0x1e293b, theme: 'helipad' }
  ];

  const walls = [
    // Narrow Door 1 (5.8m clear gap — tight & tense for 2 players side-by-side, fully passable!)
    { id: 'pp_d1_l', pos: [-5.2, 2.0, -34], size: [4.6, 4.0, 1.0], color: 0xef4444, kind: 'wall' },
    { id: 'pp_d1_r', pos: [5.2, 2.0, -34], size: [4.6, 4.0, 1.0], color: 0xef4444, kind: 'wall' },
    // Narrow Door 2 (5.8m clear gap, offset to the right)
    { id: 'pp_d2_l', pos: [-4.2, 2.0, -47], size: [6.4, 4.0, 1.0], color: 0xf97316, kind: 'wall' },
    { id: 'pp_d2_r', pos: [6.2, 2.0, -47], size: [2.6, 4.0, 1.0], color: 0xf97316, kind: 'wall' },
    // Sharp turns on Section 5 (6.5m clear lane around each barrier)
    { id: 'pp_t1', pos: [-3.8, 5.0, -145], size: [6.6, 2.8, 1.2], color: 0xf59e0b, kind: 'wall' },
    { id: 'pp_t2', pos: [3.8, 5.0, -155], size: [6.6, 2.8, 1.2], color: 0xf59e0b, kind: 'wall' }
  ];

  const movingPlatforms = [
    {
      id: 'pp_mp_1',
      basePos: [0, -0.5, -112.5],
      size: [8.8, 1.0, 12.2],
      axis: 'x',
      amplitude: 2.4,
      speed: 0.85 * diffMult,
      phase: 0,
      color: 0xea580c
    },
    {
      id: 'pp_elev_1',
      basePos: [0, 1.5, -133],
      size: [9.0, 1.0, 10.5],
      axis: 'y',
      amplitude: 2.0,
      speed: 0.68 * diffMult,
      phase: -Math.PI / 2,
      color: 0xf59e0b,
      isElevator: true
    }
  ];

  const windZones = [
    {
      id: 'pp_wind_1',
      bounds: { minX: -9, maxX: 9, minY: -2, maxY: 12, minZ: -125, maxZ: -99 },
      direction: [1, 0, 0],
      baseForce: 6.0 * diffMult,
      gustForce: 7.5 * diffMult,
      gustSpeed: 1.15
    }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Loading Dock' },
    { id: 1, pos: [0, 0.05, -27], section: 2, name: 'Narrow Doors' },
    { id: 2, pos: [0, 1.8, -78.5], section: 3, name: 'Slope Summit' },
    { id: 3, pos: [0, 0.05, -123], section: 4, name: 'Service Elevator' },
    { id: 4, pos: [0, 4.05, -140], section: 5, name: 'Penthouse Turns' }
  ];

  return {
    mode: 'pizza_panic',
    title: 'Pizza Panic',
    objectType: 'pizza_tower',
    spawnPos: [0, 0.8, -2],
    objectSpawnPos: [0, 0.16, -4.6], // Rests cleanly on floor without drop-slamming!
    finishPos: [0, 4.05, -170],
    finishRadius: 5.5,
    fallLimitY: -12,
    totalLength: 170,
    skyTheme: 'sunset',
    sections: PIZZA_PANIC_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles: [],
    windZones,
    slipperyZones: [],
    checkpoints
  };
}
