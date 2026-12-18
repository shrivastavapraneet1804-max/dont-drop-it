import * as CANNON from 'cannon-es';
import { PhysicsEngine, COLLISION_GROUPS } from '../public/js/PhysicsEngine.js';
import { LevelManager } from '../public/js/levels/LevelManager.js';
import { RpsShowdownController } from '../public/js/levels/RockPaperScissors.js';
import { CarryPhysics } from '../public/js/physics/CarryPhysics.js';
import { StabilitySystem } from '../public/js/physics/StabilitySystem.js';
import { DurabilitySystem } from '../public/js/physics/DurabilitySystem.js';
import { CombatSystem, getAllowedWeaponsForMode, getDefaultWeaponForMode } from '../public/js/physics/CombatSystem.js';
import { createObjectPhysicsBody, getObjectSpec } from '../public/js/objects/ObjectFactory.js';
import { PizzaStackPhysics } from '../public/js/objects/PizzaStack.js';
import { GrandpaSleepSystem } from '../public/js/objects/Grandpa.js';

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 4;

/**
 * Server-Authoritative Fixed-Step 3D Physics Simulation for a Room (v7).
 * Features:
 *  - Bounded fixed-timestep accumulator (60 Hz physics, 20 Hz snapshots with seq & server timestamp)
 *  - Dual-Team Independent Objectives (Team Red vs Team Blue) inside ONE shared Cannon-es world
 *  - Full Reconnection support (reconnectPlayer without resetting match)
 *  - Synchronized Random Modifiers (low_gravity, strong_wind, slippery_floors, heavy_cargo, etc.)
 *  - Strict Input & Weapon Validation with monotonic weaponSeq
 *  - All modes: Glass Run, Pizza Panic, Grandpa Express, Random Chaos, Protect Donut,
 *    Giant Noodles, Car Race, Protect Grandpa, Toilet Paper Delivery (+ Grandpa Restroom Finale),
 *    Subway Surfer Express (+ Slide mechanic), Endless Climb
 */
