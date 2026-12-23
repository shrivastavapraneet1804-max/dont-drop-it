import { PhysicsEngine, COLLISION_GROUPS } from './PhysicsEngine.js';
import { LevelManager } from './levels/LevelManager.js';
import { RpsShowdownController } from './levels/RockPaperScissors.js';
import { CarryPhysics } from './physics/CarryPhysics.js';
import { StabilitySystem } from './physics/StabilitySystem.js';
import { DurabilitySystem } from './physics/DurabilitySystem.js';
import { CombatSystem, WEAPONS, getAllowedWeaponsForMode, getDefaultWeaponForMode } from './physics/CombatSystem.js';
import { createObjectPhysicsBody, getObjectSpec } from './objects/ObjectFactory.js';
import { PizzaStackPhysics } from './objects/PizzaStack.js';
import { GrandpaSleepSystem } from './objects/Grandpa.js';
import { Renderer } from './Renderer.js';
import { GameCamera } from './Camera.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from './AudioManager.js';
import { MultiplayerManager } from './MultiplayerManager.js';
import { apiUrl, showBridgeInterstitial } from './PlaygamaBridge.js';

/**
 * Master Client Game Controller (v6).
 * Drives both Solo Mode (with Weapons/HP Combat, AI Rival Racers in Car Race,
 * Raging Granny in Protect Grandpa, and Rival Bot in Protect Your Donut)
 * and Online Multiplayer Mode (server-authoritative snapshots via Socket.IO).
 */
