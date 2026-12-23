import { ACHIEVEMENTS_CATALOG, COSMETICS_CATALOG } from './GameState.js';
import { WEAPONS, getAllowedWeaponsForMode } from './physics/CombatSystem.js';
import { apiUrl } from './PlaygamaBridge.js';

export const GAME_MODES_INFO = [
  {
    id: 'glass_run',
    title: 'Glass Run',
    badge: '10 Sections',
    icon: '🪟',
    desc: 'Carry a giant fragile glass pane through 10 skyscraper construction floors: corridors, moving bridges, swinging girders, wind zones, and elevators.'
  },
  {
    id: 'pizza_panic',
    title: 'Pizza Panic',
    badge: '50 Pizzas',
    icon: '🍕',
    desc: 'Balance a towering 50-pizza physical stack across narrow doors, slopes, wind gusts, and sharp turns without toppling the boxes.'
  },
  {
    id: 'grandpa_express',
    title: 'Grandpa Express',
    badge: 'Keep Asleep',
    icon: '👴',
    desc: 'Transport sleeping Grandpa on a physical stretcher past rolling hospital beds and slippery mopped floors without waking him!'
  },
  {
    id: 'random_chaos',
    title: 'Random Chaos',
    badge: '7 Objects + Events',
    icon: '🎲',
    desc: 'Haul a random object (cake, sloshing aquarium, marble sculpture, sofa, gift box...) while surviving synchronized seagulls, low gravity, and oil spills!'
  },
  {
    id: 'protect_donut',
    title: 'Protect Your Donut',
    badge: 'PvP Fight',
    icon: '🍩',
    desc: 'Fight & PUNCH (V) rivals in a symmetrical arena! Grab the Giant Sprinkled Donut and deliver it to your base first to win! (VS AI Rival Bot in Solo)'
  },
  {
    id: 'giant_noodles',
    title: 'Giant Bowl of Noodles',
    badge: 'Co-op Broth',
    icon: '🍜',
    desc: 'Carry a massive steaming bowl of noodles together across soy-sauce bridges and bamboo gates without tilting & spilling the hot broth!'
  },
  {
    id: 'car_race',
    title: 'Car Race',
    badge: '240m Track',
    icon: '🏎️',
    desc: 'High-speed vibrant neon race! Dodge Raging Bulls, Farting Cats, and split twin bridges (drive off = fall!) against AI Rivals or 2–4 online racers.'
  },
  {
    id: 'protect_grandpa',
    title: 'Protect Grandpa',
    badge: '15 Sections • 3 Bosses',
    icon: '👵',
    desc: 'Extended 424m hardcore gauntlet! Defend sleeping Grandpa from 3 Raging Grannies & 5 Raging Bulls with Pan, Blaster & Hammer [1-3].'
  },
  {
    id: 'toilet_paper_delivery',
    title: 'Toilet Paper Delivery',
    badge: '10 Sections • Finale',
    icon: '🚽',
    desc: 'Haul a Giant Toilet Paper Roll Stack past soap bars, toilet-seat platforms, swinging plungers, rubber ducks & smiling cartoon poop to Grandpa at the Golden Restroom!'
  },
  {
    id: 'subway_surfer',
    title: 'Subway Surfer Express',
    badge: '3-Lane Runner',
    icon: '🚇',
    desc: '3-lane subway dash with DOUBLE JUMP [SPACE x2] over trains, SLIDE [S/Ctrl] under signs, and sealed guardrails!'
  },
  {
    id: 'mini_militia',
    title: 'Mini Militia Arena',
    badge: 'AK-47 • Sniper • Bazooka',
    icon: '🪖',
    desc: 'Squad firefight in Solo & Multiplayer! Armed with AK-47, Sniper Rifle, explosive Bazooka, Shotgun & Frying Pan. First team to reach the kill target wins!'
  },
  {
    id: 'rps_showdown',
    title: 'Rock Paper Scissors Showdown',
    badge: 'Best of 3',
    icon: '✊',
    desc: 'Best-of-3 Rock Paper Scissors arena! Lock secret moves vs AI or Rival Team — losers get blasted by the Laser Capybara & Raging Bulls!'
  },
  {
    id: 'pig_race',
    title: 'Pig Race vs Bulls',
    badge: '264m Derby',
    icon: '🐷',
    desc: 'Sit on a speedy 3D Pig and race over hay-bale hurdles [SPACE] & twin sky bridges while Raging Bulls chase you from behind!'
  },
  {
    id: 'endless_climb',
    title: 'Endless Climb',
    badge: 'Procedural',
    icon: '🏗️',
    desc: 'Procedurally generated infinite skyscraper ascent with escalating hazards, checkpoints, distance records, and team leaderboards.'
  }
];

export class UIManager {
  constructor(gameState) {
    this.state = gameState;
    this.game = null;
    this.el = {};
    this._cacheElements();
    this._bindStaticButtons();
    this.refreshProfileHeader();
    this.renderModesGrid();
    this.renderCosmetics();
    this.renderSettings();
    this.renderStats();
  }

  attachGame(game) {
    this.game = game;
    // Bind mobile touch controls to InputManager
    this.game.input.bindMobileControls({
      joystickBase: this.el.mobileJoystickBase,
      joystickKnob: this.el.mobileJoystickKnob,
      grabBtn: this.el.mobileGrabBtn,
      jumpBtn: this.el.mobileJumpBtn,
      punchBtn: this.el.mobilePunchBtn,
      slideBtn: this.el.mobileSlideBtn,
      vehicleBtn: this.el.mobileVehicleBtn,
      powerupBtn: this.el.mobilePowerupBtn,
      cameraArea: this.el.mobileCameraArea
    });
  }

  _cacheElements() {
    const q = (id) => document.getElementById(id);
    this.screens = {
      menu: q('screen-menu'),
      modes: q('screen-modes'),
      multiplayer: q('screen-multiplayer'),
      lobby: q('screen-lobby'),
      howto: q('screen-howto'),
      cosmetics: q('screen-cosmetics'),
      settings: q('screen-settings'),
      stats: q('screen-stats'),
      playing: q('screen-hud'),
      results: q('screen-results')
    };

    this.el = {
      playerNameInput: q('player-name-input'),
      profileCoins: q('profile-coins'),
      profileLevel: q('profile-level'),
      connectionPill: q('connection-pill'),

      modesGrid: q('modes-grid'),
      difficultySelect: q('solo-difficulty-select'),

      joinCodeInput: q('join-code-input'),
      mpError: q('mp-error'),
      qmModeSelect: q('qm-mode-select'),
      createRoomPublic: q('create-room-public'),
      publicRoomsList: q('public-rooms-list'),
      lobbyCode: q('lobby-code'),
      lobbyPlayers: q('lobby-players'),
      lobbyModeSelect: q('lobby-mode-select'),
      lobbySubLevelSelect: q('lobby-sublevel-select'),
      lobbyDiffSelect: q('lobby-diff-select'),
      lobbyPublicToggle: q('lobby-public-toggle'),
      lobbyMatchTypeSelect: q('lobby-matchtype-select'),
      lobbyChampionshipBox: q('lobby-championship-box'),
      lobbyRoundsSelect: q('lobby-rounds-select'),
      lobbyPoolSelect: q('lobby-pool-select'),
      lobbyModifiersToggle: q('lobby-modifiers-toggle'),
      hudCompetitiveBar: q('hud-competitive-bar'),
      hudRedScore: q('hud-red-score'),
      hudBlueScore: q('hud-blue-score'),
      hudRedMeta: q('hud-red-meta'),
      hudBlueMeta: q('hud-blue-meta'),
      hudRoundBadge: q('hud-round-badge'),
      hudModifierBadge: q('hud-modifier-badge'),
      hudFinishCountdown: q('hud-finish-countdown'),
      scoreboardOverlay: q('scoreboard-overlay'),
      scoreboardBody: q('scoreboard-body'),
      mobileSlideBtn: q('mobile-slide-btn'),
      lobbyReadyBtn: q('btn-lobby-ready'),
      lobbyStartBtn: q('btn-lobby-start'),
      lobbyStatusMsg: q('lobby-status-msg'),

      hudModeTitle: q('hud-mode-title'),
      hudSection: q('hud-section'),
      hudHint: q('hud-hint'),
      hudTimer: q('hud-timer'),
      hudProgressLabel: q('hud-progress-label'),
      hudProgressBar: q('hud-progress-bar'),
      hudDurabilityVal: q('hud-durability-val'),
      hudDurabilityBar: q('hud-durability-bar'),
      hudCrackStage: q('hud-crack-stage'),
      hudStabilityVal: q('hud-stability-val'),
      hudStabilityBar: q('hud-stability-bar'),
      hudCarriers: q('hud-carriers'),
      hudWarning: q('hud-warning'),
      hudGrabPrompt: q('hud-grab-prompt'),

      hudPizzaBox: q('hud-pizza-box'),
      hudPizzaCount: q('hud-pizza-count'),
      hudPizzaTeams: q('hud-pizza-teams'),
      hudPowerUpBox: q('hud-powerup-box'),
      hudPowerUpVal: q('hud-powerup-val'),
      hudGrandpaBox: q('hud-grandpa-box'),
      hudSleepVal: q('hud-sleep-val'),
      hudSleepBar: q('hud-sleep-bar'),
      hudSleepStatus: q('hud-sleep-status'),
      hudChaosBanner: q('hud-chaos-banner'),
      hudHpBox: q('hud-hp-box'),
      hudHpVal: q('hud-hp-val'),
      hudHpBar: q('hud-hp-bar'),
      hudHpSub: q('hud-hp-sub'),
      hudEnemiesBox: q('hud-enemies-box'),
      hudEnemiesVal: q('hud-enemies-val'),
      hudEnemiesLabel: q('hud-enemies-label'),
      hudEnemiesSub: q('hud-enemies-sub'),
      hudWeaponBar: q('hud-weapon-bar'),

      resBanner: q('results-banner'),
      resReason: q('results-reason'),
      resStatsGrid: q('results-stats-grid'),
      resRewards: q('results-rewards'),
      resAutoNext: q('results-auto-next'),
      resAutoText: q('results-auto-text'),
      resBtnLobby: q('btn-results-lobby'),

      cosmeticsContainer: q('cosmetics-container'),
      cosmeticsCoins: q('cosmetics-coins'),
      statsContainer: q('stats-container'),
      achievementsContainer: q('achievements-container'),
      leaderboardList: q('leaderboard-list'),
      leaderboardModeSelect: q('leaderboard-mode-select'),

      setVolume: q('set-volume'),
      setSfx: q('set-sfx'),
      setSens: q('set-sens'),
      setQuality: q('set-quality'),
      setTouch: q('set-touch'),

      mobileControls: q('mobile-controls'),
      mobileJoystickBase: q('mobile-joystick-base'),
      mobileJoystickKnob: q('mobile-joystick-knob'),
      mobileGrabBtn: q('mobile-grab-btn'),
      mobileJumpBtn: q('mobile-jump-btn'),
      mobilePunchBtn: q('mobile-punch-btn'),
      mobileVehicleBtn: q('mobile-vehicle-btn'),
      mobilePowerupBtn: q('mobile-powerup-btn'),
      hudNetPill: q('hud-net-pill'),
      fartBlurOverlay: q('fart-blur-overlay'),
      mobileCameraArea: q('mobile-camera-area'),

      toastContainer: q('toast-container')
    };
  }

