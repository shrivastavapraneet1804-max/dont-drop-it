import { apiUrl, isPlaygamaAvailable, saveBridgeProfile } from './PlaygamaBridge.js';

/**
 * Centralized client state, progression, cosmetics, achievements, settings,
 * hazard toggles, and LocalStorage + Playgama Bridge + optional Server Profile synchronization.
 */
export const ACHIEVEMENTS_CATALOG = [
  { id: 'first_delivery', title: 'First Delivery', desc: 'Complete your first delivery in any mode.', rewardCoins: 100, icon: '🏆' },
  { id: 'perfect_glass_run', title: 'Perfect Glass Run', desc: 'Deliver the glass pane with 98%+ durability.', rewardCoins: 250, icon: '💎' },
  { id: 'pizza_survivor', title: 'Pizza Survivor', desc: 'Deliver at least 40 of 50 pizzas in Pizza Panic.', rewardCoins: 200, icon: '🍕' },
  { id: 'grandpa_stayed_asleep', title: 'Grandpa Stayed Asleep', desc: 'Deliver Grandpa without waking him once.', rewardCoins: 250, icon: '😴' },
  { id: 'no_drop_challenge', title: 'No Drop Challenge', desc: 'Finish a course without ever dropping the cargo.', rewardCoins: 200, icon: '🙌' },
  { id: 'endless_climber', title: 'Endless Climber', desc: 'Reach 100m or more in Endless Climb.', rewardCoins: 220, icon: '🏗️' }
];

export const COSMETICS_CATALOG = {
  hats: [
    { id: 'hardhat', name: 'Safety Hardhat', price: 0, color: 0xfacc15 },
    { id: 'chef', name: 'Pizza Chef Toque', price: 120, color: 0xf8fafc },
    { id: 'crown', name: 'Golden Crown', price: 350, color: 0xf59e0b },
    { id: 'cap', name: 'Skyline Cap', price: 80, color: 0xef4444 },
    { id: 'viking', name: 'Chaos Helmet', price: 240, color: 0x94a3b8 }
  ],
  outfits: [
    { id: '#3b82f6', name: 'Skyline Blue', price: 0 },
    { id: '#ef4444', name: 'Danger Red', price: 0 },
    { id: '#10b981', name: 'Emerald Crew', price: 90 },
    { id: '#f59e0b', name: 'Hazard Gold', price: 110 },
    { id: '#8b5cf6', name: 'Neon Violet', price: 150 },
    { id: '#ec4899', name: 'Hot Magenta', price: 180 }
  ],
  carryStyles: [
    { id: 'classic', name: 'Classic Grip', price: 0 },
    { id: 'dramatic', name: 'Dramatic Lean', price: 140 },
    { id: 'tiptoe', name: 'Nervous Tiptoe', price: 160 }
  ],
  victoryPoses: [
    { id: 'cheer', name: 'Skyline Cheer', price: 0 },
    { id: 'spin', name: 'Victory Spin', price: 120 },
    { id: 'backflip', name: 'Rooftop Bounce', price: 200 }
  ]
};

const STORAGE_KEY = 'dont_drop_it_profile_v1';

export class GameState {
  constructor(initialProfileJson = null) {
    this.profile = this._loadLocal(initialProfileJson);
    this.screen = 'menu'; // menu | modes | lobby | playing | results | howto | cosmetics | settings | stats
    this.selectedMode = 'glass_run';
    this.selectedDifficulty = 'normal';
    this.selectedSubLevel = 1;
    this.selectedHazardOptions = {
      bull: true,
      cat: true,
      car: true,
      capybara: true,
      panda: true
    };
    this.isMultiplayer = false;
    this.lastResults = null;
  }

