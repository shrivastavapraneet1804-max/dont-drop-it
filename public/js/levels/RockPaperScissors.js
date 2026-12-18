import * as CANNON from 'cannon-es';

export const RPS_CHOICES = ['rock', 'paper', 'scissors'];

export const RPS_META = {
  rock: { id: 'rock', label: 'ROCK', icon: '🪨' },
  paper: { id: 'paper', label: 'PAPER', icon: '📄' },
  scissors: { id: 'scissors', label: 'SCISSORS', icon: '✂️' }
};

/**
 * Pure RPS winner rule:
 * - Rock beats Scissors
 * - Scissors beats Paper
 * - Paper beats Rock
 * Returns 'red' | 'blue' | 'draw'
 */
export function evaluateRpsOutcome(redChoice, blueChoice) {
  if (!RPS_CHOICES.includes(redChoice) || !RPS_CHOICES.includes(blueChoice)) return 'draw';
  if (redChoice === blueChoice) return 'draw';
  if (
    (redChoice === 'rock' && blueChoice === 'scissors') ||
    (redChoice === 'scissors' && blueChoice === 'paper') ||
    (redChoice === 'paper' && blueChoice === 'rock')
  ) {
    return 'red';
  }
  return 'blue';
}

/**
 * Build the ROCK PAPER SCISSORS SHOWDOWN arena level definition.
 * Reuses existing Laser Capybara and Raging Bull models/systems (marked scriptedOnly: true
 * so they ONLY attack AFTER a decisive RPS round result is revealed).
 */
export function buildRockPaperScissorsLevel(difficulty = 'normal') {
  const platforms = [
    // Red Team Platform (Left)
    {
      id: 'rps_plat_red',
      pos: [-10, 0, 0],
      size: [11, 1.2, 12],
      color: 0x991b1b,
      accent: 0xef4444,
      section: 1
    },
    // Blue Team Platform (Right)
    {
      id: 'rps_plat_blue',
      pos: [10, 0, 0],
      size: [11, 1.2, 12],
      color: 0x1e3a8a,
      accent: 0x3b82f6,
      section: 1
    },
    // Central RPS Showdown Display Stage (Visual centerpiece)
    {
      id: 'rps_center_stage',
      pos: [0, 0.35, -8.5],
      size: [11, 1.2, 5.5],
      color: 0x1e293b,
      accent: 0xfacc15,
      section: 1
    },
    // Red Laser Capybara Perch
    {
      id: 'rps_capy_perch_red',
      pos: [-10, 0.45, -8.2],
      size: [4.2, 1.2, 3.6],
      color: 0x7c2d12,
      accent: 0xf59e0b,
      section: 1
    },
    // Blue Laser Capybara Perch
    {
      id: 'rps_capy_perch_blue',
      pos: [10, 0.45, -8.2],
      size: [4.2, 1.2, 3.6],
      color: 0x172554,
      accent: 0x38bdf8,
      section: 1
    }
  ];

  // Reuse existing Laser Capybara models (scriptedOnly: true -> never fires randomly before RPS result!)
  const capybaras = [
    {
      id: 'rps_capy_red',
      pos: [-10, 1.15, -8.0],
      facing: [0, 0, 1],
      interval: 999,
      beamDuration: 2.2,
      range: 16,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'red'
    },
    {
      id: 'rps_capy_blue',
      pos: [10, 1.15, -8.0],
      facing: [0, 0, 1],
      interval: 999,
      beamDuration: 2.2,
      range: 16,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'blue'
    }
  ];

  // Reuse existing Raging Bull models (scriptedOnly: true -> only charges losing team after reveal!)
  const bulls = [
    {
      id: 'rps_bull_red_1',
      homePos: [-12.5, 0.65, -5.2],
      patrolBounds: { minX: -15, maxX: -5, minZ: -6, maxZ: 7.5 },
      triggerRadius: 0,
      chargeSpeed: 21,
      chargeOnlyWhenCarrying: false,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'red'
    },
    {
      id: 'rps_bull_red_2',
      homePos: [-7.5, 0.65, -5.2],
      patrolBounds: { minX: -15, maxX: -5, minZ: -6, maxZ: 7.5 },
      triggerRadius: 0,
      chargeSpeed: 21,
      chargeOnlyWhenCarrying: false,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'red'
    },
    {
      id: 'rps_bull_blue_1',
      homePos: [7.5, 0.65, -5.2],
      patrolBounds: { minX: 5, maxX: 15, minZ: -6, maxZ: 7.5 },
      triggerRadius: 0,
      chargeSpeed: 21,
      chargeOnlyWhenCarrying: false,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'blue'
    },
    {
      id: 'rps_bull_blue_2',
      homePos: [12.5, 0.65, -5.2],
      patrolBounds: { minX: 5, maxX: 15, minZ: -6, maxZ: 7.5 },
      triggerRadius: 0,
      chargeSpeed: 21,
      chargeOnlyWhenCarrying: false,
      maxHp: 9999,
      scriptedOnly: true,
      targetTeam: 'blue'
    }
  ];

  return {
    mode: 'rps_showdown',
    isRpsShowdown: true,
    title: 'Rock Paper Scissors Showdown',
    objectType: 'glass',
    difficulty,
    totalLength: 100,
    spawnPos: [-10, 1.3, 0],
    redSpawnPoints: [[-11.8, 1.3, 0.5], [-8.2, 1.3, 0.5]],
    blueSpawnPoints: [[8.2, 1.3, 0.5], [11.8, 1.3, 0.5]],
    cargoSpawnPos: [0, -50, 0], // Unused in RPS Showdown
    finishPos: null,
    finishRadius: 0,
    fallLimitY: -14,
    sections: [{ id: 1, name: 'RPS Showdown Arena (Best of 3)', zStart: 10, zEnd: -20 }],
    checkpoints: [],
    platforms,
    movingPlatforms: [],
    swingingBeams: [],
    crumblingTiles: [],
    windZones: [],
    slipperyZones: [],
    bulls,
    fartingCats: [],
    capybaras,
    pandas: [],
    grannies: [],
    vehicles: [],
    subwayTrains: [],
    waterZones: [],
    powerUpPads: [],
    extraAnimals: [],
    cartoonHazards: [],
    overheadSigns: [],
    coins: []
  };
}