  _bindStaticButtons() {
    this._initMobileViewportHandlers();
    const on = (id, fn) => {
      const node = document.getElementById(id);
      if (node) {
        node.addEventListener('click', () => {
          node.blur?.();
          this.game?.audio?.playClick();
          fn();
        });
      }
    };

    // Main Menu 7 Buttons
    on('btn-play', () => {
      this.game.startSoloMatch(this.state.selectedMode || 'glass_run', this.state.selectedDifficulty || 'normal', 1, this.state.selectedHazardOptions);
    });
    on('btn-multiplayer', () => {
      this.game.multiplayer.connect();
      this.showScreen('multiplayer');
      this.refreshPublicRooms();
    });
    on('btn-modes', () => this.showScreen('modes'));
    on('btn-howto', () => this.showScreen('howto'));
    on('btn-cosmetics', () => {
      this.renderCosmetics();
      this.showScreen('cosmetics');
    });
    on('btn-settings', () => {
      this.renderSettings();
      this.showScreen('settings');
    });
    on('btn-stats', () => {
      this.renderStats();
      this.loadLeaderboard(this.el.leaderboardModeSelect?.value || 'glass_run');
      this.showScreen('stats');
    });

    // Back buttons
    document.querySelectorAll('.btn-back-menu').forEach((b) => {
      b.addEventListener('click', () => {
        this.game?.audio?.playClick();
        this.showScreen('menu');
      });
    });

    // Player Name input
    if (this.el.playerNameInput) {
      this.el.playerNameInput.value = this.state.profile.name;
      this.el.playerNameInput.addEventListener('change', () => {
        const clean = this.el.playerNameInput.value.trim().slice(0, 18) || 'Carrier';
        this.state.profile.name = clean;
        this.el.playerNameInput.value = clean;
        this.state.syncToServer();
      });
    }

    // Solo Pre-Game Hazard Checkboxes
    const hzMap = [
      ['hz-bull', 'bull'],
      ['hz-cat', 'cat'],
      ['hz-capybara', 'capybara'],
      ['hz-panda', 'panda']
    ];
    for (const [domId, key] of hzMap) {
      const cb = document.getElementById(domId);
      if (cb) {
        cb.checked = this.state.selectedHazardOptions[key] !== false;
        cb.addEventListener('change', () => {
          this.state.selectedHazardOptions[key] = cb.checked;
        });
      }
    }

    // Difficulty selector
    if (this.el.difficultySelect) {
      this.el.difficultySelect.value = this.state.selectedDifficulty;
      this.el.difficultySelect.addEventListener('change', () => {
        this.state.selectedDifficulty = this.el.difficultySelect.value;
      });
    }

    // Multiplayer Quick Match / Create / Join / Public Rooms (with in-flight lock to prevent duplicate rooms)
    this._mpActionBusy = false;
    on('btn-quick-match', async () => {
      if (this._mpActionBusy) return;
      this._mpActionBusy = true;
      this.el.mpError.textContent = '';
      try {
        const res = await this.game.multiplayer.quickMatch({
          name: this.state.profile.name,
          mode: 'any',
          matchType: 'championship',
          difficulty: this.state.selectedDifficulty,
          cosmetics: this.state.profile.cosmetics,
          token: this.state.profile.token
        });
        if (res.ok) {
          this.showScreen('lobby');
          this.showToast(
            res.matched ? `Matched into room ${res.code}!` : `Created public room ${res.code} — waiting for crew!`,
            'success'
          );
        } else {
          this.el.mpError.textContent = res.error || 'Matchmaking failed.';
        }
      } finally {
        this._mpActionBusy = false;
      }
    });

    on('btn-refresh-rooms', () => this.refreshPublicRooms());

    on('btn-create-room', async () => {
      if (this._mpActionBusy) return;
      this._mpActionBusy = true;
      this.el.mpError.textContent = '';
      try {
        const res = await this.game.multiplayer.createRoom({
          name: this.state.profile.name,
          mode: this.state.selectedMode,
          matchType: 'championship',
          difficulty: this.state.selectedDifficulty,
          subLevel: 1,
          isPublic: this.el.createRoomPublic ? this.el.createRoomPublic.checked : true,
          cosmetics: this.state.profile.cosmetics,
          token: this.state.profile.token
        });
        if (res.ok) {
          this.showScreen('lobby');
        } else {
          this.el.mpError.textContent = res.error || 'Could not create room.';
        }
      } finally {
        this._mpActionBusy = false;
      }
    });

    on('btn-join-room', async () => {
      if (this._mpActionBusy) return;
      this._mpActionBusy = true;
      this.el.mpError.textContent = '';
      try {
        const code = (this.el.joinCodeInput.value || '').trim().toUpperCase();
        if (code.length < 3) {
          this.el.mpError.textContent = 'Enter a 4-character room code.';
          return;
        }
        const res = await this.game.multiplayer.joinRoom({
          code,
          name: this.state.profile.name,
          cosmetics: this.state.profile.cosmetics,
          token: this.state.profile.token
        });
        if (res.ok) {
          this.showScreen('lobby');
        } else {
          this.el.mpError.textContent = res.error || 'Could not join room.';
        }
      } finally {
        this._mpActionBusy = false;
      }
    });

    // Lobby controls
    on('btn-copy-code', () => {
      const code = this.el.lobbyCode.textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      this.showToast(`Room code ${code} copied!`, 'success');
    });

    on('btn-lobby-ready', () => {
      const me = this.game.multiplayer.roomManager.getLocalPlayer();
      this.game.multiplayer.setReady(!me?.ready);
    });

    on('btn-lobby-start', async () => {
      const res = await this.game.multiplayer.startMatch();
      if (res?.error) {
        this.el.lobbyStatusMsg.textContent = res.error;
      }
    });

    on('btn-lobby-leave', () => {
      this.game.multiplayer.leaveRoom();
      this.showScreen('menu');
    });

    this.el.lobbyModeSelect?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ mode: this.el.lobbyModeSelect.value });
    });
    this.el.lobbySubLevelSelect?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ subLevel: Number(this.el.lobbySubLevelSelect.value) || 1 });
    });
    this.el.lobbyDiffSelect?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ difficulty: this.el.lobbyDiffSelect.value });
    });
    this.el.lobbyPublicToggle?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ isPublic: this.el.lobbyPublicToggle.checked });
    });
    on('btn-lobby-swap-team', () => {
      this.game.multiplayer.swapTeam();
    });
    this.el.lobbyMatchTypeSelect?.addEventListener('change', () => {
      const mt = this.el.lobbyMatchTypeSelect.value;
      this.el.lobbyChampionshipBox?.classList.toggle('hidden', mt !== 'championship');
      this.game.multiplayer.updateLobbySettings({ matchType: mt });
    });
    this.el.lobbyRoundsSelect?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ totalRounds: Number(this.el.lobbyRoundsSelect.value) || 5 });
    });
    this.el.lobbyPoolSelect?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ levelPool: this.el.lobbyPoolSelect.value });
    });
    this.el.lobbyModifiersToggle?.addEventListener('change', () => {
      this.game.multiplayer.updateLobbySettings({ enableModifiers: this.el.lobbyModifiersToggle.checked });
    });

    // HUD Quick Actions
    on('btn-hud-checkpoint', () => {
      if (this.state.isMultiplayer) this.game.multiplayer.sendRespawnCheckpoint();
      else this.game._soloRespawnCheckpoint();
    });
    on('btn-hud-restart', () => this.game.restartCurrentMatch());
    on('btn-rps-rock', () => this.game.submitRpsChoice('rock'));
    on('btn-rps-paper', () => this.game.submitRpsChoice('paper'));
    on('btn-rps-scissors', () => this.game.submitRpsChoice('scissors'));
    on('btn-hud-menu', () => this.game.returnToMainMenu());
    on('btn-hud-fullscreen', () => this.toggleFullscreen());
    on('btn-menu-fullscreen', () => this.toggleFullscreen());
    on('btn-enter-landscape-fs', () => this.requestFullscreenLandscape());

    // Weapon Hotbar Clicks
    if (this.el.hudWeaponBar) {
      this.el.hudWeaponBar.querySelectorAll('[data-weapon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const w = btn.getAttribute('data-weapon');
          if (!w || !this.game) return;
          if (this.state.isMultiplayer) this.game.multiplayer.sendWeaponSwitch(w);
          else this.game._soloSwitchWeapon(w);
        });
      });
    }

    // Results Actions
    on('btn-cancel-auto', () => this.cancelAutoAdvance());
    on('btn-results-retry', () => {
      this.cancelAutoAdvance();
      this.game.restartCurrentMatch();
    });
    on('btn-results-lobby', () => {
      this.cancelAutoAdvance();
      if (this.state.isMultiplayer) {
        this.game.multiplayer.sendReturnToLobby();
      } else {
        this.game.returnToMainMenu();
      }
    });
    on('btn-results-menu', () => {
      this.cancelAutoAdvance();
      this.game.returnToMainMenu();
    });

    // Settings Controls
    const updateSettings = () => {
      const s = this.state.profile.settings;
      s.masterVolume = Number(this.el.setVolume.value);
      s.sfxEnabled = this.el.setSfx.checked;
      s.cameraSensitivity = Number(this.el.setSens.value);
      s.quality = this.el.setQuality.value;
      s.showTouchControls = this.el.setTouch.value;
      this.state.syncToServer();
      this.game?.applySettings();
    };
    ['setVolume', 'setSfx', 'setSens', 'setQuality', 'setTouch'].forEach((k) => {
      this.el[k]?.addEventListener('change', updateSettings);
      this.el[k]?.addEventListener('input', updateSettings);
    });

    this.el.leaderboardModeSelect?.addEventListener('change', () => {
      this.loadLeaderboard(this.el.leaderboardModeSelect.value);
    });
  }

  showScreen(name) {
    if (name === 'playing') {
      document.activeElement?.blur?.();
    }
    this.state.screen = name;
    Object.entries(this.screens).forEach(([key, node]) => {
      if (!node) return;
      node.classList.toggle('hidden', key !== name);
    });
    this.refreshProfileHeader();
  }

  refreshProfileHeader() {
    if (this.el.profileCoins) this.el.profileCoins.textContent = `${this.state.profile.coins}`;
    if (this.el.profileLevel) this.el.profileLevel.textContent = `LVL ${this.state.profile.level}`;
    if (this.el.cosmeticsCoins) this.el.cosmeticsCoins.textContent = `${this.state.profile.coins}`;
  }

  setConnectionStatus(statusOrBool, meta = {}) {
    let state = 'offline';
    let label = 'Disconnected';
    if (statusOrBool === true || statusOrBool === 'connected') {
      const rtt = Number.isFinite(meta.rttMs) ? Math.round(meta.rttMs) : null;
      if (rtt !== null && rtt >= 250) {
        state = 'warn';
        label = `High Latency (${rtt}ms)`;
      } else {
        state = 'online';
        label = rtt !== null ? `Connected (${rtt}ms)` : 'Connected';
      }
    } else if (statusOrBool === 'reconnecting') {
      state = 'warn';
      label = meta.attempt ? `Reconnecting (${meta.attempt})...` : 'Reconnecting...';
    } else if (statusOrBool === 'high_latency') {
      state = 'warn';
      label = meta.rttMs ? `High Latency (${Math.round(meta.rttMs)}ms)` : 'High Latency';
    } else {
      state = 'offline';
      label = 'Disconnected';
    }

    if (this.el.connectionPill) {
      this.el.connectionPill.textContent = label;
      this.el.connectionPill.className = `conn-pill ${state}`;
    }
    if (this.el.hudNetPill) {
      this.el.hudNetPill.textContent = label;
      this.el.hudNetPill.className = `conn-pill hud-net-pill ${state}`;
      this.el.hudNetPill.classList.toggle('hidden', !this.state.isMultiplayer);
    }
  }

  renderModesGrid() {
    if (!this.el.modesGrid) return;
    this.el.modesGrid.innerHTML = '';
    for (const m of GAME_MODES_INFO) {
      const card = document.createElement('div');
      card.className = `mode-card ${this.state.selectedMode === m.id ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="mode-card-top">
          <span class="mode-icon">${m.icon}</span>
          <span class="mode-badge">${m.badge}</span>
        </div>
        <h3>${m.title}</h3>
        <p>${m.desc}</p>
        <div class="mode-actions">
          <button class="btn primary small" data-play-solo="${m.id}">Play Solo</button>
          <button class="btn secondary small" data-play-mp="${m.id}">Host Room</button>
        </div>
      `;
      card.querySelector('[data-play-solo]').addEventListener('click', () => {
        this.state.selectedMode = m.id;
        this.game.startSoloMatch(m.id, this.state.selectedDifficulty, 1, this.state.selectedHazardOptions);
      });
      card.querySelector('[data-play-mp]').addEventListener('click', async () => {
        this.state.selectedMode = m.id;
        const res = await this.game.multiplayer.createRoom({
          name: this.state.profile.name,
          mode: m.id,
          difficulty: this.state.selectedDifficulty,
          subLevel: this.state.selectedSubLevel || 1,
          hazardOptions: this.state.selectedHazardOptions,
          cosmetics: this.state.profile.cosmetics,
          token: this.state.profile.token
        });
        if (res.ok) this.showScreen('lobby');
        else this.showToast(res.error || 'Server unavailable', 'danger');
      });
      this.el.modesGrid.appendChild(card);
    }
  }

  renderLobby(lobbyState, localId) {
    if (!lobbyState) return;
    this.el.lobbyCode.textContent = lobbyState.code;
    const isHost = lobbyState.hostId === localId;
    const inLobby = !lobbyState.status || lobbyState.status === 'LOBBY' || lobbyState.status === 'CHAMPIONSHIP_RESULTS';
    if (this.el.lobbyModeSelect) {
      this.el.lobbyModeSelect.value = lobbyState.mode;
      this.el.lobbyModeSelect.disabled = !isHost || !inLobby;
    }
    if (this.el.lobbyDiffSelect) {
      this.el.lobbyDiffSelect.value = lobbyState.difficulty;
      this.el.lobbyDiffSelect.disabled = !isHost || !inLobby;
    }
    if (this.el.lobbySubLevelSelect) {
      this.el.lobbySubLevelSelect.value = String(lobbyState.subLevel || 1);
      this.el.lobbySubLevelSelect.disabled = !isHost || !inLobby;
    }
    if (this.el.lobbyPublicToggle) {
      this.el.lobbyPublicToggle.checked = lobbyState.isPublic !== false;
      this.el.lobbyPublicToggle.disabled = !isHost || !inLobby;
    }
    if (this.el.lobbyRoundsSelect) {
      this.el.lobbyRoundsSelect.value = String(lobbyState.totalRounds || 5);
      this.el.lobbyRoundsSelect.disabled = !isHost || !inLobby;
    }
    if (this.el.lobbyModifiersToggle) {
      this.el.lobbyModifiersToggle.checked = lobbyState.enableModifiers !== false;
      this.el.lobbyModifiersToggle.disabled = !isHost || !inLobby;
    }

    // Only the host sees Start Championship, and it stays DISABLED until server reports canStart === true (all players incl. host READY!)
    this.el.lobbyStartBtn.classList.toggle('hidden', !isHost);
    this.el.lobbyStartBtn.disabled = !isHost || !lobbyState.canStart;
    this.el.lobbyStartBtn.title = lobbyState.canStart
      ? 'Start the 2-Team Championship'
      : (lobbyState.startBlockReason || 'All players including Host must Ready Up');

    const me = (lobbyState.players || []).find((p) => p.id === localId);
    this.el.lobbyReadyBtn.textContent = me?.ready ? '✅ Ready (Cancel)' : 'Ready Up';
    this.el.lobbyReadyBtn.disabled = !inLobby;

    const disconnected = Array.isArray(lobbyState.disconnectedPlayers) ? lobbyState.disconnectedPlayers : [];
    const connectedPlayers = lobbyState.players || [];

    this.el.lobbyPlayers.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const p = connectedPlayers[i];
      const d = !p ? disconnected[i - connectedPlayers.length] : null;
      const slot = document.createElement('div');
      slot.className = `lobby-slot ${p ? 'filled' : d ? 'filled disconnected' : 'empty'}`;
      if (p) {
        slot.innerHTML = `
          <div class="slot-avatar" style="background:${p.cosmetics?.outfitColor || '#3b82f6'}">${p.name.charAt(0).toUpperCase()}</div>
          <div class="slot-info">
            <div class="slot-name">${p.name} ${p.isHost ? '👑 HOST' : ''}</div>
            <div class="slot-sub">${p.team === 'blue' ? '🔵 Blue Team' : '🔴 Red Team'} • ${p.id === localId ? 'You' : 'Connected'}</div>
          </div>
          <span class="ready-pill ${p.ready ? 'ready' : ''}">${p.ready ? 'READY' : 'WAITING'}</span>
        `;
      } else if (d) {
        slot.innerHTML = `
          <div class="slot-avatar" style="background:#64748b">${d.name.charAt(0).toUpperCase()}</div>
          <div class="slot-info">
            <div class="slot-name">${d.name}</div>
            <div class="slot-sub">${d.team === 'blue' ? '🔵 Blue Team' : '🔴 Red Team'} • Reconnecting...</div>
          </div>
          <span class="ready-pill disconnected">OFFLINE</span>
        `;
      } else {
        slot.innerHTML = `<div class="slot-empty-text">Open Slot (Share code ${lobbyState.code})</div>`;
      }
      this.el.lobbyPlayers.appendChild(slot);
    }

    const readyCount = Number.isFinite(lobbyState.readyCount)
      ? lobbyState.readyCount
      : connectedPlayers.filter((p) => p.ready).length;
    const statusReason = lobbyState.startBlockReason || `${connectedPlayers.length}/4 Players (${readyCount} Ready)`;
    this.el.lobbyStatusMsg.textContent = `${connectedPlayers.length}/4 Players • ${readyCount}/${connectedPlayers.length} Ready — ${statusReason}`;
  }

  configureHudForMode(mode, levelData, cargoSpec) {
    // Hide manual Restart button in multiplayer — server controls championship & match flow!
    const hudRestartBtn = document.getElementById('btn-hud-restart');
    if (hudRestartBtn) hudRestartBtn.classList.toggle('hidden', Boolean(this.state.isMultiplayer));
    if (this.el.hudNetPill) this.el.hudNetPill.classList.toggle('hidden', !this.state.isMultiplayer);
    this.el.hudModeTitle.textContent = `${levelData.title}${cargoSpec && !levelData.isMiniMilitia && !levelData.isPigRace && !levelData.isSubwaySurfer ? ` — ${cargoSpec.name}` : ''}`;
    this.el.hudPizzaBox.classList.toggle('hidden', mode !== 'pizza_panic' && cargoSpec?.type !== 'pizza_tower');
    this.el.hudGrandpaBox.classList.toggle('hidden', mode !== 'grandpa_express' && mode !== 'protect_grandpa' && cargoSpec?.type !== 'grandpa');
    if (this.el.hudEnemiesBox) {
      this.el.hudEnemiesBox.classList.toggle('hidden', mode !== 'protect_grandpa' && mode !== 'mini_militia');
      if (this.el.hudEnemiesLabel) {
        this.el.hudEnemiesLabel.textContent = mode === 'mini_militia' ? '🪖 Squad Kills' : '👵 Enemies Left';
      }
      if (this.el.hudEnemiesSub) {
        this.el.hudEnemiesSub.textContent = mode === 'mini_militia'
          ? 'First squad to kill target wins!'
          : 'Eliminate with [V] or reach Sanctuary!';
      }
    }
    if (this.el.hudWeaponBar) {
      const hideWeapons = mode === 'car_race' || mode === 'pig_race' || mode === 'rps_showdown';
      this.el.hudWeaponBar.classList.toggle('hidden', hideWeapons);
      if (!hideWeapons) {
        const allowed = getAllowedWeaponsForMode(mode);
        this.el.hudWeaponBar.innerHTML = allowed.map((wId, idx) => {
          const w = WEAPONS[wId] || WEAPONS.pan;
          return `<button class="weapon-slot${idx === 0 ? ' active' : ''}" data-weapon="${w.id}" title="${w.name} [${idx + 1}]">[${idx + 1}] ${w.icon} ${w.name.split(' ')[0]}</button>`;
        }).join('');
        this.el.hudWeaponBar.querySelectorAll('[data-weapon]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const w = btn.getAttribute('data-weapon');
            if (!w || !this.game) return;
            if (this.state.isMultiplayer) this.game.multiplayer.sendWeaponSwitch(w);
            else this.game._soloSwitchWeapon(w);
          });
        });
      }
    }
    this.el.hudChaosBanner.classList.add('hidden');
    this.el.hudWarning.classList.add('hidden');
  }

  updateHud(snap, levelData, localId) {
    if (!snap) return;

    const rpsEl = document.getElementById('rps-overlay');
    if (rpsEl) {
      const rps = snap.rps;
      if (rps && levelData?.isRpsShowdown) {
        rpsEl.classList.remove('hidden');
        this.el.mobileControls?.classList.add('rps-hidden');
        const icons = { rock: '🪨 ROCK', paper: '📄 PAPER', scissors: '✂️ SCISSORS' };
        const redLabel = rps.soloAi ? 'YOU (RED)' : 'RED TEAM';
        const blueLabel = rps.soloAi ? 'AI (BLUE)' : 'BLUE TEAM';
        const sr = document.getElementById('rps-score-red');
        const sb = document.getElementById('rps-score-blue');
        const rb = document.getElementById('rps-round-badge');
        const sl = document.getElementById('rps-status-line');
        const ys = document.getElementById('rps-your-status');
        const os = document.getElementById('rps-opp-status');
        const tp = document.getElementById('rps-timer-pill');
        const revBox = document.getElementById('rps-reveal-box');
        const revRed = document.getElementById('rps-rev-red');
        const revBlue = document.getElementById('rps-rev-blue');
        const revRes = document.getElementById('rps-rev-result');

        if (sr) sr.textContent = `${redLabel}: ${rps.scores.red}`;
        if (sb) sb.textContent = `${blueLabel}: ${rps.scores.blue}`;
        if (rb) rb.textContent = `BEST OF 3 • ROUND ${rps.roundNumber}`;
        if (tp) tp.textContent = `⏱ ${rps.timer.toFixed(1)}s`;

        const me = (snap.players || []).find((p) => p.id === localId);
        const myTeam = me?.team === 'blue' ? 'blue' : 'red';
        const oppTeam = myTeam === 'red' ? 'blue' : 'red';
        const iSubmitted = (rps.submittedIds || []).includes(localId);
        const myTeamLocked = Boolean(rps.teamLocked?.[myTeam]);
        const oppTeamLocked = Boolean(rps.teamLocked?.[oppTeam]);

        if (ys) ys.textContent = myTeamLocked ? 'Your Team: 🔒 LOCKED' : iSubmitted ? 'You: 🔒 Waiting on teammate...' : 'Your Team: Choose a move!';
        if (os) os.textContent = oppTeamLocked ? 'Opponent: 🔒 LOCKED' : 'Opponent: Choosing...';

        const phaseText = {
          countdown: `⏳ Round ${rps.roundNumber} starting in ${Math.max(1, Math.ceil(rps.timer))}...`,
          selecting: '✊📄✂️ Secretly select ROCK, PAPER, or SCISSORS!',
          reveal: rps.lastReveal?.outcome === 'draw' ? '⚖️ DRAW! Replaying round...' : `🏆 ${String(rps.winnerTeam || '').toUpperCase()} TEAM WINS THE ROUND!`,
          punish_warning: `⚠️ WARNING: Laser Capybara & Bulls targeting ${String(rps.loserTeam || '').toUpperCase()} TEAM!`,
          punish_attack: `⚡💥 ${String(rps.loserTeam || '').toUpperCase()} TEAM LAUNCHED!`,
          respawn: '🔄 Respawning players for next round...',
          finished: `🏆 ${String(rps.matchWinner || '').toUpperCase()} TEAM WINS BEST OF 3!`
        };
        if (sl) sl.textContent = phaseText[rps.phase] || '';

        const canPick = rps.phase === 'selecting' && !myTeamLocked && !iSubmitted;
        for (const bid of ['btn-rps-rock', 'btn-rps-paper', 'btn-rps-scissors']) {
          const btn = document.getElementById(bid);
          if (btn) btn.disabled = !canPick;
        }

        if (revBox) {
          if (rps.revealedChoices) {
            revBox.classList.remove('hidden');
            if (revRed) revRed.textContent = icons[rps.revealedChoices.red] || '?';
            if (revBlue) revBlue.textContent = icons[rps.revealedChoices.blue] || '?';
            if (revRes) {
              revRes.textContent = rps.lastReveal?.outcome === 'draw'
                ? 'DRAW!'
                : `${String(rps.winnerTeam || '').toUpperCase()} WINS!`;
            }
          } else {
            revBox.classList.add('hidden');
          }
        }
      } else {
        rpsEl.classList.add('hidden');
        this.el.mobileControls?.classList.remove('rps-hidden');
      }
    }
    if (this.el.mobileVehicleBtn) {
      const hasVehicles = Boolean(
        levelData?.vehicles?.length
        || snap.vehicles?.length
        || levelData?.mode === 'car_race'
        || levelData?.mode === 'pig_race'
      );
      this.el.mobileVehicleBtn.classList.toggle('btn-unused', !hasVehicles);
    }
    if (this.el.mobilePowerupBtn) {
      const localP = snap.players?.find((p) => p.id === localId) || snap.players?.[0];
      const hasPwr = Boolean(localP?.heldPowerUp || localP?.activePowerUp || levelData?.powerups?.length);
      this.el.mobilePowerupBtn.classList.toggle('btn-unused', !hasPwr);
    }

    // Timer
    const mins = Math.floor((snap.elapsed || 0) / 60);
    const secs = Math.floor((snap.elapsed || 0) % 60).toString().padStart(2, '0');
    this.el.hudTimer.textContent = `${mins}:${secs}`;

    // Section & Hint
    const secDef = (levelData?.sections || []).find((s) => s.id === snap.section);
    this.el.hudSection.textContent = secDef ? `Section ${secDef.id}: ${secDef.name}` : `Section ${snap.section || 1}`;
    if (secDef?.hint) this.el.hudHint.textContent = secDef.hint;

    // Progress / Distance
    if (levelData?.isEndless) {
      this.el.hudProgressLabel.textContent = `Distance: ${snap.distance || 0}m`;
      this.el.hudProgressBar.style.width = `${Math.min(100, (snap.distance || 0) % 100)}%`;
    } else {
      this.el.hudProgressLabel.textContent = `Progress: ${snap.progress || 0}%`;
      this.el.hudProgressBar.style.width = `${snap.progress || 0}%`;
    }

    const hudLocalP = (snap.players || []).find((p) => p.id === localId);
    const myTeamState = (snap.dualTeam && snap.teamStates && hudLocalP?.team)
      ? snap.teamStates[hudLocalP.team]
      : null;

    // Durability & Crack Stage (per-team in dual-team mode)
    const dur = myTeamState ? (myTeamState.durability ?? 100) : (snap.durability ?? 100);
    const cStage = myTeamState ? (myTeamState.crackStage || 1) : (snap.crackStage || 1);
    this.el.hudDurabilityVal.textContent = `${dur}%`;
    this.el.hudDurabilityBar.style.width = `${dur}%`;
    this.el.hudDurabilityBar.style.background = dur > 60 ? '#22c55e' : dur > 35 ? '#f59e0b' : '#ef4444';
    const stageNames = ['', 'Intact', 'Hairline Cracks', 'Spiderweb Cracks', 'CRITICAL!', 'SHATTERED'];
    this.el.hudCrackStage.textContent = `Stage ${cStage}: ${stageNames[cStage] || ''}`;

    // Stability (per-team in dual-team mode)
    const stab = myTeamState ? (myTeamState.stability ?? 100) : (snap.stability ?? 100);
    this.el.hudStabilityVal.textContent = `${stab}%`;
    this.el.hudStabilityBar.style.width = `${stab}%`;
    this.el.hudStabilityBar.style.background = stab > 65 ? '#38bdf8' : stab > 35 ? '#f59e0b' : '#ef4444';

    // Coordination warning
    if (snap.warningText) {
      this.el.hudWarning.textContent = `⚠️ ${snap.warningText}`;
      this.el.hudWarning.classList.remove('hidden');
    } else {
      this.el.hudWarning.classList.add('hidden');
    }

    // Carrying player status
    this.el.hudCarriers.innerHTML = (snap.players || [])
      .map((p) => `<span class="carrier-chip ${p.carrying ? 'holding' : ''}">${p.carrying ? '✊' : '🖐️'} ${p.name}</span>`)
      .join('');

    const localP = (snap.players || []).find((p) => p.id === localId);
    if (localP) {
      // Player Health Bar
      if (this.el.hudHpVal && this.el.hudHpBar) {
        const hp = Math.max(0, Math.round(localP.hp ?? 100));
        const maxHp = Math.max(1, Math.round(localP.maxHp ?? 100));
        const pct = Math.round((hp / maxHp) * 100);
        this.el.hudHpVal.textContent = `${hp} / ${maxHp}`;
        this.el.hudHpBar.style.width = `${pct}%`;
        this.el.hudHpBar.style.background = pct > 60 ? '#22c55e' : pct > 30 ? '#f59e0b' : '#ef4444';
        if (this.el.hudHpSub) {
          this.el.hudHpSub.textContent = localP.ko ? '💀 KNOCKED OUT — Respawning...' : '⚔️ Press [V] to Attack • [1-3] Weapon';
        }
      }

      // Highlight active weapon slot
      if (this.el.hudWeaponBar) {
        const activeW = localP.weapon || 'pan';
        this.el.hudWeaponBar.querySelectorAll('[data-weapon]').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-weapon') === activeW);
        });
      }

      if (localP.ko) {
        this.el.hudGrabPrompt.textContent = '💀 KNOCKED OUT! Respawning in a moment...';
      } else if (localP.driving) {
        this.el.hudGrabPrompt.textContent = levelData?.isPigRace
          ? '🐷 PIG RACE • [WASD] Steer • [SPACE] Jump Hay Bales • Outrun the Bulls!'
          : levelData?.isCarRace
            ? '🏎️ RACING • [WASD] Steer & Boost • Watch out for bridge edges!'
            : '🚗 DRIVING VEHICLE • [WASD] Steer & Drive • [F] Exit';
      } else if (localP.carryingPizza) {
        this.el.hudGrabPrompt.textContent = '🍕 CARRYING DROPPED PIZZAS • Walk to Finish Pad • [E] Drop';
      } else if (localP.carrying) {
        this.el.hudGrabPrompt.textContent = '[E] Release Handle • [WASD] Carry • [Q] Power-Up • [F] Vehicle';
      } else if (levelData?.isMiniMilitia) {
        this.el.hudGrabPrompt.textContent = '🪖 MINI MILITIA • [1-5] AK-47 / Sniper / Bazooka / Shotgun / Pan • [V] Fire • [SPACE x2] Jetpack';
      } else if (levelData?.isSubwaySurfer) {
        this.el.hudGrabPrompt.textContent = '🚇 SUBWAY SURFER • [A/D] Lanes • [SPACE x2] Double Jump over Trains • [S/Ctrl] Slide';
      } else {
        const wHint = (levelData?.isProtectGrandpa || levelData?.isDonutBattle) ? '[1-3] Weapons • [V] Attack' : '[V] Frying Pan';
        this.el.hudGrabPrompt.textContent = `[E] Grab • ${wHint} • [SPACE] Jump • [F] Vehicle`;
      }

      // Power-Up HUD
      const pu = localP.powerUp;
      if (this.el.hudPowerUpBox && pu) {
        const labels = [];
        if (pu.heldPowerUp === 'shove') labels.push('💨 Shockwave [Q]');
        if (pu.heldPowerUp === 'banana') labels.push('🍌 Banana Trap [Q]');
        if (pu.speedTimer > 0) labels.push(`🚀 Speed (${Math.ceil(pu.speedTimer)}s)`);
        if (pu.shieldTimer > 0) labels.push(`🛡️ Shield (${Math.ceil(pu.shieldTimer)}s)`);
        if (pu.magnetTimer > 0) labels.push(`🧲 Magnet (${Math.ceil(pu.magnetTimer)}s)`);
        if (labels.length > 0) {
          this.el.hudPowerUpBox.classList.remove('hidden');
          this.el.hudPowerUpVal.textContent = labels.join(' • ');
        } else {
          this.el.hudPowerUpBox.classList.add('hidden');
        }
      }
    }

    // Pizza Panic HUD (with 2-Team Red vs Blue Scoreboard in 4P!)
    if (snap.pizza) {
      this.el.hudPizzaBox.classList.remove('hidden');
      this.el.hudPizzaCount.textContent = `${snap.pizza.remainingPizzas} Left • ${snap.pizza.deliveredPizzas || 0} Delivered`;
      if (this.el.hudPizzaTeams) {
        if (snap.pizza.teamMode && snap.pizza.teamDelivered) {
          this.el.hudPizzaTeams.classList.remove('hidden');
          this.el.hudPizzaTeams.textContent = `🔴 Red: ${snap.pizza.teamDelivered.red}  |  🔵 Blue: ${snap.pizza.teamDelivered.blue}`;
        } else {
          this.el.hudPizzaTeams.classList.add('hidden');
        }
      }
    }

    // Grandpa Express HUD (per-team in dual-team mode)
    const gpState = myTeamState?.grandpa || snap.grandpa;
    if (gpState) {
      this.el.hudGrandpaBox.classList.remove('hidden');
      const slp = Math.round(gpState.sleepMeter);
      this.el.hudSleepVal.textContent = `${slp}%`;
      this.el.hudSleepBar.style.width = `${slp}%`;
      this.el.hudSleepStatus.textContent = gpState.isAwake
        ? `😱 AWAKE! (${gpState.awakeTimer}s)`
        : '😴 Deep Sleep (Zzz...)';
    }

    // Enemies Remaining / Mini Militia Kills HUD
    if (this.el.hudEnemiesBox && this.el.hudEnemiesVal) {
      if (levelData?.isMiniMilitia && snap.miniMilitiaKills) {
        const target = this.state.isMultiplayer ? (levelData.targetKillsMp || 15) : (levelData.targetKillsSolo || 12);
        this.el.hudEnemiesBox.classList.remove('hidden');
        this.el.hudEnemiesVal.textContent = `🔴 ${snap.miniMilitiaKills.red || 0} - ${snap.miniMilitiaKills.blue || 0} 🔵 (/${target})`;
      } else {
        const aliveEnemies = snap.obstacles?.aliveEnemies;
        if (levelData?.isProtectGrandpa || (typeof aliveEnemies === 'number' && aliveEnemies > 0)) {
          this.el.hudEnemiesBox.classList.remove('hidden');
          this.el.hudEnemiesVal.textContent = `${aliveEnemies ?? 0}`;
        } else {
          this.el.hudEnemiesBox.classList.add('hidden');
        }
      }
    }

    // Random Chaos Event Banner
    if (snap.chaosEvent) {
      this.el.hudChaosBanner.classList.remove('hidden');
      this.el.hudChaosBanner.textContent = `⚡ ${snap.chaosEvent.name} (${snap.chaosEvent.remaining}s) — ${snap.chaosEvent.desc}`;
    } else {
      this.el.hudChaosBanner.classList.add('hidden');
    }
  }

  cancelAutoAdvance() {
    if (this._autoAdvanceInterval) {
      clearInterval(this._autoAdvanceInterval);
      this._autoAdvanceInterval = null;
    }
    this.el.resAutoNext?.classList.add('hidden');
  }

  showResults(results, progression, opts = {}) {
    this.cancelAutoAdvance();
    this.showScreen('results');
    if (this.el.resBtnRetry) {
      this.el.resBtnRetry.classList.remove('hidden');
      this.el.resBtnRetry.textContent = 'Play Again';
    }
    this.el.resBanner.textContent = results.victory ? '🎉 DELIVERY COMPLETE!' : '💥 DROPPED IT!';
    this.el.resBanner.className = `results-banner ${results.victory ? 'win' : 'lose'}`;
    this.el.resReason.textContent = results.reason || '';

    const items = [
      { label: 'Score', value: `${results.score}` },
      { label: 'Time', value: `${results.timeSec}s` },
      { label: 'Object Condition', value: `${results.durability}%` },
      { label: 'Distance', value: `${results.distance}m` }
    ];
    if (results.mode === 'pizza_panic') {
      items.push({ label: 'Pizzas Delivered', value: `${results.pizzasDelivered} / 50` });
      items.push({ label: 'Pizzas Lost', value: `${results.pizzasLost}` });
    }
    if (results.mode === 'grandpa_express') {
      items.push({ label: 'Grandpa Sleep', value: `${results.sleepFinal}%` });
      items.push({ label: 'Times Woken', value: `${results.grandpaAwakeCount}` });
    }

    this.el.resStatsGrid.innerHTML = items
      .map((it) => `<div class="res-stat"><span>${it.label}</span><strong>${it.value}</strong></div>`)
      .join('');

    let rewardsHtml = `<div class="reward-pill">🪙 +${results.coinsEarned} Coins</div><div class="reward-pill">⭐ +${results.xpEarned} XP</div>`;
    if (progression?.leveledUp) {
      rewardsHtml += `<div class="reward-pill levelup">🚀 LEVEL UP! Now Level ${this.state.profile.level}</div>`;
    }
    for (const ach of progression?.newlyUnlockedAchievements || []) {
      rewardsHtml += `<div class="reward-pill ach">${ach.icon} Unlocked: ${ach.title} (+${ach.rewardCoins}🪙)</div>`;
    }
    this.el.resRewards.innerHTML = rewardsHtml;

    if (this.el.resAutoNext && this.el.resAutoText) {
      if (opts.autoAdvance && typeof opts.onAutoAdvance === 'function') {
        let secLeft = 3;
        this.el.resAutoNext.classList.remove('hidden');
        this.el.resAutoText.textContent = `🚀 Next Sub-Level starting in ${secLeft}...`;
        this._autoAdvanceInterval = setInterval(() => {
          secLeft -= 1;
          if (secLeft <= 0) {
            this.cancelAutoAdvance();
            opts.onAutoAdvance();
          } else {
            this.el.resAutoText.textContent = `🚀 Next Sub-Level starting in ${secLeft}...`;
          }
        }, 1000);
      } else {
        this.el.resAutoNext.classList.add('hidden');
      }
    }
    if (this.el.resBtnLobby) {
      this.el.resBtnLobby.textContent = this.state.isMultiplayer ? 'Return to Lobby' : 'Main Menu';
    }
    this.refreshProfileHeader();
  }

  renderCosmetics() {
    if (!this.el.cosmeticsContainer) return;
    this.refreshProfileHeader();
    const c = this.state.profile.cosmetics;
    const sections = [
      { key: 'hats', title: 'Headgear', current: c.hat, list: COSMETICS_CATALOG.hats },
      { key: 'outfits', title: 'Crew Uniform Color', current: c.outfitColor, list: COSMETICS_CATALOG.outfits },
      { key: 'carryStyles', title: 'Carrying Animation', current: c.carryStyle, list: COSMETICS_CATALOG.carryStyles },
      { key: 'victoryPoses', title: 'Victory Pose', current: c.victoryPose, list: COSMETICS_CATALOG.victoryPoses }
    ];

    this.el.cosmeticsContainer.innerHTML = '';
    for (const sec of sections) {
      const wrap = document.createElement('div');
      wrap.className = 'cosmetic-section';
      wrap.innerHTML = `<h3>${sec.title}</h3><div class="cosmetic-grid"></div>`;
      const grid = wrap.querySelector('.cosmetic-grid');

      for (const item of sec.list) {
        const owned = c.unlocked.includes(item.id);
        const equipped = sec.current === item.id;
        const card = document.createElement('button');
        card.className = `cosmetic-item ${equipped ? 'equipped' : ''}`;
        const swatch = sec.key === 'outfits' ? `<span class="color-dot" style="background:${item.id}"></span>` : '';
        card.innerHTML = `
          ${swatch}
          <span class="cos-name">${item.name}</span>
          <span class="cos-price">${equipped ? 'EQUIPPED' : owned ? 'Equip' : `🪙 ${item.price}`}</span>
        `;
        card.addEventListener('click', () => {
          const res = this.state.buyOrEquipCosmetic(sec.key, item.id, item.price);
          if (!res.ok) {
            this.showToast(res.error, 'danger');
          } else {
            this.game?.audio?.playClick();
            this.showToast(`${item.name} equipped!`, 'success');
            this.renderCosmetics();
          }
        });
        grid.appendChild(card);
      }
      this.el.cosmeticsContainer.appendChild(wrap);
    }
  }

  renderSettings() {
    const s = this.state.profile.settings;
    if (this.el.setVolume) this.el.setVolume.value = s.masterVolume;
    if (this.el.setSfx) this.el.setSfx.checked = s.sfxEnabled;
    if (this.el.setSens) this.el.setSens.value = s.cameraSensitivity;
    if (this.el.setQuality) this.el.setQuality.value = s.quality;
    if (this.el.setTouch) this.el.setTouch.value = s.showTouchControls;
  }

  renderStats() {
    const st = this.state.profile.stats;
    if (this.el.statsContainer) {
      const rows = [
        ['Level', this.state.profile.level],
        ['Total XP', this.state.profile.xp],
        ['Coins', this.state.profile.coins],
        ['Successful Deliveries', st.deliveries],
        ['Dropped / Failed Runs', st.failures],
        ['Glass Panes Shattered', st.glassBroken],
        ['Total Pizzas Delivered', st.pizzasDelivered],
        ['Grandpa Perfect Runs', st.grandpaPerfect],
        ['Best Endless Distance', `${st.bestEndlessDistance}m`]
      ];
      this.el.statsContainer.innerHTML = rows
        .map(([k, v]) => `<div class="stat-tile"><span>${k}</span><strong>${v}</strong></div>`)
        .join('');
    }

    if (this.el.achievementsContainer) {
      this.el.achievementsContainer.innerHTML = ACHIEVEMENTS_CATALOG.map((a) => {
        const unlocked = this.state.profile.achievements.includes(a.id);
        return `
          <div class="ach-card ${unlocked ? 'unlocked' : 'locked'}">
            <span class="ach-icon">${a.icon}</span>
            <div>
              <strong>${a.title}</strong>
              <p>${a.desc}</p>
            </div>
            <span class="ach-reward">${unlocked ? 'UNLOCKED' : `🪙 ${a.rewardCoins}`}</span>
          </div>
        `;
      }).join('');
    }
  }

  async refreshPublicRooms() {
    if (!this.el.publicRoomsList) return;
    this.el.publicRoomsList.innerHTML = '<div class="muted">Searching for open public rooms...</div>';
    try {
      const resp = await fetch(apiUrl('/api/rooms'));
      const data = await resp.json();
      const rooms = data.rooms || [];
      if (rooms.length === 0) {
        this.el.publicRoomsList.innerHTML = '<div class="muted">No open public rooms yet. Click <strong>Find Match</strong> or <strong>Create Room</strong> to start one!</div>';
        return;
      }
      const modeNames = Object.fromEntries(GAME_MODES_INFO.map((m) => [m.id, `${m.icon} ${m.title}`]));
      this.el.publicRoomsList.innerHTML = '';
      for (const r of rooms) {
        const row = document.createElement('div');
        row.className = 'public-room-row';
        row.innerHTML = `
          <div class="public-room-info">
            <strong>${modeNames[r.mode] || r.mode}</strong>
            <span class="muted">Host: ${r.hostName} • Code: ${r.code} • ${r.difficulty.toUpperCase()}</span>
          </div>
          <div class="public-room-actions">
            <span class="room-cap-pill">${r.playerCount}/${r.maxPlayers}</span>
            <button class="btn small primary">Join</button>
          </div>
        `;
        row.querySelector('button').addEventListener('click', async () => {
          this.el.mpError.textContent = '';
          const res = await this.game.multiplayer.joinRoom({
            code: r.code,
            name: this.state.profile.name,
            cosmetics: this.state.profile.cosmetics,
            token: this.state.profile.token
          });
          if (res.ok) this.showScreen('lobby');
          else this.el.mpError.textContent = res.error || 'Could not join room.';
        });
        this.el.publicRoomsList.appendChild(row);
      }
    } catch {
      this.el.publicRoomsList.innerHTML = '<div class="muted">Could not reach server room list.</div>';
    }
  }

  async loadLeaderboard(mode) {
    if (!this.el.leaderboardList) return;
    try {
      const resp = await fetch(apiUrl(`/api/leaderboard/${encodeURIComponent(mode)}`));
      const data = await resp.json();
      const entries = data.entries || [];
      if (entries.length === 0) {
        this.el.leaderboardList.innerHTML = '<div class="lb-empty">No records yet for this mode. Complete a run to claim #1!</div>';
        return;
      }
      this.el.leaderboardList.innerHTML = entries
        .slice(0, 10)
        .map(
          (e, i) => `
            <div class="lb-row">
              <span class="lb-rank">#${i + 1}</span>
              <span class="lb-team">${e.team} (${e.players}P)</span>
              <span class="lb-metric">${e.metric}</span>
              <strong class="lb-score">${e.score}</strong>
            </div>
          `
        )
        .join('');
    } catch {
      this.el.leaderboardList.innerHTML = '<div class="lb-empty">Connect to server to view global leaderboards.</div>';
    }
  }

  _isTouchDevice() {
    return (
      'ontouchstart' in window
      || (navigator.maxTouchPoints || 0) > 0
      || Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    );
  }

  _isCompactMobileViewport() {
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    return this._isTouchDevice() || h <= 520 || w <= 860;
  }

  _initMobileViewportHandlers() {
    if (this._mobileViewportBound) return;
    this._mobileViewportBound = true;
    const sync = () => this.syncMobileLayoutState();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', () => setTimeout(sync, 120));
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', sync);
    }
    sync();
  }

  syncMobileLayoutState() {
    const isTouch = this._isTouchDevice();
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const isPortraitPhone = isTouch && h > w && w <= 820;
    const isCompact = isTouch || h <= 520 || w <= 860;

    document.body.classList.toggle('is-touch-device', isTouch);
    document.body.classList.toggle('is-mobile-compact', isCompact);
    document.body.classList.toggle('is-mobile-portrait', isPortraitPhone);

    const rot = document.getElementById('rotate-landscape-overlay');
    if (rot) rot.classList.toggle('hidden', !isPortraitPhone);

    const fsActive = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    document.body.classList.toggle('is-fullscreen', fsActive);
  }

  async requestFullscreenLandscape() {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (root.requestFullscreen) {
          await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
        } else if (root.webkitRequestFullscreen) {
          root.webkitRequestFullscreen();
        }
      }
    } catch {}
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch {}
    setTimeout(() => this.syncMobileLayoutState(), 120);
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        await this.requestFullscreenLandscape();
      }
    } catch {}
    setTimeout(() => this.syncMobileLayoutState(), 120);
  }

  updateTouchControlsVisibility(setting) {
    if (!this.el.mobileControls) return;
    const isTouchDevice = this._isTouchDevice();
    const show = setting === 'on' || (setting === 'auto' && isTouchDevice);
    this.el.mobileControls.classList.toggle('hidden', !show);
  }

  triggerFartBlur(durationSec = 3.2) {
    if (!this.el.fartBlurOverlay) return;
    this.el.fartBlurOverlay.classList.remove('hidden');
    if (this._fartBlurTimer) clearTimeout(this._fartBlurTimer);
    this._fartBlurTimer = setTimeout(() => {
      this.el.fartBlurOverlay?.classList.add('hidden');
    }, Math.max(800, durationSec * 1000));
  }

  clearFartBlur() {
    if (this._fartBlurTimer) {
      clearTimeout(this._fartBlurTimer);
      this._fartBlurTimer = null;
    }
    this.el.fartBlurOverlay?.classList.add('hidden');
  }

  showToast(message, type = 'info') {
    if (!this.el.toastContainer) return;
    const compact = this._isCompactMobileViewport();
    const maxToasts = compact ? 2 : 4;
    while (this.el.toastContainer.children.length >= maxToasts) {
      this.el.toastContainer.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    this.el.toastContainer.appendChild(el);
    const holdMs = compact ? 2000 : 3000;
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 280);
    }, holdMs);
  }

  syncLobbyChampionshipControls(state, isHost) {
    if (!state) return;
    if (this.el.lobbyMatchTypeSelect) {
      this.el.lobbyMatchTypeSelect.value = state.matchType || 'versus';
      this.el.lobbyMatchTypeSelect.disabled = !isHost;
    }
    if (this.el.lobbyChampionshipBox) {
      this.el.lobbyChampionshipBox.classList.remove('hidden');
    }
    if (this.el.lobbyRoundsSelect) {
      this.el.lobbyRoundsSelect.value = String(state.totalRounds || 5);
      this.el.lobbyRoundsSelect.disabled = !isHost;
    }
    if (this.el.lobbyPoolSelect) {
      this.el.lobbyPoolSelect.value = state.levelPool || 'mixed';
      this.el.lobbyPoolSelect.disabled = !isHost;
    }
    if (this.el.lobbyModifiersToggle) {
      this.el.lobbyModifiersToggle.checked = state.enableModifiers !== false;
      this.el.lobbyModifiersToggle.disabled = !isHost;
    }
  }

  updateCompetitiveHUD(snapshot, tournamentState = null) {
    if (!this.el.hudCompetitiveBar) return;
    // Synchronized Boss Granny Health Bar (visible whenever boss is active in Protect Grandpa)
    const bossEl = document.getElementById('hud-boss-bar');
    if (bossEl) {
      const boss = snapshot?.obstacles?.boss;
      if (boss && boss.active && !boss.defeated) {
        bossEl.classList.remove('hidden');
        const nameEl = document.getElementById('hud-boss-name');
        const hpEl = document.getElementById('hud-boss-hp');
        const fillEl = document.getElementById('hud-boss-fill');
        if (nameEl) nameEl.textContent = `${boss.name}${boss.state === 'vulnerable' ? ' ⚡ VULNERABLE!' : ''}`;
        if (hpEl) hpEl.textContent = `${boss.hp} / ${boss.maxHp} (${boss.pct}%)`;
        if (fillEl) fillEl.style.width = `${boss.pct}%`;
      } else {
        bossEl.classList.add('hidden');
      }
    }

    const show = Boolean(snapshot && (snapshot.dualTeam || tournamentState?.active));
    this.el.hudCompetitiveBar.classList.toggle('hidden', !show);
    if (!show) return;

    const redScore = tournamentState?.scores?.red ?? 0;
    const blueScore = tournamentState?.scores?.blue ?? 0;
    if (this.el.hudRedScore) this.el.hudRedScore.textContent = `RED ${redScore}`;
    if (this.el.hudBlueScore) this.el.hudBlueScore.textContent = `${blueScore} BLUE`;

    const rs = snapshot.teamStates?.red;
    const bs = snapshot.teamStates?.blue;
    if (snapshot.miniMilitiaKills) {
      const targetK = snapshot.miniMilitiaTargetKills || 15;
      if (this.el.hudRedMeta) this.el.hudRedMeta.textContent = `RED TEAM: ${snapshot.miniMilitiaKills.red ?? 0}/${targetK}`;
      if (this.el.hudBlueMeta) this.el.hudBlueMeta.textContent = `BLUE TEAM: ${snapshot.miniMilitiaKills.blue ?? 0}/${targetK}`;
    } else {
      if (this.el.hudRedMeta && rs) {
        this.el.hudRedMeta.textContent = rs.status === 'completed'
          ? '✅ DONE'
          : rs.status === 'failed'
            ? '❌ OUT'
            : `${rs.durability}% HP • ${rs.progress}%`;
      }
      if (this.el.hudBlueMeta && bs) {
        this.el.hudBlueMeta.textContent = bs.status === 'completed'
          ? '✅ DONE'
          : bs.status === 'failed'
            ? '❌ OUT'
            : `${bs.durability}% HP • ${bs.progress}%`;
      }
    }

    if (this.el.hudRoundBadge) {
      const ri = snapshot.roundInfo;
      if (ri) {
        this.el.hudRoundBadge.textContent = ri.isSuddenDeath
          ? '⚡ SUDDEN DEATH'
          : `ROUND ${ri.roundNumber}/${ri.totalRounds}`;
      } else {
        this.el.hudRoundBadge.textContent = 'TEAM VERSUS';
      }
    }

    if (this.el.hudModifierBadge) {
      const mod = snapshot.modifier;
      if (mod && mod.id && mod.id !== 'none') {
        this.el.hudModifierBadge.textContent = `${mod.icon || '⚡'} ${mod.name}`;
        this.el.hudModifierBadge.classList.remove('hidden');
      } else {
        this.el.hudModifierBadge.classList.add('hidden');
      }
    }

    if (this.el.hudFinishCountdown) {
      if (snapshot.finishCountdown !== null && snapshot.finishCountdown !== undefined) {
        this.el.hudFinishCountdown.textContent = `⏱ ${snapshot.finishCountdown}s FINISH`;
        this.el.hudFinishCountdown.classList.remove('hidden');
      } else {
        this.el.hudFinishCountdown.classList.add('hidden');
      }
    }
  }

  toggleScoreboard(show, snapshot = null, tournamentState = null) {
    if (!this.el.scoreboardOverlay || !this.el.scoreboardBody) return;
    this.el.scoreboardOverlay.classList.toggle('hidden', !show);
    if (!show || !snapshot) return;

    const redPlayers = (snapshot.players || []).filter((p) => (p.team || 'red') === 'red');
    const bluePlayers = (snapshot.players || []).filter((p) => p.team === 'blue');
    const redPts = tournamentState?.scores?.red ?? 0;
    const bluePts = tournamentState?.scores?.blue ?? 0;

    this.el.scoreboardBody.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div style="padding:12px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.45);">
          <strong style="color:#f87171;">🔴 TEAM RED — ${redPts} pts</strong>
          <div>${redPlayers.map((p) => `${p.name} (HP ${p.hp}, ${p.weapon})`).join('<br>') || 'No players'}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:rgba(59,130,246,0.16);border:1px solid rgba(59,130,246,0.45);">
          <strong style="color:#60a5fa;">🔵 TEAM BLUE — ${bluePts} pts</strong>
          <div>${bluePlayers.map((p) => `${p.name} (HP ${p.hp}, ${p.weapon})`).join('<br>') || 'No players'}</div>
        </div>
      </div>
      ${tournamentState?.roundHistory?.length ? `
        <div style="font-size:0.82rem;color:#cbd5e1;">
          <strong>Completed Rounds:</strong><br>
          ${tournamentState.roundHistory.map((r) => `R${r.roundNumber} (${r.mode}): Red +${r.redScore} vs Blue +${r.blueScore}`).join(' • ')}
        </div>
      ` : ''}
    `;
  }

  showChampionshipRoundResults(payload, isHost = false) {
    this.cancelAutoAdvance();
    this.showScreen('results');
    const e = payload?.entry;
    const scores = e?.cumulativeScores || payload?.summary?.scores || { red: 0, blue: 0 };
    const winLabel = e?.roundWinner === 'red'
      ? '🔴 RED TEAM WON THE ROUND!'
      : e?.roundWinner === 'blue'
        ? '🔵 BLUE TEAM WON THE ROUND!'
        : '⚖️ TIED ROUND!';
    if (this.el.resBanner) {
      this.el.resBanner.textContent = `🏆 ROUND ${e?.roundNumber || 1} COMPLETE`;
      this.el.resBanner.className = 'results-banner win';
    }
    if (this.el.resReason) {
      this.el.resReason.textContent = `${winLabel} — ${payload?.roundSummary?.reason || ''}`;
    }
    if (this.el.resStatsGrid) {
      this.el.resStatsGrid.innerHTML = [
        { label: '🔴 Red Round Pts', value: `+${e?.redScore ?? 0}` },
        { label: '🔵 Blue Round Pts', value: `+${e?.blueScore ?? 0}` },
        { label: '🔴 Red Total', value: `${scores.red}` },
        { label: '🔵 Blue Total', value: `${scores.blue}` }
      ].map((it) => `<div class="res-stat"><span>${it.label}</span><strong>${it.value}</strong></div>`).join('');
    }
    if (this.el.resRewards) {
      this.el.resRewards.innerHTML = `<div class="reward-pill">Mode: ${e?.mode || 'mixed'}</div><div class="reward-pill">${e?.modifier?.icon || '⚖️'} ${e?.modifier?.name || 'Standard'}</div>`;
    }
    if (this.el.resAutoNext && this.el.resAutoText) {
      this.el.resAutoNext.classList.remove('hidden');
      this.el.resAutoText.textContent = '⏳ Next round starting in 5s...';
    }
    if (this.el.resBtnRetry) {
      this.el.resBtnRetry.classList.add('hidden');
    }
    if (this.el.resBtnLobby) {
      this.el.resBtnLobby.textContent = isHost ? 'Return Room to Lobby' : 'Return to Lobby';
    }
  }

  updateIntermissionCountdown(payload) {
    if (!this.el.resAutoNext || !this.el.resAutoText) return;
    const label = payload?.isSuddenDeath ? '⚡ SUDDEN DEATH' : `Round ${payload?.nextRound || ''}`;
    this.el.resAutoNext.classList.remove('hidden');
    this.el.resAutoText.textContent = `🚀 ${label} starting in ${payload?.seconds ?? 0}s...`;
  }

  showChampionshipFinalResults(summary, isHost = false) {
    this.cancelAutoAdvance();
    this.showScreen('results');
    const winText = summary?.winner === 'red'
      ? '🏆 🔴 RED TEAM ARE THE CHAMPIONS!'
      : summary?.winner === 'blue'
        ? '🏆 🔵 BLUE TEAM ARE THE CHAMPIONS!'
        : '🏆 CHAMPIONSHIP TIE!';
    if (this.el.resBanner) {
      this.el.resBanner.textContent = winText;
      this.el.resBanner.className = 'results-banner win';
    }
    if (this.el.resReason) {
      this.el.resReason.textContent = `Final Score: RED ${summary?.scores?.red ?? 0} — BLUE ${summary?.scores?.blue ?? 0} (${summary?.roundsPlayed ?? 0} Rounds)`;
    }
    if (this.el.resStatsGrid) {
      const rows = [
        { label: '🔴 Team Red Total', value: `${summary?.scores?.red ?? 0} pts` },
        { label: '🔵 Team Blue Total', value: `${summary?.scores?.blue ?? 0} pts` },
        { label: '⭐ Best Round', value: `${(summary?.awards?.bestPerformance?.team || 'red').toUpperCase()} (${summary?.awards?.bestPerformance?.score ?? 0})` },
        { label: '🤝 Most Coordinated', value: `${(summary?.awards?.mostCoordinated?.team || 'red').toUpperCase()} (${summary?.awards?.mostCoordinated?.avgStability ?? 0}%)` }
      ];
      this.el.resStatsGrid.innerHTML = rows.map((it) => `<div class="res-stat"><span>${it.label}</span><strong>${it.value}</strong></div>`).join('');
    }
    if (this.el.resRewards) {
      const hist = (summary?.roundHistory || [])
        .map((r) => `<div class="reward-pill">R${r.roundNumber} (${r.mode}): 🔴${r.redScore} vs 🔵${r.blueScore}</div>`)
        .join('');
      this.el.resRewards.innerHTML = hist || '<div class="reward-pill">🏆 Championship Complete!</div>';
    }
    if (this.el.resAutoNext) {
      this.el.resAutoNext.classList.add('hidden');
    }
    if (this.el.resBtnRetry) {
      this.el.resBtnRetry.classList.toggle('hidden', !isHost);
      this.el.resBtnRetry.textContent = '🔄 Play Again (Rematch)';
    }
    if (this.el.resBtnLobby) {
      this.el.resBtnLobby.textContent = 'Return to Lobby';
    }
  }
}
