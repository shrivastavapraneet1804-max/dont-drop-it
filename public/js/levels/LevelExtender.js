/**
 * Extends existing campaign levels (Glass Run, Pizza Panic, Grandpa Express,
 * Random Chaos, Giant Noodles) to 1.5x-2x meaningful length (11-15 sections)
 * with varied obstacles, turns, checkpoints, moving bridges, pendulums,
 * crumbling tiles, wind alleys, and slippery decks — ZERO empty corridors!
 */
export function extendLevelCourse(levelData, extraSections = 5, difficulty = 'normal') {
  if (!levelData || !levelData.finishPos || extraSections <= 0) return levelData;
  const diffMult = difficulty === 'hard' ? 1.2 : difficulty === 'easy' ? 0.85 : 1.0;

  const baseY = levelData.finishPos[1] - 0.55;
  let curZ = levelData.finishPos[2] - 10;
  let secNum = (levelData.sections?.length || 1) + 1;
  let cpId = levelData.checkpoints?.length || 1;

  levelData.platforms = levelData.platforms || [];
  levelData.walls = levelData.walls || [];
  levelData.movingPlatforms = levelData.movingPlatforms || [];
  levelData.swingingObstacles = levelData.swingingObstacles || [];
  levelData.windZones = levelData.windZones || [];
  levelData.slipperyZones = levelData.slipperyZones || [];
  levelData.crumblingTiles = levelData.crumblingTiles || [];
  levelData.powerUpPads = levelData.powerUpPads || [];
  levelData.checkpoints = levelData.checkpoints || [];
  levelData.sections = levelData.sections || [];

  // Convert the previous finish area into a mid-course checkpoint hub
  levelData.checkpoints.push({
    id: cpId++,
    pos: [0, baseY + 0.6, levelData.finishPos[2]],
    section: secNum,
    name: `Extended Deck Hub ${cpId}`
  });

  const palette = [0x0ea5e9, 0x8b5cf6, 0x10b981, 0xf59e0b, 0xec4899, 0x06b6d4, 0xf43f5e, 0x14b8a6];

  for (let i = 0; i < extraSections; i++) {
    const segLen = 24;
    const centerZ = curZ - segLen / 2;
    const color = palette[i % palette.length];
    const kind = i % 5;
    const uid = `ext_${levelData.mode || 'lvl'}_${i}`;

    if (kind === 0) {
      // Zig-Zag Barrier Alley + Swinging Pendulum
      levelData.platforms.push({ id: `${uid}_p`, pos: [0, baseY, centerZ], size: [15, 1, segLen], color, theme: 'concrete' });
      levelData.walls.push(
        { id: `${uid}_w1`, pos: [-3.5, baseY + 1.5, centerZ + 5], size: [7.5, 2.2, 1.2], color: 0xf43f5e, kind: 'wall' },
        { id: `${uid}_w2`, pos: [3.5, baseY + 1.5, centerZ - 5], size: [7.5, 2.2, 1.2], color: 0xfacc15, kind: 'wall' }
      );
      levelData.swingingObstacles.push({
        id: `${uid}_sw`,
        pivot: [0, baseY + 8.5, centerZ],
        armLength: 6.2,
        size: [2.8, 1.4, 1.4],
        maxAngle: 0.85,
        speed: 1.7 * diffMult,
        phase: i,
        color: 0xf97316
      });
      levelData.sections.push({
        id: secNum++,
        name: `Sky Zig-Zag Alley ${i + 1}`,
        startZ: curZ,
        endZ: curZ - segLen,
        hint: 'Weave past the staggered barriers and swinging wrecking beam!'
      });
    } else if (kind === 1) {
      // Moving Twin Bridges over the void
      levelData.platforms.push(
        { id: `${uid}_p_in`, pos: [0, baseY, curZ - 3], size: [14, 1, 6], color, theme: 'steel' },
        { id: `${uid}_p_out`, pos: [0, baseY, curZ - segLen + 3], size: [14, 1, 6], color, theme: 'steel' }
      );
      levelData.movingPlatforms.push(
        { id: `${uid}_mp1`, basePos: [0, baseY, centerZ + 4], size: [8.5, 0.9, 6.5], axis: 'x', amplitude: 4.2, speed: 1.2 * diffMult, phase: 0, color: 0x38bdf8, isObstacle: false },
        { id: `${uid}_mp2`, basePos: [0, baseY, centerZ - 4], size: [8.5, 0.9, 6.5], axis: 'x', amplitude: 4.2, speed: 1.3 * diffMult, phase: Math.PI, color: 0xa78bfa, isObstacle: false }
      );
      levelData.sections.push({
        id: secNum++,
        name: `Sliding Sky Bridges ${i + 1}`,
        startZ: curZ,
        endZ: curZ - segLen,
        hint: 'Step together onto the sliding twin bridges!'
      });
    } else if (kind === 2) {
      // Wind-Swept Ice Deck
      levelData.platforms.push({ id: `${uid}_p`, pos: [0, baseY, centerZ], size: [16, 1, segLen], color: 0x67e8f9, theme: 'ice', materialName: 'ice' });
      levelData.slipperyZones.push({
        id: `${uid}_slip`,
        bounds: { minX: -8, maxX: 8, minY: baseY - 1, maxY: baseY + 4, minZ: curZ - segLen, maxZ: curZ }
      });
      levelData.windZones.push({
        id: `${uid}_wind`,
        bounds: { minX: -8, maxX: 8, minY: baseY - 1, maxY: baseY + 5, minZ: curZ - segLen, maxZ: curZ },
        direction: [i % 2 === 0 ? 1 : -1, 0, 0],
        baseForce: 8.5 * diffMult,
        gustForce: 6.5 * diffMult,
        gustSpeed: 1.5
      });
      levelData.powerUpPads.push({ id: `${uid}_pu`, type: 'shield', pos: [0, baseY + 1.05, centerZ] });
      levelData.sections.push({
        id: secNum++,
        name: `Gale-Force Ice Deck ${i + 1}`,
        startZ: curZ,
        endZ: curZ - segLen,
        hint: 'Slippery ice + crosswind! Lean into the gusts!'
      });
    } else if (kind === 3) {
      // Crumbling Tile Gauntlet + Moving Sweeper
      levelData.platforms.push(
        { id: `${uid}_p_in`, pos: [0, baseY, curZ - 3], size: [14, 1, 6], color, theme: 'concrete' },
        { id: `${uid}_p_out`, pos: [0, baseY, curZ - segLen + 3], size: [14, 1, 6], color, theme: 'concrete' }
      );
      for (let r = 0; r < 2; r++) {
        const tz = centerZ + (r === 0 ? 3.2 : -3.2);
        levelData.crumblingTiles.push(
          { id: `${uid}_cr_${r}_l`, pos: [-4.2, baseY, tz], size: [4.6, 0.9, 5.4], color: 0xfb7185 },
          { id: `${uid}_cr_${r}_m`, pos: [0, baseY, tz], size: [4.6, 0.9, 5.4], color: 0xfbbf24 },
          { id: `${uid}_cr_${r}_r`, pos: [4.2, baseY, tz], size: [4.6, 0.9, 5.4], color: 0x34d399 }
        );
      }
      levelData.sections.push({
        id: secNum++,
        name: `Crumbling Tile Sprint ${i + 1}`,
        startZ: curZ,
        endZ: curZ - segLen,
        hint: 'Keep moving — the tiles drop out right behind you!'
      });
    } else {
      // Moving Sweeper Corridor + Speed Pad
      levelData.platforms.push({ id: `${uid}_p`, pos: [0, baseY, centerZ], size: [16, 1, segLen], color, theme: 'steel' });
      levelData.movingPlatforms.push(
        { id: `${uid}_swp1`, basePos: [0, baseY + 1.35, centerZ + 4.5], size: [4.2, 1.5, 1.8], axis: 'x', amplitude: 5.5, speed: 1.9 * diffMult, phase: 0, color: 0xef4444, isObstacle: true },
        { id: `${uid}_swp2`, basePos: [0, baseY + 1.35, centerZ - 4.5], size: [4.2, 1.5, 1.8], axis: 'x', amplitude: 5.5, speed: 2.1 * diffMult, phase: Math.PI, color: 0xf59e0b, isObstacle: true }
      );
      levelData.powerUpPads.push({ id: `${uid}_pu`, type: 'speed', pos: [0, baseY + 1.05, centerZ] });
      levelData.sections.push({
        id: secNum++,
        name: `Sweeper Gauntlet ${i + 1}`,
        startZ: curZ,
        endZ: curZ - segLen,
        hint: 'Time your run past the dual high-speed sweepers!'
      });
    }

    // Add a checkpoint every 2 extended sections
    if (i % 2 === 1 && i < extraSections - 1) {
      levelData.checkpoints.push({
        id: cpId++,
        pos: [0, baseY + 0.6, curZ - segLen + 2],
        section: secNum,
        name: `Skyline Checkpoint ${cpId}`
      });
    }

    curZ -= segLen;
  }

  // Final Grand Golden Helipad Finish Platform
  const finalZ = curZ - 12;
  levelData.platforms.push({
    id: `ext_${levelData.mode || 'lvl'}_finish`,
    pos: [0, baseY, finalZ],
    size: [22, 1, 24],
    color: 0xfacc15,
    theme: 'helipad'
  });
  levelData.finishPos = [0, baseY + 0.55, finalZ - 2];
  levelData.totalLength = Math.round(Math.abs(levelData.finishPos[2]));
  levelData.sections.push({
    id: secNum,
    name: 'Grand Summit Helipad',
    startZ: curZ,
    endZ: finalZ - 14,
    hint: 'Final stretch — deliver safely onto the Golden Helipad!'
  });

  return levelData;
}
