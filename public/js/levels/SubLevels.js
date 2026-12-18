/**
 * Sub-Level & Extended Campaign Enhancer for ALL Main Progression Modes:
 *   1. Glass Run  |  2. Pizza Panic  |  3. Grandpa Express  |  4. Random Chaos  |  5. Giant Bowl of Noodles
 *
 * 5 Playable Sub-Levels (auto-advancing 1 -> 2 -> 3 -> 4 -> 5 after 3s countdown!):
 *   - Sub-Level 1: 🐂 Bull Run, Crumbling Base, Laser Capybara & Momo Panda
 *   - Sub-Level 2: 🐱 Slippery Ice & Farting Cat Blur Gauntlet
 *   - Sub-Level 3: 🚗 Delivery Highway (Pickup Truck spawns ONLY in Pizza Panic Sub-Level 3+!)
 *   - Sub-Level 4: 🌊 Water Rapids — Swim or Drive the Motor Boat!
 *   - Sub-Level 5: 🚇 Subway Surfer Express — 3-Lane Rushing Metro Trains!
 */

export const SUB_LEVELS_CATALOG = [
  {
    id: 1,
    name: 'Sub-Level 1: Bull Run & Crumbling Base',
    shortName: '1: 🐂 Bull & Crumble',
    icon: '🐂',
    desc: 'Vibrant course with Fall Guys crumbling tiles, aggressive Raging Bulls (5 hits = glass shatter!), Laser Capybara & Momo Panda.'
  },
  {
    id: 2,
    name: 'Sub-Level 2: Slippery Ice & Farting Cat',
    shortName: '2: 🐱 Slippery & Farting Cat',
    icon: '🐱',
    desc: 'Ultra-slippery soap/ice base, sliding sweepers, and Farting Cats that blur your vision with toxic green clouds!'
  },
  {
    id: 3,
    name: 'Sub-Level 3: Bull Stampede Highway',
    shortName: '3: 🛣️ Stampede Highway',
    icon: '🛣️',
    desc: 'High-speed skyline highway with barriers, crumbling roads, bulls & momo pandas — plus a Pickup Truck in Pizza Panic!'
  },
  {
    id: 4,
    name: 'Sub-Level 4: Water Rapids & Boat Crossing',
    shortName: '4: 🌊 Water & Boat',
    icon: '🌊',
    desc: 'Cross roaring skyscraper water rapids — SWIM through currents or load cargo onto the Motor Boat (F to drive)!'
  },
  {
    id: 5,
    name: 'Sub-Level 5: Subway Surfer Express',
    shortName: '5: 🚇 Subway Surfer',
    icon: '🚇',
    desc: '3-lane metro tracks with rushing high-speed Subway Trains, overhead barriers, and narrow island stations!'
  }
];

function makeCrumblingGrid(prefix, startZ, rows, cols, y, tileW = 2.6, tileD = 2.6, gap = 0.25) {
  const tiles = [];
  const totalW = cols * (tileW + gap) - gap;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -totalW / 2 + tileW / 2 + c * (tileW + gap);
      const z = startZ - r * (tileD + gap);
      tiles.push({
        id: `${prefix}_cr_${r}_${c}`,
        pos: [Math.round(x * 100) / 100, y, Math.round(z * 100) / 100],
        size: [tileW, 0.55, tileD],
        breakDelay: 1.0,
        respawnDelay: 4.5
      });
    }
  }
  return tiles;
}