/**
 * Authoritative Best-of-3 Rock Paper Scissors Showdown Controller.
 * Shared identically by AuthoritativeSimulation (Multiplayer) and Game (Solo vs AI).
 *
 * Phases:
 *  countdown (2.4s) -> selecting (8.0s) -> reveal (1.8s)
 *   - on draw -> countdown (replay round, no score change)
 *   - on decisive win -> punish_warning (1.0s) -> punish_attack (2.2s) -> respawn (1.3s)
 *   - when a side reaches 2 wins -> finished
 */
export class RpsShowdownController {
  constructor({
    soloAi = false,
    difficulty = 'normal',
    seed = Date.now(),
    selectionDuration = 8.0,
    countdownDuration = 2.4,
    revealDuration = 1.8,
    warningDuration = 1.0,
    attackDuration = 2.2,
    respawnDuration = 1.3,
    onEvent = null,
    onMatchComplete = null
  } = {}) {
    this.soloAi = Boolean(soloAi);
    this.difficulty = difficulty || 'normal';
    this.rngState = (seed >>> 0) || 1337;
    this.selectionDuration = selectionDuration;
    this.countdownDuration = countdownDuration;
    this.revealDuration = revealDuration;
    this.warningDuration = warningDuration;
    this.attackDuration = attackDuration;
    this.respawnDuration = respawnDuration;
    this.onEvent = onEvent || (() => {});
    this.onMatchComplete = onMatchComplete || (() => {});

    this.scores = { red: 0, blue: 0 };
    this.targetWins = 2; // Best of 3
    this.roundNumber = 1;
    this.phase = 'countdown';
    this.phaseTimer = this.countdownDuration;
    this.lastCountdownSec = Math.ceil(this.countdownDuration);

    // Commit-and-reveal private storage (NEVER leaked to opponent during 'selecting')
    this.playerSubmissions = new Map(); // playerId -> { choice, team, submittedAt }
    this.teamLocked = { red: false, blue: false };
    this.teamResolvedChoice = { red: null, blue: null };
    this.teamTieBreak = { red: false, blue: false };
    this.teamTimedOut = { red: false, blue: false };
    this.captains = { red: null, blue: null };

    // Private AI choice (chosen BEFORE player submits — AI never peeks!)
    this._aiPrivateChoice = null;
    this._aiLastChoice = null;

    // Last revealed round info
    this.lastReveal = null; // { roundNumber, redChoice, blueChoice, outcome, winner, loser, tieBreak, timedOut }
    this.loserTeam = null;
    this.winnerTeam = null;
    this.isFinalDefeat = false;
    this.finished = false;
    this.matchWinner = null;
    this._launchApplied = false;
    this._resultReported = false;
  }

