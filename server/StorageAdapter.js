import fs from 'fs';
import path from 'path';

/**
 * Storage abstraction layer.
 * Uses local JSON file persistence by default, with a clean async interface
 * so PostgreSQL / MongoDB / Redis can be swapped in without modifying gameplay code.
 */
export class StorageAdapter {
  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.dataDir = dataDir;
    this.filePath = path.join(this.dataDir, 'store.json');
    this.state = {
      profiles: {},
      leaderboards: {
        glass_run: [],
        pizza_panic: [],
        grandpa_express: [],
        random_chaos: [],
        endless_climb: []
      }
    };
    this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.state = {
          profiles: parsed.profiles || {},
          leaderboards: {
            glass_run: [],
            pizza_panic: [],
            grandpa_express: [],
            random_chaos: [],
            endless_climb: [],
            ...(parsed.leaderboards || {})
          }
        };
      }
    } catch (err) {
      console.warn('[StorageAdapter] Failed to load store, starting fresh:', err.message);
    }
  }

  _persist() {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch (err) {
      console.warn('[StorageAdapter] Failed to persist store:', err.message);
    }
  }

  async getProfile(playerId) {
    return this.state.profiles[playerId] || null;
  }

  async saveProfile(playerId, profileData) {
    if (!playerId) return null;
    const existing = this.state.profiles[playerId] || {
      id: playerId,
      name: 'Carrier',
      coins: 0,
      xp: 0,
      level: 1,
      achievements: [],
      stats: {
        deliveries: 0,
        failures: 0,
        glassBroken: 0,
        pizzasDelivered: 0,
        grandpaPerfect: 0,
        bestEndlessDistance: 0
      },
      cosmetics: {
        hat: 'hardhat',
        outfitColor: '#3b82f6',
        carryStyle: 'classic',
        victoryPose: 'cheer',
        unlocked: ['hardhat', 'classic', 'cheer']
      }
    };

    const mergedAchievements = Array.from(
      new Set([...(existing.achievements || []), ...(profileData.achievements || [])])
    );

    const updated = {
      ...existing,
      ...profileData,
      achievements: mergedAchievements,
      stats: { ...existing.stats, ...(profileData.stats || {}) },
      cosmetics: { ...existing.cosmetics, ...(profileData.cosmetics || {}) },
      updatedAt: Date.now()
    };

    this.state.profiles[playerId] = updated;
    this._persist();
    return updated;
  }

  async recordLeaderboard(mode, entry) {
    if (!this.state.leaderboards[mode]) {
      this.state.leaderboards[mode] = [];
    }
    const list = this.state.leaderboards[mode];
    list.push({
      team: String(entry.team || 'Crew').slice(0, 40),
      score: Math.max(0, Math.round(Number(entry.score) || 0)),
      metric: String(entry.metric || ''),
      players: Math.max(1, Math.min(4, Number(entry.players) || 1)),
      date: Date.now()
    });
    list.sort((a, b) => b.score - a.score);
    this.state.leaderboards[mode] = list.slice(0, 20);
    this._persist();
    return this.state.leaderboards[mode];
  }

  async getLeaderboard(mode) {
    if (mode === 'all') return this.state.leaderboards;
    return this.state.leaderboards[mode] || [];
  }
}