export class AuthoritativeSimulation {
  constructor(roomCode, mode, difficulty, playersList, callbacks = {}, options = {}) {
    this.roomCode = roomCode;
    this.mode = mode;
    this.difficulty = difficulty;
    this.subLevel = [1, 2, 3, 4, 5].includes(Number(options.subLevel)) ? Number(options.subLevel) : 1;
    this.hazardOptions = options.hazardOptions || null;
    this.modifier = options.modifier || { id: 'none', name: 'Standard Rules', icon: '⚖️' };
    this.roundId = options.roundId || `rnd_${roomCode}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    this.roundInfo = options.roundInfo || null;
    this.tournamentState = options.tournamentState || null;
    this.seed = Number.isFinite(options.seed) ? options.seed : Math.floor(Math.random() * 1e9);
    this._stopped = false;
    this._ended = false;
    this.teamRaceState = {
      red: { bestDistance: 0, completed: false, finishTimeSec: null, winnerName: null },
      blue: { bestDistance: 0, completed: false, finishTimeSec: null, winnerName: null }
    };

    const sharedSingleModes = ['protect_donut', 'car_race', 'subway_surfer', 'mini_militia', 'pig_race', 'rps_showdown'];
    this.dualTeam = Boolean(options.dualTeam) && !sharedSingleModes.includes(mode);
    this.teamMode = this.dualTeam
      || (mode === 'pizza_panic' && (playersList.length >= 4 || Boolean(options.teamMode)))
      || (mode === 'protect_donut' && playersList.length >= 2)
      || (playersList.length >= 2);

    const rawOnSnapshot = callbacks.onSnapshot || (() => {});
    const rawOnEvent = callbacks.onEvent || (() => {});
    const rawOnRoundEnd = callbacks.onRoundEnd || (() => {});
    this.onSnapshot = (snap) => {
      if (this._stopped) return;
      rawOnSnapshot(snap);
    };
    this.onEvent = (ev) => {
      if (this._stopped || !ev) return;
      rawOnEvent({ ...ev, roundId: this.roundId });
    };
    this.onRoundEnd = (results) => {
      rawOnRoundEnd(results, this.roundId);
    };

    const gravityY = this.modifier.id === 'low_gravity' ? -10.8 : -18;
    this.physics = new PhysicsEngine({ gravity: gravityY, fixedTimeStep: FIXED_DT });
    this.levelManager = new LevelManager(this.physics);
    this.combat = new CombatSystem();
    this.allowedWeapons = getAllowedWeaponsForMode(mode);
    this.miniMilitiaKills = { red: 0, blue: 0 };
    this.rpsController = null;
    this._tickFailedTeams = new Set();
    this._pendingDualFailReason = null;
    this._inStepFixed = false;
    this._explicitRoundWinner = null;

    this.players = new Map();
    this.disconnectedPlayers = new Map(); // oldId -> saved state
    this.teamObjectives = {}; // 'red' (+ 'blue' when dualTeam)

    // Primary aliases (always point to 'red' for single-team compatibility)
    this.carryPhysics = null;
    this.stabilitySystem = null;
    this.durabilitySystem = null;
    this.pizzaStack = null;
    this.grandpaSleep = null;
    this.cargoBody = null;
    this.cargoSpec = null;
    this.levelData = null;

    this.status = 'running'; // running | finale | victory | failed
    this.elapsedTime = 0;
    this.roundTimeLimit = 300; // 5 minutes max per round
    this.finishCountdownTimer = null; // 25s grace period once first team finishes in dualTeam
    this.finaleTimer = 0;
    this.finalePendingReason = null;
    this.currentSection = 1;
    this.bestDistance = 0;
    this.donutWinningTeam = null;
    this.raceWinnerName = null;
    this.raceWinnerTeam = null;
    this.lastSoloDragWarnMs = 0;

    this.tickHandle = null;
    this.accumulator = 0;
    this.fixedStepCounter = 0;
    this.snapshotSeq = 0;
    this.lastSnapshot = null;
    this.lastTickMs = Date.now();

    this._initLevel(playersList);

    this.rpsController = this.levelData?.isRpsShowdown
      ? new RpsShowdownController({
          soloAi: false,
          difficulty: this.difficulty,
          seed: this.seed,
          onEvent: (ev) => this.onEvent(ev),
          onMatchComplete: ({ winner, scores }) => {
            this.raceWinnerTeam = winner;
            this._explicitRoundWinner = winner;
            this.raceWinnerName = `${winner.toUpperCase()} TEAM`;
            this._finalizeMatch(
              true,
              `✊📄✂️ ${winner.toUpperCase()} TEAM WON ROCK PAPER SCISSORS SHOWDOWN (${scores.red} - ${scores.blue})!`
            );
          }
        })
      : null;
  }

  _createTeamObjective(teamKey, spawnPos, spec) {
    const dur = new DurabilitySystem();
    const diffMult = this.difficulty === 'hard' ? 1.25 : this.difficulty === 'easy' ? 0.78 : 1.0;
    dur.reset({
      fragility: spec.fragility * diffMult,
      minImpactVelocity: spec.minImpactVelocity
    });
    const stab = new StabilitySystem();
    stab.reset();
    const carry = new CarryPhysics();
    carry.reset();

    const { body } = createObjectPhysicsBody(this.physics, spec.type, spawnPos, {
      bodyId: `cargo_${teamKey}`
    });
    if (this.modifier.id === 'heavy_cargo') {
      body.mass *= 1.45;
      body.updateMassProperties();
    }
    // In dual-team mode, Red cargo and Blue cargo do NOT collide with each other
    if (this.dualTeam) {
      body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD;
    }
    body.userData = { ...(body.userData || {}), kind: 'cargo', team: teamKey };

    let pizzaStack = null;
    if (spec.type === 'pizza_tower') {
      pizzaStack = new PizzaStackPhysics(this.physics, body, spec.tierCount, spec.pizzasPerTier, {
        teamMode: this.teamMode && !this.dualTeam,
        teamKey,
        fallLimitY: this.levelData.fallLimitY
      });
    }

    let grandpaSleep = null;
    if (spec.type === 'grandpa') {
      grandpaSleep = new GrandpaSleepSystem();
    }

    const obj = {
      team: teamKey,
      body,
      carryPhysics: carry,
      stabilitySystem: stab,
      durabilitySystem: dur,
      pizzaStack,
      grandpaSleep,
      checkpointIndex: 0,
      bestDistance: 0,
      hadDrop: false,
      drops: 0,
      bullCargoHits: 0,
      eliminations: 0,
      coins: 0,
      status: 'active', // active | completed | failed
      failReason: null,
      finishTimeSec: null,
      stabilitySum: 0,
      stabilitySamples: 0,
      spawnOffsetX: this.dualTeam ? (teamKey === 'red' ? -3.0 : 3.0) : 0
    };

    this.physics.collisionSystem.registerImpactBody(body, (impact) => {
      if (this.status !== 'running' || obj.status !== 'active' || this.elapsedTime < 1.2) return;
      if (this.levelData?.isCarRace || this.levelData?.isSubwaySurfer) return;
      if (impact.otherKind === 'pizza_tier') return;

      obj.stabilitySystem.registerImpact(impact.impactVelocity);
      if (obj.grandpaSleep) {
        obj.grandpaSleep.registerImpact(impact.impactVelocity);
      }

      const res = obj.durabilitySystem.applyImpact(impact.impactVelocity, impact.surfaceHardness, Date.now());
      if (res.damaged) {
        this.onEvent({
          type: 'impact',
          team: teamKey,
          damage: res.damage,
          durability: res.durability,
          stage: res.stage,
          stageChanged: res.stageChanged,
          brokeNow: res.brokeNow,
          pos: [impact.contactPoint.x, impact.contactPoint.y, impact.contactPoint.z]
        });

        if (res.brokeNow) {
          const msg = spec.type === 'noodle_bowl'
            ? 'GIANT NOODLE BOWL SHATTERED!'
            : spec.type === 'toilet_paper'
              ? 'TOILET PAPER TOWER SOAKED & RUINED!'
              : 'OBJECT BROKEN!';
          this._handleTeamFailure(teamKey, msg);
        }
      }
    });

    return obj;
  }

  _initLevel(playersList) {
    const hazardOpts = {
      ...(this.hazardOptions || { bull: true, cat: true, capybara: true, panda: true }),
      modifier: this.modifier.id,
      dualTeam: this.dualTeam
    };
    this.levelData = this.levelManager.loadMode(this.mode, this.difficulty, this.seed, null, this.subLevel, hazardOpts);
    const spec = getObjectSpec(this.levelData.objectType);
    this.cargoSpec = spec;
    this.combat.reset();

    const baseSpawn = this.levelData.objectSpawnPos || [0, 1.35, -3];
    if (this.dualTeam) {
      this.teamObjectives.red = this._createTeamObjective('red', [baseSpawn[0] - 3.0, baseSpawn[1], baseSpawn[2]], spec);
      this.teamObjectives.blue = this._createTeamObjective('blue', [baseSpawn[0] + 3.0, baseSpawn[1], baseSpawn[2]], spec);
    } else {
      this.teamObjectives.red = this._createTeamObjective('red', baseSpawn, spec);
    }

    // Bind primary aliases for single-team compatibility
    const primary = this.teamObjectives.red;
    this.cargoBody = primary.body;
    this.carryPhysics = primary.carryPhysics;
    this.stabilitySystem = primary.stabilitySystem;
    this.durabilitySystem = primary.durabilitySystem;
    this.pizzaStack = primary.pizzaStack;
    this.grandpaSleep = primary.grandpaSleep;

    playersList.forEach((p, idx) => {
      this.addPlayer(p, idx);
    });
  }

  _getObjectiveForPlayer(pl) {
    if (!this.dualTeam) return this.teamObjectives.red;
    return this.teamObjectives[pl?.team === 'blue' ? 'blue' : 'red'] || this.teamObjectives.red;
  }

  _getTeamPlayerCount(teamKey) {
    if (!this.dualTeam) return this.players.size;
    let count = 0;
    for (const p of this.players.values()) {
      if ((p.team || 'red') === teamKey) count++;
    }
    return Math.max(1, count);
  }

  addPlayer(playerInfo, slotIdx = null) {
    // Guard against duplicate physics bodies for the same playerId
    if (this.players.has(playerInfo.id)) {
      this.removePlayer(playerInfo.id, { allowReconnect: false });
    } else if (this.physics.bodies.has(`player_${playerInfo.id}`)) {
      this.physics.removeBody(`player_${playerInfo.id}`);
    }
    const idx = slotIdx !== null ? slotIdx : this.players.size;
    const team = playerInfo.team || (idx % 2 === 0 ? 'red' : 'blue');
    const obj = this.dualTeam ? (this.teamObjectives[team] || this.teamObjectives.red) : this.teamObjectives.red;
    const sp = this.getActiveCheckpointPos(team);
    let px;
    let py;
    let pz;

    if (this.levelData?.isCarRace || this.levelData?.isPigRace) {
      const gridVeh = this.levelData.vehicles?.[idx % (this.levelData.vehicles?.length || 1)];
      px = gridVeh ? gridVeh.pos[0] : -5.4 + idx * 3.6;
      py = gridVeh ? gridVeh.pos[1] + 1.0 : 1.6;
      pz = gridVeh ? gridVeh.pos[2] : 2;
    } else if (this.levelData?.isMiniMilitia || this.levelData?.isRpsShowdown) {
      const pts = team === 'blue' ? this.levelData.blueSpawnPoints : this.levelData.redSpawnPoints;
      const pt = pts[idx % pts.length] || [0, 1.2, team === 'blue' ? 26 : -26];
      px = pt[0];
      py = pt[1] + 0.4;
      pz = pt[2];
    } else if (this.levelData?.isSubwaySurfer) {
      const lanes = [-3.2, 0, 3.2];
      px = lanes[idx % lanes.length];
      py = 1.2;
      pz = 2;
    } else if (this.levelData?.isDonutBattle) {
      const sideZ = team === 'blue' ? 14 : -14;
      const sideX = idx % 2 === 0 ? -2.2 : 2.2;
      px = sideX;
      py = 1.2;
      pz = sideZ;
    } else {
      const offsets = [[-1.5, -2.0], [1.5, -2.0], [-1.5, -3.4], [1.5, -3.4]];
      const off = offsets[idx % offsets.length];
      px = sp[0] + (obj?.spawnOffsetX || 0) + off[0];
      py = sp[1] + 1.0;
      pz = sp[2] + off[1];
    }

    const body = this.physics.createCylinderBody({
      id: `player_${playerInfo.id}`,
      radiusTop: 0.42,
      radiusBottom: 0.42,
      height: 1.5,
      position: [px, py, pz],
      mass: 2.2,
      materialName: 'player',
      group: COLLISION_GROUPS.PLAYER,
      mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
      linearDamping: 0.06,
      fixedRotation: true,
      userData: { kind: 'player', playerId: playerInfo.id, team }
    });

    const playerObj = {
      id: playerInfo.id,
      name: playerInfo.name,
      team,
      cosmetics: playerInfo.cosmetics || {},
      body,
      input: { moveX: 0, moveZ: 0, jump: false, sprint: false, slide: false, yaw: 0 },
      moveDir: { x: 0, z: 0 },
      yaw: (this.levelData?.isCarRace || this.levelData?.isPigRace || this.levelData?.isSubwaySurfer) ? Math.PI : (team === 'blue' ? Math.PI : 0),
      isGrounded: false,
      lastGroundedMs: 0,
      lastJumpMs: 0,
      jumpsUsed: 0,
      prevJumpHeld: false,
      slideTimer: 0,
      animState: 'idle',
      lastGrabMs: 0,
      lastAttackMs: 0,
      lastInputMs: 0,
      hp: 100,
      maxHp: 100,
      weapon: getDefaultWeaponForMode(this.mode),
      weaponSeq: 0,
      attackSwingTimer: 0,
      koTimer: 0,
      coins: 0
    };

    body.addEventListener('collide', (e) => {
      if (!e.contact || e.body?.userData?.kind === 'player') return;
      const upNormal = e.contact.bi === body ? -e.contact.ni.y : e.contact.ni.y;
      if (upNormal > 0.55) {
        playerObj.lastGroundedMs = Date.now();
      }
    });
    this.players.set(playerInfo.id, playerObj);

    if (this.levelData?.isCarRace) {
      this.levelManager.seatDriverInVehicle(playerInfo.id, `race_car_${idx % 4}`);
    } else if (this.levelData?.isPigRace) {
      this.levelManager.seatDriverInVehicle(playerInfo.id, `race_pig_${idx % 4}`);
    }
    return playerObj;
  }

  removePlayer(playerId, { allowReconnect = false } = {}) {
    const pl = this.players.get(playerId);
    if (!pl) return;
    for (const obj of Object.values(this.teamObjectives)) {
      obj.carryPhysics.releasePlayer(playerId);
      if (obj.pizzaStack) obj.pizzaStack.releasePlayerCarriedPizza(playerId);
    }
    this.levelManager.releaseDriver(playerId);

    if (allowReconnect) {
      this.disconnectedPlayers.set(playerId, {
        name: pl.name,
        team: pl.team,
        cosmetics: pl.cosmetics,
        hp: pl.hp,
        weapon: pl.weapon,
        weaponSeq: pl.weaponSeq,
        coins: pl.coins
      });
    }

    this.physics.removeBody(pl.body);
    this.players.delete(playerId);
  }

  reconnectPlayer(oldId, playerInfo) {
    const saved = this.disconnectedPlayers.get(oldId);
    this.disconnectedPlayers.delete(oldId);

    const restored = this.addPlayer({
      ...playerInfo,
      team: saved?.team || playerInfo.team || 'red',
      cosmetics: saved?.cosmetics || playerInfo.cosmetics || {}
    });

    if (saved && restored) {
      restored.hp = saved.hp > 0 ? saved.hp : 100;
      restored.weapon = saved.weapon || 'pan';
      restored.weaponSeq = saved.weaponSeq || 0;
      restored.coins = saved.coins || 0;
    }
    return restored;
  }

  handlePlayerInput(playerId, rawInput) {
    const pl = this.players.get(playerId);
    if (!pl || this.status !== 'running' || !rawInput || typeof rawInput !== 'object') return;
    const now = Date.now();
    if (now - pl.lastInputMs < 7) return;
    pl.lastInputMs = now;

    const rawX = Number(rawInput.moveX);
    const rawZ = Number(rawInput.moveZ);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawZ)) return;

    let mx = Math.max(-1, Math.min(1, rawX));
    let mz = Math.max(-1, Math.min(1, rawZ));
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    pl.input.moveX = mx;
    pl.input.moveZ = mz;
    pl.input.jump = Boolean(rawInput.jump);
    pl.input.sprint = Boolean(rawInput.sprint);
    if (rawInput.slide && pl.slideTimer <= 0) {
      pl.slideTimer = 0.72;
    }
    if (Number.isFinite(rawInput.yaw) && Math.abs(rawInput.yaw) <= Math.PI * 4) {
      pl.input.yaw = rawInput.yaw;
    }
  }

  handleSlide(playerId) {
    const pl = this.players.get(playerId);
    if (!pl || this.status !== 'running' || pl.koTimer > 0) return;
    if (pl.slideTimer <= 0.1) {
      pl.slideTimer = 0.75;
      this.onEvent({ type: 'player_slide', playerId });
    }
  }

  handleGrabToggle(playerId) {
    const pl = this.players.get(playerId);
    if (!pl || this.status !== 'running' || pl.koTimer > 0) return { action: 'none' };
    const now = Date.now();
    if (now - pl.lastGrabMs < 180) return { action: 'cooldown' };
    pl.lastGrabMs = now;

    if (this.levelManager.isPlayerDriving(playerId)) return { action: 'driving' };
    if (this.levelData?.isCarRace || this.levelData?.isPigRace || this.levelData?.isSubwaySurfer || this.levelData?.isMiniMilitia || this.levelData?.isRpsShowdown) return { action: 'none' };

    const obj = this._getObjectiveForPlayer(pl);
    if (!obj || obj.status !== 'active') return { action: 'none' };

    if (obj.pizzaStack && !obj.carryPhysics.isPlayerCarrying(playerId)) {
      const pRes = obj.pizzaStack.toggleIndividualPickup(playerId, pl.body.position, pl.team);
      if (pRes.action === 'pickup_pizza' || pRes.action === 'drop_pizza' || pRes.action === 'wrong_team_color') {
        this.onEvent({ type: 'pizza_pickup', playerId, playerName: pl.name, team: obj.team, ...pRes });
        return pRes;
      }
    }

    const res = obj.carryPhysics.toggleGrab(playerId, pl.body.position, obj.body, this.cargoSpec.handles, now);
    if (res.action === 'grab' || res.action === 'release') {
      if (res.action === 'release' && obj.carryPhysics.getCarrierCount() === 0) {
        obj.hadDrop = true;
        obj.drops++;
      }
      this.onEvent({
        type: 'grab_change',
        playerId,
        team: obj.team,
        action: res.action,
        handleIndex: res.handleIndex
      });
    }
    return res;
  }

  handleVehicleToggle(playerId) {
    const pl = this.players.get(playerId);
    if (!pl || this.status !== 'running' || pl.koTimer > 0) return { action: 'none' };
    const obj = this._getObjectiveForPlayer(pl);
    if (obj && obj.carryPhysics.isPlayerCarrying(playerId)) {
      obj.carryPhysics.releasePlayer(playerId);
      this.onEvent({ type: 'grab_change', playerId, team: obj.team, action: 'release', handleIndex: -1 });
    }
    const res = this.levelManager.toggleVehicleDrive(playerId, pl.body.position);
    if (res.action === 'exit_vehicle' && res.exitPos) {
      pl.body.position.set(res.exitPos[0], res.exitPos[1], res.exitPos[2]);
      pl.body.velocity.set(0, 0, 0);
    }
    if (res.action !== 'none') {
      this.onEvent({ type: 'vehicle_change', playerId, playerName: pl.name, ...res });
    }
    return res;
  }

  handleUsePowerUp(playerId) {
    if (this.status !== 'running') return { used: false };
    const pl = this.players.get(playerId);
    const obj = this._getObjectiveForPlayer(pl);
    return this.levelManager.powerUps.usePowerUp(playerId, this.players, obj?.body || this.cargoBody, (ev) => this.onEvent(ev));
  }

  handleWeaponSwitch(playerId, weaponId) {
    const pl = this.players.get(playerId);
    if (!pl || this.status !== 'running') return null;
    const w = this.combat.switchWeapon(pl, weaponId, this.allowedWeapons);
    if (!w) return null; // Invalid weaponId rejected cleanly
    this.onEvent({
      type: 'weapon_switch',
      playerId,
      weapon: w.id,
      weaponName: w.name,
      weaponSeq: pl.weaponSeq
    });
    return w;
  }

  _onPvPHit(attacker, target, weapon) {
    if (this.status !== 'running' || this._ended) return;
    if (!attacker || !target || attacker.id === target.id) return;
    if (attacker.team && target.team && attacker.team === target.team) return;
    if (target.koTimer > 0 || (target.spawnProtectTimer || 0) > 0) return;
    const now = Date.now();
    const dx = target.body.position.x - attacker.body.position.x;
    const dz = target.body.position.z - attacker.body.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const targetObj = this._getObjectiveForPlayer(target);

    let droppedCargo = false;
    if (targetObj && targetObj.carryPhysics.isPlayerCarrying(target.id)) {
      targetObj.carryPhysics.releasePlayer(target.id);
      this.onEvent({ type: 'grab_change', playerId: target.id, team: targetObj.team, action: 'release', handleIndex: -1 });
      droppedCargo = true;
      targetObj.hadDrop = true;
      targetObj.drops++;

      if (targetObj.body) {
        targetObj.body.velocity.x += (dx / d) * 6;
        targetObj.body.velocity.z += (dz / d) * 6;
        targetObj.body.velocity.y += 3.5;
      }
      if (this.cargoSpec.type === 'glass') {
        const dRes = targetObj.durabilitySystem.applyDirectDamage(22, now);
        if (dRes.damaged) {
          this.onEvent({
            type: 'impact',
            team: targetObj.team,
            damage: dRes.damage,
            durability: dRes.durability,
            stage: dRes.stage,
            stageChanged: dRes.stageChanged,
            brokeNow: dRes.brokeNow,
            pos: [targetObj.body.position.x, targetObj.body.position.y, targetObj.body.position.z]
          });
          if (dRes.brokeNow) this._handleTeamFailure(targetObj.team, 'GLASS SHATTERED IN PVP COMBAT!');
        }
      } else if (this.cargoSpec.type === 'grandpa' && targetObj.grandpaSleep) {
        targetObj.grandpaSleep.registerImpact(14);
      } else if (this.cargoSpec.type === 'pizza_tower' && targetObj.body) {
        targetObj.body.angularVelocity.x += (Math.random() - 0.5) * 6;
        targetObj.body.angularVelocity.z += (Math.random() - 0.5) * 6;
      }
    }

    if (targetObj?.pizzaStack && targetObj.pizzaStack.isPlayerCarryingIndividual(target.id)) {
      targetObj.pizzaStack.releasePlayerCarriedPizza(target.id);
      droppedCargo = true;
    }

    const dmg = this.levelData?.isMiniMilitia ? (weapon.damage || 25) : Math.round((weapon.damage || 25) * 0.65);
    let respawnPt = this.getActiveCheckpointPos(target.team);
    if (this.levelData?.isMiniMilitia) {
      const pts = target.team === 'blue' ? this.levelData.blueSpawnPoints : this.levelData.redSpawnPoints;
      respawnPt = pts[Math.floor(Math.random() * pts.length)] || respawnPt;
    }
    const dmgRes = this.combat.damagePlayer(
      target,
      dmg,
      (ev) => this.onEvent(ev),
      `${attacker.name}'s ${weapon.name}`,
      respawnPt,
      (pid) => targetObj?.carryPhysics.releasePlayer(pid)
    );
    if (dmgRes.ko && this.levelData?.isMiniMilitia && this.status === 'running' && !this._ended) {
      const targetKills = this.levelData.targetKillsMp || 15;
      const kTeam = attacker.team === 'blue' ? 'blue' : 'red';
      this.miniMilitiaKills[kTeam] = (this.miniMilitiaKills[kTeam] || 0) + 1;
      const obj = this.teamObjectives[kTeam];
      if (obj) obj.eliminations++;
      this.onEvent({
        type: 'mm_kill',
        attackerName: attacker.name,
        targetName: target.name,
        team: kTeam,
        weapon: weapon.name,
        targetKills,
        kills: { ...this.miniMilitiaKills }
      });
      // Immediately end Mini Militia round the instant a team reaches target kills (15)
      if (this.miniMilitiaKills[kTeam] >= targetKills) {
        this.raceWinnerTeam = kTeam;
        this._explicitRoundWinner = kTeam;
        this.raceWinnerName = `${kTeam.toUpperCase()} TEAM`;
        this._finalizeMatch(
          true,
          `🔫 ${kTeam.toUpperCase()} TEAM REACHED ${targetKills} KILLS (${this.miniMilitiaKills.red} - ${this.miniMilitiaKills.blue})!`
        );
        return;
      }
    }

