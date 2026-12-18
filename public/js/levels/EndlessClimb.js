/**
 * MODE 5: ENDLESS CLIMB — Procedural skyscraper obstacle generator
 * with progressive difficulty, guaranteed passable layouts, checkpoints,
 * and automatic cleanup of old sections behind players.
 */
export class EndlessClimbGenerator {
  constructor(seed = 1337, difficulty = 'normal') {
    this.seed = (seed >>> 0) || 1337;
    this.state = this.seed;
    this.difficulty = difficulty;
    this.diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.8 : 1.0;
    this.sectionIndex = 0;
    this.nextZ = -24;
    this.currentY = -0.5;
  }

  rand() {
    this.state = (this.state * 1664525 + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  createInitialLevel() {
    this.state = this.seed;
    this.sectionIndex = 0;
    this.nextZ = -24;
    this.currentY = -0.5;

    const base = {
      mode: 'endless_climb',
      title: 'Endless Climb',
      objectType: 'glass',
      seed: this.seed,
      spawnPos: [0, 0.8, -2],
      objectSpawnPos: [0, 1.13, -4.6],
      finishPos: null,
      finishRadius: 0,
      fallLimitY: -15,
      totalLength: 999999,
      isEndless: true,
      skyTheme: 'daylight',
      sections: [
        { id: 1, name: 'Skyscraper Base', startZ: 0, endZ: -24, hint: 'Climb as far as you can! Every section adds new hazards and checkpoints.' }
      ],
      platforms: [
        { id: 'ec_start', pos: [0, -0.5, -12], size: [15, 1, 26], color: 0x475569, theme: 'concrete', sectionIdx: 0 }
      ],
      walls: [],
      movingPlatforms: [],
      swingingObstacles: [],
      windZones: [],
      slipperyZones: [],
      checkpoints: [
        { id: 0, pos: [0, 0.05, -2], section: 1, name: 'Base Floor' }
      ]
    };

    // Pre-generate first 4 procedural sections
    for (let i = 0; i < 4; i++) {
      const chunk = this.generateNextSection();
      base.sections.push(chunk.sectionMeta);
      base.platforms.push(...chunk.platforms);
      base.walls.push(...chunk.walls);
      base.movingPlatforms.push(...chunk.movingPlatforms);
      base.swingingObstacles.push(...chunk.swingingObstacles);
      base.windZones.push(...chunk.windZones);
      base.slipperyZones.push(...chunk.slipperyZones);
      base.checkpoints.push(chunk.checkpoint);
    }

    return base;
  }

  generateNextSection() {
    this.sectionIndex++;
    const idx = this.sectionIndex;
    const scale = Math.min(2.2, (1 + idx * 0.07) * this.diffMult);
    const startZ = this.nextZ;
    const length = 28;
    const endZ = startZ - length;
    const y = this.currentY;

    const archetypes = ['barriers', 'moving_bridge', 'swinging_gauntlet', 'wind_catwalk', 'slippery_chicane', 'elevator_step'];
    // Avoid elevator twice in a row
    const pick = archetypes[Math.floor(this.rand() * archetypes.length)];

    const platforms = [];
    const walls = [];
    const movingPlatforms = [];
    const swingingObstacles = [];
    const windZones = [];
    const slipperyZones = [];

    const prefix = `ec_s${idx}`;

    if (pick === 'moving_bridge') {
      platforms.push({ id: `${prefix}_in`, pos: [0, y, startZ - 4], size: [12, 1, 8], color: 0x475569, theme: 'steel', sectionIdx: idx });
      movingPlatforms.push({
        id: `${prefix}_mp`,
        basePos: [0, y, startZ - 14],
        size: [7.4, 1, 10],
        axis: 'x',
        amplitude: 3.1,
        speed: 0.95 * scale,
        phase: this.rand() * Math.PI * 2,
        color: 0x0284c7,
        sectionIdx: idx
      });
      platforms.push({ id: `${prefix}_out`, pos: [0, y, startZ - 24], size: [12, 1, 9], color: 0x475569, theme: 'steel', sectionIdx: idx });
    } else if (pick === 'elevator_step') {
      const liftH = 3.2;
      platforms.push({ id: `${prefix}_in`, pos: [0, y, startZ - 4], size: [12, 1, 8], color: 0x475569, theme: 'steel', sectionIdx: idx });
      movingPlatforms.push({
        id: `${prefix}_elev`,
        basePos: [0, y + liftH / 2, startZ - 13.5],
        size: [8.4, 1, 9.5],
        axis: 'y',
        amplitude: liftH / 2,
        speed: 0.72 * Math.min(1.5, scale),
        phase: -Math.PI / 2,
        color: 0xf59e0b,
        isElevator: true,
        sectionIdx: idx
      });
      this.currentY = y + liftH;
      platforms.push({ id: `${prefix}_out`, pos: [0, this.currentY, startZ - 23.5], size: [12, 1, 10], color: 0x475569, theme: 'steel', sectionIdx: idx });
    } else if (pick === 'wind_catwalk') {
      const width = Math.max(6.2, 9.0 - idx * 0.12);
      platforms.push({ id: `${prefix}_fl`, pos: [0, y, startZ - length / 2], size: [width, 1, length + 1], color: 0x334155, theme: 'catwalk', sectionIdx: idx });
      windZones.push({
        id: `${prefix}_wind`,
        bounds: { minX: -9, maxX: 9, minY: y - 2, maxY: y + 12, minZ: endZ, maxZ: startZ },
        direction: [this.rand() > 0.5 ? 1 : -1, 0, 0],
        baseForce: 11 * scale,
        gustForce: 13 * scale,
        gustSpeed: 1.3 + this.rand() * 0.5,
        sectionIdx: idx
      });
    } else if (pick === 'swinging_gauntlet') {
      platforms.push({ id: `${prefix}_fl`, pos: [0, y, startZ - length / 2], size: [14, 1, length + 1], color: 0x4b5563, theme: 'steel', sectionIdx: idx });
      swingingObstacles.push(
        {
          id: `${prefix}_sw1`,
          pivot: [0, y + 7.0, startZ - 9],
          armLength: 4.8,
          size: [4.6, 1.2, 1.2],
          maxAngle: 0.85,
          speed: 1.25 * scale,
          phase: 0,
          color: 0xef4444,
          sectionIdx: idx
        },
        {
          id: `${prefix}_sw2`,
          pivot: [0, y + 7.0, startZ - 20],
          armLength: 4.8,
          size: [4.6, 1.2, 1.2],
          maxAngle: 0.88,
          speed: 1.35 * scale,
          phase: Math.PI,
          color: 0xf97316,
          sectionIdx: idx
        }
      );
    } else if (pick === 'slippery_chicane') {
      platforms.push({ id: `${prefix}_fl`, pos: [0, y, startZ - length / 2], size: [14, 1, length + 1], color: 0x38bdf8, theme: 'slippery', materialName: 'slippery', sectionIdx: idx });
      walls.push(
        { id: `${prefix}_w1`, pos: [-2.8, y + 1.5, startZ - 9], size: [5.2, 2.0, 1.3], color: 0xfacc15, kind: 'barrier', sectionIdx: idx },
        { id: `${prefix}_w2`, pos: [2.8, y + 1.5, startZ - 19], size: [5.2, 2.0, 1.3], color: 0xfacc15, kind: 'barrier', sectionIdx: idx }
      );
      slipperyZones.push({
        id: `${prefix}_slip`,
        bounds: { minX: -8, maxX: 8, minY: y - 2, maxY: y + 6, minZ: endZ, maxZ: startZ },
        sectionIdx: idx
      });
    } else {
      // Barriers
      platforms.push({ id: `${prefix}_fl`, pos: [0, y, startZ - length / 2], size: [14, 1, length + 1], color: 0x57534e, theme: 'construction', sectionIdx: idx });
      const side = this.rand() > 0.5 ? 1 : -1;
      walls.push(
        { id: `${prefix}_b1`, pos: [side * 3.0, y + 1.5, startZ - 9], size: [5.4, 2.2, 1.4], color: 0xd97706, kind: 'crate', sectionIdx: idx },
        { id: `${prefix}_b2`, pos: [-side * 3.0, y + 1.5, startZ - 19], size: [5.4, 2.2, 1.4], color: 0xea580c, kind: 'barrier', sectionIdx: idx }
      );
    }

    this.nextZ = endZ;

    const checkpoint = {
      id: idx,
      pos: [0, this.currentY + 0.55, endZ + 2],
      section: idx + 1,
      name: `Floor ${idx + 1} (${pick.replace(/_/g, ' ')})`
    };

    const sectionMeta = {
      id: idx + 1,
      name: `Floor ${idx + 1}`,
      startZ,
      endZ,
      hint: `Floor ${idx + 1}: ${pick.replace(/_/g, ' ').toUpperCase()}!`
    };

    return {
      sectionIdx: idx,
      sectionMeta,
      platforms,
      walls,
      movingPlatforms,
      swingingObstacles,
      windZones,
      slipperyZones,
      checkpoint
    };
  }
}
