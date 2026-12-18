/**
 * NEW MODE: 🔫 MINI MILITIA ARENA — MEGA COMPOUND (v8)!
 * Huge 124m x 124m 3D tactical firefight battleground (Solo with AI Squad + 2-4P Red vs Blue Multiplayer)!
 * Features:
 *  - Massive Red Fortress Base (North) & Blue Fortress Base (South) with elevated guard towers & bunkers
 *  - Central 2-Tier Command Citadel + 4 Corner Sniper Towers + Skybridges + 4 Elevators + Cover Crates
 *  - Full Military Arsenal: [1] AK-47, [2] Sniper Rifle, [3] Bazooka (Explosive Splash!), [4] Shotgun, [5] Frying Pan
 *  - Jetpack Double-Jump [SPACE x2] for vertical Mini Militia combat
 *  - First team to target kills (12 Solo / 15 Multiplayer) or highest kills at timer end wins!
 */
export const MINI_MILITIA_SECTIONS = [
  {
    id: 1,
    name: 'Mini Militia Mega Compound',
    startZ: 64,
    endZ: -64,
    hint: '[1] AK-47 • [2] Sniper • [3] Bazooka • [4] Shotgun • [V] Fire • [SPACE x2] Jetpack Jump!'
  }
];

export function buildMiniMilitiaLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.85 : 1.0;

  const platforms = [
    // Massive 124m x 124m tactical courtyard floor
    { id: 'mm_floor', pos: [0, -0.5, 0], size: [124, 1, 124], color: 0x334155, theme: 'concrete' },

    // RED FORTRESS BASE (North, z = -48) — large elevated base deck + flank towers
    { id: 'mm_red_base', pos: [0, 0.05, -48], size: [42, 0.3, 22], color: 0x991b1b, theme: 'steel' },
    { id: 'mm_red_tower_w', pos: [-26, 3.6, -46], size: [14, 0.9, 14], color: 0xef4444, theme: 'steel' },
    { id: 'mm_red_tower_e', pos: [26, 3.6, -46], size: [14, 0.9, 14], color: 0xef4444, theme: 'steel' },
    { id: 'mm_red_bridge', pos: [0, 3.6, -54], size: [38, 0.8, 6], color: 0xdc2626, theme: 'steel' },

    // BLUE FORTRESS BASE (South, z = +48) — large elevated base deck + flank towers
    { id: 'mm_blue_base', pos: [0, 0.05, 48], size: [42, 0.3, 22], color: 0x1e3a8a, theme: 'steel' },
    { id: 'mm_blue_tower_w', pos: [-26, 3.6, 46], size: [14, 0.9, 14], color: 0x3b82f6, theme: 'steel' },
    { id: 'mm_blue_tower_e', pos: [26, 3.6, 46], size: [14, 0.9, 14], color: 0x3b82f6, theme: 'steel' },
    { id: 'mm_blue_bridge', pos: [0, 3.6, 54], size: [38, 0.8, 6], color: 0x2563eb, theme: 'steel' },

    // CENTRAL 2-TIER COMMAND CITADEL
    { id: 'mm_center_mid', pos: [0, 3.2, 0], size: [20, 0.9, 20], color: 0xf59e0b, theme: 'steel' },
    { id: 'mm_center_top', pos: [0, 6.4, 0], size: [10, 0.9, 10], color: 0xfacc15, theme: 'helipad' },

    // 4 OUTER CORNER SNIPER BALCONIES
    { id: 'mm_bal_nw', pos: [-46, 4.2, -32], size: [14, 0.9, 14], color: 0xf97316, theme: 'steel' },
    { id: 'mm_bal_ne', pos: [46, 4.2, -32], size: [14, 0.9, 14], color: 0xf97316, theme: 'steel' },
    { id: 'mm_bal_sw', pos: [-46, 4.2, 32], size: [14, 0.9, 14], color: 0x06b6d4, theme: 'steel' },
    { id: 'mm_bal_se', pos: [46, 4.2, 32], size: [14, 0.9, 14], color: 0x06b6d4, theme: 'steel' },

    // MID-HEIGHT TACTICAL CATWALKS & STEPPING BRIDGES
    { id: 'mm_step_w', pos: [-30, 2.0, 0], size: [10, 0.8, 28], color: 0x10b981, theme: 'steel' },
    { id: 'mm_step_e', pos: [30, 2.0, 0], size: [10, 0.8, 28], color: 0x10b981, theme: 'steel' },
    { id: 'mm_step_n', pos: [0, 2.0, -24], size: [18, 0.8, 8], color: 0x8b5cf6, theme: 'steel' },
    { id: 'mm_step_s', pos: [0, 2.0, 24], size: [18, 0.8, 8], color: 0x8b5cf6, theme: 'steel' }
  ];

  // Outer perimeter fortress walls (124m x 124m) + tactical cover bunkers & crates
  const walls = [
    { id: 'mm_wall_n', pos: [0, 4.5, -62.5], size: [126, 10, 1.4], color: 0x1e293b, kind: 'wall' },
    { id: 'mm_wall_s', pos: [0, 4.5, 62.5], size: [126, 10, 1.4], color: 0x1e293b, kind: 'wall' },
    { id: 'mm_wall_w', pos: [-62.5, 4.5, 0], size: [1.4, 10, 126], color: 0x1e293b, kind: 'wall' },
    { id: 'mm_wall_e', pos: [62.5, 4.5, 0], size: [1.4, 10, 126], color: 0x1e293b, kind: 'wall' },

    // Red Base Front Bunkers (protective cover with firing lanes)
    { id: 'mm_red_bunk_l', pos: [-12, 1.5, -36], size: [9.0, 3.0, 1.6], color: 0xef4444, kind: 'barrier' },
    { id: 'mm_red_bunk_r', pos: [12, 1.5, -36], size: [9.0, 3.0, 1.6], color: 0xef4444, kind: 'barrier' },

    // Blue Base Front Bunkers
    { id: 'mm_blue_bunk_l', pos: [-12, 1.5, 36], size: [9.0, 3.0, 1.6], color: 0x3b82f6, kind: 'barrier' },
    { id: 'mm_blue_bunk_r', pos: [12, 1.5, 36], size: [9.0, 3.0, 1.6], color: 0x3b82f6, kind: 'barrier' },

    // Courtyard Tactical Cover Crates
    { id: 'mm_cov_1', pos: [-16, 1.4, -16], size: [5.5, 2.8, 1.6], color: 0xf97316, kind: 'crate' },
    { id: 'mm_cov_2', pos: [16, 1.4, -16], size: [5.5, 2.8, 1.6], color: 0xf97316, kind: 'crate' },
    { id: 'mm_cov_3', pos: [-16, 1.4, 16], size: [5.5, 2.8, 1.6], color: 0x06b6d4, kind: 'crate' },
    { id: 'mm_cov_4', pos: [16, 1.4, 16], size: [5.5, 2.8, 1.6], color: 0x06b6d4, kind: 'crate' },
    { id: 'mm_cov_5', pos: [-44, 1.4, 0], size: [1.6, 2.8, 7.0], color: 0xec4899, kind: 'crate' },
    { id: 'mm_cov_6', pos: [44, 1.4, 0], size: [1.6, 2.8, 7.0], color: 0xec4899, kind: 'crate' },
    { id: 'mm_cov_7', pos: [-34, 1.4, -22], size: [5.0, 2.8, 1.6], color: 0xeab308, kind: 'crate' },
    { id: 'mm_cov_8', pos: [34, 1.4, -22], size: [5.0, 2.8, 1.6], color: 0xeab308, kind: 'crate' },
    { id: 'mm_cov_9', pos: [-34, 1.4, 22], size: [5.0, 2.8, 1.6], color: 0x22c55e, kind: 'crate' },
    { id: 'mm_cov_10', pos: [34, 1.4, 22], size: [5.0, 2.8, 1.6], color: 0x22c55e, kind: 'crate' },

    // Central Citadel low sandbag cover
    { id: 'mm_top_c1', pos: [-8.5, 4.4, 0], size: [1.2, 1.5, 7.0], color: 0xfacc15, kind: 'crate' },
    { id: 'mm_top_c2', pos: [8.5, 4.4, 0], size: [1.2, 1.5, 7.0], color: 0xfacc15, kind: 'crate' }
  ];

  // 4 Moving Tactical Elevators
  const movingPlatforms = [
    {
      id: 'mm_elev_w',
      basePos: [-17, 3.0, 0],
      size: [5.5, 0.7, 5.5],
      axis: 'y',
      amplitude: 2.2,
      speed: 1.1 * diffMult,
      phase: 0,
      color: 0x38bdf8,
      isObstacle: false
    },
    {
      id: 'mm_elev_e',
      basePos: [17, 3.0, 0],
      size: [5.5, 0.7, 5.5],
      axis: 'y',
      amplitude: 2.2,
      speed: 1.1 * diffMult,
      phase: Math.PI,
      color: 0xa855f7,
      isObstacle: false
    },
    {
      id: 'mm_elev_n',
      basePos: [0, 3.0, -35],
      size: [5.5, 0.7, 5.5],
      axis: 'y',
      amplitude: 1.8,
      speed: 1.0 * diffMult,
      phase: 0.7,
      color: 0xf43f5e,
      isObstacle: false
    },
    {
      id: 'mm_elev_s',
      basePos: [0, 3.0, 35],
      size: [5.5, 0.7, 5.5],
      axis: 'y',
      amplitude: 1.8,
      speed: 1.0 * diffMult,
      phase: 2.3,
      color: 0x3b82f6,
      isObstacle: false
    }
  ];

  const powerUpPads = [
    { id: 'mm_pu_top', type: 'shield', pos: [0, 7.4, 0] },
    { id: 'mm_pu_mid', type: 'speed', pos: [0, 4.2, 0] },
    { id: 'mm_pu_nw', type: 'speed', pos: [-46, 5.2, -32] },
    { id: 'mm_pu_ne', type: 'shield', pos: [46, 5.2, -32] },
    { id: 'mm_pu_sw', type: 'shield', pos: [-46, 5.2, 32] },
    { id: 'mm_pu_se', type: 'speed', pos: [46, 5.2, 32] },
    { id: 'mm_pu_w', type: 'shove', pos: [-30, 2.9, 0] },
    { id: 'mm_pu_e', type: 'shove', pos: [30, 2.9, 0] }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.3, -48], section: 1, name: 'Red Fortress Base' },
    { id: 1, pos: [0, 0.3, 48], section: 1, name: 'Blue Fortress Base' }
  ];

  return {
    mode: 'mini_militia',
    title: 'Mini Militia — Mega Compound!',
    objectType: 'donut',
    isMiniMilitia: true,
    targetKillsSolo: 12,
    targetKillsMp: 15,
    redSpawnPoints: [
      [-10, 1.0, -48],
      [10, 1.0, -48],
      [-26, 4.8, -46],
      [26, 4.8, -46]
    ],
    blueSpawnPoints: [
      [-10, 1.0, 48],
      [10, 1.0, 48],
      [-26, 4.8, 46],
      [26, 4.8, 46]
    ],
    spawnPos: [0, 1.0, -48],
    objectSpawnPos: [0, -50, 0],
    finishPos: null,
    finishRadius: 0,
    totalLength: 124,
    fallLimitY: -12,
    skyTheme: 'sunset',
    sections: MINI_MILITIA_SECTIONS,
    platforms,
    walls,
    movingPlatforms,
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
    subwayTrains: [],
    overheadSigns: [],
    coins: [],
    vehicles: [],
    powerUpPads,
    checkpoints
  };
}