    this.onEvent({
      type: 'player_punch',
      attackerId: attacker.id,
      attackerName: attacker.name,
      targetId: target.id,
      targetName: target.name,
      weapon: weapon.id,
      droppedCargo,
      pos: [target.body.position.x, target.body.position.y + 0.8, target.body.position.z]
    });
  }

  handleRpsSelect(playerId, choice) {
    if (!this.rpsController || this.status !== 'running' || this._ended) {
      return { ok: false, error: 'Not in an active Rock Paper Scissors round.' };
    }
    return this.rpsController.submitChoice(playerId, choice, this.players);
  }

  handleRpsDisconnect(playerId) {
    const pl = this.players.get(playerId);
    if (pl) pl.disconnected = true;
    if (this.rpsController && this.status === 'running') {
      this.rpsController.handlePlayerDisconnect(playerId, this.players);
    }
  }

  handleAttack(playerId) {
    const attacker = this.players.get(playerId);
    if (!attacker || this.status !== 'running' || this.levelData?.isRpsShowdown) return { fired: false, hit: false };
    const res = this.combat.performAttack(
      attacker,
      this.players,
      this.levelManager,
      (ev) => {
        if (ev.eliminated) {
          const obj = this._getObjectiveForPlayer(attacker);
          if (obj) obj.eliminations++;
        }
        this.onEvent(ev);
      },
      (att, targ, weap) => this._onPvPHit(att, targ, weap),
      this.allowedWeapons
    );
    return { ...res, hit: (res.hits || 0) > 0 };
  }

  handlePunch(playerId) {
    return this.handleAttack(playerId);
  }

  getActiveCheckpointPos(teamKey = 'red') {
    const cps = this.levelData?.checkpoints || [];
    const obj = this.teamObjectives[teamKey] || this.teamObjectives.red;
    const cp = cps[obj?.checkpointIndex || 0] || cps[0];
    return cp ? cp.pos : [0, 0.5, -2];
  }

  respawnAtCheckpoint(requesterId = null) {
    if (this.status !== 'running') return;
    const reqPlayer = requesterId ? this.players.get(requesterId) : null;
    const teamsToRespawn = (this.dualTeam && reqPlayer)
      ? [reqPlayer.team === 'blue' ? 'blue' : 'red']
      : Object.keys(this.teamObjectives);

    for (const tk of teamsToRespawn) {
      const obj = this.teamObjectives[tk];
      if (!obj || obj.status !== 'active') continue;
      const cp = this.getActiveCheckpointPos(tk);
      obj.carryPhysics.releaseAll();

      if (!this.levelData?.isCarRace && !this.levelData?.isSubwaySurfer) {
        obj.body.position.set(cp[0] + obj.spawnOffsetX, cp[1] + 1.35, cp[2] - 2.6);
        obj.body.velocity.set(0, 0, 0);
        obj.body.angularVelocity.set(0, 0, 0);
        obj.body.quaternion.set(0, 0, 0, 1);
      }

      if (obj.pizzaStack) obj.pizzaStack.resetToTray();
      if (obj.grandpaSleep) obj.grandpaSleep.syncVelocity(obj.body);

      let idx = 0;
      for (const pl of this.players.values()) {
        if (this.dualTeam && (pl.team || 'red') !== tk) continue;
        pl.hp = pl.maxHp;
        pl.koTimer = 0;
        const side = idx % 2 === 0 ? -1.6 : 1.6;
        const row = Math.floor(idx / 2) * 1.4;
        pl.body.position.set(cp[0] + obj.spawnOffsetX + side, cp[1] + 1.0, cp[2] + row);
        pl.body.velocity.set(0, 0, 0);
        idx++;
      }

      this.onEvent({ type: 'checkpoint_respawn', team: tk, checkpointIndex: obj.checkpointIndex });
    }
  }

  start() {
    if (this.tickHandle) return;
    this.lastTickMs = Date.now();
    this.accumulator = 0;
    this.tickHandle = setInterval(() => this._tick(), 1000 / 60);
  }

  stop() {
    this._stopped = true;
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    try {
      for (const obj of Object.values(this.teamObjectives)) {
        obj.carryPhysics?.releaseAll();
      }
      this.levelManager?.clear();
      this.physics?.reset();
      this.combat?.reset();
    } catch {
      // ignore cleanup errors on shutdown
    }
  }

  _tick() {
    if (this._stopped) return;
    const now = Date.now();
    const frameDt = Math.min(0.1, Math.max(0, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;
    this.accumulator += frameDt;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
      this._stepFixed(FIXED_DT, now);
      this.accumulator -= FIXED_DT;
      this.fixedStepCounter++;
      steps++;

      // Broadcast snapshot at 20 Hz (every 3 fixed steps)
      if (this.fixedStepCounter % 3 === 0) {
        const snap = this.getSnapshot();
        this.lastSnapshot = snap;
        this.onSnapshot(snap);
      }
    }

    // Drop excess accumulator if server lagged heavily so physics never spirals
    if (this.accumulator > FIXED_DT * MAX_SUBSTEPS) {
      this.accumulator = 0;
    }
  }

  _stepFixed(dt, now) {
    if (this.status === 'finale') {
      this.finaleTimer -= dt;
      if (this.finaleTimer <= 0) {
        this._finalizeMatch(true, this.finalePendingReason || '🚽 TOILET PAPER DELIVERED — GRANDPA SAVED!');
      }
      return;
    }

    if (this.status !== 'running') return;

    this._inStepFixed = true;
    this._tickFailedTeams.clear();
    this._pendingDualFailReason = null;
    this.elapsedTime += dt;
    this._updatePlayers(dt, now);

    // Update level hazards & obstacles against all active team cargos
    const activeCargos = Object.values(this.teamObjectives)
      .filter((o) => o.status === 'active')
      .map((o) => o.body);
    const primaryBody = activeCargos[0] || this.cargoBody;
    const totalCarriers = Object.values(this.teamObjectives).reduce((sum, o) => sum + o.carryPhysics.getCarrierCount(), 0);

    const env = this.levelManager.update(dt, primaryBody, this.players, {
      carrierCount: totalCarriers,
      allCargoBodies: activeCargos,
      modifierId: this.modifier.id,
      onHazardEvent: (ev) => {
        if (ev.playerId && ev.damage && ev.target !== 'cargo') {
          const victim = this.players.get(ev.playerId);
          if (victim) {
            const vObj = this._getObjectiveForPlayer(victim);
            this.combat.damagePlayer(
              victim,
              ev.damage,
              (cev) => this.onEvent(cev),
              (ev.type || 'Hazard').replace(/_/g, ' '),
              this.getActiveCheckpointPos(victim.team),
              (pid) => vObj?.carryPhysics.releasePlayer(pid)
            );
          }
        }
        this.onEvent(ev);
      }
    });

    if (env.chaosEventChanged) {
      this.onEvent({ type: 'chaos_event', event: env.activeChaosEvent });
    }

    this.combat.update(
      dt,
      this.players,
      this.levelManager,
      (ev) => {
        if (ev.eliminated && ev.attackerTeam && this.teamObjectives[ev.attackerTeam]) {
          this.teamObjectives[ev.attackerTeam].eliminations++;
        }
        this.onEvent(ev);
      },
      (att, targ, weap) => this._onPvPHit(att, targ, weap)
    );

    // Apply strong_wind modifier
    if (this.modifier.id === 'strong_wind') {
      const wx = Math.sin(this.elapsedTime * 1.4) * 14;
      for (const obj of Object.values(this.teamObjectives)) {
        if (obj.status === 'active') obj.body.applyForce(new CANNON.Vec3(wx, 0, 0));
      }
    }

    // Update each active team objective independently
    for (const obj of Object.values(this.teamObjectives)) {
      if (obj.status !== 'active') continue;

      const teamBullHits = env.bullHitsByTeam ? (env.bullHitsByTeam[obj.team] || 0) : env.bullCargoHits;
      const teamDirectDmg = env.directDamageByTeam ? (env.directDamageByTeam[obj.team] || 0) : env.directCargoDamage;
      const teamEnv = env.envByTeam?.[obj.team] || env;

      if (teamBullHits > 0) {
        obj.bullCargoHits += teamBullHits;
      }
      if (teamDirectDmg > 0
        && this.elapsedTime >= 1.0 && !this.levelData?.isCarRace && !this.levelData?.isSubwaySurfer) {
        const dmgAmount = (this.cargoSpec.type === 'glass' && obj.bullCargoHits >= 5) ? 999 : teamDirectDmg;
        const dRes = obj.durabilitySystem.applyDirectDamage(dmgAmount, now);
        if (obj.grandpaSleep) obj.grandpaSleep.registerImpact(teamDirectDmg * 0.75);
        if (dRes.damaged) {
          this.onEvent({
            type: 'impact',
            team: obj.team,
            damage: dRes.damage,
            durability: dRes.durability,
            stage: dRes.stage,
            stageChanged: dRes.stageChanged,
            brokeNow: dRes.brokeNow,
            bullCargoHits: obj.bullCargoHits,
            pos: [obj.body.position.x, obj.body.position.y, obj.body.position.z]
          });
          if (dRes.brokeNow) {
            const failMsg = obj.bullCargoHits >= 5
              ? 'SHATTERED BY 5 RAGING BULL HITS!'
              : 'SMASHED BY ARENA HAZARDS!';
            this._handleTeamFailure(obj.team, failMsg);
            continue;
          }
        }
      }

      const teamCount = this._getTeamPlayerCount(obj.team);
      const carryRes = obj.carryPhysics.update(dt, this.players, obj.body, this.cargoSpec, teamCount);
      if (carryRes.forcedReleases.length > 0) {
        for (const pid of carryRes.forcedReleases) {
          this.onEvent({ type: 'grab_change', playerId: pid, team: obj.team, action: 'release', handleIndex: -1 });
        }
      }

      // Multiplayer 1-player drag-break rule when team has 2+ players
      if (carryRes.mpSoloDrag && carryRes.soloDragDamage > 0 && this.elapsedTime >= 1.2) {
        if (this.cargoSpec.type === 'glass') {
          const dRes = obj.durabilitySystem.applyDirectDamage(carryRes.soloDragDamage, now);
          if (dRes.stageChanged || dRes.brokeNow || now - this.lastSoloDragWarnMs > 600) {
            this.lastSoloDragWarnMs = now;
            this.onEvent({
              type: 'impact',
              team: obj.team,
              damage: dRes.damage,
              durability: dRes.durability,
              stage: dRes.stage,
              stageChanged: dRes.stageChanged,
              brokeNow: dRes.brokeNow,
              pos: [obj.body.position.x, obj.body.position.y, obj.body.position.z]
            });
          }
          if (dRes.brokeNow) {
            this._handleTeamFailure(obj.team, 'GLASS DRAGGED ALONE & SHATTERED! (Needs 2 players)');
            continue;
          }
        } else if (this.cargoSpec.type === 'grandpa' && obj.grandpaSleep) {
          obj.grandpaSleep.registerImpact(carryRes.soloDragDamage * 0.45);
        }
      }

      const stability = obj.stabilitySystem.update(dt, obj.body, {
        carrierCount: carryRes.carrierCount,
        inputConflict: carryRes.inputConflict,
        windStrength: teamEnv.windStrength + (this.modifier.id === 'strong_wind' ? 0.5 : 0),
        isSlippery: teamEnv.isSlippery || this.modifier.id === 'slippery_floors'
      });
      obj.stabilitySum += stability;
      obj.stabilitySamples++;

      if (this.cargoSpec.type === 'noodle_bowl' && obj.stabilitySystem.tiltDegrees > 28 && this.elapsedTime >= 1.5) {
        const spillDmg = (obj.stabilitySystem.tiltDegrees - 28) * 0.45 * dt;
        const sRes = obj.durabilitySystem.applyDirectDamage(spillDmg, now);
        if (sRes.brokeNow) {
          this._handleTeamFailure(obj.team, 'ALL THE NOODLE BROTH SPILLED!');
          continue;
        }
      }

      if (obj.pizzaStack) {
        const anyMagnet = [...this.players.keys()].some((pid) => this.levelManager.powerUps.hasMagnet(pid));
        const pRes = obj.pizzaStack.update(dt, teamEnv.windVec, this.players, this.levelData.finishPos, this.levelData.finishRadius, anyMagnet);
        if (pRes.newlyDropped > 0) this.onEvent({ type: 'pizza_dropped', team: obj.team, newlyDropped: pRes.newlyDropped });
        if (pRes.newlyDelivered > 0) {
          this.onEvent({
            type: 'pizza_delivered',
            team: obj.team,
            newlyDelivered: pRes.newlyDelivered,
            deliveredPizzas: pRes.deliveredPizzas,
            teamDelivered: pRes.teamDelivered
          });
        }
        if (pRes.newlyLost > 0) {
          this.onEvent({ type: 'pizza_lost', team: obj.team, newlyLost: pRes.newlyLost, remainingPizzas: pRes.remainingPizzas });
          if (pRes.activePlayable <= 0) {
            if (pRes.deliveredPizzas > 0) this._handleTeamVictory(obj.team);
            else this._handleTeamFailure(obj.team, 'ALL 50 PIZZAS FELL OFF THE BASE!');
            continue;
          }
        }
      }

      if (obj.grandpaSleep) {
        const gRes = obj.grandpaSleep.update(dt, obj.body, {
          carrierCount: carryRes.carrierCount,
          stability,
          tiltDegrees: obj.stabilitySystem.tiltDegrees,
          elapsed: this.elapsedTime
        });
        if (gRes.fellOffNow || gRes.grandpaFellOff) {
          this._handleTeamFailure(obj.team, 'GRANDPA ROLLED OFF THE STRETCHER!');
          continue;
        } else if (gRes.wokeUpNow) {
          this.onEvent({ type: 'grandpa_woke', team: obj.team, message: gRes.reactionMessage, timesWoken: gRes.timesWoken });
        }
      }
    }

    this.physics.step(dt);
    if (this.rpsController && this.status === 'running') {
      this.rpsController.update(dt, this.players, this.levelManager, this.levelData);
    }
    this._checkProgressAndBounds(dt);
    this._inStepFixed = false;
    this._flushDualTeamFailures();
  }

  _updatePlayers(dt, nowMs) {
    const isSlippery = this.levelManager.activeChaosEvent?.id === 'slippery_floors'
      || this.subLevel === 2
      || this.modifier.id === 'slippery_floors';

    for (const pl of this.players.values()) {
      const b = pl.body;
      if (pl.slideTimer > 0) {
        pl.slideTimer = Math.max(0, pl.slideTimer - dt);
      }
      if (pl.koTimer > 0) {
        pl.animState = 'falling';
        continue;
      }
      if (this.levelManager.isPlayerDriving(pl.id)) {
        pl.animState = 'idle';
        continue;
      }

      const obj = this._getObjectiveForPlayer(pl);
      const isCarrying = obj ? obj.carryPhysics.isPlayerCarrying(pl.id) : false;
      const weightSlowdown = isCarrying ? Math.max(0.55, 1 - (this.cargoSpec.mass - 4) * 0.03) : 1.0;
      const puMult = this.levelManager.powerUps.getSpeedMultiplier(pl.id);
      const baseSpeed = (pl.input.sprint ? 16.5 : (this.levelData?.isSubwaySurfer ? 14.2 : 8.2)) * puMult;
      const speed = baseSpeed * (pl.input.sprint ? Math.max(0.84, weightSlowdown) : Math.max(0.76, weightSlowdown));

      const targetVx = pl.input.moveX * speed;
      // In Subway Surfer Express, players auto-run forward (-Z) unless braking, with crisp A/D lane control!
      const targetVz = this.levelData?.isSubwaySurfer
        ? Math.min(-8.5, pl.input.moveZ * speed - 6.5)
        : pl.input.moveZ * speed;
      const accelLerp = isSlippery ? 0.06 : 0.38;

      b.velocity.x += (targetVx - b.velocity.x) * accelLerp;
      b.velocity.z += (targetVz - b.velocity.z) * accelLerp;

      pl.moveDir.x = pl.input.moveX;
      pl.moveDir.z = pl.input.moveZ;

      const horizSpeed = Math.hypot(pl.input.moveX, pl.input.moveZ);
      if (this.levelData?.isSubwaySurfer) {
        pl.yaw = Math.PI;
      } else if (horizSpeed > 0.1) {
        pl.yaw = Math.atan2(pl.input.moveX, pl.input.moveZ);
      }

      const touchingFloor = this.physics.isBodyGrounded(b);
      if (touchingFloor) {
        pl.lastGroundedMs = nowMs;
        pl.jumpsUsed = 0;
      }
      const maxJumps = (this.levelData?.isSubwaySurfer || this.levelData?.isMiniMilitia) ? 2 : 1;
      const grounded = (touchingFloor || (nowMs - pl.lastGroundedMs <= 110)) && (nowMs - pl.lastJumpMs >= 260);
      const canAirJump = maxJumps > 1 && (pl.jumpsUsed || 0) < maxJumps && (nowMs - pl.lastJumpMs >= 160);
      pl.isGrounded = grounded;
      if (pl.input.jump && !pl.prevJumpHeld && !isCarrying && (grounded || canAirJump)) {
        const isSecondJump = !grounded && canAirJump;
        b.velocity.y = this.modifier.id === 'low_gravity' ? 11.4 : (isSecondJump ? 10.2 : 9.4);
        pl.jumpsUsed = grounded ? 1 : (pl.jumpsUsed || 1) + 1;
        pl.lastJumpMs = nowMs;
        pl.lastGroundedMs = 0;
        pl.isGrounded = false;
        pl.slideTimer = 0;
      }
      pl.prevJumpHeld = Boolean(pl.input.jump);

      // Hard anti-edge-loophole clamp in Subway Surfer
      if (this.levelData?.isSubwaySurfer && this.levelData.laneClampX) {
        const lim = this.levelData.laneClampX;
        if (b.position.x < -lim) { b.position.x = -lim; b.velocity.x = Math.max(0, b.velocity.x); }
        if (b.position.x > lim) { b.position.x = lim; b.velocity.x = Math.min(0, b.velocity.x); }
      }

      if (b.position.y < this.levelData.fallLimitY + 6 && b.velocity.y < -4) {
        pl.animState = 'falling';
      } else if (pl.slideTimer > 0) {
        pl.animState = 'slide';
      } else if (isCarrying) {
        pl.animState = obj.carryPhysics.inputConflict > 0.45 ? 'struggling' : horizSpeed > 0.1 ? 'carry_walk' : 'carry_idle';
      } else if (horizSpeed > 0.1 || this.levelData?.isSubwaySurfer) {
        pl.animState = (pl.input.sprint || this.levelData?.isSubwaySurfer) ? 'run' : 'walk';
      } else {
        pl.animState = 'idle';
      }

      if (b.position.y < this.levelData.fallLimitY) {
        if (obj) obj.carryPhysics.releasePlayer(pl.id);
        const cp = this.getActiveCheckpointPos(pl.team);
        b.position.set(cp[0] + (obj?.spawnOffsetX || 0) + (Math.random() - 0.5) * 2, cp[1] + 1.5, cp[2]);
        b.velocity.set(0, 0, 0);
      }
    }
  }

  _checkProgressAndBounds(dt) {
    if (this.status !== 'running') return;

    // Finish countdown once first team crosses (dual-team cargo OR multi-team races)
    if (this.finishCountdownTimer !== null) {
      this.finishCountdownTimer -= dt;
      if (this.finishCountdownTimer <= 0) {
        this.finishCountdownTimer = null;
        if (this.dualTeam) {
          this._finalizeDualTeamRound('FINISH WINDOW ENDED!');
        } else {
          const wTeam = this.raceWinnerTeam || 'red';
          const wName = this.raceWinnerName || `${wTeam.toUpperCase()} TEAM`;
          this._finalizeMatch(true, `🏁 ${wName.toUpperCase()} WON THE RACE!`);
        }
        return;
      }
    }

    // Round time limit check (except Endless)
    if (!this.levelData?.isEndless && this.elapsedTime >= this.roundTimeLimit) {
      if (this.dualTeam) {
        this._finalizeDualTeamRound('TIME LIMIT REACHED!');
      } else {
        this._finalizeMatch(false, 'TIME LIMIT REACHED!');
      }
      return;
    }

    // 0a. ROCK PAPER SCISSORS SHOWDOWN: Best-of-3 managed by RpsShowdownController
    if (this.levelData?.isRpsShowdown) {
      return;
    }

    // 0. MINI MILITIA ARENA: First team to target kills (or highest kills at time limit) wins!
    if (this.levelData?.isMiniMilitia) {
      const target = this.levelData.targetKillsMp || 15;
      if (this.miniMilitiaKills.red >= target || this.miniMilitiaKills.blue >= target) {
        const winTeam = this.miniMilitiaKills.red >= this.miniMilitiaKills.blue ? 'red' : 'blue';
        this.raceWinnerTeam = winTeam;
        this.raceWinnerName = `${winTeam.toUpperCase()} SQUAD`;
        this._finalizeMatch(true, `🔫 ${winTeam.toUpperCase()} SQUAD WON MINI MILITIA (${this.miniMilitiaKills.red} - ${this.miniMilitiaKills.blue})!`);
      }
      return;
    }

    // 1. CAR RACE, PIG RACE & SUBWAY SURFER EXPRESS: track real per-team progress & give 2nd team a finish window!
    if (this.levelData?.isCarRace || this.levelData?.isPigRace || this.levelData?.isSubwaySurfer) {
      const fp = this.levelData.finishPos;
      const hasRed = [...this.players.values()].some((p) => (p.team || 'red') === 'red');
      const hasBlue = [...this.players.values()].some((p) => p.team === 'blue');
      const twoTeamsActive = hasRed && hasBlue;

      for (const pl of this.players.values()) {
        const tk = pl.team === 'blue' ? 'blue' : 'red';
        const dist = Math.max(0, Math.round((-pl.body.position.z) * 10) / 10);
        if (dist > this.bestDistance) this.bestDistance = dist;
        if (dist > this.teamRaceState[tk].bestDistance) {
          this.teamRaceState[tk].bestDistance = dist;
        }
        const sec = this.levelManager.getSectionForZ(pl.body.position.z);
        if (sec && sec.id > this.currentSection) this.currentSection = sec.id;

        if (!this.teamRaceState[tk].completed && pl.body.position.z <= fp[2] + 6 && Math.abs(pl.body.position.y - fp[1]) < 4.5) {
          this.teamRaceState[tk].completed = true;
          this.teamRaceState[tk].finishTimeSec = Math.round(this.elapsedTime * 10) / 10;
          this.teamRaceState[tk].winnerName = pl.name;
          if (!this.raceWinnerTeam) {
            this.raceWinnerName = pl.name;
            this.raceWinnerTeam = tk;
          }

          const otherTk = tk === 'red' ? 'blue' : 'red';
          if (!twoTeamsActive || this.teamRaceState[otherTk].completed) {
            const winTk = this.raceWinnerTeam || tk;
            const winName = this.raceWinnerName || pl.name;
            const label = this.levelData.isSubwaySurfer
              ? `🚇 ${winName.toUpperCase()} WON SUBWAY SURFER EXPRESS!`
              : this.levelData.isPigRace
                ? `🐷 ${winName.toUpperCase()} WON THE PIG RACE BULL DERBY!`
                : `🏎️ ${winName.toUpperCase()} WON THE ROOFTOP CAR RACE!`;
            this._finalizeMatch(true, label);
            return;
          } else if (this.finishCountdownTimer === null) {
            this.finishCountdownTimer = 12;
            this.onEvent({
              type: 'team_completed',
              team: tk,
              timeSec: this.teamRaceState[tk].finishTimeSec,
              finishCountdownSec: 12
            });
          }
        }
      }
      return;
    }

    // 2. PROTECT GRANDPA MODE: Win by eliminating all enemies!
    if (this.levelData?.isProtectGrandpa && this.elapsedTime > 1.5 && this.levelManager.getAliveEnemyCount() === 0) {
      if (this.dualTeam) {
        for (const obj of Object.values(this.teamObjectives)) {
          if (obj.status === 'active') {
            obj.status = 'completed';
            obj.finishTimeSec = Math.round(this.elapsedTime * 10) / 10;
          }
        }
        this._finalizeDualTeamRound('👵 ALL ENEMIES ELIMINATED — GRANDPA IS SAFE!');
      } else {
        this._finalizeMatch(true, '👵 ALL ENEMIES ELIMINATED — GRANDPA IS SAFE!');
      }
      return;
    }

    // 3. Protect Your Donut PvP base check
    if (this.levelData?.isDonutBattle) {
      const p = this.cargoBody.position;
      const rPos = this.levelData.redBasePos;
      const bPos = this.levelData.blueBasePos;
      const rad = this.levelData.baseRadius || 6.5;
      const dRed = Math.hypot(p.x - rPos[0], p.z - rPos[2]);
      const dBlue = Math.hypot(p.x - bPos[0], p.z - bPos[2]);
      this.bestDistance = Math.max(this.bestDistance, Math.round(Math.abs(p.z) * 10) / 10);

      if (dRed <= rad) {
        this.donutWinningTeam = 'RED TEAM';
        this._finalizeMatch(true, '🍩 RED TEAM DELIVERED THE DONUT TO RED BASE!');
        return;
      }
      if (dBlue <= rad) {
        this.donutWinningTeam = 'BLUE TEAM';
        this._finalizeMatch(true, '🍩 BLUE TEAM DELIVERED THE DONUT TO BLUE BASE!');
        return;
      }
      if (p.y < this.levelData.fallLimitY) {
        this.carryPhysics.releaseAll();
        this.cargoBody.position.set(0, 2.0, 0);
        this.cargoBody.velocity.set(0, 0, 0);
        this.cargoBody.angularVelocity.set(0, 0, 0);
        this.onEvent({ type: 'donut_reset', message: '🍩 Donut fell off — Respawned at center!' });
      }
      return;
    }

    // 4. Standard & Dual-Team Cargo Progress / Checkpoints / Fall / Finish
    for (const obj of Object.values(this.teamObjectives)) {
      if (obj.status !== 'active' || !obj.body) continue;
      const p = obj.body.position;
      const dist = Math.max(0, Math.round((-p.z) * 10) / 10);
      if (dist > obj.bestDistance) obj.bestDistance = dist;
      if (dist > this.bestDistance) this.bestDistance = dist;

      if (this.levelData.isEndless) {
        const genRes = this.levelManager.updateEndlessGeneration(p.z);
        if (genRes) {
          this.onEvent({ type: 'endless_chunks', added: genRes.added, removedSectionIds: genRes.removedSectionIds });
        }
      }

      const sec = this.levelManager.getSectionForZ(p.z);
      if (sec && sec.id > this.currentSection) {
        this.currentSection = sec.id;
      }

      const cps = this.levelData.checkpoints || [];
      for (let i = obj.checkpointIndex + 1; i < cps.length; i++) {
        const cp = cps[i];
        const dx = p.x - cp.pos[0];
        const dz = p.z - cp.pos[2];
        if (Math.hypot(dx, dz) < 7.5 && Math.abs(p.y - cp.pos[1]) < 4.5) {
          obj.checkpointIndex = i;
          this.onEvent({ type: 'checkpoint', team: obj.team, checkpointIndex: i, name: cp.name, section: cp.section });
        }
      }

      if (p.y < this.levelData.fallLimitY) {
        obj.hadDrop = true;
        obj.drops++;
        const msg = this.levelData.isEndless
          ? `FELL AT ${Math.round(obj.bestDistance)}m!`
          : 'OBJECT DROPPED OFF THE SKYSCRAPER!';
        this._handleTeamFailure(obj.team, msg);
        continue;
      }

      if (this.levelData.finishPos) {
        const fp = this.levelData.finishPos;
        const distToFinish = Math.hypot(p.x - fp[0], p.z - fp[2]);
        if (distToFinish <= (this.levelData.finishRadius + (this.dualTeam ? 2.5 : 0)) && Math.abs(p.y - fp[1]) < 4.0) {
          this._handleTeamVictory(obj.team);
        }
      }
    }
  }

  _handleTeamVictory(teamKey) {
    const obj = this.teamObjectives[teamKey];
    if (!obj || obj.status !== 'active') return;
    if (obj.pizzaStack) obj.pizzaStack.deliverStackedOnTray();
    obj.status = 'completed';
    obj.finishTimeSec = Math.round(this.elapsedTime * 10) / 10;
    obj.carryPhysics.releaseAll();

    // Toilet Paper Delivery Synchronized Grandpa Restroom Finale!
    if (this.mode === 'toilet_paper_delivery') {
      this.onEvent({
        type: 'grandpa_restroom_finale',
        team: teamKey,
        pos: this.levelData.finishPos || [0, 0.5, -180],
        durationSec: 4.2
      });
    }

    if (!this.dualTeam) {
      if (this.mode === 'toilet_paper_delivery') {
        this.status = 'finale';
        this.finaleTimer = 4.2;
        this.finalePendingReason = '🚽 TOILET PAPER DELIVERED — GRANDPA MADE IT TO THE RESTROOM!';
      } else {
        this._finalizeMatch(true, 'DELIVERY COMPLETE!');
      }
      return;
    }

    const otherKey = teamKey === 'red' ? 'blue' : 'red';
    const other = this.teamObjectives[otherKey];
    if (!other || other.status !== 'active') {
      this._finalizeDualTeamRound(`${teamKey.toUpperCase()} TEAM COMPLETED THE DELIVERY!`);
    } else if (this.finishCountdownTimer === null) {
      this.finishCountdownTimer = 25;
      this.onEvent({
        type: 'team_completed',
        team: teamKey,
        timeSec: obj.finishTimeSec,
        finishCountdownSec: 25
      });
    }
  }

  _handleTeamFailure(teamKey, reason) {
    if (this.status !== 'running' || this._ended) return;
    const obj = this.teamObjectives[teamKey];
    if (!obj || obj.status !== 'active') return;
    obj.status = 'failed';
    obj.failReason = reason;
    obj.carryPhysics.releaseAll();

    if (!this.dualTeam) {
      this._finalizeMatch(false, reason);
      return;
    }

    this.onEvent({ type: 'team_failed', team: teamKey, reason });
    this._tickFailedTeams.add(teamKey);
    this._pendingDualFailReason = reason;

    // If triggered outside _stepFixed (e.g. direct hit or test), flush immediately
    if (!this._inStepFixed) {
      this._flushDualTeamFailures();
    }
  }

  _flushDualTeamFailures() {
    if (!this.dualTeam || this.status !== 'running' || this._ended) return;
    if (this._tickFailedTeams.size === 0) return;

    const redFailed = this._tickFailedTeams.has('red') || this.teamObjectives.red?.status === 'failed';
    const blueFailed = this._tickFailedTeams.has('blue') || this.teamObjectives.blue?.status === 'failed';
    const reason = this._pendingDualFailReason || 'OBJECT FAILED!';
    this._tickFailedTeams.clear();
    this._pendingDualFailReason = null;

    if (redFailed && blueFailed) {
      this._explicitRoundWinner = 'tie';
      this._finalizeDualTeamRound('⚖️ BOTH TEAMS FAILED SIMULTANEOUSLY — DRAW ROUND!');
    } else if (redFailed) {
      this._explicitRoundWinner = 'blue';
      this._finalizeDualTeamRound(`🔵 BLUE TEAM WINS THE ROUND! (Red Team: ${reason})`);
    } else if (blueFailed) {
      this._explicitRoundWinner = 'red';
      this._finalizeDualTeamRound(`🔴 RED TEAM WINS THE ROUND! (Blue Team: ${reason})`);
    }
  }

  _finalizeDualTeamRound(reason) {
    if (this.status !== 'running' && this.status !== 'finale') return;
    const red = this.teamObjectives.red;
    const blue = this.teamObjectives.blue;
    const anyCompleted = red?.status === 'completed' || blue?.status === 'completed';
    const survivedWin = this._explicitRoundWinner === 'red' || this._explicitRoundWinner === 'blue';

    let finalReason = reason;
    if (!this._explicitRoundWinner) {
      if (red?.status === 'completed' && blue?.status !== 'completed') {
        this._explicitRoundWinner = 'red';
        finalReason = '🔴 RED TEAM WINS THE ROUND!';
      } else if (blue?.status === 'completed' && red?.status !== 'completed') {
        this._explicitRoundWinner = 'blue';
        finalReason = '🔵 BLUE TEAM WINS THE ROUND!';
      } else if (red?.status === 'completed' && blue?.status === 'completed') {
        this._explicitRoundWinner = (red.finishTimeSec <= blue.finishTimeSec) ? 'red' : 'blue';
        finalReason = this._explicitRoundWinner === 'red'
          ? '🔴 RED TEAM FINISHED FIRST!'
          : '🔵 BLUE TEAM FINISHED FIRST!';
      }
    }
    this._finalizeMatch(anyCompleted || survivedWin, finalReason);
  }

  _finalizeMatch(victory, reason) {
    if (this._ended || this._stopped || this.status === 'victory' || this.status === 'failed') return;
    this._ended = true;
    this.status = victory ? 'victory' : 'failed';
    for (const obj of Object.values(this.teamObjectives)) {
      obj.carryPhysics.releaseAll();
    }
    const results = this._computeResults(victory, reason);
    this.onEvent({ type: victory ? 'victory' : 'failure', reason, results });
    this.onRoundEnd(results);
  }

  _buildTeamPerformance(teamKey) {
    const totalLen = Math.max(1, this.levelData?.totalLength || 100);

    // 1. Racing & Runner modes (Car Race, Pig Race, Subway Surfer): use real per-team distance & finish times
    if (this.levelData?.isCarRace || this.levelData?.isPigRace || this.levelData?.isSubwaySurfer) {
      const rs = this.teamRaceState[teamKey] || { bestDistance: 0, completed: false, finishTimeSec: null };
      const progress = rs.completed ? 100 : Math.min(99, Math.round((rs.bestDistance / totalLen) * 100));
      const wonFirst = this.raceWinnerTeam === teamKey;
      return {
        completed: rs.completed,
        failed: !rs.completed,
        progress,
        durability: rs.completed ? 100 : Math.max(20, progress),
        stability: wonFirst ? 100 : rs.completed ? 85 : Math.max(30, Math.round(progress * 0.8)),
        avgStability: wonFirst ? 100 : rs.completed ? 85 : Math.max(30, Math.round(progress * 0.8)),
        finishTimeSec: rs.finishTimeSec ?? Math.round(this.elapsedTime * 10) / 10,
        drops: 0,
        broken: false,
        lostPizzas: 0,
        eliminations: 0,
        coins: 0,
        bonusPoints: wonFirst ? 120 : 0,
        timedOut: this.elapsedTime >= this.roundTimeLimit && !rs.completed
      };
    }

    // 1b. Rock Paper Scissors Showdown: Best-of-3 wins
    if (this.levelData?.isRpsShowdown && this.rpsController) {
      const wins = this.rpsController.scores[teamKey] || 0;
      const won = this.raceWinnerTeam === teamKey;
      return {
        completed: won,
        failed: !won,
        progress: Math.min(100, Math.round((wins / 2) * 100)),
        durability: won ? 100 : 50,
        stability: won ? 100 : 75,
        avgStability: won ? 100 : 75,
        finishTimeSec: Math.round(this.elapsedTime * 10) / 10,
        drops: 0,
        broken: false,
        lostPizzas: 0,
        eliminations: wins,
        coins: 0,
        timedOut: false
      };
    }

    // 2. Mini Militia Combat Arena: use real team kills
    if (this.levelData?.isMiniMilitia) {
      const target = Math.max(1, this.levelData.targetKillsMp || 15);
      const kills = this.miniMilitiaKills[teamKey] || 0;
      const won = this.raceWinnerTeam === teamKey;
      const progress = Math.min(100, Math.round((kills / target) * 100));
      return {
        completed: won,
        failed: !won,
        progress,
        durability: won ? 100 : Math.max(25, progress),
        stability: won ? 95 : 70,
        avgStability: won ? 95 : 70,
        finishTimeSec: Math.round(this.elapsedTime * 10) / 10,
        drops: 0,
        broken: false,
        lostPizzas: 0,
        eliminations: kills,
        coins: 0,
        timedOut: this.elapsedTime >= this.roundTimeLimit && !won
      };
    }

    // 3. Protect Your Donut PvP: use real winning team & donut proximity
    if (this.levelData?.isDonutBattle) {
      const won = (teamKey === 'red' && this.donutWinningTeam === 'RED TEAM')
        || (teamKey === 'blue' && this.donutWinningTeam === 'BLUE TEAM');
      const p = this.cargoBody?.position;
      const targetBase = teamKey === 'blue' ? this.levelData.blueBasePos : this.levelData.redBasePos;
      let progress = won ? 100 : 0;
      if (!won && p && targetBase) {
        const distToBase = Math.hypot(p.x - targetBase[0], p.z - targetBase[2]);
        const maxDist = Math.max(10, Math.abs((this.levelData.blueBasePos?.[2] || 14) - (this.levelData.redBasePos?.[2] || -14)));
        progress = Math.max(0, Math.min(95, Math.round((1 - distToBase / maxDist) * 100)));
      }
      return {
        completed: won,
        failed: !won,
        progress,
        durability: won ? 100 : Math.max(30, progress),
        stability: won ? 90 : 65,
        avgStability: won ? 90 : 65,
        finishTimeSec: Math.round(this.elapsedTime * 10) / 10,
        drops: 0,
        broken: false,
        lostPizzas: 0,
        eliminations: this.teamObjectives[teamKey]?.eliminations || 0,
        coins: 0,
        timedOut: this.elapsedTime >= this.roundTimeLimit && !won
      };
    }

    const obj = this.teamObjectives[teamKey];
    if (!obj) {
      return {
        completed: false,
        failed: true,
        progress: 0,
        durability: 0,
        stability: 0,
        avgStability: 0,
        finishTimeSec: Math.round(this.elapsedTime * 10) / 10,
        drops: 0,
        broken: false,
        lostPizzas: 0,
        eliminations: 0,
        coins: 0,
        timedOut: this.elapsedTime >= this.roundTimeLimit
      };
    }

    const avgStab = obj.stabilitySamples > 0 ? Math.round(obj.stabilitySum / obj.stabilitySamples) : Math.round(obj.stabilitySystem.stability);
    return {
      completed: obj.status === 'completed',
      failed: obj.status === 'failed',
      progress: obj.status === 'completed' ? 100 : Math.min(100, Math.round((obj.bestDistance / totalLen) * 100)),
      durability: Math.round(obj.durabilitySystem.durability),
      stability: Math.round(obj.stabilitySystem.stability),
      avgStability: avgStab,
      finishTimeSec: obj.finishTimeSec || Math.round(this.elapsedTime * 10) / 10,
      drops: obj.drops,
      broken: obj.durabilitySystem.durability <= 0,
      lostPizzas: obj.pizzaStack ? obj.pizzaStack.lostPizzas : 0,
      eliminations: obj.eliminations,
      coins: obj.coins,
      timedOut: this.elapsedTime >= this.roundTimeLimit && obj.status !== 'completed'
    };
  }

  _computeResults(victory, reason) {
    const primary = this.teamObjectives.red;
    const durability = Math.round(primary.durabilitySystem.durability);
    const timeSec = Math.round(this.elapsedTime * 10) / 10;
    const pizzasDelivered = primary.pizzaStack
      ? (victory ? Math.max(primary.pizzaStack.deliveredPizzas, primary.pizzaStack.remainingPizzas) : primary.pizzaStack.deliveredPizzas)
      : 0;
    const teamDelivered = primary.pizzaStack ? { ...primary.pizzaStack.teamDelivered } : null;

    let winningTeam = this.donutWinningTeam
      ? `${this.donutWinningTeam} WINS!`
      : this.raceWinnerName
        ? `🏆 ${this.raceWinnerName} WINS!`
        : null;

    if (this.dualTeam && this.teamObjectives.red && this.teamObjectives.blue) {
      const r = this.teamObjectives.red;
      const b = this.teamObjectives.blue;
      if (r.status === 'completed' && b.status !== 'completed') winningTeam = 'RED TEAM WINS!';
      else if (b.status === 'completed' && r.status !== 'completed') winningTeam = 'BLUE TEAM WINS!';
      else if (r.bestDistance > b.bestDistance) winningTeam = 'RED TEAM WINS!';
      else if (b.bestDistance > r.bestDistance) winningTeam = 'BLUE TEAM WINS!';
      else winningTeam = 'TIE ROUND!';
    } else if (this.mode === 'pizza_panic' && this.teamMode && teamDelivered) {
      if (teamDelivered.red > teamDelivered.blue) winningTeam = 'RED TEAM WINS!';
      else if (teamDelivered.blue > teamDelivered.red) winningTeam = 'BLUE TEAM WINS!';
      else winningTeam = 'TIE GAME!';
      reason = `${winningTeam} (Red: ${teamDelivered.red} vs Blue: ${teamDelivered.blue} Pizzas)`;
    }

    const pizzasLost = primary.pizzaStack ? primary.pizzaStack.lostPizzas : 0;
    const grandpaAwakeCount = primary.grandpaSleep ? primary.grandpaSleep.timesWoken : 0;
    const sleepFinal = primary.grandpaSleep ? Math.round(primary.grandpaSleep.sleepMeter) : 100;

    let score = 0;
    if (this.mode === 'endless_climb') {
      score = Math.round(this.bestDistance * 25 + durability * 5);
    } else if (victory) {
      const speedBonus = Math.max(0, Math.round(600 - timeSec * 2));
      const conditionBonus = this.mode === 'pizza_panic'
        ? pizzasDelivered * 30
        : this.mode === 'grandpa_express' || this.mode === 'protect_grandpa'
          ? sleepFinal * 10 + (grandpaAwakeCount === 0 ? 500 : 0) + this.combat.totalEliminations * 150
          : durability * 12 + this.combat.totalEliminations * 100;
      score = 1000 + speedBonus + conditionBonus + (!primary.hadDrop ? 300 : 0);
    } else {
      score = Math.round(this.bestDistance * 4 + this.combat.totalEliminations * 40);
    }

    const coinsEarned = victory ? Math.max(50, Math.round(score / 12)) : Math.max(10, Math.round(score / 25));
    const xpEarned = victory ? Math.max(80, Math.round(score / 8)) : Math.max(20, Math.round(score / 18));

    const achievements = [];
    if (victory) achievements.push('first_delivery');
    if (victory && this.mode === 'glass_run' && durability >= 98) achievements.push('perfect_glass_run');
    if (victory && this.mode === 'pizza_panic' && pizzasDelivered >= 40) achievements.push('pizza_survivor');
    if (victory && this.mode === 'grandpa_express' && grandpaAwakeCount === 0) achievements.push('grandpa_stayed_asleep');
    if (victory && !primary.hadDrop) achievements.push('no_drop_challenge');
    if (this.mode === 'endless_climb' && this.bestDistance >= 100) achievements.push('endless_climber');

    const teamPerformances = {
      red: this._buildTeamPerformance('red'),
      blue: this._buildTeamPerformance('blue'),
      roundWinner: this._explicitRoundWinner || (this.raceWinnerTeam || null)
    };

    return {
      roundId: this.roundId,
      victory,
      reason,
      mode: this.mode,
      subLevel: this.subLevel,
      dualTeam: this.dualTeam,
      teamMode: this.teamMode,
      modifier: this.modifier,
      roundInfo: this.roundInfo,
      teamPerformances,
      teamDelivered,
      winningTeam,
      objectType: this.cargoSpec.type,
      score,
      timeSec,
      durability,
      crackStage: primary.durabilitySystem.getCrackStage(),
      bullCargoHits: primary.bullCargoHits,
      eliminations: this.combat.totalEliminations,
      pizzasDelivered,
      pizzasLost,
      grandpaAwakeCount,
      sleepFinal,
      distance: Math.round(this.bestDistance),
      hadDrop: primary.hadDrop,
      coinsEarned,
      xpEarned,
      achievements,
      playersCount: this.players.size
    };
  }

  getInitPayload() {
    return {
      roundId: this.roundId,
      roomCode: this.roomCode,
      mode: this.mode,
      difficulty: this.difficulty,
      subLevel: this.subLevel,
      dualTeam: this.dualTeam,
      modifier: this.modifier,
      roundInfo: this.roundInfo,
      tournamentState: this.tournamentState,
      seed: this.seed,
      levelData: this.levelData,
      cargoSpec: this.cargoSpec,
      snapshot: this.getSnapshot()
    };
  }

  _serializeBody(b) {
    if (!b) return null;
    return {
      p: [
        Math.round(b.position.x * 100) / 100,
        Math.round(b.position.y * 100) / 100,
        Math.round(b.position.z * 100) / 100
      ],
      q: [
        Math.round(b.quaternion.x * 1000) / 1000,
        Math.round(b.quaternion.y * 1000) / 1000,
        Math.round(b.quaternion.z * 1000) / 1000,
        Math.round(b.quaternion.w * 1000) / 1000
      ],
      v: [
        Math.round(b.velocity.x * 100) / 100,
        Math.round(b.velocity.y * 100) / 100,
        Math.round(b.velocity.z * 100) / 100
      ]
    };
  }

  getSnapshot() {
    const playersArr = [];
    for (const pl of this.players.values()) {
      const obj = this._getObjectiveForPlayer(pl);
      playersArr.push({
        id: pl.id,
        name: pl.name,
        cosmetics: pl.cosmetics,
        p: [
          Math.round(pl.body.position.x * 100) / 100,
          Math.round(pl.body.position.y * 100) / 100,
          Math.round(pl.body.position.z * 100) / 100
        ],
        v: [
          Math.round(pl.body.velocity.x * 100) / 100,
          Math.round(pl.body.velocity.y * 100) / 100,
          Math.round(pl.body.velocity.z * 100) / 100
        ],
        yaw: Math.round(pl.yaw * 100) / 100,
        anim: pl.animState,
        team: pl.team,
        hp: Math.round(pl.hp),
        maxHp: pl.maxHp,
        weapon: pl.weapon,
        weaponSeq: pl.weaponSeq || 0,
        swinging: pl.attackSwingTimer > 0,
        sliding: pl.slideTimer > 0,
        ko: pl.koTimer > 0,
        driving: this.levelManager.isPlayerDriving(pl.id),
        carrying: obj ? obj.carryPhysics.isPlayerCarrying(pl.id) : false,
        carryingPizza: obj?.pizzaStack ? obj.pizzaStack.isPlayerCarryingIndividual(pl.id) : false,
        handleIndex: obj ? obj.carryPhysics.getAttachedHandleIndex(pl.id) : -1,
        powerUp: this.levelManager.powerUps.getState(pl.id)
      });
    }

    const primary = this.teamObjectives.red;
    const totalLen = Math.max(1, this.levelData.totalLength || 100);
    const cargo = this._serializeBody(primary?.body);

    let teamCargos = null;
    let teamStates = null;
    if (this.dualTeam) {
      teamCargos = {};
      teamStates = {};
      for (const [tk, obj] of Object.entries(this.teamObjectives)) {
        teamCargos[tk] = this._serializeBody(obj.body);
        teamStates[tk] = {
          status: obj.status,
          durability: Math.round(obj.durabilitySystem.durability),
          crackStage: obj.durabilitySystem.getCrackStage(),
          stability: Math.round(obj.stabilitySystem.stability),
          progress: obj.status === 'completed' ? 100 : Math.min(100, Math.round((obj.bestDistance / totalLen) * 100)),
          checkpoint: obj.checkpointIndex,
          carrierCount: obj.carryPhysics.getCarrierCount(),
          warningText: obj.carryPhysics.warningText,
          eliminations: obj.eliminations,
          finishTimeSec: obj.finishTimeSec,
          grandpa: obj.grandpaSleep ? obj.grandpaSleep.getState() : null,
          pizza: obj.pizzaStack ? obj.pizzaStack.serialize() : null
        };
      }
    }

    const progress = this.levelData.isEndless
      ? Math.round(this.bestDistance)
      : Math.min(100, Math.round((this.bestDistance / totalLen) * 100));

    const obstacles = this.levelManager.getDynamicObstacleStates();
    obstacles.projectiles = this.combat.serializeProjectiles();

    return {
      roundId: this.roundId,
      seq: ++this.snapshotSeq,
      t: Date.now(),
      elapsed: Math.round(this.elapsedTime * 10) / 10,
      timeRemaining: Math.max(0, Math.round(this.roundTimeLimit - this.elapsedTime)),
      finishCountdown: this.finishCountdownTimer !== null ? Math.max(0, Math.ceil(this.finishCountdownTimer)) : null,
      status: this.status,
      dualTeam: this.dualTeam,
      modifier: this.modifier,
      roundInfo: this.roundInfo,
      players: playersArr,
      cargo,
      teamCargos,
      teamStates,
      durability: Math.round(primary.durabilitySystem.durability),
      crackStage: primary.durabilitySystem.getCrackStage(),
      bullCargoHits: primary.bullCargoHits,
      stability: Math.round(primary.stabilitySystem.stability),
      tilt: Math.round(primary.stabilitySystem.tiltDegrees),
      inputConflict: Math.round(primary.carryPhysics.inputConflict * 100) / 100,
      warningText: primary.carryPhysics.warningText,
      carrierCount: primary.carryPhysics.getCarrierCount(),
      subLevel: this.subLevel,
      teamMode: this.teamMode,
      section: this.currentSection,
      checkpoint: primary.checkpointIndex,
      progress,
      distance: Math.round(this.bestDistance),
      obstacles,
      rps: this.rpsController ? this.rpsController.getPublicState() : null,
      miniMilitiaKills: this.levelData?.isMiniMilitia ? { ...this.miniMilitiaKills } : null,
      miniMilitiaTargetKills: this.levelData?.isMiniMilitia ? (this.levelData.targetKillsMp || 15) : null,
      pizza: primary.pizzaStack ? primary.pizzaStack.serialize() : null,
      teamPizzas: this.dualTeam
        ? {
            red: this.teamObjectives.red?.pizzaStack ? this.teamObjectives.red.pizzaStack.serialize() : null,
            blue: this.teamObjectives.blue?.pizzaStack ? this.teamObjectives.blue.pizzaStack.serialize() : null
          }
        : null,
      grandpa: primary.grandpaSleep ? primary.grandpaSleep.getState() : null,
      chaosEvent: this.levelManager.activeChaosEvent
        ? {
            id: this.levelManager.activeChaosEvent.id,
            name: this.levelManager.activeChaosEvent.name,
            remaining: Math.round(this.levelManager.chaosEventTimer)
          }
        : null
    };
  }
}