export class Game {
  constructor(canvasContainer, gameState, uiManager) {
    this.state = gameState;
    this.ui = uiManager;

    this.renderer = new Renderer(canvasContainer);
    this.camera = new GameCamera(window.innerWidth / Math.max(1, window.innerHeight));
    this.input = new InputManager();
    this.audio = new AudioManager();

    // Solo local simulation systems
    this.physics = new PhysicsEngine({ gravity: -18, fixedTimeStep: 1 / 60 });
    this.levelManager = new LevelManager(this.physics);
    this.carryPhysics = new CarryPhysics();
    this.stabilitySystem = new StabilitySystem();
    this.durabilitySystem = new DurabilitySystem();
    this.combat = new CombatSystem();
    this.pizzaStack = null;
    this.grandpaSleep = null;
    this.rpsController = null;

    this.localPlayers = new Map();
    this.cargoBody = null;
    this.cargoSpec = null;
    this.levelData = null;

    this.running = false;
    this.platformPaused = false;
    this.mode = 'glass_run';
    this.difficulty = 'normal';
    this.subLevel = 1;
    this.hazardOptions = { ...gameState.selectedHazardOptions };
    this.matchStatus = 'menu'; // menu | running | victory | failed
    this.activeRoundId = null;
    this.tournamentState = null;
    this.elapsedTime = 0;
    this.currentCheckpointIndex = 0;
    this.currentSection = 1;
    this.bestDistance = 0;
    this.hadDrop = false;
    this.bullCargoHits = 0;
    this.allowedWeapons = ['pan'];
    this.miniMilitiaKills = { red: 0, blue: 0 };
    this.lastFrameMs = performance.now();

    this.applySettings();

    // Wire MultiplayerManager
    this.multiplayer = new MultiplayerManager({
      onConnectionChange: (status, _socketId, meta) => {
        this.ui.setConnectionStatus(status, meta || {});
      },
      onLobbyState: (lobbyState) => {
        this.ui.renderLobby(lobbyState, this.multiplayer.roomManager.localPlayerId);
        this.ui.syncLobbyChampionshipControls(lobbyState, lobbyState.hostId === this.multiplayer.roomManager.localPlayerId);
      },
      onCountdown: (count) => {
        this.ui.showToast(`Match starting in ${count}...`, 'info');
        this.audio.playClick();
      },
      onReturnedToLobby: () => {
        this.stopActiveMatch();
        this.state.screen = 'lobby';
        this.ui.showScreen('lobby');
      },
      onGameStarted: (payload) => {
        this._startMultiplayerMatch(payload);
      },
      onLobbyNotice: (notice) => {
        if (notice?.text) this.ui.showToast(notice.text, 'info');
      },
      onReconnected: (res) => {
        this.ui.showToast(`🔄 Reconnected to room ${res.code}!`, 'success');
      },
      onReconnectFailed: (msg) => {
        this.ui.showToast(msg || 'Connection lost — please rejoin the room.', 'danger');
      },
      onTournamentState: (tState) => {
        this.tournamentState = tState;
      },
      onTournamentRoundResults: (payload) => {
        this.tournamentState = payload.summary || this.tournamentState;
        this.matchStatus = 'results';
        this.state.screen = 'results';
        this.ui.cancelAutoAdvance?.();
        const e = payload.entry;
        if (e) {
          const winTxt = e.roundWinner === 'red' ? 'RED TEAM +1 PT' : e.roundWinner === 'blue' ? 'BLUE TEAM +1 PT' : 'DRAW (0 PTS)';
          this.ui.showToast(`🏆 Round ${e.roundNumber}: ${winTxt}`, 'success');
        }
        if (!payload.isChampionshipOver) {
          this.ui.showChampionshipRoundResults?.(payload, this.multiplayer.roomManager.isHost());
        }
      },
      onTournamentCountdown: (payload) => {
        const label = payload.isSuddenDeath ? '⚡ SUDDEN DEATH' : `Round ${payload.nextRound}`;
        this.ui.updateIntermissionCountdown?.(payload);
        if (payload.seconds === 5 || payload.seconds <= 3) {
          this.ui.showToast(`Next: ${label} in ${payload.seconds}s...`, 'info');
        }
      },
      onTournamentFinalResults: (summary) => {
        this.matchStatus = 'results';
        this.state.screen = 'results';
        this.ui.cancelAutoAdvance?.();
        this.audio.playTournamentFanfare();
        const winText = summary.winner === 'red' ? '🔴 RED TEAM WINS THE CHAMPIONSHIP!' : summary.winner === 'blue' ? '🔵 BLUE TEAM WINS THE CHAMPIONSHIP!' : '🏆 CHAMPIONSHIP TIE!';
        this.ui.showToast(`${winText} (${summary.scores.red} - ${summary.scores.blue})`, 'success');
        this.ui.showChampionshipFinalResults?.(summary, this.multiplayer.roomManager.isHost());
      },
      onGameEvent: (ev) => {
        this._handleGameEvent(ev);
      }
    });

    // Wire Input Actions
    this.input.onGrabToggle = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) this.multiplayer.sendGrabToggle();
      else this._soloToggleGrab();
    };

    this.input.onVehicleToggle = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) this.multiplayer.sendVehicleToggle();
      else this._soloToggleVehicle();
    };

    this.input.onPowerUpUse = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) this.multiplayer.sendUsePowerUp();
      else this._soloUsePowerUp();
    };

    this.input.onPunch = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) this.multiplayer.sendAttack();
      else this._soloAttack();
    };

    this.input.onWeaponSwitch = (weaponArg) => {
      if (this.matchStatus !== 'running') return;
      if (!this.allowedWeapons || this.allowedWeapons.length === 0) return;
      let weaponId = null;
      if (typeof weaponArg === 'number') {
        weaponId = this.allowedWeapons[weaponArg];
        if (!weaponId) return; // slot not available in this mode
      } else if (weaponArg === null) {
        if (this.allowedWeapons.length <= 1) return;
        weaponId = null;
      } else if (typeof weaponArg === 'string') {
        if (!this.allowedWeapons.includes(weaponArg)) return;
        weaponId = weaponArg;
      }
      this.audio.playWeaponSwitch();
      if (this.state.isMultiplayer) this.multiplayer.sendWeaponSwitch(weaponId);
      else this._soloSwitchWeapon(weaponId);
    };

    this.input.onSlide = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) {
        this.multiplayer.sendSlide();
      } else {
        const lp = this.localPlayers.get('local_player');
        if (lp && (lp.slideTimer || 0) <= 0.1) lp.slideTimer = 0.75;
      }
    };

    this.input.onScoreboardToggle = (show) => {
      const snap = this.state.isMultiplayer ? this.multiplayer.networkState.latest : null;
      this.ui.toggleScoreboard(show, snap, this.tournamentState);
    };

    this.input.onRespawnCheckpoint = () => {
      if (this.matchStatus !== 'running') return;
      if (this.state.isMultiplayer) this.multiplayer.sendRespawnCheckpoint();
      else this._soloRespawnCheckpoint();
    };

    window.addEventListener('keydown', (e) => {
      if (this.matchStatus !== 'running' || !this.levelData?.isRpsShowdown) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'KeyJ') this.submitRpsChoice('rock');
      else if (e.code === 'KeyK') this.submitRpsChoice('paper');
      else if (e.code === 'KeyL') this.submitRpsChoice('scissors');
    });

    const handleViewportResize = () => {
      const vw = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
      const vh = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
      const w = Math.max(1, vw || window.innerWidth);
      const h = Math.max(1, vh || window.innerHeight);
      this.renderer.resize(w, h);
      this.camera.resize(w, h);
    };
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', () => {
      handleViewportResize();
      setTimeout(handleViewportResize, 140);
      setTimeout(handleViewportResize, 350);
    });
    document.addEventListener('fullscreenchange', () => setTimeout(handleViewportResize, 80));
    document.addEventListener('webkitfullscreenchange', () => setTimeout(handleViewportResize, 80));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportResize);
    }

    this._startLoop();
  }

  applySettings() {
    const s = this.state.profile.settings;
    this.audio.setVolume(s.masterVolume, s.sfxEnabled);
    this.camera.sensitivity = s.cameraSensitivity || 1.0;
    this.renderer.setQuality(s.quality || 'high');
    this.ui.updateTouchControlsVisibility(s.showTouchControls);
  }

  setPlatformPaused(paused) {
    this.platformPaused = Boolean(paused);
    if (!this.platformPaused) {
      this.lastFrameMs = performance.now();
    }
  }

  returnToMainMenu() {
    this.ui.cancelAutoAdvance?.();
    const shouldShowAd = !this.state.isMultiplayer && this.matchStatus !== 'menu';
    if (this.state.isMultiplayer) {
      this.multiplayer.leaveRoom();
      this.state.isMultiplayer = false;
    }
    this.stopActiveMatch();
    this.matchStatus = 'menu';
    this.renderer.setMenuMode(true);
    this.camera.setMode('menu');
    if (shouldShowAd) showBridgeInterstitial();
    this.state.screen = 'menu';
    this.ui.showScreen('menu');
  }

  stopActiveMatch() {
    this.ui.cancelAutoAdvance?.();
    this.physics.reset();
    this.levelManager.clear();
    this.carryPhysics.reset();
    this.combat.reset();
    this.localPlayers.clear();
    this.pizzaStack = null;
    this.grandpaSleep = null;
    this.rpsController = null;
    this.cargoBody = null;
    this.renderer.clearLevel();
    this.ui.clearFartBlur?.();
  }

  startSoloMatch(mode, difficulty = 'normal', subLevel = 1, hazardOptions = null) {
    if (this.ui?._isTouchDevice?.()) {
      this.ui.requestFullscreenLandscape();
    }
    this.state.isMultiplayer = false;
    this.mode = mode;
    this.difficulty = difficulty;
    this.subLevel = Number(subLevel) || 1;
    this.hazardOptions = hazardOptions ? { ...hazardOptions } : { ...this.state.selectedHazardOptions };
    this.stopActiveMatch();

    const seed = Math.floor(Math.random() * 1e9);
    this.levelData = this.levelManager.loadMode(mode, difficulty, seed, null, this.subLevel, this.hazardOptions);
    const spec = getObjectSpec(this.levelData.objectType);
    this.cargoSpec = spec;

    this.durabilitySystem.reset({
      fragility: spec.fragility * (difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.78 : 1.0),
      minImpactVelocity: spec.minImpactVelocity
    });
    this.stabilitySystem.reset();
    this.carryPhysics.reset();
    this.combat.reset();
    this.bullCargoHits = 0;
    this.allowedWeapons = getAllowedWeaponsForMode(mode);
    this.miniMilitiaKills = { red: 0, blue: 0 };

    if (this.levelData.isSubwaySurfer || this.levelData.isPigRace || this.levelData.isMiniMilitia) {
      this.cargoBody = null;
    } else {
      const { body } = createObjectPhysicsBody(this.physics, spec.type, this.levelData.objectSpawnPos);
      this.cargoBody = body;
    }

    if (spec.type === 'pizza_tower') {
      this.pizzaStack = new PizzaStackPhysics(this.physics, this.cargoBody, spec.tierCount, spec.pizzasPerTier, {
        teamMode: false,
        fallLimitY: this.levelData.fallLimitY
      });
    }
    if (spec.type === 'grandpa') {
      this.grandpaSleep = new GrandpaSleepSystem();
    }

    if (this.cargoBody) this.physics.collisionSystem.registerImpactBody(this.cargoBody, (impact) => {
      if (this.matchStatus !== 'running' || this.elapsedTime < 1.2 || this.levelData?.isCarRace) return;
      if (impact.otherKind === 'pizza_tier') return;

      this.stabilitySystem.registerImpact(impact.impactVelocity);
      if (this.grandpaSleep) this.grandpaSleep.registerImpact(impact.impactVelocity);

      const res = this.durabilitySystem.applyImpact(impact.impactVelocity, impact.surfaceHardness, Date.now());
      if (res.damaged) {
        this._handleGameEvent({
          type: 'impact',
          damage: res.damage,
          durability: res.durability,
          stage: res.stage,
          stageChanged: res.stageChanged,
          brokeNow: res.brokeNow,
          pos: [impact.contactPoint.x, impact.contactPoint.y, impact.contactPoint.z]
        });
        if (res.brokeNow) {
          this._finishSoloMatch(false, spec.type === 'noodle_bowl' ? 'GIANT NOODLE BOWL SHATTERED!' : 'OBJECT BROKEN!');
        }
      }
    });

    // Spawn local player
    const sp = this.levelData.isDonutBattle
      ? [0, 1.0, -14]
      : this.levelData.isCarRace
        ? [-6.0, 1.2, 2]
        : this.levelData.isPigRace
          ? [-4.5, 1.2, 2]
          : this.levelData.isMiniMilitia
            ? [-10, 1.2, -48]
            : this.levelData.spawnPos;
    const pBody = this.physics.createCylinderBody({
      id: 'local_player',
      radiusTop: 0.42,
      radiusBottom: 0.42,
      height: 1.5,
      position: [sp[0], sp[1] + 0.5, sp[2]],
      mass: 2.2,
      materialName: 'player',
      group: COLLISION_GROUPS.PLAYER,
      mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
      linearDamping: 0.06,
      fixedRotation: true,
      userData: { kind: 'player', playerId: 'local_player' }
    });

    const localPlayerObj = {
      id: 'local_player',
      name: this.state.profile.name,
      team: (this.levelData.isDonutBattle || this.levelData.isMiniMilitia) ? 'red' : null,
      cosmetics: this.state.profile.cosmetics,
      body: pBody,
      moveDir: { x: 0, z: 0 },
      yaw: Math.PI,
      isGrounded: false,
      lastGroundedMs: 0,
      lastJumpMs: 0,
      jumpsUsed: 0,
      prevJumpHeld: false,
      slideTimer: 0,
      animState: 'idle',
      hp: 100,
      maxHp: 100,
      weapon: getDefaultWeaponForMode(mode),
      respawnPos: [...sp],
      attackSwingTimer: 0,
      koTimer: 0,
      coins: 0,
      lastAttackMs: 0,
      input: { moveX: 0, moveZ: 0, jump: false, sprint: false, slide: false }
    };
    pBody.addEventListener('collide', (e) => {
      if (!e.contact || e.body?.userData?.kind === 'player') return;
      const upNormal = e.contact.bi === pBody ? -e.contact.ni.y : e.contact.ni.y;
      if (upNormal > 0.55) {
        localPlayerObj.lastGroundedMs = Date.now();
      }
    });
    this.localPlayers.set('local_player', localPlayerObj);

    // Seat local player & 2 AI Rival Racers in Car Race!
    if (this.levelData.isCarRace) {
      this.levelManager.seatDriverInVehicle('local_player', 'race_car_0');
      const aiConfigs = [
        { id: 'ai_racer_1', name: 'Turbo Bot 🏎️', carId: 'race_car_1', x: -2.0, bridgeX: -6.0, speedBias: 0.9, color: '#3b82f6' },
        { id: 'ai_racer_2', name: 'Drift Bot 🏁', carId: 'race_car_2', x: 2.0, bridgeX: 6.0, speedBias: 0.85, color: '#22c55e' }
      ];
      for (const ac of aiConfigs) {
        const rb = this.physics.createCylinderBody({
          id: ac.id,
          radiusTop: 0.42,
          radiusBottom: 0.42,
          height: 1.5,
          position: [ac.x, 1.6, 2],
          mass: 2.2,
          materialName: 'player',
          group: COLLISION_GROUPS.PLAYER,
          mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
          linearDamping: 0.06,
          fixedRotation: true,
          userData: { kind: 'player', playerId: ac.id }
        });
        this.localPlayers.set(ac.id, {
          id: ac.id,
          name: ac.name,
          isRacerBot: true,
          bridgeX: ac.bridgeX,
          speedBias: ac.speedBias,
          cosmetics: { hat: 'crown', outfitColor: ac.color },
          body: rb,
          moveDir: { x: 0, z: -1 },
          yaw: Math.PI,
          isGrounded: true,
          animState: 'idle',
          hp: 100,
          maxHp: 100,
          weapon: 'pan',
          attackSwingTimer: 0,
          koTimer: 0,
          input: { moveX: 0, moveZ: -1, jump: false, sprint: false }
        });
        this.levelManager.seatDriverInVehicle(ac.id, ac.carId);
      }
    }

    // Spawn Solo AI Rival Bot in Protect Your Donut!
    if (this.levelData.isDonutBattle) {
      const botBody = this.physics.createCylinderBody({
        id: 'ai_rival',
        radiusTop: 0.42,
        radiusBottom: 0.42,
        height: 1.5,
        position: [0, 1.5, 14],
        mass: 2.2,
        materialName: 'player',
        group: COLLISION_GROUPS.PLAYER,
        mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
        linearDamping: 0.06,
        fixedRotation: true,
        userData: { kind: 'player', playerId: 'ai_rival' }
      });
      this.localPlayers.set('ai_rival', {
        id: 'ai_rival',
        name: 'Rival Bot 🤖',
        team: 'blue',
        isBot: true,
        stunTimer: 0,
        lastPunchMs: 0,
        cosmetics: { hat: 'viking', outfitColor: '#3b82f6' },
        body: botBody,
        moveDir: { x: 0, z: 0 },
        yaw: 0,
        isGrounded: true,
        animState: 'idle',
        hp: 100,
        maxHp: 100,
        weapon: 'pan',
        attackSwingTimer: 0,
        koTimer: 0,
        input: { moveX: 0, moveZ: 0, jump: false, sprint: false }
      });
    }

    // Seat local player & 2 AI Pig Racers in Pig Race!
    if (this.levelData.isPigRace) {
      this.levelManager.seatDriverInVehicle('local_player', 'race_pig_0');
      const pigBots = [
        { id: 'ai_pig_1', name: 'Bacon Dash 🐷', pigId: 'race_pig_1', x: -1.5, bridgeX: -5.5, speedBias: 0.90, color: '#3b82f6' },
        { id: 'ai_pig_2', name: 'Truffle Turbo 🐷', pigId: 'race_pig_2', x: 1.5, bridgeX: 5.5, speedBias: 0.86, color: '#22c55e' }
      ];
      for (const pb of pigBots) {
        const rb = this.physics.createCylinderBody({
          id: pb.id,
          radiusTop: 0.42,
          radiusBottom: 0.42,
          height: 1.5,
          position: [pb.x, 1.5, 2],
          mass: 2.2,
          materialName: 'player',
          group: COLLISION_GROUPS.PLAYER,
          mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
          linearDamping: 0.06,
          fixedRotation: true,
          userData: { kind: 'player', playerId: pb.id }
        });
        this.localPlayers.set(pb.id, {
          id: pb.id,
          name: pb.name,
          isPigBot: true,
          bridgeX: pb.bridgeX,
          speedBias: pb.speedBias,
          cosmetics: { hat: 'chef', outfitColor: pb.color },
          body: rb,
          moveDir: { x: 0, z: -1 },
          yaw: Math.PI,
          isGrounded: true,
          animState: 'idle',
          hp: 100,
          maxHp: 100,
          weapon: 'pan',
          attackSwingTimer: 0,
          koTimer: 0,
          input: { moveX: 0, moveZ: -1, jump: false, sprint: false }
        });
        this.levelManager.seatDriverInVehicle(pb.id, pb.pigId);
      }
    }

    // Spawn Solo AI Squad (1 Red Teammate vs 2 Blue Enemies) in Mini Militia Arena!
    if (this.levelData.isMiniMilitia) {
      const mmBots = [
        { id: 'ai_mm_red_1', name: 'Alpha Bot 🪖', team: 'red', pos: [10, 1.2, -48], weapon: 'ak47', color: '#ef4444' },
        { id: 'ai_mm_blue_1', name: 'Sniper Bot 🎯', team: 'blue', pos: [-10, 1.2, 48], weapon: 'sniper', color: '#3b82f6' },
        { id: 'ai_mm_blue_2', name: 'Bazooka Bot 🚀', team: 'blue', pos: [10, 1.2, 48], weapon: 'bazooka', color: '#2563eb' }
      ];
      for (const mb of mmBots) {
        const bb = this.physics.createCylinderBody({
          id: mb.id,
          radiusTop: 0.42,
          radiusBottom: 0.42,
          height: 1.5,
          position: [mb.pos[0], mb.pos[1] + 0.5, mb.pos[2]],
          mass: 2.2,
          materialName: 'player',
          group: COLLISION_GROUPS.PLAYER,
          mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
          linearDamping: 0.06,
          fixedRotation: true,
          userData: { kind: 'player', playerId: mb.id }
        });
        this.localPlayers.set(mb.id, {
          id: mb.id,
          name: mb.name,
          team: mb.team,
          isMilitiaBot: true,
          respawnPos: [...mb.pos],
          lastShotMs: 0,
          lastJumpMs: 0,
          cosmetics: { hat: 'viking', outfitColor: mb.color },
          body: bb,
          moveDir: { x: 0, z: 0 },
          yaw: 0,
          isGrounded: true,
          animState: 'run',
          hp: 100,
          maxHp: 100,
          weapon: mb.weapon,
          attackSwingTimer: 0,
          koTimer: 0,
          lastAttackMs: 0,
          input: { moveX: 0, moveZ: 0, jump: false, sprint: false }
        });
      }
    }

    this.elapsedTime = 0;
    this.currentCheckpointIndex = 0;
    this.currentSection = 1;
    this.bestDistance = 0;
    this.hadDrop = false;
    this.matchStatus = 'running';

    this.renderer.buildLevel(this.levelData);
    if (this.levelData.isRpsShowdown) {
      // Position local player on Red Platform and spawn visible AI Champion on Blue Platform
      const lp = this.localPlayers.get('local_player');
      if (lp) {
        lp.team = 'red';
        lp.body.position.set(-10, 1.3, 0.5);
        lp.body.velocity.set(0, 0, 0);
      }
      const aiBody = this.physics.createCylinderBody({
        id: 'ai_rps_bot',
        radiusTop: 0.42,
        radiusBottom: 0.42,
        height: 1.5,
        position: [10, 1.3, 0.5],
        mass: 2.2,
        materialName: 'player',
        group: COLLISION_GROUPS.PLAYER,
        mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.HAZARD,
        linearDamping: 0.06,
        userData: { kind: 'player', playerId: 'ai_rps_bot' }
      });
      this.localPlayers.set('ai_rps_bot', {
        id: 'ai_rps_bot',
        name: 'AI Champion 🤖',
        team: 'blue',
        isBot: true,
        cosmetics: { hat: 'crown', outfitColor: '#3b82f6' },
        body: aiBody,
        yaw: -Math.PI * 0.5,
        animState: 'idle',
        hp: 100,
        maxHp: 100,
        koTimer: 0,
        weapon: 'pan'
      });
      this.rpsController = new RpsShowdownController({
        soloAi: true,
        difficulty,
        seed,
        onEvent: (ev) => this._handleGameEvent(ev),
        onMatchComplete: ({ winner, scores }) => {
          if (winner === 'red') {
            this._finishSoloMatch(true, `✊📄✂️ YOU WON ROCK PAPER SCISSORS SHOWDOWN (${scores.red} - ${scores.blue})!`);
          } else {
            this._finishSoloMatch(false, `🤖 AI CHAMPION WON ROCK PAPER SCISSORS SHOWDOWN (${scores.blue} - ${scores.red})!`);
          }
        }
      });
    }

    if (!this.levelData.isSubwaySurfer && !this.levelData.isPigRace && !this.levelData.isMiniMilitia && !this.levelData.isRpsShowdown) {
      this.renderer.buildCargoVisual(this.cargoSpec);
    } else {
      this.renderer.clearCargo();
    }
    this.camera.yaw = 0;
    this.camera.setMode('play');
    this.state.screen = 'playing';
    this.ui.showScreen('playing');
    this.ui.configureHudForMode(this.mode, this.levelData, this.cargoSpec);
    const introMsg = this.levelData.isRpsShowdown
      ? '✊📄✂️ ROCK PAPER SCISSORS SHOWDOWN (Best of 3)! Click Rock/Paper/Scissors or press [J/K/L]!'
      : this.levelData.isSubwaySurfer
      ? '🚇 SUBWAY SURFER! [A/D] Lanes • [SPACE x2] DOUBLE JUMP over trains! • [S/Ctrl] Slide!'
      : this.levelData.isPigRace
        ? '🐷 PIG RACE! [WASD] Steer Pig • [SPACE] Jump hay bales • Outrun the chasing Raging Bulls!'
        : this.levelData.isMiniMilitia
          ? '🪖 MINI MILITIA! [1-5] AK-47/Sniper/Bazooka/Shotgun/Pan • [V] Fire • [SPACE x2] Jetpack Jump!'
          : this.levelData.isCarRace
            ? '🏎️ RACE START! W+Shift to boost, stay on the track (edges drop you!)'
            : this.levelData.isProtectGrandpa
              ? '👵 PROTECT GRANDPA (15 Sections)! [1/2/3] Weapons & [V] Attack Raging Grannies & Bulls!'
              : this.levelData.isDonutBattle
                ? '🍩 PROTECT YOUR DONUT! Grab (E), switch [1/2/3] & [V] Attack Rival Bot!'
                : `${this.levelData.title}: [E] Grab • [V] Frying Pan • [Q] Power-Up!`;
    this.ui.showToast(introMsg, 'info');
  }

  _startMultiplayerMatch(payload) {
    this.state.isMultiplayer = true;
    this.activeRoundId = payload.roundId || null;
    if (payload.tournamentState) this.tournamentState = payload.tournamentState;
    this.mode = payload.mode;
    this.difficulty = payload.difficulty;
    this.subLevel = payload.subLevel || 1;
    this.stopActiveMatch();

    this.levelData = payload.levelData;
    this.cargoSpec = payload.cargoSpec;
    this.allowedWeapons = getAllowedWeaponsForMode(this.mode);
    this.matchStatus = 'running';

    this.renderer.buildLevel(this.levelData);
    if (this.levelData?.isSubwaySurfer || this.levelData?.isPigRace || this.levelData?.isMiniMilitia || this.levelData?.isRpsShowdown) {
      this.renderer.clearCargo();
    } else {
      this.renderer.buildCargoVisual(this.cargoSpec);
    }
    this.camera.yaw = 0;
    this.camera.setMode('play');
    this.state.screen = 'playing';
    this.ui.showScreen('playing');
    this.ui.configureHudForMode(this.mode, this.levelData, this.cargoSpec);
    this.ui.showToast(`Online Match: ${this.levelData.title}!`, 'success');
  }

  restartCurrentMatch() {
    this.ui.cancelAutoAdvance?.();
    if (this.state.isMultiplayer) {
      // Only allow Play Again rematch after a finished championship (server strictly enforces this too)
      if (this.matchStatus === 'results' && this.tournamentState?.finished) {
        this.multiplayer.sendRestart();
      } else {
        this.ui.showToast('Multiplayer rounds are controlled by the server.', 'info');
      }
    } else {
      showBridgeInterstitial();
      this.startSoloMatch(this.mode, this.difficulty, this.subLevel, this.hazardOptions);
    }
  }

  startNextSubLevel() {
    this.ui.cancelAutoAdvance?.();
    if (this.state.isMultiplayer) {
      this.ui.showToast('Level progression is controlled by the server.', 'info');
      return;
    }
    const nextSub = Math.min(5, (this.subLevel || 1) + 1);
    this.state.selectedSubLevel = nextSub;
    this.startSoloMatch(this.mode, this.difficulty, nextSub, this.hazardOptions);
  }

  submitRpsChoice(choice) {
    if (this.matchStatus !== 'running' || !this.levelData?.isRpsShowdown) return;
    if (this.state.isMultiplayer) {
      this.multiplayer.sendRpsChoice(choice, (res) => {
        if (res?.ok) {
          this.audio.playRpsLock();
        } else if (res?.error) {
          this.ui.showToast(res.error, 'warn');
        }
      });
    } else if (this.rpsController) {
      const res = this.rpsController.submitChoice('local_player', choice, this.localPlayers);
      if (res?.ok) {
        this.audio.playRpsLock();
      } else if (res?.error) {
        this.ui.showToast(res.error, 'warn');
      }
    }
  }

  _soloSwitchWeapon(weaponId) {
    const pl = this.localPlayers.get('local_player');
    if (!pl) return;
    const w = this.combat.switchWeapon(pl, weaponId, this.allowedWeapons);
    this.audio.playClick();
    this.ui.showToast(`${w.icon} Equipped ${w.name}`, 'info');
  }

  _onSoloCombatPlayerHit(att, targ, weap) {
    if (!att || !targ || att.id === targ.id) return;
    if (att.team && targ.team && att.team === targ.team) return;
    if (targ.isBot) {
      targ.stunTimer = 2.0;
      if (this.carryPhysics.isPlayerCarrying(targ.id)) {
        this.carryPhysics.releasePlayer(targ.id);
        if (this.cargoBody) this.cargoBody.velocity.y = 4.0;
      }
      this.combat.damagePlayer(targ, Math.round(weap.damage * 0.65), (ev) => this._handleGameEvent(ev), weap.name, [0, 1.5, 14]);
      this.renderer.spawnImpactDust(targ.body.position, 0xfacc15, 10);
      this.ui.showToast(`${weap.icon} BONKED ${targ.name}!`, 'success');
    } else if (this.levelData?.isMiniMilitia) {
      const res = this.combat.damagePlayer(
        targ,
        Math.round(weap.damage),
        (ev) => this._handleGameEvent(ev),
        weap.name,
        targ.respawnPos || [0, 1.5, 0]
      );
      this.renderer.spawnImpactDust(targ.body.position, weap.color || 0xfacc15, 12);
      if (res?.ko) {
        const killerTeam = att.team || 'red';
        this.miniMilitiaKills[killerTeam] = (this.miniMilitiaKills[killerTeam] || 0) + 1;
        this.ui.showToast(`💥 ${att.name} eliminated ${targ.name} (${weap.icon} ${weap.name})!`, killerTeam === 'red' ? 'success' : 'danger');
      }
    }
  }

  _soloAttack() {
    const pl = this.localPlayers.get('local_player');
    if (!pl) return;
    this.combat.performAttack(
      pl,
      this.localPlayers,
      this.levelManager,
      (ev) => this._handleGameEvent(ev),
      (att, targ, weap) => this._onSoloCombatPlayerHit(att, targ, weap),
      this.allowedWeapons
    );
  }

  _soloToggleGrab() {
    const pl = this.localPlayers.get('local_player');
    if (!pl || !this.cargoBody || this.levelData?.isCarRace) return;
    if (this.levelManager.isPlayerDriving('local_player')) {
      this.ui.showToast('Press F to exit your Vehicle first!', 'info');
      return;
    }
    if (this.pizzaStack && !this.carryPhysics.isPlayerCarrying('local_player')) {
      const pRes = this.pizzaStack.toggleIndividualPickup('local_player', pl.body.position, null);
      if (pRes.action === 'pickup_pizza') {
        this.audio.playGrab();
        this.ui.showToast('Picked up dropped pizzas! Carry them to Finish!', 'success');
        return;
      } else if (pRes.action === 'drop_pizza') {
        this.audio.playRelease();
        this.ui.showToast('Set pizzas down on the floor.', 'info');
        return;
      }
    }
    const res = this.carryPhysics.toggleGrab('local_player', pl.body.position, this.cargoBody, this.cargoSpec.handles);
    if (res.action === 'grab') {
      this.audio.playGrab();
      this.ui.showToast('Grabbed handle! Move smoothly!', 'success');
    } else if (res.action === 'release') {
      this.hadDrop = true;
      this.audio.playRelease();
      this.ui.showToast('Released cargo!', 'warn');
    } else if (res.action === 'out_of_range') {
      this.ui.showToast('Move closer to the glowing yellow handles (E).', 'info');
    }
  }

  _soloToggleVehicle() {
    const pl = this.localPlayers.get('local_player');
    if (!pl) return;
    if (this.carryPhysics.isPlayerCarrying('local_player')) {
      this.carryPhysics.releasePlayer('local_player');
    }
    const res = this.levelManager.toggleVehicleDrive('local_player', pl.body.position);
    if (res.action === 'enter_vehicle') {
      this.audio.playPowerUp();
      const label = res.vehicleKind === 'boat' ? '🚤 Motor Boat' : '🚗 Pickup Truck';
      this.ui.showToast(`Driving ${label}! WASD to steer, F to exit!`, 'success');
    } else if (res.action === 'exit_vehicle') {
      if (res.exitPos) {
        pl.body.position.set(res.exitPos[0], res.exitPos[1], res.exitPos[2]);
        pl.body.velocity.set(0, 0, 0);
      }
      this.ui.showToast('Exited vehicle.', 'info');
    }
  }

  _soloUsePowerUp() {
    const res = this.levelManager.powerUps.usePowerUp('local_player', this.localPlayers, this.cargoBody, (ev) => this._handleGameEvent(ev));
    if (res.used) this.audio.playPowerUp();
  }

  _soloRespawnCheckpoint() {
    const cps = this.levelData?.checkpoints || [];
    const cp = cps[this.currentCheckpointIndex] || cps[0];
    if (!cp || !this.cargoBody) return;
    this.carryPhysics.releaseAll();
    if (!this.levelData?.isCarRace) {
      this.cargoBody.position.set(cp.pos[0], cp.pos[1] + 1.35, cp.pos[2] - 2.6);
      this.cargoBody.velocity.set(0, 0, 0);
      this.cargoBody.angularVelocity.set(0, 0, 0);
      this.cargoBody.quaternion.set(0, 0, 0, 1);
    }
    if (this.pizzaStack) this.pizzaStack.resetToTray();
    if (this.grandpaSleep) this.grandpaSleep.syncVelocity(this.cargoBody);

    const pl = this.localPlayers.get('local_player');
    if (pl) {
      pl.hp = pl.maxHp;
      pl.koTimer = 0;
      pl.body.position.set(cp.pos[0], cp.pos[1] + 1.0, cp.pos[2]);
      pl.body.velocity.set(0, 0, 0);
    }
    this.ui.showToast(`Respawned at: ${cp.name}`, 'info');
  }

  _handleGameEvent(ev) {
    if (!ev) return;
    if (this.state.isMultiplayer && this.activeRoundId && ev.roundId && ev.roundId !== this.activeRoundId) {
      return; // Ignore stale event from a previous round
    }
    const localId = this.state.isMultiplayer ? this.multiplayer.roomManager.localPlayerId : 'local_player';

    if (ev.type === 'grab_change') {
      if (ev.action === 'grab') this.audio.playGrab();
      else this.audio.playRelease();
    } else if (ev.type === 'rps_countdown') {
      this.audio.playClick();
    } else if (ev.type === 'rps_lock') {
      this.audio.playRpsLock();
    } else if (ev.type === 'rps_reveal') {
      if (ev.outcome === 'draw') {
        this.audio.playRpsDraw();
        this.ui.showToast(`⚖️ DRAW! Both picked ${String(ev.redChoice || '').toUpperCase()} — Replay round!`, 'info');
      } else {
        this.audio.playRpsReveal();
        const winLabel = ev.winner === 'red' ? '🔴 RED TEAM' : (this.state.isMultiplayer ? '🔵 BLUE TEAM' : '🤖 AI CHAMPION');
        this.ui.showToast(`🏆 ${winLabel} WINS ROUND ${ev.roundNumber}!`, 'success');
      }
    } else if (ev.type === 'rps_punish_warning') {
      this.audio.playBullCharge();
      this.ui.showToast(`⚠️ LASER CAPYBARA & BULLS LOCKING ONTO ${String(ev.loserTeam || '').toUpperCase()} TEAM!`, 'danger');
    } else if (ev.type === 'rps_punish_attack') {
      this.audio.playLaserZap();
      this.audio.playBullCharge();
    } else if (ev.type === 'rps_launch') {
      this.audio.playRpsLaunch();
      this.camera.addShake(ev.isFinalDefeat ? 0.9 : 0.55);
    } else if (ev.type === 'grandpa_restroom_finale') {
      this.audio.playGrandpaDanceFinale();
      this.renderer.startGrandpaRestroomFinale(ev.pos || this.levelData?.finishPos || [0, 0.5, -244]);
      this.ui.showToast('🚽 Grandpa got the Toilet Paper! WATCH THE RESTROOM FINALE! 💨', 'success');
    } else if (ev.type === 'animal_hit') {
      if (ev.species === 'angry_goose') this.audio.playGooseHonk();
      else this.audio.playAnimalHit();
      this.ui.showToast(`🐾 Hit by ${ev.enemyName || ev.species}!`, 'warn');
    } else if (ev.type === 'poop_slip') {
      this.audio.playSlip();
      this.ui.showToast('💩 Slipped on Cartoon Poop! BOING!', 'warn');
    } else if (ev.type === 'duck_bounce') {
      this.audio.playRubberDuck();
    } else if (ev.type === 'coin_collected') {
      this.audio.playCoin();
    } else if (ev.type === 'team_completed') {
      this.audio.playCheckpoint();
      this.ui.showToast(`🏁 ${ev.team.toUpperCase()} TEAM FINISHED! ${ev.finishCountdownSec}s left for rival team!`, 'success');
    } else if (ev.type === 'weapon_switch') {
      if (ev.playerId === localId) {
        this.audio.playClick();
        const w = WEAPONS[ev.weapon];
        if (w) this.ui.showToast(`${w.icon} ${w.name}`, 'info');
      }
    } else if (ev.type === 'weapon_attack') {
      if (ev.weapon === 'pan') this.audio.playPanClang();
      else if (ev.weapon === 'blaster' || ev.weapon === 'ak47' || ev.weapon === 'sniper' || ev.weapon === 'shotgun') {
        this.audio.playBlasterPew();
        if (ev.weapon === 'sniper' || ev.weapon === 'shotgun') this.camera.addShake(0.22);
      } else if (ev.weapon === 'bazooka' || ev.weapon === 'hammer') {
        this.audio.playHammerSmash();
        this.camera.addShake(0.4);
      }
      if (ev.pos && ev.hits > 0) this.renderer.spawnImpactDust({ x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] }, 0xfacc15, 10);
    } else if (ev.type === 'bazooka_explosion') {
      this.audio.playHammerSmash();
      this.camera.addShake(0.65);
      if (ev.pos) this.renderer.spawnImpactDust({ x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] }, 0xf97316, 22);
    } else if (ev.type === 'enemy_hit') {
      if (ev.pos) this.renderer.spawnImpactDust({ x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] }, ev.eliminated ? 0x22c55e : 0xfacc15, ev.eliminated ? 18 : 8);
      if (ev.eliminated) {
        this.audio.playEnemyKO();
        this.ui.showToast(`💥 ELIMINATED ${ev.enemyName}!`, 'success');
      } else {
        this.ui.showToast(`⚔️ ${ev.enemyName} (${ev.hp}/${ev.maxHp} HP)`, 'info');
      }
    } else if (ev.type === 'granny_hit') {
      this.audio.playGrannyYell();
      this.camera.addShake(0.55);
      this.ui.showToast(ev.target === 'cargo' ? '👵 Raging Granny whacked Grandpa!' : '👵 WHACKED by Raging Granny!', 'danger');
    } else if (ev.type === 'player_ko') {
      this.audio.playTrollingLose();
      this.camera.addShake(0.6);
      this.ui.showToast(`💀 ${ev.playerName} KO'd! Respawning...`, 'danger');
    } else if (ev.type === 'vehicle_fell') {
      this.audio.playPizzaFall();
      if (!ev.driverId || ev.driverId === localId) {
        this.ui.showToast('🚗💨 Drove off the edge! Vehicle respawned!', 'warn');
      }
    } else if (ev.type === 'impact') {
      this.camera.addShake(Math.min(0.7, (ev.damage || 10) * 0.025));
      if (ev.pos) this.renderer.spawnImpactDust({ x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] });
      if (ev.brokeNow) {
        this.audio.playGlassBreak();
        const cPos = this.cargoBody ? this.cargoBody.position : { x: ev.pos?.[0] || 0, y: ev.pos?.[1] || 1, z: ev.pos?.[2] || 0 };
        this.renderer.triggerGlassBreak(cPos, this.cargoBody?.velocity, this.state.isMultiplayer ? null : this.physics);
      } else if (ev.stageChanged || ev.damage >= 8) {
        this.audio.playCrack(ev.stage || 2);
      }
    } else if (ev.type === 'player_punch') {
      this.audio.playPunch();
      this.camera.addShake(0.42);
      if (ev.pos) this.renderer.spawnImpactDust({ x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] }, 0xfacc15, 12);
      this.ui.showToast(`⚔️ ${ev.attackerName} hit ${ev.targetName}${ev.droppedCargo ? ' (cargo dropped!)' : '!'}`, 'danger');
    } else if (ev.type === 'pizza_lost') {
      this.audio.playPizzaFall();
      this.ui.showToast(`-${ev.newlyLost} Pizzas fell (${ev.remainingPizzas} left)`, 'warn');
    } else if (ev.type === 'bull_charge') {
      this.audio.playBullCharge();
      this.ui.showToast('🐂 Raging Bull charging!', 'danger');
    } else if (ev.type === 'bull_hit') {
      this.audio.playBullCharge();
      this.camera.addShake(0.72);
      this.ui.showToast(ev.target === 'cargo' ? '💥 Bull rammed cargo!' : '💥 Yeeted by Raging Bull!', 'danger');
    } else if (ev.type === 'cat_fart') {
      this.audio.playCatFart();
    } else if (ev.type === 'cat_fart_blur') {
      this.audio.playCatFart();
      if (!ev.playerId || ev.playerId === localId) {
        this.ui.triggerFartBlur(ev.duration || 3.2);
        this.ui.showToast('🐱💨 Fart Cloud! Vision blurred!', 'warn');
      }
    } else if (ev.type === 'capybara_laser' || ev.type === 'laser_hit') {
      this.audio.playLaserZap();
      this.camera.addShake(0.45);
      if (ev.type === 'laser_hit') this.ui.showToast('🦫🔴 Zapped by Laser Capybara!', 'danger');
    } else if (ev.type === 'momo_hit') {
      this.audio.playMomoSplat();
      this.camera.addShake(0.35);
      this.ui.showToast('🐼🥟 Bonked by Panda Momo!', 'warn');
    } else if (ev.type === 'train_hit') {
      this.audio.playBullCharge();
      this.camera.addShake(0.75);
      this.ui.showToast('🚇 Smashed by Subway Train!', 'danger');
    } else if (ev.type === 'donut_reset') {
      this.audio.playClick();
      this.ui.showToast(ev.message || '🍩 Donut respawned at center!', 'info');
    } else if (ev.type === 'powerup_pickup') {
      this.audio.playPowerUp();
      this.ui.showToast(`⚡ ${ev.playerName}: ${ev.label}`, 'success');
    } else if (ev.type === 'powerup_blocked') {
      this.audio.playClick();
      this.ui.showToast(`🛡️ ${ev.reason}`, 'success');
    } else if (ev.type === 'banana_slip') {
      this.audio.playPizzaFall();
      this.ui.showToast(`🍌 ${ev.playerName} slipped!`, 'warn');
    } else if (ev.type === 'pizza_dropped') {
      this.audio.playPizzaFall();
      this.ui.showToast('🍕 Pizzas dropped! Press E to pick up!', 'warn');
    } else if (ev.type === 'pizza_delivered') {
      this.audio.playCheckpoint();
      this.ui.showToast(`🍕 +${ev.newlyDelivered} Pizzas delivered!`, 'success');
    } else if (ev.type === 'pizza_pickup' && ev.action === 'wrong_team_color') {
      this.ui.showToast('Pick up your own team color pizzas!', 'warn');
    } else if (ev.type === 'grandpa_woke') {
      this.audio.playGrandpaWake();
      this.camera.addShake(0.5);
      this.ui.showToast(`GRANDPA WOKE UP: "${ev.message}"`, 'danger');
    } else if (ev.type === 'checkpoint') {
      this.audio.playCheckpoint();
      this.ui.showToast(`Checkpoint: ${ev.name}`, 'success');
    } else if (ev.type === 'chaos_event') {
      if (ev.event) {
        this.ui.showToast(`CHAOS: ${ev.event.name}`, 'warn');
        this.audio.playClick();
      }
    } else if (ev.type === 'endless_chunks') {
      for (const ch of ev.added || []) this.renderer.addLevelChunk(ch);
      this.renderer.removeEndlessSections(ev.removedSectionIds || []);
    } else if (ev.type === 'victory') {
      this._onMatchFinished(true, ev.results);
    } else if (ev.type === 'failure') {
      this._onMatchFinished(false, ev.results);
    }
  }

  _finishSoloMatch(victory, reason) {
    if (this.matchStatus !== 'running' && this.matchStatus !== 'finale') return;
    this.matchStatus = victory ? 'victory' : 'failed';
    this.carryPhysics.releaseAll();

    const durability = Math.round(this.durabilitySystem.durability);
    const timeSec = Math.round(this.elapsedTime * 10) / 10;
    const pizzasDelivered = this.pizzaStack ? this.pizzaStack.remainingPizzas : 0;
    const pizzasLost = this.pizzaStack ? this.pizzaStack.lostPizzas : 0;
    const grandpaAwakeCount = this.grandpaSleep ? this.grandpaSleep.timesWoken : 0;
    const sleepFinal = this.grandpaSleep ? Math.round(this.grandpaSleep.sleepMeter) : 100;

    let score = 0;
    if (this.mode === 'endless_climb') {
      score = Math.round(this.bestDistance * 25 + durability * 5);
    } else if (victory) {
      const speedBonus = Math.max(0, Math.round(600 - timeSec * 2));
      const condBonus = this.mode === 'pizza_panic'
        ? pizzasDelivered * 30
        : this.mode === 'grandpa_express' || this.mode === 'protect_grandpa'
          ? sleepFinal * 10 + (grandpaAwakeCount === 0 ? 500 : 0) + this.combat.totalEliminations * 150
          : durability * 12 + this.combat.totalEliminations * 100;
      score = 1000 + speedBonus + condBonus + (!this.hadDrop ? 300 : 0);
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
    if (victory && !this.hadDrop) achievements.push('no_drop_challenge');
    if (this.mode === 'endless_climb' && this.bestDistance >= 100) achievements.push('endless_climber');

    const results = {
      victory,
      reason,
      mode: this.mode,
      subLevel: this.subLevel,
      objectType: this.cargoSpec.type,
      score,
      timeSec,
      durability,
      crackStage: this.durabilitySystem.getCrackStage(),
      bullCargoHits: this.bullCargoHits,
      eliminations: this.combat.totalEliminations,
      pizzasDelivered,
      pizzasLost,
      grandpaAwakeCount,
      sleepFinal,
      distance: Math.round(this.bestDistance),
      hadDrop: this.hadDrop,
      coinsEarned,
      xpEarned,
      achievements,
      playersCount: 1
    };

    if (results.score > 0) {
      fetch(apiUrl(`/api/leaderboard/${encodeURIComponent(this.mode)}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team: this.state.profile.name,
          score: results.score,
          metric: this.mode === 'endless_climb' ? `${results.distance}m` : `${results.timeSec}s`,
          players: 1
        })
      }).catch(() => {});
    }

    this._onMatchFinished(victory, results);
  }

  _onMatchFinished(victory, results) {
    this.matchStatus = victory ? 'victory' : 'failed';
    this.ui.clearFartBlur?.();
    const focus = this.cargoBody
      ? { x: this.cargoBody.position.x, y: Math.max(0, this.cargoBody.position.y), z: this.cargoBody.position.z }
      : { x: 0, y: 2, z: -5 };

    if (victory) {
      this.audio.playVictory();
      this.camera.setMode('victory', focus);
      if (this.levelData?.finishPos) {
        this.renderer.spawnVictoryConfetti(this.levelData.finishPos);
      }
    } else {
      this.audio.playTrollingLose();
      this.camera.setMode('failure', focus);
    }

    const prog = this.state.applyMatchResults(results);
    const isMpChampionship = Boolean(
      this.state.isMultiplayer
      && (this.tournamentState?.active || this.multiplayer.roomManager.state?.matchType === 'championship' || results.roundInfo)
    );
    // In multiplayer championships, ONLY the server drives round transitions & results screens!
    if (isMpChampionship) {
      return;
    }

    const capturedRoundId = this.activeRoundId;
    const canAutoAdvance = Boolean(
      victory
      && !['endless_climb', 'protect_donut', 'car_race', 'protect_grandpa', 'pig_race', 'mini_militia', 'subway_surfer'].includes(results.mode)
      && (results.subLevel || 1) < 5
      && (!this.state.isMultiplayer || this.multiplayer.roomManager.isHost())
    );

    setTimeout(() => {
      if (this.state.isMultiplayer && this.activeRoundId !== capturedRoundId) return;
      if (this.matchStatus === 'victory' || this.matchStatus === 'failed') {
        this.state.screen = 'results';
        this.ui.showResults(results, prog, {
          autoAdvance: canAutoAdvance,
          onAutoAdvance: () => this.startNextSubLevel()
        });
      }
    }, 900);
  }

  _stepSoloRacers() {
    for (const pl of this.localPlayers.values()) {
      if (!pl.isRacerBot) continue;
      const v = this.levelManager.getPlayerVehicle(pl.id);
      if (!v) continue;
      const z = v.body.position.z;
      const x = v.body.position.x;

      // Target X waypoint down the Car Race track
      let targetX = 0;
      if (z < -18 && z > -40) targetX = 4.5; // dodge left barrier
      else if (z <= -40 && z > -58) targetX = -4.5; // dodge right barrier
      else if (z <= -58 && z > -103) targetX = pl.bridgeX; // stay on assigned twin bridge!
      else if (z <= -103 && z > -126) targetX = pl.bridgeX * 0.85; // dodge center barrier
      else if (z <= -126 && z > -148) targetX = 4.2;
      else if (z <= -166 && z > -186) targetX = -4.2;

      const desiredYaw = Math.PI + Math.max(-0.55, Math.min(0.55, (x - targetX) * 0.14));
      let diff = desiredYaw - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      pl.input = {
        moveX: Math.max(-1, Math.min(1, -diff * 2.2)),
        moveZ: -pl.speedBias,
        jump: false,
        sprint: false
      };
    }
  }

  _stepSoloPigRacers() {
    for (const pl of this.localPlayers.values()) {
      if (!pl.isPigBot) continue;
      const v = this.levelManager.getPlayerVehicle(pl.id);
      if (!v) continue;
      const z = v.body.position.z;
      const x = v.body.position.x;

      let targetX = 0;
      if (z <= -138 && z > -182) targetX = pl.bridgeX; // stay on twin sky bridge
      else if (z <= -100 && z > -136) targetX = Math.sin(this.elapsedTime * 1.4 + pl.bridgeX) * 2.5;

      const desiredYaw = Math.PI + Math.max(-0.55, Math.min(0.55, (x - targetX) * 0.14));
      let diff = desiredYaw - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const nearHurdle = ((Math.abs(z) % 24) > 17 && (Math.abs(z) % 24) < 21);
      pl.input = {
        moveX: Math.max(-1, Math.min(1, -diff * 2.2)),
        moveZ: -pl.speedBias,
        jump: nearHurdle,
        sprint: false
      };
    }
  }

  _stepSoloMiniMilitiaBots(dt) {
    const now = Date.now();
    for (const bot of this.localPlayers.values()) {
      if (!bot.isMilitiaBot || bot.koTimer > 0) continue;
      const bp = bot.body.position;

      let nearest = null;
      let bestDist = Infinity;
      for (const other of this.localPlayers.values()) {
        if (other.id === bot.id || other.koTimer > 0) continue;
        if (other.team === bot.team) continue;
        const d = Math.hypot(other.body.position.x - bp.x, other.body.position.z - bp.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = other;
        }
      }
      if (!nearest) continue;

      const dx = nearest.body.position.x - bp.x;
      const dz = nearest.body.position.z - bp.z;
      const d = Math.hypot(dx, dz) || 1;
      bot.yaw = Math.atan2(dx, dz);

      const preferredDist = bot.weapon === 'sniper' ? 22 : bot.weapon === 'bazooka' ? 16 : 11;
      const strafeDir = Math.sin(this.elapsedTime * 1.5 + bp.x * 0.1) >= 0 ? 1 : -1;
      let mvX = (-dz / d) * strafeDir * 0.55;
      let mvZ = (dx / d) * strafeDir * 0.55;
      if (bestDist > preferredDist + 3) {
        mvX += (dx / d) * 0.85;
        mvZ += (dz / d) * 0.85;
      } else if (bestDist < preferredDist - 4) {
        mvX -= (dx / d) * 0.6;
        mvZ -= (dz / d) * 0.6;
      }
      const mLen = Math.hypot(mvX, mvZ) || 1;
      const speed = 7.8;
      bot.body.velocity.x += ((mvX / mLen) * speed - bot.body.velocity.x) * 0.22;
      bot.body.velocity.z += ((mvZ / mLen) * speed - bot.body.velocity.z) * 0.22;
      bot.animState = 'run';

      if (now - bot.lastJumpMs > 3200 && Math.abs(bot.body.velocity.y) < 0.5) {
        bot.body.velocity.y = 8.4;
        bot.lastJumpMs = now;
      }

      const fireCooldown = bot.weapon === 'ak47' ? 620 : bot.weapon === 'bazooka' ? 2100 : 1400;
      if (bestDist < 36 && now - bot.lastShotMs > fireCooldown) {
        bot.lastShotMs = now;
        this.combat.performAttack(
          bot,
          this.localPlayers,
          this.levelManager,
          (ev) => this._handleGameEvent(ev),
          (att, targ, weap) => this._onSoloCombatPlayerHit(att, targ, weap),
          this.allowedWeapons
        );
      }

      if (bp.y < this.levelData.fallLimitY) {
        const rp = bot.respawnPos || [0, 1.5, 0];
        bp.set(rp[0], rp[1] + 1.5, rp[2]);
        bot.body.velocity.set(0, 0, 0);
      }
    }
  }

  _stepSoloBot(dt) {
    const bot = this.localPlayers.get('ai_rival');
    const human = this.localPlayers.get('local_player');
    if (!bot || !this.cargoBody) return;
    if (bot.koTimer > 0) return;
    if (bot.stunTimer > 0) {
      bot.stunTimer -= dt;
      bot.animState = 'struggling';
      return;
    }

    const holding = this.carryPhysics.isPlayerCarrying('ai_rival');
    const bp = bot.body.position;
    const cp = this.cargoBody.position;
    let targetX = cp.x;
    let targetZ = cp.z;

    if (holding) {
      targetX = 0;
      targetZ = this.levelData.blueBasePos ? this.levelData.blueBasePos[2] : 114;
    } else {
      const distCargo = Math.hypot(cp.x - bp.x, cp.z - bp.z);
      if (distCargo < 2.6 && !this.carryPhysics.isPlayerCarrying('local_player')) {
        this.carryPhysics.toggleGrab('ai_rival', bp, this.cargoBody, this.cargoSpec.handles);
      } else if (human && this.carryPhysics.isPlayerCarrying('local_player') && bp.distanceTo(human.body.position) < 2.7 && Date.now() - bot.lastPunchMs > 2600) {
        bot.lastPunchMs = Date.now();
        this.carryPhysics.releasePlayer('local_player');
        const dx = human.body.position.x - bp.x;
        const dz = human.body.position.z - bp.z;
        const d = Math.hypot(dx, dz) || 1;
        human.body.velocity.x += (dx / d) * 14;
        human.body.velocity.z += (dz / d) * 14;
        human.body.velocity.y = 5.5;
        this.combat.damagePlayer(human, 15, (ev) => this._handleGameEvent(ev), 'Rival Bot', [0, 1.0, -14]);
        this.audio.playPunch();
        this.ui.showToast('🤖 Rival Bot punched you and knocked the Donut loose!', 'danger');
      }
    }

    const dx = targetX - bp.x;
    const dz = targetZ - bp.z;
    const d = Math.hypot(dx, dz) || 1;
    const speed = holding ? 7.6 : 9.2;
    bot.body.velocity.x += ((dx / d) * speed - bot.body.velocity.x) * 0.22;
    bot.body.velocity.z += ((dz / d) * speed - bot.body.velocity.z) * 0.22;
    bot.moveDir.x = dx / d;
    bot.moveDir.z = dz / d;
    bot.yaw = Math.atan2(dx, dz);
    bot.animState = holding ? 'carry_walk' : 'run';

    if (bp.y < this.levelData.fallLimitY) {
      this.carryPhysics.releasePlayer('ai_rival');
      bp.set(0, 1.8, 14);
      bot.body.velocity.set(0, 0, 0);
    }
  }

  _stepSolo(dt) {
    if (this.matchStatus === 'finale') {
      this.finaleTimer -= dt;
      if (this.finaleTimer <= 0) {
        this._finishSoloMatch(true, '🚽 TOILET PAPER DELIVERED — GRANDPA MADE IT TO THE RESTROOM!');
      }
      return this._buildSoloSnapshot();
    }

    if (this.matchStatus !== 'running') {
      if (this.renderer.glassVisual) {
        this.physics.step(dt);
        this.renderer.glassVisual.updateFragments(dt, this.physics);
      }
      return this._buildSoloSnapshot();
    }

    this.elapsedTime += dt;
    const input = this.input.getMovementInput(this.camera.yaw);
    const pl = this.localPlayers.get('local_player');

    if (pl) {
      pl.input = input;
      if (pl.slideTimer > 0) pl.slideTimer = Math.max(0, pl.slideTimer - dt);
      if (input.slide && pl.slideTimer <= 0) pl.slideTimer = 0.72;

      if (pl.koTimer > 0) {
        pl.animState = 'falling';
      } else if (this.levelManager.isPlayerDriving('local_player')) {
        pl.animState = 'idle';
      } else {
        const isCarrying = this.carryPhysics.isPlayerCarrying('local_player');
        const weightSlow = isCarrying ? Math.max(0.58, 1 - (this.cargoSpec.mass - 4) * 0.03) : 1.0;
        const puMult = this.levelManager.powerUps.getSpeedMultiplier('local_player');
        const baseSpeed = (input.sprint ? 16.5 : (this.levelData?.isSubwaySurfer ? 14.2 : 8.2)) * puMult;
        const speed = baseSpeed * (input.sprint ? Math.max(0.84, weightSlow) : Math.max(0.76, weightSlow));
        const isSlippery = this.subLevel === 2 || this.levelManager.activeChaosEvent?.id === 'slippery_floors' ||
          (this.levelData?.slipperyZones || []).some((sz) => {
            const b = sz.bounds || {
              minX: sz.pos[0] - sz.size[0] / 2, maxX: sz.pos[0] + sz.size[0] / 2,
              minZ: sz.pos[2] - sz.size[2] / 2, maxZ: sz.pos[2] + sz.size[2] / 2
            };
            const p = pl.body.position;
            return p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ;
          });

        const targetVx = input.moveX * speed;
        const targetVz = this.levelData?.isSubwaySurfer
          ? Math.min(-8.5, input.moveZ * speed - 6.5)
          : input.moveZ * speed;
        const lerp = isSlippery ? 0.06 : 0.38;
        pl.body.velocity.x += (targetVx - pl.body.velocity.x) * lerp;
        pl.body.velocity.z += (targetVz - pl.body.velocity.z) * lerp;
        pl.moveDir.x = input.moveX;
        pl.moveDir.z = input.moveZ;

        const hSpeed = Math.hypot(input.moveX, input.moveZ);
        if (this.levelData?.isSubwaySurfer) {
          pl.yaw = Math.PI;
          if (Math.abs(pl.body.velocity.y) < 0.4) this.audio.playFootstep(true);
        } else if (hSpeed > 0.1) {
          pl.yaw = Math.atan2(input.moveX, input.moveZ);
          if (Math.abs(pl.body.velocity.y) < 0.4) this.audio.playFootstep(input.sprint);
        }

        const nowMs = Date.now();
        const touchingFloor = this.physics.isBodyGrounded(pl.body);
        if (touchingFloor) {
          pl.lastGroundedMs = nowMs;
          if (nowMs - pl.lastJumpMs >= 160) pl.jumpsUsed = 0;
        }
        const grounded = (touchingFloor || (nowMs - pl.lastGroundedMs <= 110)) && (nowMs - pl.lastJumpMs >= 220);
        pl.isGrounded = grounded;
        const maxJumps = (this.levelData?.isSubwaySurfer || this.levelData?.isMiniMilitia) ? 2 : 1;
        const canFirstJump = grounded;
        const canDoubleJump = maxJumps >= 2 && (pl.jumpsUsed || 0) === 1 && !grounded && (nowMs - pl.lastJumpMs >= 160);
        if (input.jump && !pl.prevJumpHeld && !isCarrying && (canFirstJump || canDoubleJump)) {
          pl.body.velocity.y = canDoubleJump ? 10.6 : 9.4;
          pl.lastJumpMs = nowMs;
          pl.lastGroundedMs = 0;
          pl.isGrounded = false;
          pl.jumpsUsed = canDoubleJump ? 2 : 1;
          pl.slideTimer = 0;
        }
        pl.prevJumpHeld = Boolean(input.jump);

        // Hard lateral clamp for Subway Surfer (closes side-edge loophole 100%)
        if (typeof this.levelData?.laneClampX === 'number') {
          const lim = this.levelData.laneClampX;
          if (pl.body.position.x > lim) {
            pl.body.position.x = lim;
            if (pl.body.velocity.x > 0) pl.body.velocity.x = 0;
          } else if (pl.body.position.x < -lim) {
            pl.body.position.x = -lim;
            if (pl.body.velocity.x < 0) pl.body.velocity.x = 0;
          }
        }

        if (pl.body.position.y < this.levelData.fallLimitY + 6 && pl.body.velocity.y < -4) {
          pl.animState = 'falling';
        } else if (pl.slideTimer > 0) {
          pl.animState = 'slide';
        } else if (isCarrying) {
          pl.animState = hSpeed > 0.1 ? 'carry_walk' : 'carry_idle';
        } else if (hSpeed > 0.1 || this.levelData?.isSubwaySurfer) {
          pl.animState = (input.sprint || this.levelData?.isSubwaySurfer) ? 'run' : 'walk';
        } else {
          pl.animState = 'idle';
        }

        if (pl.body.position.y < this.levelData.fallLimitY) {
          this.carryPhysics.releasePlayer('local_player');
          if (this.pizzaStack) this.pizzaStack.releasePlayerCarriedPizza('local_player');
          const cp = this.levelData.isDonutBattle
            ? { pos: [0, 1.0, -14] }
            : ((this.levelData.checkpoints || [])[this.currentCheckpointIndex] || { pos: [0, 0.5, -2] });
          pl.body.position.set(cp.pos[0], cp.pos[1] + 1.5, cp.pos[2]);
          pl.body.velocity.set(0, 0, 0);
        }
      }
    }

    if (this.levelData.isCarRace) {
      this._stepSoloRacers();
    }
    if (this.levelData.isPigRace) {
      this._stepSoloPigRacers();
    }
    if (this.levelData.isMiniMilitia) {
      this._stepSoloMiniMilitiaBots(dt);
    }
    if (this.levelData.isDonutBattle) {
      this._stepSoloBot(dt);
    }

    const cpPos = ((this.levelData.checkpoints || [])[this.currentCheckpointIndex] || { pos: [0, 0.5, -2] }).pos;
    const env = this.levelManager.update(dt, this.cargoBody, this.localPlayers, {
      carrierCount: this.carryPhysics.getCarrierCount(),
      onHazardEvent: (ev) => {
        if (ev.playerId && ev.damage && ev.target !== 'cargo') {
          const victim = this.localPlayers.get(ev.playerId);
          if (victim) {
            this.combat.damagePlayer(
              victim,
              ev.damage,
              (cev) => this._handleGameEvent(cev),
              ev.type.replace('_', ' '),
              cpPos,
              (pid) => this.carryPhysics.releasePlayer(pid)
            );
          }
        }
        this._handleGameEvent(ev);
      }
    });

    this.combat.update(dt, this.localPlayers, this.levelManager, (ev) => this._handleGameEvent(ev), (att, targ, weap) => this._onSoloCombatPlayerHit(att, targ, weap));

    if (env.bullCargoHits > 0) this.bullCargoHits += env.bullCargoHits;
    if (env.directCargoDamage > 0 && this.elapsedTime >= 1.0 && !this.levelData?.isCarRace) {
      const dmgAmount = (this.cargoSpec.type === 'glass' && this.bullCargoHits >= 5) ? 999 : env.directCargoDamage;
      const dRes = this.durabilitySystem.applyDirectDamage(dmgAmount, Date.now());
      if (this.grandpaSleep) this.grandpaSleep.registerImpact(env.directCargoDamage * 0.75);
      if (dRes.damaged) {
        this._handleGameEvent({
          type: 'impact',
          damage: dRes.damage,
          durability: dRes.durability,
          stage: dRes.stage,
          stageChanged: dRes.stageChanged,
          brokeNow: dRes.brokeNow,
          bullCargoHits: this.bullCargoHits
        });
        if (dRes.brokeNow) {
          this._finishSoloMatch(false, this.bullCargoHits >= 5 ? 'SHATTERED BY 5 RAGING BULL HITS!' : 'SMASHED BY ARENA HAZARDS!');
        }
      }
    }
    if (env.windStrength > 0.8) this.audio.playWindGust();
    if (env.chaosEventChanged) {
      this._handleGameEvent({ type: 'chaos_event', event: env.activeChaosEvent });
    }

    // In Solo mode, ALWAYS pass totalPlayersCount = 1 so Solo Glass & Grandpa stay 100% playable!
    const carryRes = this.cargoBody
      ? this.carryPhysics.update(dt, this.localPlayers, this.cargoBody, this.cargoSpec, 1)
      : { carrierCount: 0, inputConflict: 0 };
    const stability = this.cargoBody
      ? this.stabilitySystem.update(dt, this.cargoBody, {
          carrierCount: carryRes.carrierCount,
          inputConflict: carryRes.inputConflict,
          windStrength: env.windStrength,
          isSlippery: env.isSlippery
        })
      : 100;

    if (this.cargoSpec.type === 'noodle_bowl' && this.stabilitySystem.tiltDegrees > 28 && this.elapsedTime >= 1.5) {
      const sRes = this.durabilitySystem.applyDirectDamage((this.stabilitySystem.tiltDegrees - 28) * 0.45 * dt, Date.now());
      if (sRes.brokeNow) this._finishSoloMatch(false, 'ALL THE NOODLE BROTH SPILLED!');
    }

    if (this.pizzaStack) {
      const mag = this.levelManager.powerUps.hasMagnet('local_player');
      const pRes = this.pizzaStack.update(dt, env.windVec, this.localPlayers, this.levelData.finishPos, this.levelData.finishRadius, mag);
      if (pRes.newlyDropped > 0) this._handleGameEvent({ type: 'pizza_dropped', newlyDropped: pRes.newlyDropped });
      if (pRes.newlyDelivered > 0) this._handleGameEvent({ type: 'pizza_delivered', newlyDelivered: pRes.newlyDelivered, deliveredPizzas: pRes.deliveredPizzas });
      if (pRes.newlyLost > 0) {
        this._handleGameEvent({ type: 'pizza_lost', newlyLost: pRes.newlyLost, remainingPizzas: pRes.remainingPizzas });
        if (pRes.activePlayable <= 0) {
          if (pRes.deliveredPizzas > 0) this._finishSoloMatch(true, `Delivered ${pRes.deliveredPizzas}/50 Pizzas!`);
          else this._finishSoloMatch(false, 'ALL 50 PIZZAS FELL OFF THE BASE!');
        }
      }
    }

    if (this.grandpaSleep) {
      const gRes = this.grandpaSleep.update(dt, this.cargoBody, {
        carrierCount: carryRes.carrierCount,
        stability,
        tiltDegrees: this.stabilitySystem.tiltDegrees,
        elapsed: this.elapsedTime
      });
      if (gRes.fellOffNow || gRes.grandpaFellOff) {
        this._finishSoloMatch(false, 'GRANDPA ROLLED OFF THE STRETCHER!');
      } else {
        if (!gRes.isAwake) this.audio.playGrandpaSnore();
        if (gRes.wokeUpNow) {
          this._handleGameEvent({ type: 'grandpa_woke', message: gRes.reactionMessage, timesWoken: gRes.timesWoken });
        }
      }
    }

    this.physics.step(dt);

    // ROCK PAPER SCISSORS SHOWDOWN Best-of-3 controller
    if (this.levelData.isRpsShowdown && this.rpsController) {
      this.rpsController.update(dt, this.localPlayers, this.levelManager, this.levelData);
      return this._buildSoloSnapshot();
    }

    // MINI MILITIA COMBAT ARENA team kill win/loss check
    if (this.levelData.isMiniMilitia) {
      const target = this.levelData.targetKillsSolo || 12;
      if ((this.miniMilitiaKills.red || 0) >= target) {
        this._finishSoloMatch(true, `🪖 RED SQUAD VICTORY! (${this.miniMilitiaKills.red} - ${this.miniMilitiaKills.blue} Kills)`);
      } else if ((this.miniMilitiaKills.blue || 0) >= target) {
        this._finishSoloMatch(false, `💀 BLUE SQUAD WON! (${this.miniMilitiaKills.blue} - ${this.miniMilitiaKills.red} Kills)`);
      }
      return this._buildSoloSnapshot();
    }

    // CAR RACE, PIG RACE & SUBWAY SURFER EXPRESS win/loss check (player-based, never cargo-based!)
    if (this.levelData.isCarRace || this.levelData.isPigRace || this.levelData.isSubwaySurfer) {
      const fp = this.levelData.finishPos;
      if (pl) {
        this.bestDistance = Math.max(this.bestDistance, Math.round((-pl.body.position.z) * 10) / 10);
        const sec = this.levelManager.getSectionForZ(pl.body.position.z);
        if (sec) this.currentSection = sec.id;
      }
      for (const racer of this.localPlayers.values()) {
        if (racer.body.position.z <= fp[2] + 6 && Math.abs(racer.body.position.y - fp[1]) < 4.5) {
          if (this.levelData.isSubwaySurfer) {
            this._finishSoloMatch(true, '🚇 SUBWAY SURFER EXPRESS COMPLETE!');
          } else if (this.levelData.isPigRace) {
            if (racer.id === 'local_player') this._finishSoloMatch(true, '🐷 1ST PLACE! YOU WON THE PIG RACE!');
            else this._finishSoloMatch(false, `🐷 ${racer.name} BEAT YOU TO THE BARN!`);
          } else if (racer.id === 'local_player') {
            this._finishSoloMatch(true, '🏎️ 1ST PLACE! YOU WON THE CAR RACE!');
          } else {
            this._finishSoloMatch(false, `🏁 ${racer.name} BEAT YOU TO THE FINISH LINE!`);
          }
          break;
        }
      }
      return this._buildSoloSnapshot();
    }

    // PROTECT GRANDPA elimination win check
    if (this.levelData.isProtectGrandpa && this.elapsedTime > 1.0 && this.levelManager.getAliveEnemyCount() === 0) {
      this._finishSoloMatch(true, '👵 ALL ENEMIES ELIMINATED — GRANDPA IS SAFE!');
      return this._buildSoloSnapshot();
    }

    const p = this.cargoBody.position;
    if (this.levelData.isDonutBattle) {
      const rPos = this.levelData.redBasePos;
      const bPos = this.levelData.blueBasePos;
      const rad = this.levelData.baseRadius || 6.5;
      this.bestDistance = Math.max(this.bestDistance, Math.round(Math.abs(p.z) * 10) / 10);
      if (Math.hypot(p.x - rPos[0], p.z - rPos[2]) <= rad) {
        this._finishSoloMatch(true, '🍩 YOU DELIVERED THE DONUT TO RED BASE!');
      } else if (Math.hypot(p.x - bPos[0], p.z - bPos[2]) <= rad) {
        this._finishSoloMatch(false, '🤖 RIVAL BOT STOLE THE DONUT TO BLUE BASE!');
      } else if (p.y < this.levelData.fallLimitY) {
        this.carryPhysics.releaseAll();
        this.cargoBody.position.set(0, 2.0, 0);
        this.cargoBody.velocity.set(0, 0, 0);
        this.ui.showToast('🍩 Donut fell off — Respawned at center!', 'info');
      }
      return this._buildSoloSnapshot();
    }

    const dist = Math.max(0, Math.round((-p.z) * 10) / 10);
    if (dist > this.bestDistance) this.bestDistance = dist;

    if (this.levelData.isEndless) {
      const gen = this.levelManager.updateEndlessGeneration(p.z);
      if (gen) this._handleGameEvent({ type: 'endless_chunks', added: gen.added, removedSectionIds: gen.removedSectionIds });
    }

    const sec = this.levelManager.getSectionForZ(p.z);
    if (sec) this.currentSection = sec.id;

    const cps = this.levelData.checkpoints || [];
    for (let i = this.currentCheckpointIndex + 1; i < cps.length; i++) {
      const cp = cps[i];
      if (Math.hypot(p.x - cp.pos[0], p.z - cp.pos[2]) < 5.5 && Math.abs(p.y - cp.pos[1]) < 4.5) {
        this.currentCheckpointIndex = i;
        this._handleGameEvent({ type: 'checkpoint', checkpointIndex: i, name: cp.name, section: cp.section });
      }
    }

    if (p.y < this.levelData.fallLimitY) {
      this.hadDrop = true;
      this._finishSoloMatch(false, this.levelData.isEndless ? `FELL AT ${Math.round(this.bestDistance)}m!` : 'OBJECT DROPPED OFF THE SKYSCRAPER!');
    } else if (this.levelData.finishPos) {
      const fp = this.levelData.finishPos;
      if (Math.hypot(p.x - fp[0], p.z - fp[2]) <= this.levelData.finishRadius && Math.abs(p.y - fp[1]) < 4.0) {
        if (this.mode === 'toilet_paper_delivery') {
          this.matchStatus = 'finale';
          this.finaleTimer = 4.2;
          this.carryPhysics.releaseAll();
          this.audio.playGrandpaDanceFinale();
          this.renderer.startGrandpaRestroomFinale(fp);
          this.ui.showToast('🚽 Grandpa got the Toilet Paper! Watch the Golden Restroom Finale!', 'success');
        } else {
          this._finishSoloMatch(true, 'DELIVERY COMPLETE!');
        }
      }
    }

    return this._buildSoloSnapshot();
  }

  _buildSoloSnapshot() {
    const playersArr = [];
    for (const pl of this.localPlayers.values()) {
      playersArr.push({
        id: pl.id,
        name: pl.name,
        team: pl.team,
        cosmetics: pl.cosmetics,
        p: [pl.body.position.x, pl.body.position.y, pl.body.position.z],
        yaw: pl.yaw,
        anim: pl.animState,
        hp: Math.round(pl.hp ?? 100),
        maxHp: pl.maxHp ?? 100,
        weapon: pl.weapon || 'pan',
        swinging: (pl.attackSwingTimer || 0) > 0,
        ko: (pl.koTimer || 0) > 0,
        driving: this.levelManager.isPlayerDriving(pl.id),
        carrying: this.carryPhysics.isPlayerCarrying(pl.id),
        carryingPizza: this.pizzaStack ? this.pizzaStack.isPlayerCarryingIndividual(pl.id) : false,
        handleIndex: this.carryPhysics.getAttachedHandleIndex(pl.id),
        coins: pl.coins || 0,
        powerUp: this.levelManager.powerUps.getState(pl.id)
      });
    }

    const progress = this.levelData?.isEndless
      ? Math.round(this.bestDistance)
      : Math.min(100, Math.round((this.bestDistance / Math.max(1, this.levelData?.totalLength || 100)) * 100));

    const obstacles = this.levelManager.getDynamicObstacleStates();
    obstacles.projectiles = this.combat.serializeProjectiles();

    return {
      elapsed: Math.round(this.elapsedTime * 10) / 10,
      status: this.matchStatus,
      players: playersArr,
      cargo: this.cargoBody
        ? {
            p: [this.cargoBody.position.x, this.cargoBody.position.y, this.cargoBody.position.z],
            q: [this.cargoBody.quaternion.x, this.cargoBody.quaternion.y, this.cargoBody.quaternion.z, this.cargoBody.quaternion.w]
          }
        : null,
      durability: Math.round(this.durabilitySystem.durability),
      crackStage: this.durabilitySystem.getCrackStage(),
      bullCargoHits: this.bullCargoHits,
      stability: Math.round(this.stabilitySystem.stability),
      tilt: Math.round(this.stabilitySystem.tiltDegrees),
      inputConflict: Math.round(this.carryPhysics.inputConflict * 100) / 100,
      warningText: this.carryPhysics.warningText,
      carrierCount: this.carryPhysics.getCarrierCount(),
      subLevel: this.subLevel,
      section: this.currentSection,
      checkpoint: this.currentCheckpointIndex,
      progress,
      distance: Math.round(this.bestDistance),
      obstacles,
      rps: this.rpsController ? this.rpsController.getPublicState() : null,
      miniMilitiaKills: this.levelData?.isMiniMilitia ? { ...this.miniMilitiaKills } : null,
      pizza: this.pizzaStack ? this.pizzaStack.serialize() : null,
      grandpa: this.grandpaSleep ? this.grandpaSleep.getState() : null,
      chaosEvent: this.levelManager.activeChaosEvent
        ? {
            id: this.levelManager.activeChaosEvent.id,
            name: this.levelManager.activeChaosEvent.name,
            desc: this.levelManager.activeChaosEvent.desc,
            remaining: Math.max(0, Math.round(this.levelManager.chaosEventTimer * 10) / 10)
          }
        : null
    };
  }

  _startLoop() {
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastFrameMs) / 1000) || 1 / 60;
      this.lastFrameMs = now;

      if (this.platformPaused) {
        this.renderer.render(this.camera.camera);
        return;
      }

      const { dx, dy } = this.input.consumeMouseDelta();
      this.camera.applyLookDelta(dx, dy);

      if (this.matchStatus === 'menu') {
        this.renderer.updateMenuDiorama(now * 0.001);
        this.camera.update(dt, null, null);
        this.renderer.render(this.camera.camera);
        return;
      }

      let snap = null;
      if (this.state.isMultiplayer) {
        if (this.matchStatus === 'running') {
          const input = this.input.getMovementInput(this.camera.yaw);
          this.multiplayer.sendInput(input);
        }
        snap = this.multiplayer.networkState.getInterpolatedState();
      } else {
        snap = this._stepSolo(dt);
      }

      if (snap) {
        this.renderer.syncState(dt, snap, this.state.isMultiplayer ? null : this.physics);
        this.ui.updateHud(snap, this.levelData, this.state.isMultiplayer ? this.multiplayer.roomManager.localPlayerId : 'local_player');
        this.ui.updateCompetitiveHUD(snap, this.tournamentState);

        const localId = this.state.isMultiplayer ? this.multiplayer.roomManager.localPlayerId : 'local_player';
        const localP = (snap.players || []).find((p) => p.id === localId) || (snap.players || [])[0];
        const targetPos = localP ? { x: localP.p[0], y: localP.p[1], z: localP.p[2] } : null;
        // Camera is strictly locked to the local player character (never shifts to cargo on pickup/drop/respawn)
        this.camera.update(dt, targetPos, null);
      }

      this.renderer.render(this.camera.camera);
    };

    requestAnimationFrame(tick);
  }
}
