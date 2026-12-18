/**
 * Server-Authoritative Tournament & Points Championship Manager (v7).
 * Handles:
 *  - Round count (3, 5, 7, 10)
 *  - Level pool selection (all, carrying, combat, mixed)
 *  - Server-seeded Fisher-Yates shuffle (no repeats until pool exhausted)
 *  - Compatible synchronized random modifiers
 *  - Balanced Red vs Blue round scoring + explicit penalties
 *  - Sudden-Death tiebreaker on final tie
 *  - Final Championship awards (Best Performance, Biggest Comeback, Most Coordinated Team)
 */

export const LEVEL_POOLS = {
  carrying: ['glass_run', 'pizza_panic', 'grandpa_express', 'giant_noodles', 'toilet_paper_delivery'],
  combat: ['protect_grandpa', 'protect_donut', 'mini_militia', 'rps_showdown', 'random_chaos'],
  runner: ['subway_surfer', 'car_race', 'pig_race', 'endless_climb'],
  mixed: [
    'glass_run',
    'pizza_panic',
    'grandpa_express',
    'protect_grandpa',
    'toilet_paper_delivery',
    'subway_surfer',
    'mini_militia',
    'pig_race',
    'rps_showdown',
    'giant_noodles',
    'protect_donut',
    'car_race',
    'random_chaos'
  ],
  all: [
    'glass_run',
    'pizza_panic',
    'grandpa_express',
    'protect_grandpa',
    'toilet_paper_delivery',
    'subway_surfer',
    'mini_militia',
    'pig_race',
    'rps_showdown',
    'giant_noodles',
    'protect_donut',
    'car_race',
    'random_chaos',
    'endless_climb'
  ]
};

export const MODE_CATEGORIES = {
  glass_run: 'carrying',
  pizza_panic: 'carrying',
  grandpa_express: 'carrying',
  giant_noodles: 'carrying',
  toilet_paper_delivery: 'carrying',
  protect_grandpa: 'combat',
  protect_donut: 'combat',
  mini_militia: 'combat',
  subway_surfer: 'runner',
  car_race: 'racing',
  pig_race: 'racing',
  rps_showdown: 'combat',
  random_chaos: 'chaos',
  endless_climb: 'runner'
};

export const RANDOM_MODIFIERS = [
  { id: 'none', name: 'Standard Rules', icon: '⚖️', compatible: ['carrying', 'combat', 'runner', 'racing', 'chaos'] },
  { id: 'low_gravity', name: 'Low Gravity', icon: '🪐', compatible: ['carrying', 'combat', 'runner', 'chaos'] },
  { id: 'strong_wind', name: 'Strong Wind', icon: '💨', compatible: ['carrying', 'combat', 'chaos'] },
  { id: 'slippery_floors', name: 'Slippery Floors', icon: '🧊', compatible: ['carrying', 'combat', 'chaos'] },
  { id: 'heavy_cargo', name: 'Heavy Cargo', icon: '🏋️', compatible: ['carrying'] },
  { id: 'fast_obstacles', name: 'Fast Obstacles', icon: '⚡', compatible: ['carrying', 'combat', 'runner', 'racing', 'chaos'] },
  { id: 'extra_enemies', name: 'Extra Enemies', icon: '🐾', compatible: ['carrying', 'combat', 'chaos'] },
  { id: 'double_coins', name: 'Double Bonus', icon: '🪙', compatible: ['carrying', 'combat', 'runner', 'racing', 'chaos'] }
];