  _defaultProfile() {
    const id = `plr_${Math.random().toString(36).slice(2, 10)}`;
    return {
      id,
      token: `tok_${Math.random().toString(36).slice(2, 12)}`,
      name: `Carrier${Math.floor(100 + Math.random() * 899)}`,
      coins: 150,
      xp: 0,
      level: 1,
      achievements: [],
      stats: {
        deliveries: 0,
        failures: 0,
        glassBroken: 0,
        pizzasDelivered: 0,
        grandpaPerfect: 0,
        bestEndlessDistance: 0,
        totalPlayTimeSec: 0
      },
      cosmetics: {
        hat: 'hardhat',
        outfitColor: '#3b82f6',
        carryStyle: 'classic',
        victoryPose: 'cheer',
        unlocked: ['hardhat', '#3b82f6', '#ef4444', 'classic', 'cheer']
      },
      settings: {
        masterVolume: 0.75,
        sfxEnabled: true,
        cameraSensitivity: 1.0,
        quality: 'high',
        showTouchControls: 'auto'
      }
    };
  }

  _parseProfile(raw) {
    if (!raw) return null;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const def = this._defaultProfile();
    return {
      ...def,
      ...parsed,
      stats: { ...def.stats, ...(parsed.stats || {}) },
      cosmetics: { ...def.cosmetics, ...(parsed.cosmetics || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) }
    };
  }

  _loadLocal(initialProfileJson = null) {
    try {
      if (initialProfileJson) {
        const merged = this._parseProfile(initialProfileJson);
        if (merged) return merged;
      }
      if (!isPlaygamaAvailable()) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const merged = this._parseProfile(raw);
          if (merged) return merged;
        }
      }
    } catch {
      // Ignore storage errors
    }
    const created = this._defaultProfile();
    this._saveLocal(created);
    return created;
  }

  _saveLocal(data = this.profile) {
    if (isPlaygamaAvailable()) {
      saveBridgeProfile(data);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  async syncToServer() {
    this._saveLocal();
    try {
      await fetch(apiUrl(`/api/profile/${encodeURIComponent(this.profile.id)}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.profile)
      });
    } catch {
      // Offline/local fallback is fine
    }
  }

  applyMatchResults(results) {
    if (!results) return { newlyUnlockedAchievements: [], leveledUp: false };
    this.lastResults = results;

    this.profile.coins += results.coinsEarned || 0;
    this.profile.xp += results.xpEarned || 0;
    this.profile.stats.totalPlayTimeSec += Math.round(results.timeSec || 0);

    if (results.victory) {
      this.profile.stats.deliveries++;
    } else {
      this.profile.stats.failures++;
      if (results.crackStage >= 5) {
        this.profile.stats.glassBroken++;
      }
    }

    if (results.mode === 'pizza_panic') {
      this.profile.stats.pizzasDelivered += results.pizzasDelivered || 0;
    }
    if (results.mode === 'grandpa_express' && results.victory && results.grandpaAwakeCount === 0) {
      this.profile.stats.grandpaPerfect++;
    }
    if (results.mode === 'endless_climb' && (results.distance || 0) > this.profile.stats.bestEndlessDistance) {
      this.profile.stats.bestEndlessDistance = results.distance;
    }

    const newlyUnlocked = [];
    for (const achId of results.achievements || []) {
      if (!this.profile.achievements.includes(achId)) {
        this.profile.achievements.push(achId);
        const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === achId);
        if (def) {
          this.profile.coins += def.rewardCoins;
          newlyUnlocked.push(def);
        }
      }
    }

    const prevLevel = this.profile.level;
    this.profile.level = Math.max(1, Math.floor(this.profile.xp / 250) + 1);
    const leveledUp = this.profile.level > prevLevel;

    this.syncToServer();
    return { newlyUnlockedAchievements: newlyUnlocked, leveledUp };
  }

  buyOrEquipCosmetic(category, itemId, price) {
    const unlocked = this.profile.cosmetics.unlocked;
    if (!unlocked.includes(itemId)) {
      if (this.profile.coins < price) {
        return { ok: false, error: 'Not enough coins!' };
      }
      this.profile.coins -= price;
      unlocked.push(itemId);
    }
    if (category === 'hats') this.profile.cosmetics.hat = itemId;
    if (category === 'outfits') this.profile.cosmetics.outfitColor = itemId;
    if (category === 'carryStyles') this.profile.cosmetics.carryStyle = itemId;
    if (category === 'victoryPoses') this.profile.cosmetics.victoryPose = itemId;
    this.syncToServer();
    return { ok: true };
  }
}
