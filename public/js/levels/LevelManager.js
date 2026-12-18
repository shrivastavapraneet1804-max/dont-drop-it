import * as CANNON from 'cannon-es';
import { COLLISION_GROUPS } from '../physics/CollisionSystem.js';
import { buildGlassRunLevel } from './GlassRun.js';
import { buildPizzaPanicLevel } from './PizzaPanic.js';
import { buildGrandpaExpressLevel } from './GrandpaExpress.js';
import { buildRandomChaosLevel, CHAOS_EVENTS } from './RandomChaos.js';
import { buildProtectDonutLevel } from './ProtectDonut.js';
import { buildGiantNoodlesLevel } from './GiantNoodles.js';
import { buildCarRaceLevel } from './CarRace.js';
import { buildProtectGrandpaLevel } from './ProtectGrandpa.js';
import { buildToiletPaperDeliveryLevel } from './ToiletPaperDelivery.js';
import { buildSubwaySurferLevel } from './SubwaySurfer.js';
import { buildMiniMilitiaLevel } from './MiniMilitia.js';
import { buildPigRaceLevel } from './PigRace.js';
import { buildRockPaperScissorsLevel } from './RockPaperScissors.js';
import { extendLevelCourse } from './LevelExtender.js';
import { EndlessClimbGenerator } from './EndlessClimb.js';
import { applySubLevelToBase } from './SubLevels.js';
import { PowerUpSystem } from '../physics/PowerUpSystem.js';

/**
 * Pure physics LevelManager shared by BOTH the Node.js server and solo client (v6).
 * Features:
 *  - Real vehicle gravity & ground-support detection (NO floating-off-stage loophole!)
 *  - Combat-ready enemies with real HP & elimination (Raging Granny, Bull, Cat, Capybara, Panda)
 *  - Car Race & Protect Grandpa from Raging Granny modes
 *  - Moving bridges, swinging beams, crumbling tiles, water rapids, subway trains & power-ups
 */
export class LevelManager {
  constructor(physicsEngine) {
    this.physics = physicsEngine;
    this.levelData = null;
    this.movingEntries = [];
    this.swingEntries = [];
    this.crumblingEntries = [];
    this.grannyEntries = [];
    this.bullEntries = [];
    this.catEntries = [];
    this.capybaraEntries = [];
    this.pandaEntries = [];
    this.momoProjectiles = [];
    this.vehicleEntries = [];
    this.trainEntries = [];
    this.extraAnimalEntries = [];
    this.cartoonHazardEntries = [];
    this.overheadSignEntries = [];
    this.coinEntries = [];
    this.powerUps = new PowerUpSystem();
    this.sectionBodies = new Map();
    this.endlessGen = null;
    this.elapsed = 0;
    this.nextMomoId = 1;

    this.activeChaosEvent = null;
    this.chaosEventTimer = 0;
    this.nextChaosCooldown = 9;
    this.chaosSeed = 42;
    this.platformSpeedMult = 1.0;
  }

  loadMode(mode, difficulty = 'normal', seed = Date.now(), forcedObject = null, subLevel = 1, hazardOptions = {}) {
    hazardOptions = hazardOptions || {};
    this.clear();
    this.elapsed = 0;
    this.chaosSeed = (seed >>> 0) || 42;
    this.activeChaosEvent = null;
    this.chaosEventTimer = 0;
    this.nextChaosCooldown = 8;
    this.platformSpeedMult = 1.0;

    if (mode === 'pizza_panic') {
      this.levelData = buildPizzaPanicLevel(difficulty);
    } else if (mode === 'grandpa_express') {
      this.levelData = buildGrandpaExpressLevel(difficulty);
    } else if (mode === 'random_chaos') {
      this.levelData = buildRandomChaosLevel(difficulty, seed, forcedObject);
    } else if (mode === 'protect_donut') {
      this.levelData = buildProtectDonutLevel(difficulty);
    } else if (mode === 'giant_noodles') {
      this.levelData = buildGiantNoodlesLevel(difficulty);
    } else if (mode === 'car_race') {
      this.levelData = buildCarRaceLevel(difficulty);
    } else if (mode === 'protect_grandpa') {
      this.levelData = buildProtectGrandpaLevel(difficulty);
    } else if (mode === 'toilet_paper_delivery') {
      this.levelData = buildToiletPaperDeliveryLevel(difficulty);
    } else if (mode === 'subway_surfer') {
      this.levelData = buildSubwaySurferLevel(difficulty, seed);
    } else if (mode === 'mini_militia') {
      this.levelData = buildMiniMilitiaLevel(difficulty);
    } else if (mode === 'pig_race') {
      this.levelData = buildPigRaceLevel(difficulty);
    } else if (mode === 'rps_showdown') {
      this.levelData = buildRockPaperScissorsLevel(difficulty);
    } else if (mode === 'endless_climb') {
      this.endlessGen = new EndlessClimbGenerator(seed, difficulty);
      this.levelData = this.endlessGen.createInitialLevel();
    } else {
      this.levelData = buildGlassRunLevel(difficulty);
    }

    this.levelData.mode = mode;

    // Apply Sub-Levels (1..5) to progression modes (not standalone arenas/races/endless)
    // Extend campaign levels to 1.5x-2x meaningful length (11-15 sections)
    const extendCounts = { glass_run: 4, pizza_panic: 6, grandpa_express: 6, random_chaos: 8, giant_noodles: 7 };
    if (extendCounts[mode]) {
      extendLevelCourse(this.levelData, extendCounts[mode], difficulty);
    }

    // Apply synchronized tournament modifier adjustments
    if (hazardOptions.modifier === 'fast_obstacles') {
      this.platformSpeedMult = 1.45;
    }
    if (hazardOptions.modifier === 'extra_enemies' && !['car_race', 'subway_surfer', 'endless_climb', 'mini_militia', 'pig_race', 'rps_showdown'].includes(mode)) {
      this.levelData.extraAnimals = this.levelData.extraAnimals || [];
      this.levelData.extraAnimals.push(
        { id: 'mod_goose', species: 'angry_goose', name: 'Modifier Goose 🪿', homePos: [-4, 0.6, -45], patrolBounds: { minX: -9, maxX: 9, minZ: -65, maxZ: -25 }, speed: 11.2, aggroRadius: 22, maxHp: 85, damage: 12 },
        { id: 'mod_goat', species: 'wild_goat', name: 'Modifier Goat 🐐', homePos: [4, 0.65, -95], patrolBounds: { minX: -9, maxX: 9, minZ: -120, maxZ: -75 }, speed: 13.5, aggroRadius: 24, maxHp: 110, damage: 16 }
      );
    }

    const standaloneModes = new Set(['endless_climb', 'protect_donut', 'car_race', 'protect_grandpa', 'toilet_paper_delivery', 'subway_surfer', 'mini_militia', 'pig_race', 'rps_showdown']);
    if (!standaloneModes.has(mode)) {
      applySubLevelToBase(this.levelData, subLevel, difficulty, hazardOptions);
    } else if (mode === 'protect_donut') {
      if (hazardOptions.bull === false) this.levelData.bulls = [];
      if (hazardOptions.cat === false) this.levelData.fartingCats = [];
      if (hazardOptions.capybara === false) this.levelData.capybaras = [];
      if (hazardOptions.panda === false) this.levelData.pandas = [];
    }

    if (hazardOptions.dualTeam && !['car_race', 'pig_race', 'subway_surfer', 'mini_militia', 'protect_donut', 'rps_showdown'].includes(mode)) {
      for (const p of this.levelData.platforms || []) {
        if (Math.abs(p.pos[0]) < 1.0 && p.size[0] < 10.5) {
          p.size = [10.5, p.size[1], p.size[2]];
        }
      }
    }

    this._buildChunkPhysics(this.levelData);
    this.powerUps.loadPads(this.levelData.powerUpPads || []);
    return this.levelData;
  }

  _trackSectionBody(sectionIdx, bodyId) {
    if (sectionIdx === undefined || sectionIdx === null) return;
    if (!this.sectionBodies.has(sectionIdx)) this.sectionBodies.set(sectionIdx, []);
    this.sectionBodies.get(sectionIdx).push(bodyId);
  }

  _buildChunkPhysics(chunk) {
    for (const p of chunk.platforms || []) {
      this.physics.createBoxBody({
        id: p.id,
        size: p.size,
        position: p.pos,
        rotation: p.rot || [0, 0, 0],
        mass: 0,
        materialName: p.materialName || 'default',
        group: COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: 'platform', theme: p.theme, hardness: 0.9 }
      });
      this._trackSectionBody(p.sectionIdx, p.id);
    }