export function applySubLevelToBase(baseLevel, subLevel = 1, difficulty = 'normal', hazardOptions = {}) {
  const sub = [1, 2, 3, 4, 5].includes(Number(subLevel)) ? Number(subLevel) : 1;
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.82 : 1.0;

  const ho = hazardOptions || {};
  const opts = {
    bull: ho.bull !== false,
    cat: ho.cat !== false,
    capybara: ho.capybara !== false,
    panda: ho.panda !== false
  };

  baseLevel.subLevel = sub;
  baseLevel.subLevelName = SUB_LEVELS_CATALOG[sub - 1].name;
  baseLevel.crumblingTiles = baseLevel.crumblingTiles || [];
  baseLevel.bulls = baseLevel.bulls || [];
  baseLevel.fartingCats = baseLevel.fartingCats || [];
  baseLevel.capybaras = baseLevel.capybaras || [];
  baseLevel.pandas = baseLevel.pandas || [];
  baseLevel.grannies = baseLevel.grannies || [];
  baseLevel.vehicles = baseLevel.vehicles || [];
  baseLevel.waterZones = baseLevel.waterZones || [];
  baseLevel.subwayTrains = baseLevel.subwayTrains || [];
  baseLevel.powerUpPads = baseLevel.powerUpPads || [];

  // Brighten base platform palette for vibrant colorful look
  const vibrantPalette = [0x0ea5e9, 0x6366f1, 0x10b981, 0x8b5cf6, 0x14b8a6, 0xf59e0b, 0xec4899];
  (baseLevel.platforms || []).forEach((p, idx) => {
    if (p.theme !== 'slippery' && p.theme !== 'helipad') {
      p.color = vibrantPalette[idx % vibrantPalette.length];
    }
  });
  if (baseLevel.skyTheme === 'daylight' || !baseLevel.skyTheme) {
    baseLevel.skyTheme = 'vibrant';
  }

  const endY = (baseLevel.finishPos?.[1] ?? 4.05) - 0.55;
  const deckTopY = endY + 0.5;
  const joinZ = Math.round(baseLevel.finishPos?.[2] ?? -170);

  // Early-course Power-Ups & signature animal hazards
  baseLevel.powerUpPads.push(
    { id: 'pu_start_speed', type: 'speed', pos: [-3.2, 0.55, -10] },
    { id: 'pu_start_shield', type: 'shield', pos: [3.2, 0.55, -18] },
    { id: 'pu_mid_shove', type: 'shove', pos: [0, 0.55, -38] },
    { id: 'pu_mid_magnet', type: 'magnet', pos: [-3.0, 0.55, -72] },
    { id: 'pu_mid_banana', type: 'banana', pos: [3.0, 0.55, -105] }
  );

  if (opts.bull) {
    baseLevel.bulls.push({
      id: 'bull_early_1',
      homePos: [5.4, 0.65, -24],
      patrolBounds: { minX: -6.5, maxX: 6.5, minZ: -36, maxZ: -10 },
      triggerRadius: 15.5,
      chargeSpeed: 18.5 * diffMult,
      chargeOnlyWhenCarrying: baseLevel.mode !== 'glass_run',
      maxHp: 120
    });
  }

  if (opts.cat) {
    baseLevel.fartingCats.push({
      id: 'cat_early_1',
      pos: [-4.6, 0.55, -52],
      facing: [1, 0, 0],
      interval: 3.8 / diffMult,
      puffDuration: 1.5,
      radius: 4.8,
      force: 19 * diffMult,
      maxHp: 80
    });
  }

  if (opts.capybara) {
    baseLevel.capybaras.push({
      id: 'capy_early_1',
      pos: [5.2, 0.55, -86],
      facing: [-1, 0, 0],
      interval: 4.2 / diffMult,
      beamDuration: 1.5,
      range: 11.5,
      maxHp: 100
    });
  }

  if (opts.panda) {
    baseLevel.pandas.push({
      id: 'panda_early_1',
      pos: [-5.5, 1.4, -118],
      interval: 2.8 / diffMult,
      range: 18,
      momoSpeed: 14.5 * diffMult,
      maxHp: 110
    });
  }

  // ===================== SUB-LEVEL 1: BULL RUN & CRUMBLING BASE =====================
  if (sub === 1) {
    baseLevel.skyTheme = 'vibrant';
    const extStart = joinZ - 14;
    baseLevel.platforms.push(
      { id: 'sub1_conn', pos: [0, endY, extStart + 4], size: [14, 1, 12], color: 0x0ea5e9, theme: 'steel' },
      { id: 'sub1_bull_arena', pos: [0, endY, extStart - 38], size: [16, 1, 40], color: 0xf43f5e, theme: 'construction' },
      { id: 'sub1_cat_walk', pos: [0, endY, extStart - 76], size: [9.0, 1, 36], color: 0x8b5cf6, theme: 'catwalk' },
      { id: 'sub1_final', pos: [0, endY, extStart - 110], size: [18, 1, 28], color: 0x10b981, theme: 'helipad' }
    );

    baseLevel.crumblingTiles.push(
      ...makeCrumblingGrid('sub1', extStart - 4, 6, 4, endY + 0.22, 2.7, 2.6, 0.22)
    );

    baseLevel.walls.push(
      { id: 'sub1_pillar1', pos: [-3.8, deckTopY + 1.1, extStart - 30], size: [2.2, 2.2, 2.2], color: 0xfacc15, kind: 'crate' },
      { id: 'sub1_pillar2', pos: [3.8, deckTopY + 1.1, extStart - 44], size: [2.2, 2.2, 2.2], color: 0x14b8a6, kind: 'crate' }
    );

    baseLevel.swingingObstacles.push({
      id: 'sub1_swing_1',
      pivot: [0, deckTopY + 6.5, extStart - 72],
      armLength: 4.8,
      size: [5.2, 1.2, 1.2],
      maxAngle: 0.92,
      speed: 1.55 * diffMult,
      phase: 0.3,
      color: 0xf43f5e
    });

    if (opts.bull) {
      baseLevel.bulls.push({
        id: 'bull_sub1_boss',
        homePos: [0, deckTopY + 0.65, extStart - 48],
        patrolBounds: { minX: -7.0, maxX: 7.0, minZ: extStart - 56, maxZ: extStart - 20 },
        triggerRadius: 18,
        chargeSpeed: 20.0 * diffMult,
        chargeOnlyWhenCarrying: false,
        maxHp: 120
      });
    }
    if (opts.cat) {
      baseLevel.fartingCats.push({
        id: 'cat_sub1_walk',
        pos: [3.8, deckTopY + 0.45, extStart - 78],
        facing: [-1, 0, 0],
        interval: 3.5 / diffMult,
        puffDuration: 1.5,
        radius: 4.8,
        force: 20 * diffMult,
        maxHp: 80
      });
    }
    if (opts.capybara) {
      baseLevel.capybaras.push({
        id: 'capy_sub1_1',
        pos: [-4.2, deckTopY + 0.5, extStart - 66],
        facing: [1, 0, 0],
        interval: 3.9 / diffMult,
        beamDuration: 1.5,
        range: 10,
        maxHp: 100
      });
    }
    if (opts.panda) {
      baseLevel.pandas.push({
        id: 'panda_sub1_1',
        pos: [5.8, deckTopY + 1.4, extStart - 36],
        interval: 2.5 / diffMult,
        range: 18,
        momoSpeed: 15.5 * diffMult,
        maxHp: 110
      });
    }

    baseLevel.powerUpPads.push(
      { id: 'pu_sub1_shield', type: 'shield', pos: [0, deckTopY + 0.55, extStart - 22] },
      { id: 'pu_sub1_speed', type: 'speed', pos: [-4.5, deckTopY + 0.55, extStart - 38] },
      { id: 'pu_sub1_shove', type: 'shove', pos: [0, deckTopY + 0.55, extStart - 64] }
    );

    const newFinishZ = extStart - 112;
    baseLevel.finishPos = [0, deckTopY + 0.05, newFinishZ];
    baseLevel.totalLength = Math.abs(newFinishZ);
    const nextSecId = (baseLevel.sections?.length || 5) + 1;
    baseLevel.sections.push(
      { id: nextSecId, name: 'Crumbling Tile Abyss', startZ: joinZ, endZ: extStart - 20, hint: 'Fall Guys tiles break 1 second after you step on them!' },
      { id: nextSecId + 1, name: 'Raging Bull & Momo Panda Arena', startZ: extStart - 20, endZ: extStart - 58, hint: 'Fight back with weapons [1/2/3] + [V] or dodge the Raging Bull!' },
      { id: nextSecId + 2, name: 'Laser Capybara & Farting Cat Walk', startZ: extStart - 58, endZ: newFinishZ - 10, hint: 'Dodge or eliminate the Capybara & Farting Cat to reach the finish!' }
    );
    baseLevel.checkpoints.push(
      { id: baseLevel.checkpoints.length, pos: [0, deckTopY + 0.05, extStart + 4], section: nextSecId, name: 'Crumbling Tiles' },
      { id: baseLevel.checkpoints.length + 1, pos: [0, deckTopY + 0.05, extStart - 21], section: nextSecId + 1, name: 'Bull & Panda Arena' }
    );
  }

  // ===================== SUB-LEVEL 2: SLIPPERY ICE & FARTING CAT =====================
  if (sub === 2) {
    baseLevel.skyTheme = 'vibrant';
    const extStart = joinZ - 14;

    baseLevel.slipperyZones.push(
      { id: 'sub2_slip_early', bounds: { minX: -9, maxX: 9, minY: -2, maxY: 6, minZ: -95, maxZ: -35 } },
      { id: 'sub2_slip_arena', bounds: { minX: -10, maxX: 10, minY: deckTopY - 2, maxY: deckTopY + 8, minZ: extStart - 125, maxZ: extStart + 10 } }
    );

    baseLevel.platforms.push(
      { id: 'sub2_ice1', pos: [0, endY, extStart - 20], size: [15, 1, 44], color: 0x38bdf8, theme: 'slippery', materialName: 'slippery' },
      { id: 'sub2_ice2', pos: [0, endY, extStart - 74], size: [14, 1, 40], color: 0x06b6d4, theme: 'slippery', materialName: 'slippery' },
      { id: 'sub2_final', pos: [0, endY, extStart - 114], size: [18, 1, 28], color: 0x10b981, theme: 'helipad' }
    );

    baseLevel.crumblingTiles.push(
      ...makeCrumblingGrid('sub2', extStart - 44, 4, 3, endY + 0.22, 2.8, 2.6, 0.25)
    );

    baseLevel.walls.push(
      { id: 'sub2_w1', pos: [-3.2, deckTopY + 1.1, extStart - 10], size: [7.2, 2.2, 1.1], color: 0xec4899, kind: 'wall' },
      { id: 'sub2_w2', pos: [3.2, deckTopY + 1.1, extStart - 24], size: [7.2, 2.2, 1.1], color: 0x8b5cf6, kind: 'wall' },
      { id: 'sub2_w3', pos: [0, deckTopY + 1.1, extStart - 76], size: [5.2, 2.2, 1.4], color: 0xfacc15, kind: 'barrier' }
    );

    baseLevel.movingPlatforms.push(
      { id: 'sub2_sweeper1', basePos: [0, deckTopY + 0.85, extStart - 64], size: [4.2, 1.4, 1.6], axis: 'x', amplitude: 4.5, speed: 1.85 * diffMult, phase: 0, color: 0xf43f5e, isObstacle: true },
      { id: 'sub2_sweeper2', basePos: [0, deckTopY + 0.85, extStart - 84], size: [4.2, 1.4, 1.6], axis: 'x', amplitude: 4.5, speed: 2.05 * diffMult, phase: Math.PI, color: 0xf97316, isObstacle: true }
    );

    if (opts.cat) {
      baseLevel.fartingCats.push(
        { id: 'cat_sub2_left', pos: [-5.6, deckTopY + 0.45, extStart - 16], facing: [1, 0, 0], interval: 3.4 / diffMult, puffDuration: 1.5, radius: 5.2, force: 21 * diffMult, maxHp: 80 },
        { id: 'cat_sub2_right', pos: [5.6, deckTopY + 0.45, extStart - 30], facing: [-1, 0, 0], interval: 3.4 / diffMult, puffDuration: 1.5, radius: 5.2, force: 21 * diffMult, phaseOffset: 1.7, maxHp: 80 },
        { id: 'cat_sub2_guard', pos: [-5.2, deckTopY + 0.45, extStart - 78], facing: [1, 0, 0], interval: 3.2 / diffMult, puffDuration: 1.5, radius: 5.2, force: 22 * diffMult, maxHp: 80 }
      );
    }
    if (opts.bull) {
      baseLevel.bulls.push({
        id: 'bull_sub2_ice',
        homePos: [5.5, deckTopY + 0.65, extStart - 70],
        patrolBounds: { minX: -6.2, maxX: 6.2, minZ: extStart - 90, maxZ: extStart - 56 },
        triggerRadius: 17,
        chargeSpeed: 19.0 * diffMult,
        chargeOnlyWhenCarrying: false,
        maxHp: 120
      });
    }
    if (opts.capybara) {
      baseLevel.capybaras.push({
        id: 'capy_sub2_1',
        pos: [5.8, deckTopY + 0.5, extStart - 82],
        facing: [-1, 0, 0],
        interval: 3.8 / diffMult,
        beamDuration: 1.5,
        range: 12,
        maxHp: 100
      });
    }

    baseLevel.powerUpPads.push(
      { id: 'pu_sub2_mag', type: 'magnet', pos: [0, deckTopY + 0.55, extStart - 2] },
      { id: 'pu_sub2_shield', type: 'shield', pos: [4.2, deckTopY + 0.55, extStart - 18] },
      { id: 'pu_sub2_banana', type: 'banana', pos: [-4.2, deckTopY + 0.55, extStart - 64] }
    );

    const newFinishZ = extStart - 116;
    baseLevel.finishPos = [0, deckTopY + 0.05, newFinishZ];
    baseLevel.totalLength = Math.abs(newFinishZ);
    const nextSecId = (baseLevel.sections?.length || 5) + 1;
    baseLevel.sections.push(
      { id: nextSecId, name: 'Slippery Soap & Farting Cats', startZ: joinZ, endZ: extStart - 42, hint: 'Fart clouds BLUR your vision! Time your slide or knock out the Twin Cats!' },
      { id: nextSecId + 1, name: 'Crumbling Ice, Sweepers & Capybara', startZ: extStart - 42, endZ: extStart - 94, hint: 'Cross crumbling ice tiles while dodging sweepers, bull & laser beams!' },
      { id: nextSecId + 2, name: 'Frosty Rooftop Finish', startZ: extStart - 94, endZ: newFinishZ - 10, hint: 'Brake early on the ice so you do not slide off!' }
    );
    baseLevel.checkpoints.push(
      { id: baseLevel.checkpoints.length, pos: [0, deckTopY + 0.05, extStart], section: nextSecId, name: 'Slippery Cat Gauntlet' },
      { id: baseLevel.checkpoints.length + 1, pos: [0, deckTopY + 0.05, extStart - 56], section: nextSecId + 1, name: 'Ice Sweeper Arena' }
    );
  }

  // ===================== SUB-LEVEL 3: STAMPEDE HIGHWAY (CAR ONLY IN PIZZA PANIC!) =====================
  if (sub === 3) {
    baseLevel.skyTheme = 'vibrant';
    const extStart = joinZ - 14;
    const isPizza = baseLevel.mode === 'pizza_panic';

    baseLevel.platforms.push(
      { id: 'sub3_garage', pos: [0, endY, extStart - 8], size: [18, 1, 24], color: 0x0ea5e9, theme: 'concrete' },
      { id: 'sub3_hwy1', pos: [0, endY, extStart - 50], size: [16, 1, 62], color: 0x6366f1, theme: 'steel' },
      { id: 'sub3_hwy2', pos: [0, endY, extStart - 116], size: [16, 1, 56], color: 0x8b5cf6, theme: 'steel' },
      { id: 'sub3_final', pos: [0, endY, extStart - 156], size: [20, 1, 28], color: 0x10b981, theme: 'helipad' }
    );

    baseLevel.crumblingTiles.push(
      ...makeCrumblingGrid('sub3', extStart - 82, 3, 5, endY + 0.22, 2.8, 2.5, 0.2)
    );

    baseLevel.walls.push(
      { id: 'sub3_bar1', pos: [-4.8, deckTopY + 1.0, extStart - 36], size: [5.4, 2.0, 1.5], color: 0xf97316, kind: 'barrier' },
      { id: 'sub3_bar2', pos: [4.8, deckTopY + 1.0, extStart - 60], size: [5.4, 2.0, 1.5], color: 0xfacc15, kind: 'barrier' },
      { id: 'sub3_bar3', pos: [-4.6, deckTopY + 1.0, extStart - 110], size: [5.6, 2.0, 1.5], color: 0xf43f5e, kind: 'barrier' }
    );

    // STRICT RULE: Delivery Pickup Truck spawns ONLY in Pizza Panic at Sub-Level 3+!
    if (isPizza) {
      baseLevel.vehicles.push({
        id: 'truck_delivery_1',
        kind: 'truck',
        pos: [0, deckTopY + 0.75, extStart - 10],
        size: [3.2, 1.3, 5.4],
        bedOffset: [0, 0.85, 0.9],
        maxSpeed: 19.5,
        turnSpeed: 2.1,
        color: 0xf59e0b
      });
    }

    if (opts.bull) {
      baseLevel.bulls.push(
        { id: 'bull_sub3_1', homePos: [6.0, deckTopY + 0.65, extStart - 46], patrolBounds: { minX: -7.0, maxX: 7.0, minZ: extStart - 70, maxZ: extStart - 28 }, triggerRadius: 19, chargeSpeed: 19.5 * diffMult, chargeOnlyWhenCarrying: false, maxHp: 120 },
        { id: 'bull_sub3_2', homePos: [-6.0, deckTopY + 0.65, extStart - 118], patrolBounds: { minX: -7.0, maxX: 7.0, minZ: extStart - 134, maxZ: extStart - 96 }, triggerRadius: 19, chargeSpeed: 20.5 * diffMult, chargeOnlyWhenCarrying: false, maxHp: 120 }
      );
    }
    if (opts.cat) {
      baseLevel.fartingCats.push({
        id: 'cat_sub3_toll',
        pos: [6.2, deckTopY + 0.45, extStart - 102],
        facing: [-1, 0, 0],
        interval: 3.5 / diffMult,
        puffDuration: 1.5,
        radius: 5.5,
        force: 22 * diffMult,
        maxHp: 80
      });
    }
    if (opts.panda) {
      baseLevel.pandas.push({
        id: 'panda_sub3_1',
        pos: [-6.5, deckTopY + 1.4, extStart - 52],
        interval: 2.6 / diffMult,
        range: 19,
        momoSpeed: 16.0 * diffMult,
        maxHp: 110
      });
    }

    baseLevel.powerUpPads.push(
      { id: 'pu_sub3_speed', type: 'speed', pos: [-5.5, deckTopY + 0.55, extStart - 18] },
      { id: 'pu_sub3_shield', type: 'shield', pos: [0, deckTopY + 0.55, extStart - 52] },
      { id: 'pu_sub3_shove', type: 'shove', pos: [4.5, deckTopY + 0.55, extStart - 98] }
    );

    const newFinishZ = extStart - 158;
    baseLevel.finishPos = [0, deckTopY + 0.05, newFinishZ];
    baseLevel.totalLength = Math.abs(newFinishZ);
    const nextSecId = (baseLevel.sections?.length || 5) + 1;
    baseLevel.sections.push(
      {
        id: nextSecId,
        name: isPizza ? 'Pizza Pickup Truck Loading Bay' : 'Skyline Stampede Highway',
        startZ: joinZ,
        endZ: extStart - 22,
        hint: isPizza
          ? 'Load pizzas onto the yellow Pickup Truck bed, then press F to drive (stay on the road — driving off drops you!)'
          : 'Sprint across the vibrant highway, dodge barriers & crumbling roads, and fight off the Bulls!'
      },
      { id: nextSecId + 1, name: 'Bull Stampede Highway', startZ: extStart - 22, endZ: extStart - 92, hint: 'Weave around barriers, cross crumbling road tiles, and dodge bulls & momos!' },
      { id: nextSecId + 2, name: 'Farting Cat Toll & Delivery Pad', startZ: extStart - 92, endZ: newFinishZ - 10, hint: 'Survive the Farting Cat tollbooth and reach the golden finish zone!' }
    );
    baseLevel.checkpoints.push(
      { id: baseLevel.checkpoints.length, pos: [0, deckTopY + 0.05, extStart - 2], section: nextSecId, name: isPizza ? 'Truck Loading Bay' : 'Highway Entrance' },
      { id: baseLevel.checkpoints.length + 1, pos: [0, deckTopY + 0.05, extStart - 94], section: nextSecId + 2, name: 'Highway Tollbooth' }
    );
  }

  // ===================== SUB-LEVEL 4: WATER RAPIDS & BOAT CROSSING =====================
  if (sub === 4) {
    baseLevel.skyTheme = 'vibrant';
    const extStart = joinZ - 14;
    const waterSurfaceY = deckTopY - 0.15;

    baseLevel.platforms.push(
      { id: 'sub4_dock', pos: [0, endY, extStart - 4], size: [18, 1, 18], color: 0xf59e0b, theme: 'brick' },
      { id: 'sub4_riverbed', pos: [0, endY - 1.6, extStart - 66], size: [22, 1, 108], color: 0x0284c7, theme: 'slippery' },
      { id: 'sub4_isl1', pos: [-4.5, endY + 0.1, extStart - 44], size: [7.5, 1.2, 10], color: 0x22c55e, theme: 'concrete' },
      { id: 'sub4_isl2', pos: [4.5, endY + 0.1, extStart - 76], size: [7.5, 1.2, 10], color: 0x10b981, theme: 'concrete' },
      { id: 'sub4_pier', pos: [0, endY, extStart - 130], size: [20, 1, 26], color: 0x14b8a6, theme: 'helipad' }
    );

    baseLevel.waterZones.push({
      id: 'sub4_water_rapids',
      bounds: { minX: -11, maxX: 11, minY: endY - 2.0, maxY: waterSurfaceY + 0.8, minZ: extStart - 118, maxZ: extStart - 13 },
      surfaceY: waterSurfaceY,
      current: [1.4 * diffMult, 0, 1.8 * diffMult]
    });

    baseLevel.vehicles.push({
      id: 'boat_motor_1',
      kind: 'boat',
      pos: [0, waterSurfaceY + 0.35, extStart - 16],
      size: [3.4, 1.0, 5.6],
      bedOffset: [0, 0.75, 0.8],
      maxSpeed: 18.0,
      turnSpeed: 2.3,
      color: 0x06b6d4
    });

    baseLevel.walls.push(
      { id: 'sub4_rock1', pos: [3.5, waterSurfaceY + 0.9, extStart - 34], size: [3.2, 2.2, 3.2], color: 0xf43f5e, kind: 'crate' },
      { id: 'sub4_rock2', pos: [-3.5, waterSurfaceY + 0.9, extStart - 62], size: [3.2, 2.2, 3.2], color: 0xfacc15, kind: 'crate' },
      { id: 'sub4_rock3', pos: [0, waterSurfaceY + 0.9, extStart - 94], size: [4.2, 2.2, 3.0], color: 0x8b5cf6, kind: 'crate' }
    );

    if (opts.capybara) {
      baseLevel.capybaras.push({
        id: 'capy_sub4_isl',
        pos: [-4.5, deckTopY + 0.65, extStart - 44],
        facing: [1, 0, 0],
        interval: 3.6 / diffMult,
        beamDuration: 1.5,
        range: 13,
        maxHp: 100
      });
    }
    if (opts.panda) {
      baseLevel.pandas.push({
        id: 'panda_sub4_isl',
        pos: [4.5, deckTopY + 1.5, extStart - 76],
        interval: 2.5 / diffMult,
        range: 20,
        momoSpeed: 15.5 * diffMult,
        maxHp: 110
      });
    }
    if (opts.cat) {
      baseLevel.fartingCats.push({
        id: 'cat_sub4_pier',
        pos: [-5.5, deckTopY + 0.45, extStart - 118],
        facing: [1, 0, 0],
        interval: 3.6 / diffMult,
        puffDuration: 1.5,
        radius: 5.0,
        force: 20 * diffMult,
        maxHp: 80
      });
    }

    baseLevel.powerUpPads.push(
      { id: 'pu_sub4_shield', type: 'shield', pos: [-4.0, deckTopY + 0.55, extStart - 6] },
      { id: 'pu_sub4_speed', type: 'speed', pos: [-4.5, deckTopY + 0.7, extStart - 40] },
      { id: 'pu_sub4_shove', type: 'shove', pos: [4.5, deckTopY + 0.7, extStart - 72] }
    );

    const newFinishZ = extStart - 132;
    baseLevel.finishPos = [0, deckTopY + 0.05, newFinishZ];
    baseLevel.totalLength = Math.abs(newFinishZ);
    const nextSecId = (baseLevel.sections?.length || 5) + 1;
    baseLevel.sections.push(
      { id: nextSecId, name: 'Marina Dock & Motor Boat', startZ: joinZ, endZ: extStart - 18, hint: 'Load cargo onto the cyan Motor Boat & press F to drive — or dive in and SWIM!' },
      { id: nextSecId + 1, name: 'Capybara Rapids & Momo Island', startZ: extStart - 18, endZ: extStart - 114, hint: 'Steer around colorful boulders, Capybara lasers, and flying Panda Momos!' },
      { id: nextSecId + 2, name: 'Harbor Pier Finish', startZ: extStart - 114, endZ: newFinishZ - 10, hint: 'Dock at the golden pier and deliver your cargo!' }
    );
    baseLevel.checkpoints.push(
      { id: baseLevel.checkpoints.length, pos: [0, deckTopY + 0.05, extStart - 4], section: nextSecId, name: 'Marina Boat Dock' }
    );
  }

  // ===================== SUB-LEVEL 5: SUBWAY SURFER EXPRESS =====================
  if (sub === 5) {
    baseLevel.skyTheme = 'vibrant';
    const extStart = joinZ - 14;

    baseLevel.platforms.push(
      { id: 'sub5_station_start', pos: [0, endY, extStart - 4], size: [18, 1, 18], color: 0xec4899, theme: 'concrete' },
      { id: 'sub5_tracks_1', pos: [0, endY, extStart - 72], size: [17, 1, 122], color: 0x6366f1, theme: 'steel' },
      { id: 'sub5_station_end', pos: [0, endY, extStart - 146], size: [20, 1, 28], color: 0x10b981, theme: 'helipad' }
    );

    baseLevel.walls.push(
      { id: 'sub5_hurdle1', pos: [0, deckTopY + 0.7, extStart - 34], size: [4.2, 1.4, 0.8], color: 0xfacc15, kind: 'barrier' },
      { id: 'sub5_hurdle2', pos: [-5, deckTopY + 0.7, extStart - 62], size: [4.2, 1.4, 0.8], color: 0xf97316, kind: 'barrier' },
      { id: 'sub5_hurdle3', pos: [5, deckTopY + 0.7, extStart - 90], size: [4.2, 1.4, 0.8], color: 0x14b8a6, kind: 'barrier' }
    );

    baseLevel.subwayTrains.push(
      { id: 'train_lane_L', laneX: -5.0, y: deckTopY + 1.4, startZ: extStart - 135, endZ: extStart - 12, speed: 24 * diffMult, length: 14, color: 0xef4444, phase: 0 },
      { id: 'train_lane_C', laneX: 0.0, y: deckTopY + 1.4, startZ: extStart - 135, endZ: extStart - 12, speed: 27 * diffMult, length: 14, color: 0x3b82f6, phase: 0.35 },
      { id: 'train_lane_R', laneX: 5.0, y: deckTopY + 1.4, startZ: extStart - 135, endZ: extStart - 12, speed: 25 * diffMult, length: 14, color: 0x22c55e, phase: 0.68 }
    );

    if (opts.capybara) {
      baseLevel.capybaras.push({
        id: 'capy_sub5_1',
        pos: [-7.6, deckTopY + 0.5, extStart - 52],
        facing: [1, 0, 0],
        interval: 4.0 / diffMult,
        beamDuration: 1.4,
        range: 14,
        maxHp: 100
      });
    }
    if (opts.panda) {
      baseLevel.pandas.push({
        id: 'panda_sub5_1',
        pos: [7.6, deckTopY + 1.5, extStart - 84],
        interval: 2.5 / diffMult,
        range: 20,
        momoSpeed: 16.0 * diffMult,
        maxHp: 110
      });
    }
    if (opts.bull) {
      baseLevel.bulls.push({
        id: 'bull_sub5_guard',
        homePos: [0, deckTopY + 0.65, extStart - 124],
        patrolBounds: { minX: -7.0, maxX: 7.0, minZ: extStart - 134, maxZ: extStart - 110 },
        triggerRadius: 17,
        chargeSpeed: 20.0 * diffMult,
        chargeOnlyWhenCarrying: false,
        maxHp: 120
      });
    }

    // Pizza Panic Sub-Level 5 also gets a Pizza Delivery Truck on the station!
    if (baseLevel.mode === 'pizza_panic') {
      baseLevel.vehicles.push({
        id: 'truck_delivery_sub5',
        kind: 'truck',
        pos: [4.2, deckTopY + 0.75, extStart - 4],
        size: [3.2, 1.3, 5.4],
        bedOffset: [0, 0.85, 0.9],
        maxSpeed: 20.5,
        turnSpeed: 2.2,
        color: 0xf59e0b
      });
    }

    baseLevel.powerUpPads.push(
      { id: 'pu_sub5_speed', type: 'speed', pos: [-5, deckTopY + 0.55, extStart - 22] },
      { id: 'pu_sub5_shield', type: 'shield', pos: [5, deckTopY + 0.55, extStart - 56] },
      { id: 'pu_sub5_shove', type: 'shove', pos: [0, deckTopY + 0.55, extStart - 96] }
    );

    const newFinishZ = extStart - 148;
    baseLevel.finishPos = [0, deckTopY + 0.05, newFinishZ];
    baseLevel.totalLength = Math.abs(newFinishZ);
    const nextSecId = (baseLevel.sections?.length || 5) + 1;
    baseLevel.sections.push(
      { id: nextSecId, name: 'Subway Surfer 3-Lane Tracks', startZ: joinZ, endZ: extStart - 112, hint: 'Switch lanes to dodge rushing Subway Trains, lasers & flying Momos!' },
      { id: nextSecId + 1, name: 'Grand Central Bull Station', startZ: extStart - 112, endZ: newFinishZ - 10, hint: 'Defeat or slip past the Station Bull onto the golden delivery platform!' }
    );
    baseLevel.checkpoints.push(
      { id: baseLevel.checkpoints.length, pos: [0, deckTopY + 0.05, extStart - 4], section: nextSecId, name: 'Subway Platform' },
      { id: baseLevel.checkpoints.length + 1, pos: [0, deckTopY + 0.05, extStart - 72], section: nextSecId, name: 'Mid-Track Island' }
    );
  }

  return baseLevel;
}