  _rand() {
    this.rngState = (1664525 * this.rngState + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  _pickRandomChoice() {
    const idx = Math.floor(this._rand() * 3);
    return RPS_CHOICES[idx] || 'rock';
  }

  _pickFairAiChoice() {
    // Fair randomized choice made strictly BEFORE player submits (never inspects player's move).
    // On 'hard', gently reduces repeating the exact same move twice in a row (still blind & fair).
    let choice = this._pickRandomChoice();
    if (this.difficulty === 'hard' && this._aiLastChoice && choice === this._aiLastChoice && this._rand() < 0.45) {
      const others = RPS_CHOICES.filter((c) => c !== this._aiLastChoice);
      choice = others[Math.floor(this._rand() * others.length)] || choice;
    }
    this._aiLastChoice = choice;
    return choice;
  }

  _getActiveTeamMembers(playersMap, teamKey) {
    const members = [];
    if (!playersMap) return members;
    for (const pl of playersMap.values()) {
      if (pl.isBot) continue;
      if (pl.disconnected) continue;
      const tk = pl.team === 'blue' ? 'blue' : 'red';
      if (tk === teamKey) members.push(pl);
    }
    return members;
  }

  _refreshCaptains(playersMap) {
    for (const tk of ['red', 'blue']) {
      const members = this._getActiveTeamMembers(playersMap, tk);
      if (members.length === 0) {
        this.captains[tk] = null;
      } else if (!this.captains[tk] || !members.some((m) => m.id === this.captains[tk])) {
        this.captains[tk] = members[0].id;
      }
    }
  }

  _startSelectionPhase(playersMap) {
    this.phase = 'selecting';
    this.phaseTimer = this.selectionDuration;
    this.playerSubmissions.clear();
    this.teamLocked = { red: false, blue: false };
    this.teamResolvedChoice = { red: null, blue: null };
    this.teamTieBreak = { red: false, blue: false };
    this.teamTimedOut = { red: false, blue: false };
    this.lastReveal = null;
    this._launchApplied = false;
    this._refreshCaptains(playersMap);

    // In Solo mode, AI secretly commits its fair random move BEFORE player chooses!
    if (this.soloAi) {
      this._aiPrivateChoice = this._pickFairAiChoice();
      this.teamResolvedChoice.blue = this._aiPrivateChoice;
      this.teamLocked.blue = true;
    } else {
      this._aiPrivateChoice = null;
    }

    this.onEvent({
      type: 'rps_phase',
      phase: 'selecting',
      roundNumber: this.roundNumber,
      duration: this.selectionDuration
    });
  }

  /**
   * Server-validated selection submission.
   */
  submitChoice(playerId, rawChoice, playersMap) {
    if (this.finished) return { ok: false, error: 'Match has already ended.' };
    if (this.phase !== 'selecting') return { ok: false, error: 'Selections are only accepted during the selection phase.' };
    if (this.phaseTimer <= 0) return { ok: false, error: 'Selection deadline has expired.' };

    const choice = typeof rawChoice === 'string' ? rawChoice.toLowerCase().trim() : '';
    if (!RPS_CHOICES.includes(choice)) {
      return { ok: false, error: 'Invalid choice. Must be rock, paper, or scissors.' };
    }

    const pl = playersMap?.get(playerId);
    if (!pl || pl.isBot || pl.disconnected) {
      return { ok: false, error: 'Player is not an active participant in this match.' };
    }

    const teamKey = pl.team === 'blue' ? 'blue' : 'red';
    if (this.teamLocked[teamKey]) {
      return { ok: false, error: 'Your team selection is already locked for this round.' };
    }
    if (this.playerSubmissions.has(playerId)) {
      return { ok: false, error: 'You have already submitted your selection for this round.' };
    }

    this._refreshCaptains(playersMap);
    this.playerSubmissions.set(playerId, { choice, team: teamKey, submittedAt: Date.now() });

    this._tryLockTeam(teamKey, playersMap);

    this.onEvent({
      type: 'rps_lock',
      team: teamKey,
      teamLocked: this.teamLocked[teamKey],
      roundNumber: this.roundNumber
    });

    // If both teams are now locked, reveal immediately!
    if (this.teamLocked.red && this.teamLocked.blue) {
      this._enterRevealPhase(playersMap);
    }

    return { ok: true, teamLocked: this.teamLocked[teamKey], roundNumber: this.roundNumber };
  }

  /**
   * Handle teammate disconnect during selection so remaining connected teammate locks cleanly.
   */
  handlePlayerDisconnect(playerId, playersMap) {
    if (this.finished || this.phase !== 'selecting') return;
    this._refreshCaptains(playersMap);
    this._tryLockTeam('red', playersMap);
    this._tryLockTeam('blue', playersMap);
    if (this.teamLocked.red && this.teamLocked.blue) {
      this._enterRevealPhase(playersMap);
    }
  }

  _tryLockTeam(teamKey, playersMap) {
    if (this.teamLocked[teamKey]) return;
    if (this.soloAi && teamKey === 'blue') {
      this.teamLocked.blue = true;
      return;
    }

    const members = this._getActiveTeamMembers(playersMap, teamKey);
    if (members.length === 0) return;

    const subs = members
      .map((m) => ({ playerId: m.id, sub: this.playerSubmissions.get(m.id) }))
      .filter((x) => Boolean(x.sub));

    // Wait until all connected teammates on this team have submitted
    if (subs.length < members.length) return;

    if (subs.length === 1) {
      this.teamResolvedChoice[teamKey] = subs[0].sub.choice;
      this.teamLocked[teamKey] = true;
      return;
    }

    // Two teammates submitted: check agreement vs captain tie-break
    const c0 = subs[0].sub.choice;
    const c1 = subs[1].sub.choice;
    if (c0 === c1) {
      this.teamResolvedChoice[teamKey] = c0;
      this.teamTieBreak[teamKey] = false;
    } else {
      const capId = this.captains[teamKey];
      const capEntry = subs.find((s) => s.playerId === capId) || subs[0];
      this.teamResolvedChoice[teamKey] = capEntry.sub.choice;
      this.teamTieBreak[teamKey] = true;
    }
    this.teamLocked[teamKey] = true;
  }

  _resolveTeamOnTimeout(teamKey, playersMap) {
    if (this.teamLocked[teamKey]) return;
    if (this.soloAi && teamKey === 'blue') {
      this.teamResolvedChoice.blue = this._aiPrivateChoice || this._pickFairAiChoice();
      this.teamLocked.blue = true;
      return;
    }

    const members = this._getActiveTeamMembers(playersMap, teamKey);
    const subs = members
      .map((m) => ({ playerId: m.id, sub: this.playerSubmissions.get(m.id) }))
      .filter((x) => Boolean(x.sub));

    if (subs.length >= 1) {
      const capId = this.captains[teamKey];
      const chosen = subs.find((s) => s.playerId === capId) || subs[0];
      this.teamResolvedChoice[teamKey] = chosen.sub.choice;
      this.teamTimedOut[teamKey] = false;
    } else {
      // Neither teammate submitted before deadline -> transparent timeout auto-pick
      this.teamResolvedChoice[teamKey] = this._pickRandomChoice();
      this.teamTimedOut[teamKey] = true;
    }
    this.teamLocked[teamKey] = true;
  }

  _enterRevealPhase(playersMap) {
    this._resolveTeamOnTimeout('red', playersMap);
    this._resolveTeamOnTimeout('blue', playersMap);

    const redChoice = this.teamResolvedChoice.red;
    const blueChoice = this.teamResolvedChoice.blue;
    const outcome = evaluateRpsOutcome(redChoice, blueChoice);

    this.phase = 'reveal';
    this.phaseTimer = this.revealDuration;

    if (outcome === 'red' || outcome === 'blue') {
      this.scores[outcome] += 1;
      this.winnerTeam = outcome;
      this.loserTeam = outcome === 'red' ? 'blue' : 'red';
      this.isFinalDefeat = this.scores[outcome] >= this.targetWins;
    } else {
      this.winnerTeam = null;
      this.loserTeam = null;
      this.isFinalDefeat = false;
    }

    this.lastReveal = {
      roundNumber: this.roundNumber,
      redChoice,
      blueChoice,
      outcome,
      winner: this.winnerTeam,
      loser: this.loserTeam,
      tieBreak: { ...this.teamTieBreak },
      timedOut: { ...this.teamTimedOut },
      scores: { ...this.scores }
    };

    this.onEvent({
      type: 'rps_reveal',
      ...this.lastReveal
    });
  }

  _resetHazards(levelManager) {
    if (!levelManager) return;
    for (const c of levelManager.capybaraEntries || []) {
      c.firing = false;
      c.sweepAngle = 0;
    }
    for (const b of levelManager.bullEntries || []) {
      b.state = 'patrol';
      b.pos.set(b.def.homePos[0], b.def.homePos[1], b.def.homePos[2]);
      b.yaw = 0;
    }
  }

  _respawnPlayers(playersMap, levelData) {
    if (!playersMap || !levelData) return;
    let redIdx = 0;
    let blueIdx = 0;
    for (const pl of playersMap.values()) {
      if (!pl.body) continue;
      const tk = pl.team === 'blue' ? 'blue' : 'red';
      const pts = tk === 'blue' ? (levelData.blueSpawnPoints || [[10, 1.3, 0]]) : (levelData.redSpawnPoints || [[-10, 1.3, 0]]);
      const idx = tk === 'blue' ? blueIdx++ : redIdx++;
      const sp = pts[idx % pts.length];
      pl.body.position.set(sp[0], sp[1], sp[2]);
      pl.body.velocity.set(0, 0, 0);
      pl.body.angularVelocity.set(0, 0, 0);
      pl.koTimer = 0;
      pl.hp = pl.maxHp || 100;
      pl.animState = 'idle';
    }
  }

  update(dt, playersMap, levelManager, levelData) {
    if (this.finished) return;

    this._refreshCaptains(playersMap);
    this.phaseTimer -= dt;

    if (this.phase === 'countdown') {
      const sec = Math.max(1, Math.ceil(this.phaseTimer));
      if (sec !== this.lastCountdownSec && this.phaseTimer > 0) {
        this.lastCountdownSec = sec;
        this.onEvent({ type: 'rps_countdown', count: sec, roundNumber: this.roundNumber });
      }
      if (this.phaseTimer <= 0) {
        this._startSelectionPhase(playersMap);
      }
      return;
    }

    if (this.phase === 'selecting') {
      if (this.phaseTimer <= 0) {
        this._enterRevealPhase(playersMap);
      }
      return;
    }

    if (this.phase === 'reveal') {
      if (this.phaseTimer <= 0) {
        if (!this.loserTeam) {
          // Draw -> replay same round without changing score!
          this.phase = 'countdown';
          this.phaseTimer = this.countdownDuration;
          this.lastCountdownSec = Math.ceil(this.countdownDuration);
          this.onEvent({ type: 'rps_draw_replay', roundNumber: this.roundNumber });
        } else {
          // Decisive result -> trigger Laser Capybara & Bull warning!
          this.phase = 'punish_warning';
          this.phaseTimer = this.warningDuration;
          this._launchApplied = false;
          for (const b of levelManager?.bullEntries || []) {
            if (b.def.targetTeam === this.loserTeam) {
              b.state = 'telegraph';
              b.yaw = 0;
            }
          }
          this.onEvent({
            type: 'rps_punish_warning',
            loserTeam: this.loserTeam,
            winnerTeam: this.winnerTeam,
            isFinalDefeat: this.isFinalDefeat
          });
        }
      }
      return;
    }

    if (this.phase === 'punish_warning') {
      if (this.phaseTimer <= 0) {
        this.phase = 'punish_attack';
        this.phaseTimer = this.attackDuration;
        // Fire ONLY the losing team's Laser Capybara & charge ONLY the losing team's Bulls!
        for (const c of levelManager?.capybaraEntries || []) {
          if (c.def.targetTeam === this.loserTeam) {
            c.firing = true;
            c.sweepAngle = 0;
          }
        }
        for (const b of levelManager?.bullEntries || []) {
          if (b.def.targetTeam === this.loserTeam) {
            b.state = 'charge';
            b.yaw = 0;
          }
        }
        this.onEvent({
          type: 'rps_punish_attack',
          loserTeam: this.loserTeam,
          winnerTeam: this.winnerTeam,
          isFinalDefeat: this.isFinalDefeat
        });
      }
      return;
    }

    if (this.phase === 'punish_attack') {
      const elapsedAttack = this.attackDuration - Math.max(0, this.phaseTimer);
      // Sweep Laser Capybara beam across losing platform
      for (const c of levelManager?.capybaraEntries || []) {
        if (c.def.targetTeam === this.loserTeam) {
          c.firing = true;
          c.sweepAngle = Math.sin(elapsedAttack * 5.0) * 0.35;
        }
      }
      // Rush losing team's bulls straight across the losing platform (+Z direction)
      for (const b of levelManager?.bullEntries || []) {
        if (b.def.targetTeam === this.loserTeam) {
          const bnd = b.def.patrolBounds;
          b.pos.z = Math.min(bnd.maxZ, b.pos.z + (b.def.chargeSpeed || 21) * dt);
          b.yaw = 0;
        }
      }

      // Launch losing players off the arena in a funny cartoon arc!
      if (!this._launchApplied && elapsedAttack >= 0.25 && playersMap) {
        this._launchApplied = true;
        const mult = this.isFinalDefeat ? 1.45 : 1.0;
        for (const pl of playersMap.values()) {
          if (!pl.body) continue;
          const tk = pl.team === 'blue' ? 'blue' : 'red';
          if (tk === this.loserTeam) {
            const sidePush = tk === 'red' ? -9 * mult : 9 * mult;
            pl.body.velocity.set(sidePush, 15.5 * mult, 19.5 * mult);
            pl.animState = 'falling';
          } else {
            pl.animState = 'victory';
            pl.body.velocity.y = Math.max(pl.body.velocity.y, 4.5);
          }
        }
        this.onEvent({ type: 'rps_launch', loserTeam: this.loserTeam, isFinalDefeat: this.isFinalDefeat });
      }

      if (this.phaseTimer <= 0) {
        this._resetHazards(levelManager);
        this.phase = 'respawn';
        this.phaseTimer = this.respawnDuration;
      }
      return;
    }

    if (this.phase === 'respawn') {
      if (this.phaseTimer <= 0) {
        if (this.scores.red >= this.targetWins || this.scores.blue >= this.targetWins) {
          this.finished = true;
          this.matchWinner = this.scores.red >= this.targetWins ? 'red' : 'blue';
          this.phase = 'finished';
          if (!this._resultReported) {
            this._resultReported = true;
            this.onMatchComplete({
              winner: this.matchWinner,
              scores: { ...this.scores },
              roundsPlayed: this.roundNumber
            });
          }
        } else {
          this._respawnPlayers(playersMap, levelData);
          this.roundNumber += 1;
          this.phase = 'countdown';
          this.phaseTimer = this.countdownDuration;
          this.lastCountdownSec = Math.ceil(this.countdownDuration);
        }
      }
    }
  }

  /**
   * Public state safe to broadcast to ALL clients — NEVER leaks unrevealed choices!
   */
  getPublicState() {
    const revealed = this.phase !== 'countdown' && this.phase !== 'selecting';
    const submittedIds = [];
    for (const pid of this.playerSubmissions.keys()) {
      submittedIds.push(pid);
    }

    return {
      phase: this.phase,
      roundNumber: this.roundNumber,
      targetWins: this.targetWins,
      timer: Math.max(0, Math.round(this.phaseTimer * 10) / 10),
      scores: { ...this.scores },
      teamLocked: { ...this.teamLocked },
      captains: { ...this.captains },
      submittedIds,
      soloAi: this.soloAi,
      // Choices are strictly null until simultaneous reveal!
      revealedChoices: revealed && this.lastReveal
        ? { red: this.lastReveal.redChoice, blue: this.lastReveal.blueChoice }
        : null,
      lastReveal: revealed ? this.lastReveal : null,
      loserTeam: revealed ? this.loserTeam : null,
      winnerTeam: revealed ? this.winnerTeam : null,
      isFinalDefeat: revealed ? this.isFinalDefeat : false,
      finished: this.finished,
      matchWinner: this.matchWinner
    };
  }
}