    for (const w of chunk.walls || []) {
      this.physics.createBoxBody({
        id: w.id,
        size: w.size,
        position: w.pos,
        rotation: w.rot || [0, 0, 0],
        mass: 0,
        materialName: 'default',
        group: COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: w.kind || 'wall', hardness: 1.15 }
      });
      this._trackSectionBody(w.sectionIdx, w.id);
    }

    for (const mp of chunk.movingPlatforms || []) {
      const body = this.physics.createBoxBody({
        id: mp.id,
        size: mp.size,
        position: mp.basePos,
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        materialName: 'default',
        group: mp.isObstacle ? COLLISION_GROUPS.HAZARD : COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: mp.isObstacle ? 'moving_hazard' : 'moving_platform', hardness: 1.2 }
      });
      this.movingEntries.push({ def: mp, body, prevPos: new CANNON.Vec3(...mp.basePos) });
      this._trackSectionBody(mp.sectionIdx, mp.id);
    }

    for (const sw of chunk.swingingObstacles || []) {
      const initX = sw.pivot[0];
      const initY = sw.pivot[1] - sw.armLength;
      const initZ = sw.pivot[2];
      const body = this.physics.createBoxBody({
        id: sw.id,
        size: sw.size,
        position: [initX, initY, initZ],
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        materialName: 'default',
        group: COLLISION_GROUPS.HAZARD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: 'swinging_hazard', hardness: 1.4 }
      });
      this.swingEntries.push({ def: sw, body });
      this._trackSectionBody(sw.sectionIdx, sw.id);
    }

    for (const ct of chunk.crumblingTiles || []) {
      const body = this.physics.createBoxBody({
        id: ct.id,
        size: ct.size,
        position: ct.pos,
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        materialName: 'default',
        group: COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: 'crumbling_tile', hardness: 0.85 }
      });
      this.crumblingEntries.push({ def: ct, body, state: 'solid', timer: 0 });
    }

    for (const g of chunk.grannies || []) {
      const maxHp = g.maxHp || (g.isBoss ? 300 : 180);
      this.grannyEntries.push({
        def: g,
        pos: new CANNON.Vec3(...g.homePos),
        yaw: 0,
        swingTimer: 0,
        hitCooldown: 0,
        hp: maxHp,
        maxHp,
        alive: true,
        isBoss: Boolean(g.isBoss),
        bossState: g.isBoss ? 'idle' : null,
        bossTimer: 0,
        bossAttackType: null,
        bossAttackIdx: 0,
        bossDir: new CANNON.Vec3(0, 0, 1),
        bossDefeatedFired: false,
        summonCounter: 0
      });
    }

    for (const bull of chunk.bulls || []) {
      const maxHp = bull.maxHp || 120;
      const gY = this._getGroundSupportY(bull.homePos[0], bull.homePos[2], bull.homePos[1] + 2.5, false);
      const startY = gY !== null ? gY + 0.65 : bull.homePos[1];
      bull.homePos = [bull.homePos[0], startY, bull.homePos[2]];
      this.bullEntries.push({
        def: bull,
        pos: new CANNON.Vec3(bull.homePos[0], startY, bull.homePos[2]),
        yaw: 0,
        state: 'patrol',
        timer: 0,
        dir: new CANNON.Vec3(0, 0, 1),
        hitCooldown: 0,
        hp: maxHp,
        maxHp,
        alive: true
      });
    }

    for (const cat of chunk.fartingCats || []) {
      const maxHp = cat.maxHp || 80;
      this.catEntries.push({
        def: cat,
        timer: cat.phaseOffset || 0,
        puffing: false,
        blurCooldowns: new Map(),
        hp: maxHp,
        maxHp,
        alive: true
      });
    }

    for (const capy of chunk.capybaras || []) {
      const maxHp = capy.maxHp || 100;
      this.capybaraEntries.push({
        def: capy,
        timer: capy.phaseOffset || 0,
        firing: false,
        sweepAngle: 0,
        hitCooldown: 0,
        hp: maxHp,
        maxHp,
        alive: true
      });
    }

    for (const panda of chunk.pandas || []) {
      const maxHp = panda.maxHp || 110;
      this.pandaEntries.push({
        def: panda,
        timer: 1.0,
        hp: maxHp,
        maxHp,
        alive: true
      });
    }

    for (const ani of chunk.extraAnimals || []) {
      const maxHp = ani.maxHp || 100;
      this.extraAnimalEntries.push({
        def: ani,
        pos: new CANNON.Vec3(...ani.homePos),
        yaw: 0,
        timer: 0,
        hitCooldown: 0,
        awake: !ani.sleeping,
        hp: maxHp,
        maxHp,
        alive: true
      });
    }

    for (const ch of chunk.cartoonHazards || []) {
      this.cartoonHazardEntries.push({
        def: ch,
        pos: new CANNON.Vec3(...ch.pos),
        hitCooldowns: new Map()
      });
    }

    for (const os of chunk.overheadSigns || []) {
      this.overheadSignEntries.push({
        def: os,
        hitCooldowns: new Map()
      });
    }

    for (const cn of chunk.coins || []) {
      this.coinEntries.push({
        def: cn,
        collected: Boolean(cn.collected)
      });
    }

    for (const v of chunk.vehicles || []) {
      const body = this.physics.createBoxBody({
        id: v.id,
        size: v.size,
        position: v.pos,
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        materialName: 'default',
        group: COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: 'vehicle', vehicleKind: v.kind || 'truck', hardness: 0.7 }
      });
      this.vehicleEntries.push({
        def: v,
        body,
        yaw: Math.PI,
        speed: 0,
        vy: 0,
        grounded: true,
        driverId: null,
        cargoLoaded: false
      });
    }

    for (const tr of chunk.subwayTrains || []) {
      const span = Math.abs(tr.endZ - tr.startZ);
      const initZ = tr.startZ + span * (tr.phase || 0);
      const trainY = tr.y ?? 1.4;
      const trainLen = tr.length || 14;
      const body = this.physics.createBoxBody({
        id: tr.id,
        size: [3.2, 2.6, trainLen],
        position: [tr.laneX, trainY, initZ],
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        materialName: 'default',
        group: COLLISION_GROUPS.WORLD,
        mask: COLLISION_GROUPS.ALL,
        userData: { kind: 'train_roof', trainId: tr.id, hardness: 0.7 }
      });
      this.trainEntries.push({
        def: tr,
        body,
        z: initZ,
        hitCooldown: 0
      });
    }
  }

  /**
   * Compute highest supporting ground/bridge/water surface below (x, z) near curY.
   * Returns null if the vehicle drove off the edge of the stage!
   */
  _getGroundSupportY(x, z, curY, isBoat = false) {
    let bestY = null;
    const margin = 0.45; // slight tire tolerance at edges

    for (const p of this.levelData?.platforms || []) {
      const hx = p.size[0] * 0.5 + margin;
      const hz = p.size[2] * 0.5 + margin;
      if (Math.abs(x - p.pos[0]) <= hx && Math.abs(z - p.pos[2]) <= hz) {
        const topY = p.pos[1] + p.size[1] * 0.5;
        if (topY <= curY + 1.5 && (bestY === null || topY > bestY)) {
          bestY = topY;
        }
      }
    }

    for (const ct of this.crumblingEntries) {
      if (ct.state === 'fallen') continue;
      const hx = ct.def.size[0] * 0.5 + margin;
      const hz = ct.def.size[2] * 0.5 + margin;
      if (Math.abs(x - ct.def.pos[0]) <= hx && Math.abs(z - ct.def.pos[2]) <= hz) {
        const topY = ct.def.pos[1] + ct.def.size[1] * 0.5;
        if (topY <= curY + 1.5 && (bestY === null || topY > bestY)) {
          bestY = topY;
        }
      }
    }

    for (const mp of this.movingEntries) {
      if (mp.def.isObstacle) continue;
      const hx = mp.def.size[0] * 0.5 + margin;
      const hz = mp.def.size[2] * 0.5 + margin;
      const bx = mp.body.position.x;
      const by = mp.body.position.y;
      const bz = mp.body.position.z;
      if (Math.abs(x - bx) <= hx && Math.abs(z - bz) <= hz) {
        const topY = by + mp.def.size[1] * 0.5;
        if (topY <= curY + 1.5 && (bestY === null || topY > bestY)) {
          bestY = topY;
        }
      }
    }

    if (isBoat) {
      for (const wz of this.levelData?.waterZones || []) {
        const b = wz.bounds;
        if (x >= b.minX - 0.5 && x <= b.maxX + 0.5 && z >= b.minZ - 0.5 && z <= b.maxZ + 0.5) {
          if (wz.surfaceY <= curY + 1.5 && (bestY === null || wz.surfaceY > bestY)) {
            bestY = wz.surfaceY;
          }
        }
      }
    }

    return bestY;
  }

  /**
   * Apply weapon damage to any living enemy (Raging Granny, Bull, Cat, Capybara, Panda)
   * within `range` of (x, y, z). Returns count of enemies hit.
   */
  damageEnemiesInRadius(x, y, z, range, damage, knockback = 0, fx = 0, fz = 0, onEvent = null) {
    let hits = 0;

    const applyHit = (entry, enemyName, ex, ey, ez, movablePos = null) => {
      if (!entry.alive) return;
      const d = Math.hypot(ex - x, ez - z);
      const effRange = entry.isBoss ? range + 1.4 : range;
      if (d <= effRange && Math.abs(ey - y) < (entry.isBoss ? 4.8 : 3.2)) {
        const finalDmg = (entry.isBoss && entry.bossState === 'vulnerable') ? Math.round(damage * 1.25) : damage;
        entry.hp = Math.max(0, entry.hp - finalDmg);
        hits++;
        if (movablePos && knockback > 0 && !entry.isBoss) {
          const kbScale = Math.min(2.2, knockback * 0.08);
          movablePos.x += fx * kbScale;
          movablePos.z += fz * kbScale;
        }
        const eliminated = entry.hp <= 0;
        if (eliminated) {
          entry.alive = false;
          if (entry.puffing !== undefined) entry.puffing = false;
          if (entry.firing !== undefined) entry.firing = false;
          if (entry.isBoss && !entry.bossDefeatedFired) {
            entry.bossDefeatedFired = true;
            entry.bossState = 'defeated';
            entry.bossAttackType = null;
            // Clean up all summoned boss minions so no lingering boss hazards remain
            for (const a of this.extraAnimalEntries) {
              if (a.def?.isBossMinion) {
                a.alive = false;
                a.hp = 0;
              }
            }
            onEvent?.({
              type: 'boss_defeated',
              bossId: entry.def.id,
              bossName: entry.def.name || 'GIANT BOSS GRANNY',
              pos: [ex, ey + 1.5, ez]
            });
          }
        }
        onEvent?.({
          type: 'enemy_hit',
          enemyId: entry.def.id,
          enemyName,
          hp: entry.hp,
          maxHp: entry.maxHp,
          isBoss: Boolean(entry.isBoss),
          eliminated,
          pos: [ex, ey + 0.9, ez]
        });
      }
    };

    for (const g of this.grannyEntries) {
      applyHit(g, g.def.name || 'Raging Granny 👵', g.pos.x, g.pos.y, g.pos.z, g.pos);
    }
    for (const b of this.bullEntries) {
      applyHit(b, 'Raging Bull 🐂', b.pos.x, b.pos.y, b.pos.z, b.pos);
    }
    for (const c of this.catEntries) {
      applyHit(c, 'Farting Cat 🐱', c.def.pos[0], c.def.pos[1], c.def.pos[2]);
    }
    for (const cp of this.capybaraEntries) {
      applyHit(cp, 'Laser Capybara 🦫', cp.def.pos[0], cp.def.pos[1], cp.def.pos[2]);
    }
    for (const p of this.pandaEntries) {
      applyHit(p, 'Momo Panda 🐼', p.def.pos[0], p.def.pos[1], p.def.pos[2]);
    }
    for (const a of this.extraAnimalEntries) {
      if (!a.awake) a.awake = true;
      applyHit(a, a.def.name || a.def.species, a.pos.x, a.pos.y, a.pos.z, a.pos);
    }

    return hits;
  }

  getAliveEnemyCount() {
    let count = 0;
    for (const g of this.grannyEntries) if (g.alive) count++;
    for (const b of this.bullEntries) if (b.alive) count++;
    for (const c of this.catEntries) if (c.alive) count++;
    for (const cp of this.capybaraEntries) if (cp.alive) count++;
    for (const p of this.pandaEntries) if (p.alive) count++;
    for (const a of this.extraAnimalEntries) if (a.alive) count++;
    return count;
  }

  seatDriverInVehicle(playerId, vehicleId) {
    const v = this.vehicleEntries.find((e) => e.def.id === vehicleId);
    if (!v) return false;
    v.driverId = playerId;
    return true;
  }

  toggleVehicleDrive(playerId, playerPos) {
    for (const v of this.vehicleEntries) {
      if (v.driverId === playerId) {
        // In Car Race, stay seated unless you want to switch cars; allow exit only outside Car Race
        if (this.levelData?.isCarRace) return { action: 'none' };
        v.driverId = null;
        return {
          action: 'exit_vehicle',
          vehicleId: v.def.id,
          vehicleKind: v.def.kind || 'truck',
          exitPos: [v.body.position.x - 2.3, v.body.position.y + 0.65, v.body.position.z]
        };
      }
    }
    for (const v of this.vehicleEntries) {
      if (v.driverId) continue;
      const dist = Math.hypot(v.body.position.x - playerPos.x, v.body.position.z - playerPos.z);
      if (dist < 4.8 && Math.abs(v.body.position.y - playerPos.y) < 3.2) {
        v.driverId = playerId;
        return { action: 'enter_vehicle', vehicleId: v.def.id, vehicleKind: v.def.kind || 'truck' };
      }
    }
    return { action: 'none' };
  }

  isPlayerDriving(playerId) {
    return this.vehicleEntries.some((v) => v.driverId === playerId);
  }

  getPlayerVehicle(playerId) {
    return this.vehicleEntries.find((v) => v.driverId === playerId) || null;
  }

  releaseDriver(playerId) {
    for (const v of this.vehicleEntries) {
      if (v.driverId === playerId) v.driverId = null;
    }
  }

  updateEndlessGeneration(furthestZ) {
    if (!this.endlessGen || !this.levelData?.isEndless) return null;
    const added = [];
    const removedSectionIds = [];

    while (this.endlessGen.nextZ > furthestZ - 75) {
      const chunk = this.endlessGen.generateNextSection();
      this.levelData.sections.push(chunk.sectionMeta);
      this.levelData.platforms.push(...chunk.platforms);
      this.levelData.walls.push(...chunk.walls);
      this.levelData.movingPlatforms.push(...chunk.movingPlatforms);
      this.levelData.swingingObstacles.push(...chunk.swingingObstacles);
      this.levelData.windZones.push(...chunk.windZones);
      this.levelData.slipperyZones.push(...chunk.slipperyZones);
      this.levelData.checkpoints.push(chunk.checkpoint);
      this._buildChunkPhysics(chunk);
      added.push(chunk);
    }

    for (const [secIdx, bodyIds] of this.sectionBodies.entries()) {
      const secMeta = this.levelData.sections.find((s) => s.id === secIdx + 1);
      if (secMeta && secMeta.endZ > furthestZ + 65) {
        for (const id of bodyIds) this.physics.removeBody(id);
        this.movingEntries = this.movingEntries.filter((e) => e.def.sectionIdx !== secIdx);
        this.swingEntries = this.swingEntries.filter((e) => e.def.sectionIdx !== secIdx);
        this.levelData.windZones = this.levelData.windZones.filter((z) => z.sectionIdx !== secIdx);
        this.levelData.slipperyZones = this.levelData.slipperyZones.filter((z) => z.sectionIdx !== secIdx);
        this.sectionBodies.delete(secIdx);
        removedSectionIds.push(secIdx);
      }
    }

    if (added.length === 0 && removedSectionIds.length === 0) return null;
    return { added, removedSectionIds };
  }

  _randChaos() {
    this.chaosSeed = (this.chaosSeed * 1664525 + 1013904223) >>> 0;
    return this.chaosSeed / 4294967296;
  }

  update(dt, cargoBody, playersMap, { carrierCount = 0, allCargoBodies = null, onHazardEvent = null } = {}) {
    this.elapsed += dt;
    let chaosEventChanged = false;
    let bullCargoHits = 0;
    let directCargoDamage = 0;
    const bullHitsByTeam = { red: 0, blue: 0 };
    const directDamageByTeam = { red: 0, blue: 0 };
    const cargoList = (Array.isArray(allCargoBodies) && allCargoBodies.length > 0)
      ? allCargoBodies.filter(Boolean)
      : (cargoBody ? [cargoBody] : []);
    const teamOf = (cb) => (cb?.userData?.team === 'blue' ? 'blue' : 'red');

    // 1. Random Chaos Events
    if (this.levelData?.enableRandomEvents) {
      if (this.activeChaosEvent) {
        this.chaosEventTimer -= dt;
        if (this.chaosEventTimer <= 0) {
          this._endChaosEvent();
          chaosEventChanged = true;
        }
      } else {
        this.nextChaosCooldown -= dt;
        if (this.nextChaosCooldown <= 0) {
          const picked = CHAOS_EVENTS[Math.floor(this._randChaos() * CHAOS_EVENTS.length)];
          this._startChaosEvent(picked);
          chaosEventChanged = true;
        }
      }
    }

    // 2. Moving platforms & elevators
    const t = this.elapsed * this.platformSpeedMult;
    for (const entry of this.movingEntries) {
      const { def, body, prevPos } = entry;
      prevPos.copy(body.position);
      const offset = Math.sin(t * def.speed + (def.phase || 0)) * def.amplitude;
      const nx = def.basePos[0] + (def.axis === 'x' ? offset : 0);
      const ny = def.basePos[1] + (def.axis === 'y' ? offset : 0);
      const nz = def.basePos[2] + (def.axis === 'z' ? offset : 0);
      body.position.set(nx, ny, nz);
      if (dt > 0) body.velocity.set((nx - prevPos.x) / dt, (ny - prevPos.y) / dt, (nz - prevPos.z) / dt);
    }

    // 3. Swinging obstacles
    for (const entry of this.swingEntries) {
      const { def, body } = entry;
      const angle = Math.sin(t * def.speed + (def.phase || 0)) * def.maxAngle;
      body.position.set(def.pivot[0] + Math.sin(angle) * def.armLength, def.pivot[1] - Math.cos(angle) * def.armLength, def.pivot[2]);
      body.quaternion.setFromEuler(0, 0, angle);
    }

    // 4. Crumbling Base Tiles
    for (const entry of this.crumblingEntries) {
      const { def, body } = entry;
      if (entry.state === 'solid') {
        let steppedOn = false;
        const hx = def.size[0] * 0.55;
        const hz = def.size[2] * 0.55;
        if (playersMap) {
          for (const pl of playersMap.values()) {
            if (!pl.body) continue;
            const p = pl.body.position;
            if (Math.abs(p.x - def.pos[0]) <= hx && Math.abs(p.z - def.pos[2]) <= hz && p.y >= def.pos[1] - 0.2 && p.y <= def.pos[1] + 2.0) {
              steppedOn = true;
              break;
            }
          }
        }
        if (!steppedOn) {
          for (const cb of cargoList) {
            const p = cb.position;
            if (Math.abs(p.x - def.pos[0]) <= hx + 0.5 && Math.abs(p.z - def.pos[2]) <= hz + 0.5 && p.y >= def.pos[1] - 0.2 && p.y <= def.pos[1] + 2.2) {
              steppedOn = true;
              break;
            }
          }
        }
        if (steppedOn) {
          entry.state = 'shaking';
          entry.timer = def.breakDelay || 1.0;
        }
      } else if (entry.state === 'shaking') {
        entry.timer -= dt;
        body.position.set(def.pos[0] + Math.sin(this.elapsed * 48) * 0.08, def.pos[1], def.pos[2]);
        if (entry.timer <= 0) {
          entry.state = 'fallen';
          entry.timer = def.respawnDelay || 4.5;
          body.position.set(def.pos[0], def.pos[1] - 28, def.pos[2]);
          body.collisionResponse = false;
        }
      } else if (entry.state === 'fallen') {
        entry.timer -= dt;
        if (entry.timer <= 0) {
          entry.state = 'solid';
          body.position.set(def.pos[0], def.pos[1], def.pos[2]);
          body.collisionResponse = true;
        }
      }
    }

    // 4.5 RAGING GRANNIES & GIANT BOSS GRANNY (telegraphed attacks + vulnerable recovery windows)
    for (const g of this.grannyEntries) {
      if (!g.alive) continue;
      if (g.hitCooldown > 0) g.hitCooldown -= dt;
      if (g.swingTimer > 0) g.swingTimer = Math.max(0, g.swingTimer - dt);

      if (g.isBoss) {
        const bnd = g.def.patrolBounds;
        let bossTarget = null;
        let bestD = g.def.aggroRadius || 42;
        if (playersMap) {
          for (const pl of playersMap.values()) {
            if (!pl.body || pl.koTimer > 0) continue;
            const d = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
            if (d < bestD && Math.abs(pl.body.position.y - g.pos.y) < 6.0) {
              bestD = d;
              bossTarget = pl.body.position;
            }
          }
        }
        if (g.bossState === 'idle') {
          if (bossTarget) {
            g.bossState = 'chase';
            g.bossTimer = 1.6;
            onHazardEvent?.({ type: 'boss_intro', bossId: g.def.id, bossName: g.def.name, hp: g.hp, maxHp: g.maxHp });
          }
          continue;
        }
        g.bossTimer -= dt;
        if (bossTarget) {
          const dx = bossTarget.x - g.pos.x;
          const dz = bossTarget.z - g.pos.z;
          g.yaw = Math.atan2(dx, dz);
        }

        if (g.bossState === 'chase') {
          if (bossTarget) {
            const dx = bossTarget.x - g.pos.x;
            const dz = bossTarget.z - g.pos.z;
            const dist = Math.hypot(dx, dz) || 1;
            const spd = g.def.speed || 8.5;
            if (dist > 2.4) {
              g.pos.x = Math.max(bnd.minX, Math.min(bnd.maxX, g.pos.x + (dx / dist) * spd * dt));
              g.pos.z = Math.max(bnd.minZ, Math.min(bnd.maxZ, g.pos.z + (dz / dist) * spd * dt));
            }
          }
          if (g.bossTimer <= 0 && bossTarget) {
            const patterns = g.def.attackPatterns || ['stomp_shockwave', 'rolling_sweep', 'short_charge', 'summon_minions'];
            g.bossAttackType = patterns[g.bossAttackIdx % patterns.length];
            g.bossAttackIdx++;
            g.bossState = 'telegraph';
            g.bossTimer = 0.7;
            const dx = bossTarget.x - g.pos.x;
            const dz = bossTarget.z - g.pos.z;
            const len = Math.hypot(dx, dz) || 1;
            g.bossDir.set(dx / len, 0, dz / len);
            onHazardEvent?.({ type: 'boss_telegraph', bossId: g.def.id, attackType: g.bossAttackType, pos: [g.pos.x, g.pos.y, g.pos.z] });
          }
        } else if (g.bossState === 'telegraph') {
          if (g.bossTimer <= 0) {
            g.bossState = 'attack';
            g.swingTimer = 0.55;
            if (g.bossAttackType === 'stomp_shockwave') {
              g.bossTimer = 0.35;
              if (playersMap) {
                for (const pl of playersMap.values()) {
                  if (!pl.body || pl.koTimer > 0) continue;
                  const dp = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
                  if (dp < 7.5 && Math.abs(pl.body.position.y - g.pos.y) < 3.0) {
                    const pdx = pl.body.position.x - g.pos.x;
                    const pdz = pl.body.position.z - g.pos.z;
                    const pd = Math.hypot(pdx, pdz) || 1;
                    pl.body.velocity.x += (pdx / pd) * 18;
                    pl.body.velocity.y = Math.max(pl.body.velocity.y, 9.0);
                    pl.body.velocity.z += (pdz / pd) * 18;
                    onHazardEvent?.({ type: 'boss_shockwave', playerId: pl.id, playerName: pl.name, damage: 22 });
                  }
                }
              }
            } else if (g.bossAttackType === 'rolling_sweep') {
              g.bossTimer = 0.4;
              if (playersMap) {
                for (const pl of playersMap.values()) {
                  if (!pl.body || pl.koTimer > 0) continue;
                  const dp = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
                  if (dp < 4.4 && Math.abs(pl.body.position.y - g.pos.y) < 3.2) {
                    const pdx = pl.body.position.x - g.pos.x;
                    const pdz = pl.body.position.z - g.pos.z;
                    const pd = Math.hypot(pdx, pdz) || 1;
                    pl.body.velocity.x += (pdx / pd) * 20;
                    pl.body.velocity.y = Math.max(pl.body.velocity.y, 8.0);
                    pl.body.velocity.z += (pdz / pd) * 20;
                    onHazardEvent?.({ type: 'granny_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: g.def.damage || 24 });
                  }
                }
              }
            } else if (g.bossAttackType === 'short_charge') {
              g.bossTimer = 0.85;
            } else if (g.bossAttackType === 'summon_minions') {
              g.bossTimer = 0.35;
              const activeMinions = this.extraAnimalEntries.filter((a) => a.def?.isBossMinion && a.alive).length;
              if (activeMinions < 2) {
                g.summonCounter++;
                const mId = `boss_minion_${g.summonCounter}`;
                const mPos = [Math.max(bnd.minX + 1, Math.min(bnd.maxX - 1, g.pos.x + (g.summonCounter % 2 === 0 ? 3 : -3))), g.pos.y, g.pos.z + 2.5];
                this.extraAnimalEntries.push({
                  def: {
                    id: mId,
                    species: 'chaos_chicken',
                    name: 'Boss Chicken 🐔',
                    isBossMinion: true,
                    homePos: mPos,
                    patrolBounds: bnd,
                    speed: 11.5,
                    aggroRadius: 28,
                    maxHp: 55,
                    damage: 10
                  },
                  pos: new CANNON.Vec3(...mPos),
                  yaw: 0,
                  hitCooldown: 0,
                  throwTimer: 2.0,
                  hp: 55,
                  maxHp: 55,
                  alive: true,
                  awake: true
                });
                onHazardEvent?.({ type: 'boss_summon', bossId: g.def.id, minionId: mId });
              }
            }
          }
        } else if (g.bossState === 'attack') {
          if (g.bossAttackType === 'short_charge') {
            const cSpd = 17.5;
            g.pos.x = Math.max(bnd.minX, Math.min(bnd.maxX, g.pos.x + g.bossDir.x * cSpd * dt));
            g.pos.z = Math.max(bnd.minZ, Math.min(bnd.maxZ, g.pos.z + g.bossDir.z * cSpd * dt));
            if (g.hitCooldown <= 0 && playersMap) {
              for (const pl of playersMap.values()) {
                if (!pl.body || pl.koTimer > 0) continue;
                const dp = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
                if (dp < 3.2 && Math.abs(pl.body.position.y - g.pos.y) < 3.0) {
                  g.hitCooldown = 0.9;
                  pl.body.velocity.x += g.bossDir.x * 22;
                  pl.body.velocity.y = Math.max(pl.body.velocity.y, 8.5);
                  pl.body.velocity.z += g.bossDir.z * 22;
                  onHazardEvent?.({ type: 'granny_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: g.def.damage || 24 });
                  break;
                }
              }
            }
          }
          if (g.bossTimer <= 0) {
            g.bossState = 'vulnerable';
            g.bossTimer = 2.0; // Clear recovery window for players to counter-attack
          }
        } else if (g.bossState === 'vulnerable') {
          if (g.bossTimer <= 0) {
            g.bossState = 'chase';
            g.bossTimer = 2.0;
          }
        }
        continue;
      }

      const bnd = g.def.patrolBounds;
      let targetPos = null;
      let bestDist = g.def.aggroRadius || 32;

      // Prioritize nearest player, or Grandpa if closer
      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const d = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
          if (d < bestDist && Math.abs(pl.body.position.y - g.pos.y) < 4.5) {
            bestDist = d;
            targetPos = pl.body.position;
          }
        }
      }
      for (const cb of cargoList) {
        const dCargo = Math.hypot(cb.position.x - g.pos.x, cb.position.z - g.pos.z);
        if (dCargo < bestDist * 1.15 && Math.abs(cb.position.y - g.pos.y) < 4.5) {
          bestDist = dCargo;
          targetPos = cb.position;
        }
      }

      if (targetPos) {
        const dx = targetPos.x - g.pos.x;
        const dz = targetPos.z - g.pos.z;
        const dist = Math.hypot(dx, dz) || 1;
        g.yaw = Math.atan2(dx, dz);
        const spd = g.def.speed || 7.5;
        if (dist > 1.5) {
          g.pos.x = Math.max(bnd.minX, Math.min(bnd.maxX, g.pos.x + (dx / dist) * spd * dt));
          g.pos.z = Math.max(bnd.minZ, Math.min(bnd.maxZ, g.pos.z + (dz / dist) * spd * dt));
        }

        // Rolling-pin whack on players
        if (g.hitCooldown <= 0 && playersMap) {
          for (const pl of playersMap.values()) {
            if (!pl.body || pl.koTimer > 0) continue;
            const dp = Math.hypot(pl.body.position.x - g.pos.x, pl.body.position.z - g.pos.z);
            if (dp < 2.2 && Math.abs(pl.body.position.y - g.pos.y) < 2.6) {
              g.swingTimer = 0.4;
              g.hitCooldown = 1.15;
              if (this.powerUps.hasShield(pl.id)) {
                this.powerUps.getState(pl.id).shieldTimer = 0;
                onHazardEvent?.({ type: 'powerup_blocked', playerId: pl.id, reason: 'Shield blocked Raging Granny!' });
              } else {
                const pdx = pl.body.position.x - g.pos.x;
                const pdz = pl.body.position.z - g.pos.z;
                const pd = Math.hypot(pdx, pdz) || 1;
                pl.body.velocity.x += (pdx / pd) * 18;
                pl.body.velocity.y = Math.max(pl.body.velocity.y, 7.5);
                pl.body.velocity.z += (pdz / pd) * 18;
                onHazardEvent?.({
                  type: 'granny_hit',
                  target: 'player',
                  playerId: pl.id,
                  playerName: pl.name,
                  damage: g.def.damage || 18
                });
              }
              break;
            }
          }
        }

        // Rolling-pin whack on Grandpa (checks all active team cargos)!
        if (g.hitCooldown <= 0) {
          for (const cb of cargoList) {
            const dc = Math.hypot(cb.position.x - g.pos.x, cb.position.z - g.pos.z);
            if (dc < 2.5 && Math.abs(cb.position.y - g.pos.y) < 2.6) {
              const tk = teamOf(cb);
              g.swingTimer = 0.4;
              g.hitCooldown = 1.35;
              const cdx = cb.position.x - g.pos.x;
              const cdz = cb.position.z - g.pos.z;
              const cd = Math.hypot(cdx, cdz) || 1;
              cb.velocity.x += (cdx / cd) * 9.5;
              cb.velocity.y += 2.8;
              cb.velocity.z += (cdz / cd) * 9.5;
              directCargoDamage += 15;
              directDamageByTeam[tk] += 15;
              onHazardEvent?.({ type: 'granny_hit', target: 'cargo', team: tk, damage: 15 });
              break;
            }
          }
        }
      }
    }

    // 5. SUPER-AGGRESSIVE Raging Bulls (with ground-snapping + Pig Race rider chasing!)
    for (const bull of this.bullEntries) {
      if (!bull.alive || bull.def?.scriptedOnly) continue;
      if (bull.hitCooldown > 0) bull.hitCooldown -= dt;
      const bnd = bull.def.patrolBounds || { minX: -12, maxX: 12, minZ: -350, maxZ: 20 };

      // Keep bull cleanly grounded on the platform surface (prevents sinking/glitches!)
      const bGround = this._getGroundSupportY(bull.pos.x, bull.pos.z, bull.pos.y + 3.0, false);
      if (bGround !== null) {
        bull.pos.y = bGround + 0.65;
      }

      let targetPos = null;
      let bestDist = bull.def.triggerRadius || 17;
      const isGlassRun = this.levelData?.mode === 'glass_run';
      const canAggro = isGlassRun || !bull.def.chargeOnlyWhenCarrying || carrierCount > 0;

      if (canAggro && playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0 || (pl.spawnProtectTimer || 0) > 0) continue;
          const p = pl.body.position;
          if (p.z < bnd.minZ - 6 || p.z > bnd.maxZ + 6 || Math.abs(p.y - bull.pos.y) > 4.5) continue;
          const d = Math.hypot(p.x - bull.pos.x, p.z - bull.pos.z);
          if (d < bestDist) {
            bestDist = d;
            targetPos = p;
          }
        }
      }

      // Dedicated Pig Race Chaser Bull AI: relentlessly chases riders down the track!
      if (bull.def.chaseRiders) {
        if (targetPos) {
          const dx = targetPos.x - bull.pos.x;
          const dz = targetPos.z - bull.pos.z;
          const len = Math.hypot(dx, dz) || 1;
          const spd = bull.def.chargeSpeed || 18.5;
          bull.dir.set(dx / len, 0, dz / len);
          bull.yaw = Math.atan2(bull.dir.x, bull.dir.z);
          bull.state = 'charge';
          bull.pos.x = Math.max(bnd.minX, Math.min(bnd.maxX, bull.pos.x + bull.dir.x * spd * dt));
          bull.pos.z = Math.max(bnd.minZ, Math.min(bnd.maxZ, bull.pos.z + bull.dir.z * spd * dt));

          if (playersMap && bull.hitCooldown <= 0) {
            for (const pl of playersMap.values()) {
              if (!pl.body || pl.koTimer > 0) continue;
              const d = Math.hypot(pl.body.position.x - bull.pos.x, pl.body.position.z - bull.pos.z);
              if (d < 2.25 && Math.abs(pl.body.position.y - bull.pos.y) < 2.6) {
                const v = this.getPlayerVehicle(pl.id);
                if (this.powerUps.hasShield(pl.id)) {
                  this.powerUps.getState(pl.id).shieldTimer = 0;
                  onHazardEvent?.({ type: 'powerup_blocked', playerId: pl.id, reason: 'Shield blocked the Chasing Bull!' });
                } else {
                  if (v) {
                    v.speed = -8;
                    v.vy = 6.5;
                    v.grounded = false;
                  } else {
                    pl.body.velocity.x += bull.dir.x * 22;
                    pl.body.velocity.y = Math.max(pl.body.velocity.y, 8.5);
                    pl.body.velocity.z += bull.dir.z * 22;
                  }
                  onHazardEvent?.({ type: 'bull_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: 22 });
                }
                bull.hitCooldown = 1.25;
                break;
              }
            }
          }
        } else {
          bull.state = 'patrol';
        }
        continue;
      }

      if (bull.state === 'patrol') {
        const dxHome = bull.def.homePos[0] - bull.pos.x;
        const dzHome = bull.def.homePos[2] - bull.pos.z;
        const dHome = Math.hypot(dxHome, dzHome);
        if (dHome > 0.5) {
          bull.pos.x += (dxHome / dHome) * 5.0 * dt;
          bull.pos.z += (dzHome / dHome) * 5.0 * dt;
          bull.yaw = Math.atan2(dxHome, dzHome);
        }
        if (targetPos) {
          bull.state = 'telegraph';
          bull.timer = 0.48;
          const dx = targetPos.x - bull.pos.x;
          const dz = targetPos.z - bull.pos.z;
          const len = Math.hypot(dx, dz) || 1;
          bull.dir.set(dx / len, 0, dz / len);
          bull.yaw = Math.atan2(bull.dir.x, bull.dir.z);
          onHazardEvent?.({ type: 'bull_charge', bullId: bull.def.id });
        }
      } else if (bull.state === 'telegraph') {
        bull.timer -= dt;
        if (targetPos) {
          const dx = targetPos.x - bull.pos.x;
          const dz = targetPos.z - bull.pos.z;
          const len = Math.hypot(dx, dz) || 1;
          bull.dir.set(dx / len, 0, dz / len);
          bull.yaw = Math.atan2(bull.dir.x, bull.dir.z);
        }
        if (bull.timer <= 0) {
          bull.state = 'charge';
          bull.timer = 1.65;
        }
      } else if (bull.state === 'charge') {
        bull.timer -= dt;
        const spd = bull.def.chargeSpeed || 19.0;
        bull.pos.x = Math.max(bnd.minX, Math.min(bnd.maxX, bull.pos.x + bull.dir.x * spd * dt));
        bull.pos.z = Math.max(bnd.minZ, Math.min(bnd.maxZ, bull.pos.z + bull.dir.z * spd * dt));

        if (playersMap && bull.hitCooldown <= 0) {
          for (const pl of playersMap.values()) {
            if (!pl.body || pl.koTimer > 0) continue;
            const d = Math.hypot(pl.body.position.x - bull.pos.x, pl.body.position.z - bull.pos.z);
            if (d < 2.0 && Math.abs(pl.body.position.y - bull.pos.y) < 2.4) {
              if (this.powerUps.hasShield(pl.id)) {
                this.powerUps.getState(pl.id).shieldTimer = 0;
                onHazardEvent?.({ type: 'powerup_blocked', playerId: pl.id, reason: 'Shield deflected the Raging Bull!' });
              } else {
                pl.body.velocity.x += bull.dir.x * 26;
                pl.body.velocity.y = Math.max(pl.body.velocity.y, 9.5);
                pl.body.velocity.z += bull.dir.z * 26;
                onHazardEvent?.({ type: 'bull_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: 22 });
              }
              bull.hitCooldown = 0.85;
              bull.state = 'cooldown';
              bull.timer = 0.95;
              break;
            }
          }
        }

        if (bull.hitCooldown <= 0) {
          for (const cb of cargoList) {
            const d = Math.hypot(cb.position.x - bull.pos.x, cb.position.z - bull.pos.z);
            if (d < 2.45 && Math.abs(cb.position.y - bull.pos.y) < 2.5) {
              const tk = teamOf(cb);
              cb.velocity.x += bull.dir.x * 13.5;
              cb.velocity.y += 3.2;
              cb.velocity.z += bull.dir.z * 13.5;
              cb.angularVelocity.z += (Math.random() - 0.5) * 7.5;
              bullCargoHits++;
              directCargoDamage += 20;
              bullHitsByTeam[tk]++;
              directDamageByTeam[tk] += 20;
              bull.hitCooldown = 0.9;
              bull.state = 'cooldown';
              bull.timer = 1.05;
              onHazardEvent?.({ type: 'bull_hit', target: 'cargo', team: tk, damage: 20 });
              break;
            }
          }
        }

        if (bull.timer <= 0) {
          bull.state = 'cooldown';
          bull.timer = 0.95;
        }
      } else if (bull.state === 'cooldown') {
        bull.timer -= dt;
        if (bull.timer <= 0) bull.state = 'patrol';
      }
    }

    // 6. Farting Cats (knockback + VISION BLUR event!)
    for (const cat of this.catEntries) {
      if (!cat.alive) {
        cat.puffing = false;
        continue;
      }
      const interval = cat.def.interval || 3.8;
      const puffDur = cat.def.puffDuration || 1.5;
      cat.timer = (cat.timer + dt) % interval;
      const wasPuffing = cat.puffing;
      cat.puffing = cat.timer < puffDur;
      if (cat.puffing && !wasPuffing) {
        onHazardEvent?.({ type: 'cat_fart', catId: cat.def.id });
      }
      if (cat.puffing) {
        const cx = cat.def.pos[0] + cat.def.facing[0] * 1.8;
        const cy = cat.def.pos[1] + 0.5;
        const cz = cat.def.pos[2] + cat.def.facing[2] * 1.8;
        const r = cat.def.radius || 4.8;
        const f = cat.def.force || 19;

        if (playersMap) {
          const nowMs = Date.now();
          for (const pl of playersMap.values()) {
            if (!pl.body || pl.koTimer > 0) continue;
            const d = Math.hypot(pl.body.position.x - cx, pl.body.position.z - cz);
            if (d < r && Math.abs(pl.body.position.y - cy) < 2.8) {
              if (!this.powerUps.hasShield(pl.id)) {
                pl.body.velocity.x += cat.def.facing[0] * f * dt * 1.4;
                pl.body.velocity.z += (cat.def.facing[2] * f + 6) * dt;
                const lastBlur = cat.blurCooldowns.get(pl.id) || 0;
                if (nowMs - lastBlur > 2200) {
                  cat.blurCooldowns.set(pl.id, nowMs);
                  onHazardEvent?.({ type: 'cat_fart_blur', playerId: pl.id, duration: 3.2, damage: 8 });
                }
              }
            }
          }
        }
        for (const cb of cargoList) {
          const d = Math.hypot(cb.position.x - cx, cb.position.z - cz);
          if (d < r + 0.6 && Math.abs(cb.position.y - cy) < 3.0) {
            cb.applyForce(new CANNON.Vec3(cat.def.facing[0] * f * 2.2, 2.0, cat.def.facing[2] * f * 2.2));
            cb.torque.z += cat.def.facing[0] * 14;
          }
        }
      }
    }

    // 7. LASER-EYED CAPYBARAS
    for (const capy of this.capybaraEntries) {
      if (!capy.alive) {
        capy.firing = false;
        continue;
      }
      if (capy.def?.scriptedOnly) continue;
      if (capy.hitCooldown > 0) capy.hitCooldown -= dt;
      const interval = capy.def.interval || 4.0;
      const beamDur = capy.def.beamDuration || 1.5;
      capy.timer = (capy.timer + dt) % interval;
      const wasFiring = capy.firing;
      capy.firing = capy.timer < beamDur;
      if (capy.firing && !wasFiring) {
        onHazardEvent?.({ type: 'capybara_laser', capyId: capy.def.id });
      }
      if (capy.firing) {
        capy.sweepAngle = Math.sin((capy.timer / beamDur) * Math.PI * 2) * 0.35;
        const baseYaw = Math.atan2(capy.def.facing[0], capy.def.facing[2]) + capy.sweepAngle;
        const bx = Math.sin(baseYaw);
        const bz = Math.cos(baseYaw);
        const range = capy.def.range || 11.5;

        const pointHitsBeam = (pos) => {
          const rx = pos.x - capy.def.pos[0];
          const rz = pos.z - capy.def.pos[2];
          const proj = rx * bx + rz * bz;
          if (proj < 0.5 || proj > range || Math.abs(pos.y - (capy.def.pos[1] + 0.6)) > 2.2) return false;
          const perp = Math.abs(rx * bz - rz * bx);
          return perp < 1.1;
        };

        if (playersMap && capy.hitCooldown <= 0) {
          for (const pl of playersMap.values()) {
            if (!pl.body || pl.koTimer > 0) continue;
            if (pointHitsBeam(pl.body.position)) {
              if (this.powerUps.hasShield(pl.id)) {
                this.powerUps.getState(pl.id).shieldTimer = 0;
                onHazardEvent?.({ type: 'powerup_blocked', playerId: pl.id, reason: 'Shield deflected Capybara Laser!' });
              } else {
                pl.body.velocity.x += bx * 18;
                pl.body.velocity.y = Math.max(pl.body.velocity.y, 6.5);
                pl.body.velocity.z += bz * 18;
                onHazardEvent?.({ type: 'laser_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: 16 });
              }
              capy.hitCooldown = 0.7;
              break;
            }
          }
        }
        if (capy.hitCooldown <= 0) {
          for (const cb of cargoList) {
            if (pointHitsBeam(cb.position)) {
              const tk = teamOf(cb);
              cb.velocity.x += bx * 8.5;
              cb.velocity.z += bz * 8.5;
              directCargoDamage += 14;
              directDamageByTeam[tk] += 14;
              capy.hitCooldown = 0.85;
              onHazardEvent?.({ type: 'laser_hit', target: 'cargo', team: tk, damage: 14 });
              break;
            }
          }
        }
      }
    }

    // 8. MEDITATING PANDAS THROWING MOMOS
    for (const panda of this.pandaEntries) {
      if (!panda.alive) continue;
      panda.timer -= dt;
      if (panda.timer <= 0 && playersMap) {
        let target = null;
        let bestD = panda.def.range || 18;
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const d = Math.hypot(pl.body.position.x - panda.def.pos[0], pl.body.position.z - panda.def.pos[2]);
          if (d < bestD && Math.abs(pl.body.position.y - panda.def.pos[1]) < 4.5) {
            bestD = d;
            target = pl.body.position;
          }
        }
        if (target) {
          const dx = target.x - panda.def.pos[0];
          const dz = target.z - panda.def.pos[2];
          const len = Math.hypot(dx, dz) || 1;
          const spd = panda.def.momoSpeed || 15.0;
          this.momoProjectiles.push({
            id: `momo_${this.nextMomoId++}`,
            pos: new CANNON.Vec3(panda.def.pos[0], panda.def.pos[1] + 0.3, panda.def.pos[2]),
            vel: new CANNON.Vec3((dx / len) * spd, 2.2, (dz / len) * spd),
            ttl: 2.6
          });
          panda.timer = panda.def.interval || 2.6;
        } else {
          panda.timer = 0.6;
        }
      }
    }

    // Update flying Momo projectiles
    for (let i = this.momoProjectiles.length - 1; i >= 0; i--) {
      const m = this.momoProjectiles[i];
      m.ttl -= dt;
      m.vel.y -= 5.5 * dt;
      m.pos.x += m.vel.x * dt;
      m.pos.y += m.vel.y * dt;
      m.pos.z += m.vel.z * dt;
      if (m.ttl <= 0) {
        this.momoProjectiles.splice(i, 1);
        continue;
      }
      let hit = false;
      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const d = Math.hypot(pl.body.position.x - m.pos.x, pl.body.position.z - m.pos.z);
          if (d < 1.35 && Math.abs(pl.body.position.y - m.pos.y) < 1.8) {
            if (!this.powerUps.hasShield(pl.id)) {
              pl.body.velocity.x += m.vel.x * 0.85;
              pl.body.velocity.y = Math.max(pl.body.velocity.y, 4.5);
              pl.body.velocity.z += m.vel.z * 0.85;
              onHazardEvent?.({ type: 'momo_hit', target: 'player', playerId: pl.id, playerName: pl.name, damage: 12 });
            }
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const cb of cargoList) {
          const d = Math.hypot(cb.position.x - m.pos.x, cb.position.z - m.pos.z);
          if (d < 1.65 && Math.abs(cb.position.y - m.pos.y) < 1.9) {
            const tk = teamOf(cb);
            cb.velocity.x += m.vel.x * 0.4;
            cb.velocity.z += m.vel.z * 0.4;
            directCargoDamage += 8;
            directDamageByTeam[tk] += 8;
            onHazardEvent?.({ type: 'momo_hit', target: 'cargo', team: tk, damage: 8 });
            hit = true;
            break;
          }
        }
      }
      if (hit) this.momoProjectiles.splice(i, 1);
    }

    // 9. SUBWAY SURFER RUSHING TRAINS (Walkable moving roofs + dangerous front/sides/undercarriage)
    for (const tr of this.trainEntries) {
      if (tr.hitCooldown > 0) tr.hitCooldown -= dt;
      const prevZ = tr.z;
      tr.z += tr.def.speed * dt;
      let wrapped = false;
      if (tr.z > tr.def.endZ) {
        tr.z = tr.def.startZ;
        wrapped = true;
      }
      const trainDz = wrapped ? 0 : (tr.z - prevZ);
      const trainY = tr.def.y ?? 1.4;
      const halfH = 1.3;
      const roofY = trainY + halfH; // 2.7m top surface
      const halfL = (tr.def.length || 14) * 0.5;

      // Keep KINEMATIC physics body synchronized with visual train position
      if (tr.body) {
        tr.body.position.set(tr.def.laneX, trainY, tr.z);
        tr.body.velocity.set(0, 0, tr.def.speed);
      }

      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const p = pl.body.position;
          const dx = p.x - tr.def.laneX;
          const dz = p.z - tr.z;
          const onFootprint = Math.abs(dx) <= 1.75 && Math.abs(dz) <= halfL + 0.35;

          // Walkable top roof surface: player stands/runs/jumps on roof and moves WITH the train (zero damage!)
          if (onFootprint && p.y >= roofY + 0.22 && p.y <= roofY + 1.65 && pl.body.velocity.y <= 3.5) {
            if (p.y < roofY + 0.72) {
              p.y = roofY + 0.72;
            }
            if (pl.body.velocity.y < 0) {
              pl.body.velocity.y = 0;
            }
            p.z += trainDz;
            pl.lastGroundedMs = Date.now();
            pl.jumpsUsed = 0;
            pl.onTrainRoofId = tr.def.id;
            continue;
          }

          // Dangerous front, sides, and undercarriage (push cleanly outside geometry so player never gets stuck)
          if (
            tr.hitCooldown <= 0 &&
            Math.abs(dx) < 1.95 &&
            Math.abs(dz) < halfL &&
            p.y < roofY + 0.18 &&
            p.y > trainY - 1.5
          ) {
            const pushSign = dx >= 0 ? 1 : -1;
            p.x = tr.def.laneX + pushSign * 2.15;
            pl.body.velocity.x = pushSign * 14;
            pl.body.velocity.y = Math.max(pl.body.velocity.y, 9.5);
            pl.body.velocity.z += 22;
            tr.hitCooldown = 0.55;
            onHazardEvent?.({ type: 'train_hit', playerId: pl.id, playerName: pl.name, damage: 25 });
            break;
          }
        }
      }
      if (tr.hitCooldown <= 0) {
        for (const cb of cargoList) {
          const p = cb.position;
          if (Math.abs(p.x - tr.def.laneX) < 2.3 && Math.abs(p.z - tr.z) < halfL && Math.abs(p.y - (tr.def.y ?? 1.4)) < 2.4) {
            const tk = teamOf(cb);
            cb.velocity.z += 16;
            cb.velocity.y += 4;
            directCargoDamage += 25;
            directDamageByTeam[tk] += 25;
            tr.hitCooldown = 0.8;
            onHazardEvent?.({ type: 'train_hit', target: 'cargo', team: tk, damage: 25 });
            break;
          }
        }
      }
    }

    // 10. WATER RAPIDS (Buoyancy + Swimming + River Current)
    for (const wz of this.levelData?.waterZones || []) {
      const b = wz.bounds || {
        minX: wz.pos[0] - wz.size[0] / 2, maxX: wz.pos[0] + wz.size[0] / 2,
        minY: wz.pos[1] - wz.size[1] / 2 - 1.0, maxY: wz.pos[1] + wz.size[1] / 2 + 1.0,
        minZ: wz.pos[2] - wz.size[2] / 2, maxZ: wz.pos[2] + wz.size[2] / 2
      };
      const surfY = wz.surfaceY ?? (wz.pos ? wz.pos[1] + 0.3 : 0.3);
      const cur = wz.current || wz.flowForce || [0, 0, 0];
      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || this.isPlayerDriving(pl.id)) continue;
          const p = pl.body.position;
          if (p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ && p.y <= surfY + 0.5 && p.y >= b.minY) {
            const submerge = Math.max(0, surfY - p.y);
            pl.body.velocity.y += (submerge * 28 + 14) * dt;
            pl.body.velocity.y *= 0.88;
            pl.body.velocity.x += (cur[0] || 0) * dt;
            pl.body.velocity.z += (cur[2] || 0) * dt;
            pl.inWater = true;
          } else {
            pl.inWater = false;
          }
        }
      }
      for (const cb of cargoList) {
        const p = cb.position;
        if (p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ && p.y <= surfY + 0.4 && p.y >= b.minY) {
          const submerge = Math.max(0, surfY - p.y);
          cb.applyForce(new CANNON.Vec3((cur[0] || 0) * cb.mass, (submerge * 32 + 18) * cb.mass, (cur[2] || 0) * cb.mass));
        }
      }
    }

    // 11. DRIVABLE VEHICLES (REAL GRAVITY & EDGE FALL-OFF — ZERO FLOATING LOOPHOLE!)
    const fallLimit = this.levelData?.fallLimitY ?? -12;
    for (const v of this.vehicleEntries) {
      const isBoat = v.def.kind === 'boat';
      const isPig = v.def.kind === 'pig';
      const halfH = (v.def.size?.[1] || 1.2) * 0.5;
      const driver = v.driverId && playersMap ? playersMap.get(v.driverId) : null;

      let vx = 0;
      let vz = 0;
      if (driver && driver.input && v.grounded) {
        const throttle = -(driver.input.moveZ || 0);
        const steer = -(driver.input.moveX || 0);
        const boostMult = this.powerUps.getSpeedMultiplier(driver.id);
        const maxSpd = (v.def.maxSpeed || 19.0) * boostMult;
        const targetSpd = throttle * (driver.input.sprint ? maxSpd * 1.25 : maxSpd);
        v.speed += (targetSpd - v.speed) * Math.min(1, (isPig ? 7.5 : 5.5) * dt);
        if (Math.abs(v.speed) > 0.25 || isPig) {
          v.yaw += steer * (v.def.turnSpeed || (isPig ? 2.5 : 2.1)) * dt * (v.speed >= -0.1 ? 1 : -1);
        }
        if (isPig && driver.input.jump) {
          v.vy = 12.6;
          v.grounded = false;
        }
        vx = Math.sin(v.yaw) * v.speed;
        vz = Math.cos(v.yaw) * v.speed;
      } else if (!v.grounded) {
        // Carry horizontal momentum while jumping or falling (light air-steer for Pigs!)
        if (isPig && driver && driver.input) {
          const steer = -(driver.input.moveX || 0);
          v.yaw += steer * 1.35 * dt;
        }
        vx = Math.sin(v.yaw) * v.speed;
        vz = Math.cos(v.yaw) * v.speed;
      } else {
        v.speed *= Math.max(0, 1 - 4.5 * dt);
        vx = Math.sin(v.yaw) * v.speed;
        vz = Math.cos(v.yaw) * v.speed;
      }

      let nextX = v.body.position.x + vx * dt;
      let nextZ = v.body.position.z + vz * dt;

      // Smooth MTV (Minimum Translation Vector) barrier & moving-gate depenetration (NEVER gets stuck!)
      const vehHalfX = (v.def.size[0] || 1.8) * 0.42;
      const vehHalfZ = (v.def.size[2] || 2.6) * 0.34;
      const vehBottom = v.body.position.y - halfH;

      const resolveBoxObstacle = (ox, oy, oz, sx, sy, sz) => {
        const hwX = sx * 0.5 + vehHalfX;
        const hwZ = sz * 0.5 + vehHalfZ;
        const wallTop = oy + sy * 0.5;
        if (vehBottom >= wallTop - 0.14 || Math.abs(v.body.position.y - oy) >= 2.4) return;
        const dx = nextX - ox;
        const dz = nextZ - oz;
        const penX = hwX - Math.abs(dx);
        const penZ = hwZ - Math.abs(dz);
        if (penX > 0 && penZ > 0) {
          // Push cleanly outside along the shortest axis so vehicles slide instead of locking up!
          if (penX < penZ) {
            nextX += (dx >= 0 ? 1 : -1) * (penX + 0.08);
            vx *= 0.25;
            v.speed *= 0.68;
          } else {
            nextZ += (dz >= 0 ? 1 : -1) * (penZ + 0.08);
            vz *= 0.25;
            v.speed *= 0.48;
          }
        }
      };

      for (const w of this.levelData?.walls || []) {
        resolveBoxObstacle(w.pos[0], w.pos[1], w.pos[2], w.size[0], w.size[1], w.size[2]);
      }
      for (const mp of this.movingEntries) {
        if (!mp.def.isObstacle) continue;
        resolveBoxObstacle(mp.body.position.x, mp.body.position.y, mp.body.position.z, mp.def.size[0], mp.def.size[1], mp.def.size[2]);
      }
      // Gentle vehicle-vs-vehicle separation so cars & pigs never lock together on bump!
      for (const other of this.vehicleEntries) {
        if (other === v) continue;
        const odx = nextX - other.body.position.x;
        const odz = nextZ - other.body.position.z;
        const minDist = (vehHalfX + (other.def.size[0] || 1.8) * 0.42) * 0.95;
        const d = Math.hypot(odx, odz);
        if (d > 0.001 && d < minDist && Math.abs(v.body.position.y - other.body.position.y) < 1.5) {
          const push = (minDist - d) * 0.65;
          nextX += (odx / d) * push;
          nextZ += (odz / d) * push;
        }
      }

      // Check real platform/bridge/water support under the vehicle (NO artificial X clamp!)
      const supportY = this._getGroundSupportY(nextX, nextZ, v.body.position.y, isBoat);
      let nextY = v.body.position.y;

      if (supportY !== null && nextY + v.vy * dt <= supportY + halfH + 0.08) {
        nextY = supportY + halfH;
        v.vy = 0;
        v.grounded = true;
      } else {
        v.grounded = false;
        v.vy -= 22 * dt; // Real gravity!
        nextY += v.vy * dt;
      }

      v.body.position.set(nextX, nextY, nextZ);
      v.body.quaternion.setFromEuler(0, v.yaw, 0);
      v.body.velocity.set(vx, v.vy, vz);

      // Keep driver seated inside cab or riding on top of Pig!
      if (driver && driver.body) {
        const seatFwd = isPig ? 0.05 : 0.9;
        const seatUp = isPig ? 1.15 : 0.85;
        const cabX = v.body.position.x + Math.sin(v.yaw) * seatFwd;
        const cabZ = v.body.position.z + Math.cos(v.yaw) * seatFwd;
        driver.body.position.set(cabX, v.body.position.y + seatUp, cabZ);
        driver.body.velocity.set(vx, v.vy, vz);
        driver.yaw = v.yaw;
      }

      // Vehicle fell off the stage! Respawn cleanly & notify!
      if (v.body.position.y < fallLimit) {
        const fellDriverId = v.driverId;
        let respawnPos = v.def.pos;
        if ((this.levelData?.isCarRace || this.levelData?.isPigRace) && this.levelData.checkpoints?.length) {
          // Respawn at last passed race checkpoint
          let bestCp = this.levelData.checkpoints[0];
          for (const cp of this.levelData.checkpoints) {
            if (v.body.position.z <= cp.pos[2] + 5 && cp.pos[2] < bestCp.pos[2]) bestCp = cp;
          }
          respawnPos = [bestCp.pos[0], bestCp.pos[1] + halfH + 0.3, bestCp.pos[2]];
        }
        v.body.position.set(respawnPos[0], respawnPos[1], respawnPos[2]);
        v.body.velocity.set(0, 0, 0);
        v.speed = 0;
        v.vy = 0;
        v.yaw = Math.PI;
        v.grounded = true;

        if (!this.levelData?.isCarRace && !this.levelData?.isPigRace) {
          v.driverId = null;
          if (driver && driver.body) {
            driver.body.position.set(respawnPos[0] - 2.2, respawnPos[1] + 1.0, respawnPos[2]);
            driver.body.velocity.set(0, 0, 0);
          }
        } else if (driver && driver.body) {
          driver.body.position.set(respawnPos[0], respawnPos[1] + 0.85, respawnPos[2]);
          driver.body.velocity.set(0, 0, 0);
        }

        onHazardEvent?.({
          type: 'vehicle_fell',
          vehicleId: v.def.id,
          driverId: fellDriverId
        });
      }

      // Cargo bed magnetism (for Pickup Truck & Motor Boat, not Race Cars or Pigs)
      if (cargoBody && v.def.kind !== 'race_car' && v.def.kind !== 'pig') {
        const bedWorldX = v.body.position.x - Math.sin(v.yaw) * 1.15;
        const bedWorldY = v.body.position.y + 0.95;
        const bedWorldZ = v.body.position.z - Math.cos(v.yaw) * 1.15;
        const distToBed = Math.hypot(cargoBody.position.x - bedWorldX, cargoBody.position.z - bedWorldZ);
        const inBed = distToBed < 2.3 && Math.abs(cargoBody.position.y - bedWorldY) < 2.0;
        v.cargoLoaded = inBed;
        if (inBed && carrierCount === 0) {
          const pull = Math.min(0.65, 14 * dt);
          cargoBody.position.x += (bedWorldX - cargoBody.position.x) * pull;
          cargoBody.position.y += (bedWorldY - cargoBody.position.y) * pull;
          cargoBody.position.z += (bedWorldZ - cargoBody.position.z) * pull;
          cargoBody.velocity.x += (v.body.velocity.x - cargoBody.velocity.x) * pull;
          cargoBody.velocity.z += (v.body.velocity.z - cargoBody.velocity.z) * pull;
          cargoBody.velocity.y *= 0.7;
          cargoBody.angularVelocity.scale(0.82, cargoBody.angularVelocity);
        }
      }
    }

    // 11b. 6 New Cartoon Animal Enemies AI (Goose, Monkey, Raccoon, Chicken, Goat, Sleepy Bear)
    for (const a of this.extraAnimalEntries) {
      if (!a.alive) continue;
      a.timer += dt;
      if (a.hitCooldown > 0) a.hitCooldown = Math.max(0, a.hitCooldown - dt);
      const b = a.def.patrolBounds || { minX: -10, maxX: 10, minZ: -340, maxZ: 10 };

      // Find nearest target player
      let nearest = null;
      let nearestDist = Infinity;
      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const d = Math.hypot(pl.body.position.x - a.pos.x, pl.body.position.z - a.pos.z);
          if (d < nearestDist) { nearestDist = d; nearest = pl; }
        }
      }

      // Sleepy Bear wakes only when disturbed within aggroRadius
      if (a.def.species === 'sleepy_bear' && !a.awake) {
        if (nearest && nearestDist < (a.def.aggroRadius || 10)) {
          a.awake = true;
          onHazardEvent?.({ type: 'animal_wake', species: 'sleepy_bear', enemyName: a.def.name, pos: [a.pos.x, a.pos.y + 1, a.pos.z] });
        } else {
          continue;
        }
      }

      if (nearest && nearestDist < (a.def.aggroRadius || 22)) {
        const dx = nearest.body.position.x - a.pos.x;
        const dz = nearest.body.position.z - a.pos.z;
        const dist = Math.hypot(dx, dz) || 1;
        let moveSpeed = a.def.speed || 9.0;
        let dirX = dx / dist;
        let dirZ = dz / dist;

        // Species-distinct movement flavors
        if (a.def.species === 'chaos_chicken') {
          dirX += Math.sin(a.timer * 9.0) * 0.7;
          dirZ += Math.cos(a.timer * 7.5) * 0.4;
        } else if (a.def.species === 'giant_raccoon' && cargoBody) {
          // Raccoon darts toward cargo to nudge it!
          const cdx = cargoBody.position.x - a.pos.x;
          const cdz = cargoBody.position.z - a.pos.z;
          const cd = Math.hypot(cdx, cdz) || 1;
          if (cd < 14) { dirX = cdx / cd; dirZ = cdz / cd; }
        } else if (a.def.species === 'monkey_trouble' && a.timer > 2.4 && nearestDist < 20) {
          // Monkey tosses a banana projectile (reuses momo projectile pipe cleanly)
          a.timer = 0;
          this.momoProjectiles.push({
            id: `banana_${this.nextMomoId++}`,
            kind: 'banana',
            pos: new CANNON.Vec3(a.pos.x, a.pos.y + 1.1, a.pos.z),
            vel: new CANNON.Vec3((dx / dist) * 14, 3.2, (dz / dist) * 14),
            ttl: 2.2
          });
          onHazardEvent?.({ type: 'monkey_banana', pos: [a.pos.x, a.pos.y + 1.0, a.pos.z] });
        }

        const nLen = Math.hypot(dirX, dirZ) || 1;
        a.pos.x = Math.max(b.minX, Math.min(b.maxX, a.pos.x + (dirX / nLen) * moveSpeed * dt));
        a.pos.z = Math.max(b.minZ, Math.min(b.maxZ, a.pos.z + (dirZ / nLen) * moveSpeed * dt));
        a.yaw = Math.atan2(dirX, dirZ);

        // Contact hit on player
        if (nearestDist < 1.85 && a.hitCooldown <= 0) {
          a.hitCooldown = 1.25;
          const kb = a.def.species === 'wild_goat' ? 18 : a.def.species === 'sleepy_bear' ? 16 : 11;
          nearest.body.velocity.x += (dx / dist) * kb;
          nearest.body.velocity.z += (dz / dist) * kb;
          nearest.body.velocity.y = Math.max(nearest.body.velocity.y, 5.5);
          onHazardEvent?.({
            type: 'animal_hit',
            species: a.def.species,
            enemyName: a.def.name,
            playerId: nearest.id,
            damage: a.def.damage || 12,
            pos: [nearest.body.position.x, nearest.body.position.y + 0.8, nearest.body.position.z]
          });
        }
      }
    }

    // 11c. Cartoon Hazards (Bouncing Rubber Ducks & Harmless Smiling Cartoon Poop)
    for (const ch of this.cartoonHazardEntries) {
      if (ch.def.kind === 'rubber_duck') {
        const bp = ch.def.basePos || ch.def.pos;
        ch.pos.x = bp[0] + Math.sin(this.elapsed * (ch.def.speed || 2.0) + (ch.def.phase || 0)) * 3.8;
        ch.pos.y = bp[1] + Math.abs(Math.sin(this.elapsed * 4.2 + (ch.def.phase || 0))) * 0.65;
      }
      if (playersMap) {
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const d = Math.hypot(pl.body.position.x - ch.pos.x, pl.body.position.z - ch.pos.z);
          const lastHit = ch.hitCooldowns.get(pl.id) || 0;
          if (d < (ch.def.radius || 1.25) && this.elapsed - lastHit > 1.2) {
            ch.hitCooldowns.set(pl.id, this.elapsed);
            if (ch.def.kind === 'cartoon_poop') {
              pl.body.velocity.y = 7.8;
              pl.body.velocity.x += (Math.random() - 0.5) * 9;
              onHazardEvent?.({ type: 'poop_slip', playerId: pl.id, pos: [ch.pos.x, ch.pos.y + 0.5, ch.pos.z] });
            } else {
              pl.body.velocity.y = 6.2;
              pl.body.velocity.x += (pl.body.position.x - ch.pos.x) * 6;
              onHazardEvent?.({ type: 'duck_bounce', playerId: pl.id, pos: [ch.pos.x, ch.pos.y + 0.5, ch.pos.z] });
            }
          }
        }
      }
    }

    // 11d. Subway Surfer Overhead Signs (must SLIDE under!) & Collectible Coins
    if (playersMap && this.overheadSignEntries.length > 0) {
      for (const os of this.overheadSignEntries) {
        const sp = os.def.pos;
        for (const pl of playersMap.values()) {
          if (!pl.body || pl.koTimer > 0) continue;
          const dx = Math.abs(pl.body.position.x - sp[0]);
          const dz = Math.abs(pl.body.position.z - sp[2]);
          const lastHit = os.hitCooldowns.get(pl.id) || 0;
          if (dx < 1.7 && dz < 0.85 && this.elapsed - lastHit > 1.0) {
            // Sliding ducks safely underneath!
            if (pl.slideTimer > 0) continue;
            os.hitCooldowns.set(pl.id, this.elapsed);
            pl.body.velocity.z = 8.0;
            pl.body.velocity.y = 4.2;
            onHazardEvent?.({ type: 'overhead_sign_hit', playerId: pl.id, damage: 14, pos: [sp[0], sp[1], sp[2]] });
          }
        }
      }
    }

    if (playersMap && this.coinEntries.length > 0) {
      for (const cn of this.coinEntries) {
        if (cn.collected) continue;
        const cp = cn.def.pos;
        for (const pl of playersMap.values()) {
          if (!pl.body) continue;
          const d = Math.hypot(pl.body.position.x - cp[0], pl.body.position.z - cp[2]);
          if (d < 1.45 && Math.abs(pl.body.position.y - cp[1]) < 1.8) {
            cn.collected = true;
            pl.coins = (pl.coins || 0) + 1;
            onHazardEvent?.({ type: 'coin_collected', coinId: cn.def.id, playerId: pl.id, pos: cp });
            break;
          }
        }
      }
    }

    // 12. Power-Ups update
    if (playersMap) {
      this.powerUps.update(dt, playersMap, onHazardEvent);
    }

    // 13. Wind & Slippery zones + Noodle/Aquarium slosh (independently per active team cargo!)
    const envByTeam = {
      red: { windVec: new CANNON.Vec3(0, 0, 0), windStrength: 0, isSlippery: false },
      blue: { windVec: new CANNON.Vec3(0, 0, 0), windStrength: 0, isSlippery: false }
    };

    for (const cb of cargoList) {
      const tk = teamOf(cb);
      const tEnv = envByTeam[tk];
      const p = cb.position;

      for (const wz of this.levelData?.windZones || []) {
        const b = wz.bounds || {
          minX: wz.pos[0] - wz.size[0] / 2, maxX: wz.pos[0] + wz.size[0] / 2,
          minY: wz.pos[1] - wz.size[1] / 2, maxY: wz.pos[1] + wz.size[1] / 2,
          minZ: wz.pos[2] - wz.size[2] / 2, maxZ: wz.pos[2] + wz.size[2] / 2
        };
        if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && p.z >= b.minZ && p.z <= b.maxZ) {
          if (wz.force) {
            tEnv.windVec.x += wz.force[0];
            tEnv.windVec.y += wz.force[1];
            tEnv.windVec.z += wz.force[2];
            tEnv.windStrength += Math.hypot(wz.force[0], wz.force[2]) * 0.12;
          } else {
            const gust = (Math.sin(this.elapsed * (wz.gustSpeed || 1.5)) * 0.5 + 0.5) * (wz.gustForce || 0);
            const total = (wz.baseForce || 8) + gust;
            tEnv.windVec.x += wz.direction[0] * total;
            tEnv.windVec.y += wz.direction[1] * total;
            tEnv.windVec.z += wz.direction[2] * total;
            tEnv.windStrength += total * 0.12;
          }
        }
      }

      for (const sz of this.levelData?.slipperyZones || []) {
        const b = sz.bounds || {
          minX: sz.pos[0] - sz.size[0] / 2, maxX: sz.pos[0] + sz.size[0] / 2,
          minY: sz.pos[1] - sz.size[1] / 2, maxY: sz.pos[1] + sz.size[1] / 2,
          minZ: sz.pos[2] - sz.size[2] / 2, maxZ: sz.pos[2] + sz.size[2] / 2
        };
        if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && p.z >= b.minZ && p.z <= b.maxZ) {
          tEnv.isSlippery = true;
        }
      }

      if (this.activeChaosEvent) {
        const evId = this.activeChaosEvent.id;
        if (evId === 'wind_gust' || evId === 'twilight_shift') {
          const dir = Math.sin(this.elapsed * 0.6) >= 0 ? 1 : -1;
          const f = evId === 'wind_gust' ? 22 : 14;
          tEnv.windVec.x += dir * f;
          tEnv.windStrength += 2.2;
        } else if (evId === 'slippery_floors') {
          tEnv.isSlippery = true;
        } else if (evId === 'seagull_swarm') {
          if (Math.sin(this.elapsed * 3.8) > 0.92) {
            cb.applyForce(new CANNON.Vec3(Math.cos(this.elapsed * 5) * 18, 4, Math.sin(this.elapsed * 4) * 10));
          }
        }
      }

      if (tEnv.windVec.lengthSquared() > 0.01) cb.applyForce(tEnv.windVec);

      if (cb.userData?.objectType === 'aquarium' || cb.userData?.objectType === 'noodle_bowl') {
        const speed = cb.velocity.length();
        if (speed > 0.5) {
          const slosh = cb.userData.objectType === 'noodle_bowl' ? 2.8 : 2.2;
          cb.torque.z += Math.sin(this.elapsed * 5.2) * speed * slosh;
          cb.torque.x += Math.cos(this.elapsed * 4.7) * speed * (slosh * 0.75);
        }
      }
    }

    if (playersMap) {
      for (const pl of playersMap.values()) {
        if (!pl.body) continue;
        const pEnv = envByTeam[pl.team === 'blue' ? 'blue' : 'red'];
        if (pEnv.windVec.lengthSquared() > 0.01) {
          pl.body.applyForce(pEnv.windVec.scale(0.18));
        }
      }
    }

    return {
      windVec: envByTeam.red.windVec,
      windStrength: envByTeam.red.windStrength,
      isSlippery: envByTeam.red.isSlippery,
      envByTeam,
      bullCargoHits,
      directCargoDamage,
      bullHitsByTeam,
      directDamageByTeam,
      activeChaosEvent: this.activeChaosEvent
        ? { ...this.activeChaosEvent, remaining: Math.max(0, Math.round(this.chaosEventTimer * 10) / 10) }
        : null,
      chaosEventChanged
    };
  }

  _startChaosEvent(ev) {
    this.activeChaosEvent = ev;
    this.chaosEventTimer = ev.duration;
    if (ev.id === 'low_gravity') this.physics.setGravity(-7.5);
    else if (ev.id === 'turbo_platforms') this.platformSpeedMult = 1.65;
  }

  _endChaosEvent() {
    this.activeChaosEvent = null;
    this.chaosEventTimer = 0;
    this.nextChaosCooldown = 7 + this._randChaos() * 5;
    this.physics.setGravity(-18);
    this.platformSpeedMult = 1.0;
  }

  getDynamicObstacleStates() {
    return {
      moving: this.movingEntries.map((e) => ({
        id: e.def.id,
        p: [Math.round(e.body.position.x * 100) / 100, Math.round(e.body.position.y * 100) / 100, Math.round(e.body.position.z * 100) / 100]
      })),
      swinging: this.swingEntries.map((e) => ({
        id: e.def.id,
        p: [Math.round(e.body.position.x * 100) / 100, Math.round(e.body.position.y * 100) / 100, Math.round(e.body.position.z * 100) / 100],
        q: [Math.round(e.body.quaternion.x * 1000) / 1000, Math.round(e.body.quaternion.y * 1000) / 1000, Math.round(e.body.quaternion.z * 1000) / 1000, Math.round(e.body.quaternion.w * 1000) / 1000]
      })),
      crumbling: this.crumblingEntries.map((e) => ({ id: e.def.id, s: e.state, y: Math.round(e.body.position.y * 100) / 100 })),
      grannies: this.grannyEntries.map((g) => ({
        id: g.def.id,
        p: [Math.round(g.pos.x * 100) / 100, Math.round(g.pos.y * 100) / 100, Math.round(g.pos.z * 100) / 100],
        yaw: Math.round(g.yaw * 100) / 100,
        swing: g.swingTimer > 0,
        hp: g.hp,
        maxHp: g.maxHp,
        alive: g.alive,
        isBoss: Boolean(g.isBoss),
        bossState: g.bossState || null,
        attackType: g.bossAttackType || null
      })),
      boss: (() => {
        const b = this.grannyEntries.find((g) => g.isBoss);
        if (!b) return null;
        return {
          id: b.def.id,
          name: b.def.name || 'GIANT BOSS GRANNY 👵👑',
          hp: b.hp,
          maxHp: b.maxHp,
          pct: Math.max(0, Math.round((b.hp / Math.max(1, b.maxHp)) * 100)),
          state: b.bossState,
          attackType: b.bossAttackType,
          active: b.alive && b.bossState !== 'idle',
          defeated: !b.alive || b.bossState === 'defeated',
          scale: b.def.scale || 2.3
        };
      })(),
      bulls: this.bullEntries.map((b) => ({
        id: b.def.id,
        p: [Math.round(b.pos.x * 100) / 100, Math.round(b.pos.y * 100) / 100, Math.round(b.pos.z * 100) / 100],
        yaw: Math.round(b.yaw * 100) / 100,
        s: b.state,
        hp: b.hp,
        maxHp: b.maxHp,
        alive: b.alive
      })),
      cats: this.catEntries.map((c) => ({ id: c.def.id, puff: c.puffing, hp: c.hp, maxHp: c.maxHp, alive: c.alive })),
      capybaras: this.capybaraEntries.map((c) => ({ id: c.def.id, fire: c.firing, angle: Math.round(c.sweepAngle * 100) / 100, hp: c.hp, maxHp: c.maxHp, alive: c.alive })),
      pandas: this.pandaEntries.map((p) => ({ id: p.def.id, hp: p.hp, maxHp: p.maxHp, alive: p.alive })),
      momos: this.momoProjectiles.map((m) => ({
        id: m.id,
        p: [Math.round(m.pos.x * 100) / 100, Math.round(m.pos.y * 100) / 100, Math.round(m.pos.z * 100) / 100]
      })),
      trains: this.trainEntries.map((tr) => ({ id: tr.def.id, z: Math.round(tr.z * 100) / 100 })),
      vehicles: this.vehicleEntries.map((v) => ({
        id: v.def.id,
        kind: v.def.kind || 'truck',
        p: [Math.round(v.body.position.x * 100) / 100, Math.round(v.body.position.y * 100) / 100, Math.round(v.body.position.z * 100) / 100],
        yaw: Math.round(v.yaw * 100) / 100,
        driverId: v.driverId,
        loaded: v.cargoLoaded
      })),
      powerUps: this.powerUps.serialize(),
      extraAnimals: this.extraAnimalEntries.map((a) => ({
        id: a.def.id,
        species: a.def.species,
        p: [Math.round(a.pos.x * 100) / 100, Math.round(a.pos.y * 100) / 100, Math.round(a.pos.z * 100) / 100],
        yaw: Math.round(a.yaw * 100) / 100,
        awake: a.awake,
        hp: a.hp,
        maxHp: a.maxHp,
        alive: a.alive
      })),
      cartoonHazards: this.cartoonHazardEntries.map((ch) => ({
        id: ch.def.id,
        kind: ch.def.kind,
        p: [Math.round(ch.pos.x * 100) / 100, Math.round(ch.pos.y * 100) / 100, Math.round(ch.pos.z * 100) / 100]
      })),
      coins: this.coinEntries.map((c) => ({ id: c.def.id, collected: c.collected })),
      aliveEnemies: this.getAliveEnemyCount()
    };
  }

  getSectionForZ(z) {
    if (!this.levelData?.sections) return { id: 1, name: 'Start', hint: '' };
    for (const s of this.levelData.sections) {
      if (z <= s.startZ && z >= s.endZ) return s;
    }
    return this.levelData.sections[this.levelData.sections.length - 1];
  }

  clear() {
    this.movingEntries = [];
    this.swingEntries = [];
    this.crumblingEntries = [];
    this.grannyEntries = [];
    this.bullEntries = [];
    this.catEntries = [];
    this.capybaraEntries = [];
    this.pandaEntries = [];
    this.momoProjectiles = [];
    this.vehicleEntries = [];
    this.trainEntries = [];
    this.extraAnimalEntries = [];
    this.cartoonHazardEntries = [];
    this.overheadSignEntries = [];
    this.coinEntries = [];
    this.powerUps.loadPads([]);
    this.sectionBodies.clear();
    this.endlessGen = null;
    this.activeChaosEvent = null;
    this.platformSpeedMult = 1.0;
  }
}