function createSeededRng(seed) {
  let s = (Number(seed) || 123456) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function seededShuffle(list, seed) {
  const arr = [...list];
  const rng = createSeededRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class TournamentManager {
  constructor({ totalRounds = 5, levelPool = 'mixed', difficulty = 'normal', enableModifiers = true, seed = null } = {}) {
    const validCounts = [3, 5, 7, 10];
    this.totalRounds = validCounts.includes(Number(totalRounds)) ? Number(totalRounds) : 5;
    this.levelPool = LEVEL_POOLS[levelPool] ? levelPool : 'mixed';
    this.difficulty = ['easy', 'normal', 'hard'].includes(difficulty) ? difficulty : 'normal';
    this.enableModifiers = Boolean(enableModifiers);
    this.seed = Number.isFinite(seed) ? seed : Math.floor(Date.now() % 1000000);
    this.rng = createSeededRng(this.seed);

    this.championshipId = `ch_${this.seed}_${Math.floor(Math.random() * 100000)}`;
    this.currentRound = 0; // 1-indexed once started
    this.isSuddenDeath = false;
    this.finished = false;
    this.recordedRoundIds = new Set();

    this.playlist = this._buildPlaylist(this.totalRounds);
    this.scores = { red: 0, blue: 0 };
    this.roundHistory = [];
    this.teamStats = {
      red: { wins: 0, totalStability: 0, roundsPlayed: 0, bestRoundScore: 0, maxDeficitOvercome: 0 },
      blue: { wins: 0, totalStability: 0, roundsPlayed: 0, bestRoundScore: 0, maxDeficitOvercome: 0 }
    };
  }

  _buildPlaylist(count) {
    const basePool = LEVEL_POOLS[this.levelPool] || LEVEL_POOLS.mixed;
    const plan = [];
    let deck = [];
    let deckSeed = this.seed;

    for (let i = 0; i < count; i++) {
      if (deck.length === 0) {
        deck = seededShuffle(basePool, deckSeed++);
      }
      const mode = deck.shift();
      const modifier = this._pickModifier(mode);
      plan.push({
        roundId: `${this.championshipId}_R${i + 1}`,
        roundNumber: i + 1,
        mode,
        category: MODE_CATEGORIES[mode] || 'carrying',
        modifier,
        seed: Math.floor(this.rng() * 999999) + 1
      });
    }
    return plan;
  }

  _pickModifier(mode) {
    if (!this.enableModifiers) return RANDOM_MODIFIERS[0];
    const cat = MODE_CATEGORIES[mode] || 'carrying';
    const eligible = RANDOM_MODIFIERS.filter((m) => m.compatible.includes(cat));
    // 35% standard rules, 65% fun modifier
    if (this.rng() < 0.35 || eligible.length <= 1) {
      return RANDOM_MODIFIERS[0];
    }
    const nonStandard = eligible.filter((m) => m.id !== 'none');
    return nonStandard[Math.floor(this.rng() * nonStandard.length)] || RANDOM_MODIFIERS[0];
  }

  nextRoundConfig() {
    if (this.finished) return null;

    if (this.currentRound >= this.totalRounds) {
      // Check for tie -> Sudden Death!
      if (this.scores.red === this.scores.blue && !this.isSuddenDeath) {
        this.isSuddenDeath = true;
        this.currentRound += 1;
        const pool = LEVEL_POOLS[this.levelPool] || LEVEL_POOLS.mixed;
        const mode = pool[Math.floor(this.rng() * pool.length)];
        return {
          roundId: `${this.championshipId}_SD${this.currentRound}`,
          roundNumber: this.currentRound,
          totalRounds: this.totalRounds,
          isSuddenDeath: true,
          mode,
          category: MODE_CATEGORIES[mode] || 'carrying',
          modifier: this._pickModifier(mode),
          seed: Math.floor(this.rng() * 999999) + 1
        };
      }
      this.finished = true;
      return null;
    }

    const cfg = this.playlist[this.currentRound];
    this.currentRound += 1;
    return {
      ...cfg,
      totalRounds: this.totalRounds,
      isSuddenDeath: false
    };
  }

  /**
   * Compute balanced round score for a single team's performance object.
   */
  static computeTeamRoundScore(perf, modifierId = 'none') {
    if (!perf) {
      return { total: 0, breakdown: { completion: 0, time: 0, condition: 0, coordination: 0, combat: 0, penalties: 0 } };
    }
    const completion = perf.completed ? 1000 : Math.round((perf.progress || 0) * 4.5);
    const timeBonus = perf.completed ? Math.max(0, Math.min(300, Math.round(300 - (perf.finishTimeSec || 120) * 1.4))) : 0;
    const conditionBonus = Math.round(Math.max(0, Math.min(100, perf.durability ?? 0)) * 3); // up to +300
    const coordinationBonus = Math.round(Math.max(0, Math.min(100, perf.avgStability ?? perf.stability ?? 0)) * 2); // up to +200
    const combatBonus = Math.min(200, (perf.eliminations || 0) * 35 + (perf.coins || 0) * 10 + (perf.bonusPoints || 0));

    // Explicit Penalties
    let penalties = 0;
    penalties += (perf.drops || 0) * 45;
    if (perf.broken) penalties += 250;
    penalties += (perf.lostPizzas || 0) * 20;
    if (!perf.completed && perf.failed) penalties += 180;
    if (perf.timedOut) penalties += 120;

    let raw = completion + timeBonus + conditionBonus + coordinationBonus + combatBonus - penalties;
    if (modifierId === 'double_coins' && raw > 0) {
      raw = Math.round(raw * 1.2);
    }
    const total = Math.max(0, Math.round(raw));

    return {
      total,
      breakdown: {
        completion,
        time: timeBonus,
        condition: conditionBonus,
        coordination: coordinationBonus,
        combat: combatBonus,
        penalties: -penalties
      }
    };
  }

  recordRoundResult(roundCfg, teamPerformances) {
    const rKey = roundCfg?.roundId || `R_${roundCfg?.roundNumber ?? this.currentRound}`;
    if (this.recordedRoundIds.has(rKey)) {
      const existing = this.roundHistory.find((e) => e.roundId === rKey) || this.roundHistory[this.roundHistory.length - 1] || null;
      return {
        duplicate: true,
        entry: existing,
        needsSuddenDeath: !this.finished && this.currentRound >= this.totalRounds && this.scores.red === this.scores.blue && !this.isSuddenDeath,
        isChampionshipOver: this.finished,
        summary: this.getState()
      };
    }
    this.recordedRoundIds.add(rKey);
    const prevRed = this.scores.red;
    const prevBlue = this.scores.blue;

    const redPerf = teamPerformances?.red || {};
    const bluePerf = teamPerformances?.blue || {};
    const redCalc = TournamentManager.computeTeamRoundScore(redPerf, roundCfg?.modifier?.id);
    const blueCalc = TournamentManager.computeTeamRoundScore(bluePerf, roundCfg?.modifier?.id);

    // Determine authoritative round winner (explicit winner > objective failure/completion > performance tiebreak)
    let roundWinner = null;
    if (teamPerformances?.roundWinner === 'red' || teamPerformances?.roundWinner === 'blue' || teamPerformances?.roundWinner === 'tie') {
      roundWinner = teamPerformances.roundWinner;
    } else if (redPerf.failed && bluePerf.failed && !redPerf.completed && !bluePerf.completed) {
      roundWinner = 'tie';
    } else if (redPerf.failed && !bluePerf.failed) {
      roundWinner = 'blue';
    } else if (bluePerf.failed && !redPerf.failed) {
      roundWinner = 'red';
    } else if (redPerf.completed && !bluePerf.completed) {
      roundWinner = 'red';
    } else if (bluePerf.completed && !redPerf.completed) {
      roundWinner = 'blue';
    } else {
      roundWinner = redCalc.total > blueCalc.total
        ? 'red'
        : blueCalc.total > redCalc.total
          ? 'blue'
          : 'tie';
    }

    // Championship Scoring Rule: Round winner earns exactly 1 championship point; draw awards 0 points each
    const redPoints = roundWinner === 'red' ? 1 : 0;
    const bluePoints = roundWinner === 'blue' ? 1 : 0;
    this.scores.red += redPoints;
    this.scores.blue += bluePoints;

    if (roundWinner === 'red') this.teamStats.red.wins++;
    if (roundWinner === 'blue') this.teamStats.blue.wins++;

    this.teamStats.red.roundsPlayed++;
    this.teamStats.blue.roundsPlayed++;
    this.teamStats.red.totalStability += (teamPerformances.red?.avgStability ?? teamPerformances.red?.stability ?? 0);
    this.teamStats.blue.totalStability += (teamPerformances.blue?.avgStability ?? teamPerformances.blue?.stability ?? 0);
    this.teamStats.red.bestRoundScore = Math.max(this.teamStats.red.bestRoundScore, redCalc.total);
    this.teamStats.blue.bestRoundScore = Math.max(this.teamStats.blue.bestRoundScore, blueCalc.total);

    if (prevRed < prevBlue && this.scores.red >= this.scores.blue) {
      this.teamStats.red.maxDeficitOvercome = Math.max(this.teamStats.red.maxDeficitOvercome, prevBlue - prevRed);
    }
    if (prevBlue < prevRed && this.scores.blue >= this.scores.red) {
      this.teamStats.blue.maxDeficitOvercome = Math.max(this.teamStats.blue.maxDeficitOvercome, prevRed - prevBlue);
    }

    const entry = {
      roundId: rKey,
      roundNumber: roundCfg?.roundNumber || this.currentRound,
      mode: roundCfg?.mode || 'glass_run',
      modifier: roundCfg?.modifier || RANDOM_MODIFIERS[0],
      isSuddenDeath: Boolean(roundCfg?.isSuddenDeath),
      redScore: redPoints,
      blueScore: bluePoints,
      redPerfScore: redCalc.total,
      bluePerfScore: blueCalc.total,
      redBreakdown: redCalc.breakdown,
      blueBreakdown: blueCalc.breakdown,
      roundWinner,
      cumulativeScores: { ...this.scores }
    };
    this.roundHistory.push(entry);

    // Check if championship is now complete
    const completedAllPlanned = this.currentRound >= this.totalRounds;
    const needsSuddenDeath = completedAllPlanned && this.scores.red === this.scores.blue && !this.isSuddenDeath;
    if (completedAllPlanned && !needsSuddenDeath) {
      this.finished = true;
    }

    return {
      entry,
      needsSuddenDeath,
      isChampionshipOver: this.finished,
      summary: this.getState()
    };
  }

  getFinalSummary() {
    const winner = this.scores.red > this.scores.blue
      ? 'red'
      : this.scores.blue > this.scores.red
        ? 'blue'
        : 'tie';

    const redAvgStab = this.teamStats.red.roundsPlayed > 0
      ? Math.round(this.teamStats.red.totalStability / this.teamStats.red.roundsPlayed)
      : 0;
    const blueAvgStab = this.teamStats.blue.roundsPlayed > 0
      ? Math.round(this.teamStats.blue.totalStability / this.teamStats.blue.roundsPlayed)
      : 0;

    const bestPerformance = this.teamStats.red.bestRoundScore >= this.teamStats.blue.bestRoundScore
      ? { team: 'red', score: this.teamStats.red.bestRoundScore }
      : { team: 'blue', score: this.teamStats.blue.bestRoundScore };

    const biggestComeback = this.teamStats.red.maxDeficitOvercome >= this.teamStats.blue.maxDeficitOvercome
      ? { team: 'red', deficit: this.teamStats.red.maxDeficitOvercome }
      : { team: 'blue', deficit: this.teamStats.blue.maxDeficitOvercome };

    const mostCoordinated = redAvgStab >= blueAvgStab
      ? { team: 'red', avgStability: redAvgStab }
      : { team: 'blue', avgStability: blueAvgStab };

    return {
      championshipId: this.championshipId,
      winner,
      scores: { ...this.scores },
      totalRounds: this.totalRounds,
      roundsPlayed: this.roundHistory.length,
      wasSuddenDeath: this.isSuddenDeath,
      roundHistory: this.roundHistory,
      awards: {
        bestPerformance,
        biggestComeback,
        mostCoordinated
      }
    };
  }

  getState() {
    return {
      championshipId: this.championshipId,
      active: !this.finished,
      seed: this.seed,
      totalRounds: this.totalRounds,
      currentRound: this.currentRound,
      levelPool: this.levelPool,
      difficulty: this.difficulty,
      enableModifiers: this.enableModifiers,
      isSuddenDeath: this.isSuddenDeath,
      finished: this.finished,
      scores: { ...this.scores },
      playlist: this.playlist,
      roundHistory: this.roundHistory
    };
  }
}
