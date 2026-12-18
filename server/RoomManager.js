import crypto from 'crypto';
import { AuthoritativeSimulation } from './AuthoritativeSimulation.js';
import { TournamentManager, LEVEL_POOLS } from './TournamentManager.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_MODES = [
  'glass_run',
  'pizza_panic',
  'grandpa_express',
  'random_chaos',
  'protect_donut',
  'giant_noodles',
  'car_race',
  'protect_grandpa',
  'toilet_paper_delivery',
  'subway_surfer',
  'mini_militia',
  'pig_race',
  'rps_showdown',
  'endless_climb'
];
const VALID_DIFFICULTIES = ['easy', 'normal', 'hard'];
const VALID_SUBLEVELS = [1, 2, 3, 4, 5];
const VALID_MATCH_TYPES = ['quick', 'versus', 'championship', 'private', 'practice'];
const VALID_ROUND_COUNTS = [3, 5, 7, 10];
const VALID_POOLS = Object.keys(LEVEL_POOLS);
const RECONNECT_GRACE_MS = 90000;

export const ROOM_STATES = Object.freeze({
  LOBBY: 'LOBBY',
  COUNTDOWN: 'COUNTDOWN',
  PLAYING: 'PLAYING',
  ROUND_FINISHING: 'ROUND_FINISHING',
  ROUND_RESULTS: 'ROUND_RESULTS',
  INTERMISSION: 'INTERMISSION',
  CHAMPIONSHIP_RESULTS: 'CHAMPIONSHIP_RESULTS'
});

export class RoomManager {
  constructor(io, storage, options = {}) {
    this.io = io;
    this.storage = storage;
    this.countdownStepMs = Number.isFinite(options.countdownStepMs) ? options.countdownStepMs : 1000;
    this.intermissionSeconds = Number.isFinite(options.intermissionSeconds) ? options.intermissionSeconds : 5;
    this.rooms = new Map(); // code -> room
    this.socketToRoom = new Map(); // socketId -> code
    this.rateLimits = new Map(); // socketId -> Map<bucket, { count, resetAt }>
  }

  /**
   * Per-socket token bucket rate limiter to prevent spam/flooding.
   */
  checkRateLimit(socketId, bucket, maxPerSec) {
    const now = Date.now();
    let map = this.rateLimits.get(socketId);
    if (!map) {
      map = new Map();
      this.rateLimits.set(socketId, map);
    }
    let entry = map.get(bucket);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + 1000 };
      map.set(bucket, entry);
    }
    entry.count++;
    return entry.count <= maxPerSec;
  }

  _generateCode() {
    for (let attempt = 0; attempt < 60; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-3).toUpperCase()}`;
  }

  _generateToken() {
    return crypto.randomBytes(16).toString('hex');
  }

  _sanitizeName(name, fallback) {
    const clean = String(name || fallback || 'Player').replace(/[<>]/g, '').trim().slice(0, 18);
    return clean || fallback || 'Player';
  }

  _assignBalancedTeam(room) {
    let redCount = 0;
    let blueCount = 0;
    for (const p of room.players.values()) {
      if (p.team === 'red') redCount++;
      else if (p.team === 'blue') blueCount++;
    }
    return redCount <= blueCount ? 'red' : 'blue';
  }

  _emitNotice(room, type, text, extra = {}) {
    this.io.to(room.code).emit('lobby:notice', {
      type,
      text,
      ts: Date.now(),
      ...extra
    });
  }

  _clearTimers(room) {
    room.timerToken = (room.timerToken || 0) + 1;
    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.betweenRoundsTimer) {
      clearInterval(room.betweenRoundsTimer);
      room.betweenRoundsTimer = null;
    }
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  _pruneExpiredTokens(room) {
    const now = Date.now();
    for (const [tok, info] of room.disconnectedTokens.entries()) {
      if (now - info.leftAt > RECONNECT_GRACE_MS) {
        room.disconnectedTokens.delete(tok);
      }
    }
  }

  createRoom(socket, {
    name,
    mode = 'glass_run',
    difficulty = 'normal',
    subLevel = 1,
    matchType = 'championship',
    totalRounds = 5,
    levelPool = 'mixed',
    enableModifiers = true,
    hazardOptions = null,
    isPublic = true,
    cosmetics = {},
    token = null
  } = {}) {
    this.leaveRoom(socket, { intentional: true });

    const code = this._generateCode();
    const safeMode = VALID_MODES.includes(mode) ? mode : 'glass_run';
    const safeDiff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'normal';
    const safeSub = VALID_SUBLEVELS.includes(Number(subLevel)) ? Number(subLevel) : 1;
    const safeMatchType = VALID_MATCH_TYPES.includes(matchType) ? matchType : 'championship';
    const safeRounds = VALID_ROUND_COUNTS.includes(Number(totalRounds)) ? Number(totalRounds) : 5;
    const safePool = VALID_POOLS.includes(levelPool) ? levelPool : 'mixed';
    const playerToken = (typeof token === 'string' && token.length >= 8 && token.length <= 64)
      ? token
      : this._generateToken();

    const room = {
      code,
      hostId: socket.id,
      hostToken: playerToken,
      mode: safeMode,
      difficulty: safeDiff,
      subLevel: safeSub,
      matchType: safeMatchType,
      totalRounds: safeRounds,
      levelPool: safePool,
      enableModifiers: Boolean(enableModifiers),
      hazardOptions: hazardOptions && typeof hazardOptions === 'object'
        ? { bull: true, cat: true, capybara: true, panda: true, ...hazardOptions }
        : { bull: true, cat: true, capybara: true, panda: true },
      isPublic: safeMatchType === 'private' ? false : Boolean(isPublic),
      createdAt: Date.now(),
      status: ROOM_STATES.LOBBY, // LOBBY | COUNTDOWN | PLAYING | ROUND_FINISHING | ROUND_RESULTS | INTERMISSION | CHAMPIONSHIP_RESULTS
      players: new Map(), // socketId -> player
      disconnectedTokens: new Map(), // token -> { name, team, cosmetics, wasHost, ready, leftAt, oldId }
      simulation: null,
      tournament: null,
      activeRoundCfg: null,
      currentRoundId: null,
      roundSeq: 0,
      finishedRoundIds: new Set(),
      transitionLock: false,
      lastRoundResultPayload: null,
      lastFinalSummary: null,
      intermissionRemaining: 0,
      timerToken: 0,
      countdownTimer: null,
      betweenRoundsTimer: null,
      cleanupTimer: null
    };

    const player = {
      id: socket.id,
      token: playerToken,
      name: this._sanitizeName(name, 'Player 1'),
      team: 'red',
      ready: false,
      cosmetics: cosmetics && typeof cosmetics === 'object' ? cosmetics : {}
    };

    room.players.set(socket.id, player);
    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);

    this._broadcastLobby(room);
    return { room, token: playerToken };
  }

  joinRoom(socket, { code, name, cosmetics = {}, token = null } = {}) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(cleanCode)) {
      return { error: 'Invalid room code. Enter a 4-character code.' };
    }
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return { error: 'Room not found. Check the 4-letter code!' };
    }

    this._pruneExpiredTokens(room);

    // Prevent duplicate membership by same socket
    if (room.players.has(socket.id)) {
      const existing = room.players.get(socket.id);
      return { room, token: existing.token };
    }

    // If token matches a disconnected slot, route through rejoin!
    if (token && room.disconnectedTokens.has(token)) {
      return this.rejoinRoom(socket, { code: cleanCode, token });
    }

    // If another socket in the room already holds this token (e.g. duplicated browser tab),
    // issue a fresh token for the new tab instead of blocking the join!
    let tokenAlreadyActive = false;
    if (token) {
      for (const p of room.players.values()) {
        if (p.token === token) {
          tokenAlreadyActive = true;
          break;
        }
      }
    }

    const totalReserved = room.players.size + room.disconnectedTokens.size;
    if (totalReserved >= 4) {
      return { error: 'Room is full (max 4 players).' };
    }

    this.leaveRoom(socket, { intentional: true });

    const playerToken = (!tokenAlreadyActive && typeof token === 'string' && token.length >= 8 && token.length <= 64)
      ? token
      : this._generateToken();

    const player = {
      id: socket.id,
      token: playerToken,
      name: this._sanitizeName(name, `Player ${room.players.size + 1}`),
      team: this._assignBalancedTeam(room),
      ready: false,
      cosmetics: cosmetics && typeof cosmetics === 'object' ? cosmetics : {}
    };

    room.players.set(socket.id, player);
    this.socketToRoom.set(socket.id, cleanCode);
    socket.join(cleanCode);

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    if (room.status === ROOM_STATES.PLAYING && room.simulation) {
      room.simulation.addPlayer(player);
      socket.emit('game:started', room.simulation.getInitPayload());
    }

    this._emitNotice(room, 'player_joined', `${player.name} joined Team ${player.team.toUpperCase()}!`, {
      playerId: player.id,
      playerName: player.name,
      team: player.team
    });
    this._broadcastLobby(room);
    return { room, token: playerToken };
  }

  /**
   * Automatic reconnection using persistent playerToken across lobby, countdown, playing, and results.
   */
  rejoinRoom(socket, { code, token } = {}) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return { error: 'Room no longer exists.' };
    }
    this._pruneExpiredTokens(room);

    if (!token || typeof token !== 'string') {
      return { error: 'Missing reconnection token.' };
    }

    const saved = room.disconnectedTokens.get(token);
    if (!saved) {
      return { error: 'Reconnection token expired or invalid.' };
    }

    // Ensure no impersonation if token is somehow active
    for (const p of room.players.values()) {
      if (p.token === token) {
        return { error: 'Session already active.' };
      }
    }

    this.leaveRoom(socket, { intentional: true });

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const player = {
      id: socket.id,
      token,
      name: saved.name,
      team: saved.team,
      ready: saved.ready || false,
      cosmetics: saved.cosmetics || {}
    };

    room.disconnectedTokens.delete(token);
    room.players.set(socket.id, player);
    this.socketToRoom.set(socket.id, cleanCode);
    socket.join(cleanCode);

    if (room.players.size === 1 || room.hostToken === token) {
      room.hostId = socket.id;
      room.hostToken = token;
    }

    if (room.tournament) {
      socket.emit('tournament:state', room.tournament.getState());
    }
    if (room.status === ROOM_STATES.PLAYING && room.simulation) {
      room.simulation.reconnectPlayer(saved.oldId, player);
      socket.emit('game:started', room.simulation.getInitPayload());
      if (room.simulation.lastSnapshot) {
        socket.emit('game:snapshot', room.simulation.lastSnapshot);
      }
    } else if (room.status === ROOM_STATES.INTERMISSION || room.status === ROOM_STATES.ROUND_RESULTS) {
      if (room.lastRoundResultPayload) {
        socket.emit('tournament:round_results', room.lastRoundResultPayload);
      }
      if (room.status === ROOM_STATES.INTERMISSION && room.intermissionRemaining > 0 && room.tournament) {
        socket.emit('tournament:countdown', {
          seconds: room.intermissionRemaining,
          nextRound: room.tournament.currentRound + 1,
          isSuddenDeath: Boolean(room.lastRoundResultPayload?.needsSuddenDeath),
          roundId: room.currentRoundId
        });
      }
    } else if (room.status === ROOM_STATES.CHAMPIONSHIP_RESULTS) {
      if (room.lastFinalSummary) {
        socket.emit('tournament:final_results', room.lastFinalSummary);
      }
    }

    this._emitNotice(room, 'player_reconnected', `${player.name} reconnected!`, {
      playerId: player.id,
      playerName: player.name
    });
    this._broadcastLobby(room);

    return {
      room,
      token,
      reconnected: true,
      status: room.status,
      roundId: room.currentRoundId,
      roundId: room.currentRoundId,
      initPayload: room.status === ROOM_STATES.PLAYING && room.simulation ? room.simulation.getInitPayload() : null
    };
  }

  leaveRoom(socket, { intentional = false } = {}) {
    this.rateLimits.delete(socket.id);
    const code = this.socketToRoom.get(socket.id);
    if (!code) return;
    const room = this.rooms.get(code);
    this.socketToRoom.delete(socket.id);
    socket.leave(code);
    if (!room) return;

    const leaving = room.players.get(socket.id);
    room.players.delete(socket.id);

    // Save reconnect token on unintentional disconnect (works in lobby, countdown, playing, results)
    if (leaving && !intentional) {
      room.disconnectedTokens.set(leaving.token, {
        oldId: leaving.id,
        name: leaving.name,
        team: leaving.team,
        ready: leaving.ready,
        cosmetics: leaving.cosmetics,
        wasHost: room.hostId === leaving.id,
        leftAt: Date.now()
      });
    }

    if (room.simulation) {
      room.simulation.removePlayer(socket.id, { allowReconnect: !intentional });
    }

    // Cancel countdown safely if room becomes invalid
    if (room.status === ROOM_STATES.COUNTDOWN && room.countdownTimer) {
      this._clearTimers(room);
      room.status = ROOM_STATES.LOBBY;
      this._emitNotice(room, 'countdown_cancelled', 'Countdown cancelled — a player left.');
      this.io.to(room.code).emit('lobby:countdown', { count: -1, cancelled: true });
    }

    if (room.players.size === 0) {
      this._clearTimers(room);
      if (!intentional && room.disconnectedTokens.size > 0) {
        // Keep room alive briefly so disconnected players can reconnect!
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        room.cleanupTimer = setTimeout(() => {
          const r = this.rooms.get(code);
          if (r && r.players.size === 0) {
            this._clearTimers(r);
            if (r.simulation) r.simulation.stop();
            this.rooms.delete(code);
          }
        }, RECONNECT_GRACE_MS);
        return;
      }
      if (room.simulation) room.simulation.stop();
      this.rooms.delete(code);
      return;
    }

    if (leaving) {
      this._emitNotice(room, 'player_left', `${leaving.name} ${intentional ? 'left' : 'disconnected'}.`, {
        playerId: leaving.id,
        playerName: leaving.name,
        canReconnect: !intentional
      });
    }

    if (room.hostId === socket.id) {
      const nextHost = room.players.values().next().value;
      room.hostId = nextHost.id;
      room.hostToken = nextHost.token;
      this._emitNotice(room, 'host_changed', `${nextHost.name} is now the Host!`, {
        hostId: nextHost.id,
        hostName: nextHost.name
      });
    }
    this._broadcastLobby(room);
  }

  setReady(socket, ready) {
    if (!this.checkRateLimit(socket.id, 'lobby', 12)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.status !== ROOM_STATES.LOBBY) return;
    const pl = room.players.get(socket.id);
    if (!pl) return;
    pl.ready = Boolean(ready);
    this._broadcastLobby(room);

    // Public 4-player Find Match auto-starts once all 4 players (including host) are READY
    if (room.autoStartAtFour && room.isPublic && room.players.size === 4) {
      const check = this._evaluateStartEligibility(room);
      if (check.canStart) {
        this._beginCountdownAndLaunch(room, { skipCountdown: false });
      }
    }
  }

  swapTeam(socket, targetPlayerId = null) {
    if (!this.checkRateLimit(socket.id, 'lobby', 12)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.status !== ROOM_STATES.LOBBY) return;
    const pid = (targetPlayerId && room.hostId === socket.id) ? targetPlayerId : socket.id;
    const pl = room.players.get(pid);
    if (!pl) return;
    const targetTeam = pl.team === 'red' ? 'blue' : 'red';
    let countOnTarget = 0;
    for (const p of room.players.values()) {
      if (p.team === targetTeam) countOnTarget++;
    }
    if (countOnTarget >= 2) return; // Max 2 per team
    pl.team = targetTeam;
    this._broadcastLobby(room);
  }

  updateSettings(socket, settings = {}) {
    if (!this.checkRateLimit(socket.id, 'lobby', 12)) return;
    if (!settings || typeof settings !== 'object') return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.hostId !== socket.id || room.status !== ROOM_STATES.LOBBY) return;

    const { mode, difficulty, subLevel, matchType, totalRounds, levelPool, enableModifiers, hazardOptions, isPublic } = settings;
    if (mode && VALID_MODES.includes(mode)) room.mode = mode;
    if (difficulty && VALID_DIFFICULTIES.includes(difficulty)) room.difficulty = difficulty;
    if (VALID_SUBLEVELS.includes(Number(subLevel))) room.subLevel = Number(subLevel);
    if (matchType && VALID_MATCH_TYPES.includes(matchType)) room.matchType = matchType;
    if (VALID_ROUND_COUNTS.includes(Number(totalRounds))) room.totalRounds = Number(totalRounds);
    if (levelPool && VALID_POOLS.includes(levelPool)) room.levelPool = levelPool;
    if (typeof enableModifiers === 'boolean') room.enableModifiers = enableModifiers;
    if (hazardOptions && typeof hazardOptions === 'object') {
      room.hazardOptions = { ...room.hazardOptions, ...hazardOptions };
    }
    if (typeof isPublic === 'boolean') room.isPublic = isPublic;
    this._broadcastLobby(room);
  }

  listPublicRooms(modeFilter = 'any', matchTypeFilter = 'any') {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.isPublic || room.status !== ROOM_STATES.LOBBY || room.players.size >= 4) continue;
      if (modeFilter && modeFilter !== 'any' && room.mode !== modeFilter) continue;
      if (matchTypeFilter && matchTypeFilter !== 'any' && room.matchType !== matchTypeFilter) continue;
      const host = room.players.get(room.hostId);
      list.push({
        code: room.code,
        mode: room.mode,
        matchType: room.matchType,
        totalRounds: room.totalRounds,
        levelPool: room.levelPool,
        difficulty: room.difficulty,
        subLevel: room.subLevel,
        hostName: host ? host.name : 'Crew Host',
        playerCount: room.players.size,
        maxPlayers: 4
      });
    }
    list.sort((a, b) => b.playerCount - a.playerCount);
    return list;
  }

  quickMatch(socket, { name, mode = 'any', matchType = 'championship', difficulty = 'normal', subLevel = 1, cosmetics = {}, token = null } = {}) {
    const safeMatchType = VALID_MATCH_TYPES.includes(matchType) ? matchType : 'championship';

    // Guard against rapid duplicate Find Match clicks from the same socket
    const existing = this.getRoomForSocket(socket.id);
    if (
      existing
      && existing.status === ROOM_STATES.LOBBY
      && existing.isPublic
      && existing.matchType === safeMatchType
      && (mode === 'any' || existing.mode === mode)
    ) {
      const me = existing.players.get(socket.id);
      return { room: existing, token: me?.token || token, matched: existing.players.size > 1 };
    }

    const open = this.listPublicRooms(mode, safeMatchType);
    if (open.length > 0) {
      const target = open[0];
      const res = this.joinRoom(socket, { code: target.code, name, cosmetics, token });
      if (!res.error) {
        return { room: res.room, token: res.token, matched: true };
      }
    }
    const chosenMode = VALID_MODES.includes(mode) ? mode : 'glass_run';
    const created = this.createRoom(socket, {
      name,
      mode: chosenMode,
      matchType: safeMatchType,
      difficulty,
      subLevel,
      isPublic: true,
      cosmetics,
      token
    });
    created.room.autoStartAtFour = safeMatchType === 'championship';
    return { room: created.room, token: created.token, matched: false };
  }

  _evaluateStartEligibility(room) {
    if (!room) return { canStart: false, reason: 'Room not found.', readyCount: 0, totalPlayers: 0 };
    if (
      room.status === ROOM_STATES.COUNTDOWN
      || room.status === ROOM_STATES.PLAYING
      || room.status === ROOM_STATES.ROUND_FINISHING
      || room.status === ROOM_STATES.INTERMISSION
    ) {
      return {
        canStart: false,
        reason: 'Match is already starting or in progress.',
        readyCount: [...room.players.values()].filter((p) => p.ready).length,
        totalPlayers: room.players.size
      };
    }

    const players = [...room.players.values()];
    const readyCount = players.filter((p) => p.ready).length;
    const isPractice = room.matchType === 'practice';

    if (players.length < 1) {
      return { canStart: false, reason: 'Need at least 1 player.', readyCount, totalPlayers: 0 };
    }

    if (!isPractice && players.length < 2) {
      return {
        canStart: false,
        reason: 'Need at least 2 players for a competitive match (use Solo Play for 1-player practice).',
        readyCount,
        totalPlayers: players.length
      };
    }

    if (!isPractice) {
      const redCount = players.filter((p) => p.team === 'red').length;
      const blueCount = players.filter((p) => p.team === 'blue').length;
      if (redCount < 1 || blueCount < 1) {
        return {
          canStart: false,
          reason: 'Both Red and Blue teams need at least 1 player.',
          readyCount,
          totalPlayers: players.length
        };
      }
    }

    // EVERY connected player — INCLUDING the host — must press Ready Up!
    const unready = players.filter((p) => !p.ready);
    if (unready.length > 0) {
      const names = unready.map((p) => (p.id === room.hostId ? `${p.name} (Host)` : p.name)).join(', ');
      return {
        canStart: false,
        reason: `Waiting for ${names} to Ready Up!`,
        readyCount,
        totalPlayers: players.length
      };
    }

    return {
      canStart: true,
      reason: 'All players READY — Host can start!',
      readyCount,
      totalPlayers: players.length
    };
  }

  _beginCountdownAndLaunch(room, { skipCountdown = false } = {}) {
    if (!room || !this.rooms.has(room.code)) return { error: 'Room not found.' };
    if (
      room.status === ROOM_STATES.COUNTDOWN
      || room.status === ROOM_STATES.PLAYING
      || room.status === ROOM_STATES.ROUND_FINISHING
      || room.status === ROOM_STATES.INTERMISSION
    ) {
      return { error: 'Match is already starting or in progress.' };
    }

    this._clearTimers(room);
    room.finishedRoundIds.clear();
    room.lastRoundResultPayload = null;
    room.lastFinalSummary = null;
    room.transitionLock = false;

    // Initialize Points Championship if selected
    if (room.matchType === 'championship') {
      room.tournament = new TournamentManager({
        totalRounds: room.totalRounds,
        levelPool: room.levelPool,
        difficulty: room.difficulty,
        enableModifiers: room.enableModifiers
      });
      this.io.to(room.code).emit('tournament:state', room.tournament.getState());
    } else {
      room.tournament = null;
    }

    if (skipCountdown) {
      this._launchNextRoundOrMatch(room);
      return { ok: true };
    }

    room.status = ROOM_STATES.COUNTDOWN;
    const myToken = room.timerToken;
    let count = 3;
    this.io.to(room.code).emit('lobby:countdown', { count });
    this._broadcastLobby(room);

    room.countdownTimer = setInterval(() => {
      if (
        !this.rooms.has(room.code)
        || room.players.size === 0
        || room.status !== ROOM_STATES.COUNTDOWN
        || room.timerToken !== myToken
      ) {
        clearInterval(room.countdownTimer);
        if (room.timerToken === myToken) room.countdownTimer = null;
        return;
      }
      count--;
      if (count > 0) {
        this.io.to(room.code).emit('lobby:countdown', { count });
      } else {
        clearInterval(room.countdownTimer);
        room.countdownTimer = null;
        this._launchNextRoundOrMatch(room);
      }
    }, this.countdownStepMs);

    return { ok: true };
  }

  startMatch(socket, { skipCountdown = false } = {}) {
    if (!this.checkRateLimit(socket.id, 'lobby', 8)) return { error: 'Too many requests.' };
    const room = this.getRoomForSocket(socket.id);
    if (!room) return { error: 'Not in a room.' };
    if (room.hostId !== socket.id) return { error: 'Only the host can start the match.' };

    const check = this._evaluateStartEligibility(room);
    if (!check.canStart) {
      return { error: check.reason };
    }

    return this._beginCountdownAndLaunch(room, { skipCountdown });
  }

  _launchNextRoundOrMatch(room, expectedFromRoundId = null) {
    if (!room || !this.rooms.has(room.code) || room.players.size === 0) return false;
    if (room.transitionLock) return false;
    if (expectedFromRoundId !== null && room.currentRoundId !== expectedFromRoundId) {
      return false;
    }
    room.transitionLock = true;
    try {
      if (room.tournament) {
        const roundCfg = room.tournament.nextRoundConfig();
        if (!roundCfg) {
          this._clearTimers(room);
          room.status = ROOM_STATES.CHAMPIONSHIP_RESULTS;
          const summary = room.tournament.getFinalSummary();
          room.lastFinalSummary = summary;
          this.io.to(room.code).emit('tournament:final_results', summary);
          this._broadcastLobby(room);
          return true;
        }
        room.activeRoundCfg = roundCfg;
        room.mode = roundCfg.mode;
        this._launchSimulation(room, {
          roundId: roundCfg.roundId,
          seed: roundCfg.seed,
          modifier: roundCfg.modifier,
          roundInfo: {
            roundId: roundCfg.roundId,
            roundNumber: roundCfg.roundNumber,
            totalRounds: roundCfg.totalRounds,
            isSuddenDeath: roundCfg.isSuddenDeath,
            scores: { ...room.tournament.scores }
          }
        });
      } else {
        room.activeRoundCfg = null;
        room.roundSeq += 1;
        const roundId = `${room.code}_M${room.roundSeq}_${Date.now()}`;
        this._launchSimulation(room, { roundId });
      }
      return true;
    } finally {
      room.transitionLock = false;
    }
  }

  _launchSimulation(room, { roundId = null, seed = null, modifier = null, roundInfo = null } = {}) {
    if (room.simulation) {
      room.simulation.stop();
      room.simulation = null;
    }
    this._clearTimers(room);

    room.roundSeq += 1;
    const activeRoundId = roundId || `${room.code}_R${room.roundSeq}_${Date.now()}`;
    room.currentRoundId = activeRoundId;
    room.status = ROOM_STATES.PLAYING;
    room.intermissionRemaining = 0;

    const playersList = [...room.players.values()];
    const dualTeam = playersList.length >= 2 && room.matchType !== 'practice';

    const sim = new AuthoritativeSimulation(room.code, room.mode, room.difficulty, playersList, {
      onSnapshot: (snap) => {
        if (room.simulation !== sim || room.currentRoundId !== activeRoundId || room.status !== ROOM_STATES.PLAYING) return;
        this.io.to(room.code).emit('game:snapshot', snap);
      },
      onEvent: (ev) => {
        if (room.simulation !== sim || room.currentRoundId !== activeRoundId) return;
        this.io.to(room.code).emit('game:event', ev);
      },
      onRoundEnd: (results, finishedRoundId) => {
        this._handleRoundEnd(room, sim, finishedRoundId || activeRoundId, results, playersList);
      }
    }, {
      roundId: activeRoundId,
      subLevel: room.subLevel,
      hazardOptions: room.hazardOptions,
      dualTeam,
      seed,
      modifier,
      roundInfo,
      tournamentState: room.tournament ? room.tournament.getState() : null
    });

    room.simulation = sim;
    this.io.to(room.code).emit('game:started', sim.getInitPayload());
    sim.start();
    this._broadcastLobby(room);
  }

  _handleRoundEnd(room, sim, finishedRoundId, results, playersList) {
    // Strict idempotency & stale-callback guard
    if (!this.rooms.has(room.code)) return;
    if (room.simulation !== sim) return;
    if (room.currentRoundId !== finishedRoundId) return;
    if (room.finishedRoundIds.has(finishedRoundId)) return;
    if (room.status !== ROOM_STATES.PLAYING) return;

    // Synchronous atomic transition: PLAYING -> ROUND_FINISHING
    room.finishedRoundIds.add(finishedRoundId);
    room.status = ROOM_STATES.ROUND_FINISHING;
    this._clearTimers(room);

    if (room.simulation === sim) {
      sim.stop();
      room.simulation = null;
    }

    // Fire-and-forget leaderboard persistence (never await before transitioning state)
    if (results.score > 0 && this.storage?.recordLeaderboard) {
      const teamName = playersList.map((p) => p.name).join(' & ');
      const metric = results.mode === 'endless_climb'
        ? `${results.distance}m`
        : results.mode === 'pizza_panic'
          ? `${results.pizzasDelivered}/50 Pizzas`
          : `${results.timeSec}s`;
      Promise.resolve(this.storage.recordLeaderboard(results.mode, {
        team: teamName,
        score: results.score,
        metric,
        players: playersList.length
      })).catch(() => {});
    }

    if (!room.tournament || !room.activeRoundCfg) {
      room.status = ROOM_STATES.ROUND_RESULTS;
      this._broadcastLobby(room);
      return;
    }

    // Points Championship: score round synchronously & emit ROUND_RESULTS
    const teamPerfs = results.teamPerformances || {
      red: { completed: results.victory, progress: results.progress || 100, durability: results.durability || 100, stability: results.stability || 100, finishTimeSec: results.timeSec || 60 },
      blue: { completed: false, progress: 0, durability: 0, stability: 0, finishTimeSec: results.timeSec || 60 }
    };
    const record = room.tournament.recordRoundResult(room.activeRoundCfg, teamPerfs);
    const roundResultPayload = {
      ...record,
      roundId: finishedRoundId,
      roundSummary: results
    };
    room.lastRoundResultPayload = roundResultPayload;
    room.status = ROOM_STATES.ROUND_RESULTS;
    this.io.to(room.code).emit('tournament:state', room.tournament.getState());
    this.io.to(room.code).emit('tournament:round_results', roundResultPayload);

    if (record.isChampionshipOver) {
      room.status = ROOM_STATES.CHAMPIONSHIP_RESULTS;
      const finalSummary = room.tournament.getFinalSummary();
      room.lastFinalSummary = finalSummary;
      this.io.to(room.code).emit('tournament:final_results', finalSummary);
      this._broadcastLobby(room);
      return;
    }

    // Transition ROUND_RESULTS -> INTERMISSION (server-authoritative 5s countdown)
    room.status = ROOM_STATES.INTERMISSION;
    let waitSec = Math.max(1, this.intermissionSeconds);
    room.intermissionRemaining = waitSec;
    const myToken = room.timerToken;

    this.io.to(room.code).emit('tournament:countdown', {
      seconds: waitSec,
      nextRound: room.tournament.currentRound + 1,
      isSuddenDeath: record.needsSuddenDeath,
      roundId: finishedRoundId
    });
    this._broadcastLobby(room);

    room.betweenRoundsTimer = setInterval(() => {
      if (
        !this.rooms.has(room.code)
        || room.players.size === 0
        || room.status !== ROOM_STATES.INTERMISSION
        || room.timerToken !== myToken
        || room.currentRoundId !== finishedRoundId
      ) {
        clearInterval(room.betweenRoundsTimer);
        if (room.timerToken === myToken) room.betweenRoundsTimer = null;
        return;
      }
      waitSec--;
      room.intermissionRemaining = Math.max(0, waitSec);
      if (waitSec > 0) {
        this.io.to(room.code).emit('tournament:countdown', {
          seconds: waitSec,
          nextRound: room.tournament.currentRound + 1,
          isSuddenDeath: record.needsSuddenDeath,
          roundId: finishedRoundId
        });
      } else {
        clearInterval(room.betweenRoundsTimer);
        room.betweenRoundsTimer = null;
        this._launchNextRoundOrMatch(room, finishedRoundId);
      }
    }, this.countdownStepMs);
  }

  restartMatch(socket) {
    if (!this.checkRateLimit(socket.id, 'lobby', 8)) return { ok: false, error: 'Too many requests.' };
    const room = this.getRoomForSocket(socket.id);
    if (!room) return { ok: false, error: 'Not in a room.' };
    if (room.hostId !== socket.id) return { ok: false, error: 'Only the host can start a rematch.' };

    // NEVER allow restarting during an active match, countdown, or in-progress championship!
    if (
      room.status === ROOM_STATES.PLAYING
      || room.status === ROOM_STATES.COUNTDOWN
      || room.status === ROOM_STATES.ROUND_FINISHING
      || room.status === ROOM_STATES.INTERMISSION
    ) {
      return { ok: false, error: 'Restarting is disabled during an active multiplayer match.' };
    }
    if (room.matchType === 'championship' && room.status !== ROOM_STATES.CHAMPIONSHIP_RESULTS) {
      return { ok: false, error: 'Championship can only be replayed after Final Results.' };
    }
    if (room.matchType !== 'practice' && room.status !== ROOM_STATES.CHAMPIONSHIP_RESULTS && room.status !== ROOM_STATES.ROUND_RESULTS) {
      return { ok: false, error: 'Match must finish before starting a rematch.' };
    }

    this._clearTimers(room);
    if (room.simulation) {
      room.simulation.stop();
      room.simulation = null;
    }
    room.finishedRoundIds.clear();
    room.lastRoundResultPayload = null;
    room.lastFinalSummary = null;

    if (room.matchType === 'championship') {
      room.tournament = new TournamentManager({
        totalRounds: room.totalRounds,
        levelPool: room.levelPool,
        difficulty: room.difficulty,
        enableModifiers: room.enableModifiers
      });
      this.io.to(room.code).emit('tournament:state', room.tournament.getState());
      this._launchNextRoundOrMatch(room);
      return { ok: true };
    }
    this._launchNextRoundOrMatch(room);
    return { ok: true };
  }

  nextSubLevel(socket) {
    if (!this.checkRateLimit(socket.id, 'lobby', 8)) return { ok: false, error: 'Too many requests.' };
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.hostId !== socket.id) return { ok: false, error: 'Unauthorized.' };
    // Server alone controls level progression in multiplayer & championships!
    if (room.matchType !== 'practice' || room.tournament || room.players.size >= 2) {
      return { ok: false, error: 'Server controls level progression in multiplayer.' };
    }
    if (room.status !== ROOM_STATES.ROUND_RESULTS) return { ok: false, error: 'Round is still active.' };
    if (room.subLevel < 5) {
      room.subLevel += 1;
    }
    this._launchNextRoundOrMatch(room);
    return { ok: true };
  }

  returnToLobby(socket) {
    if (!this.checkRateLimit(socket.id, 'lobby', 8)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room) return;
    const activePlay = room.status === ROOM_STATES.PLAYING
      || room.status === ROOM_STATES.COUNTDOWN
      || room.status === ROOM_STATES.INTERMISSION
      || room.status === ROOM_STATES.ROUND_FINISHING;
    if (activePlay && room.hostId !== socket.id) return;
    this._clearTimers(room);
    if (room.simulation) {
      room.simulation.stop();
      room.simulation = null;
    }
    room.tournament = null;
    room.activeRoundCfg = null;
    room.currentRoundId = null;
    room.finishedRoundIds.clear();
    room.lastRoundResultPayload = null;
    room.lastFinalSummary = null;
    room.intermissionRemaining = 0;
    room.status = ROOM_STATES.LOBBY;
    for (const pl of room.players.values()) {
      pl.ready = false;
    }
    this.io.to(room.code).emit('lobby:returned');
    this._broadcastLobby(room);
  }

  handleInput(socket, input) {
    if (!this.checkRateLimit(socket.id, 'input', 80)) return;
    if (!input || typeof input !== 'object') return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handlePlayerInput(socket.id, input);
  }

  handleGrab(socket) {
    if (!this.checkRateLimit(socket.id, 'action', 16)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleGrabToggle(socket.id);
  }

  handleSlide(socket) {
    if (!this.checkRateLimit(socket.id, 'action', 16)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleSlide(socket.id);
  }

  handleVehicleToggle(socket) {
    if (!this.checkRateLimit(socket.id, 'action', 12)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleVehicleToggle(socket.id);
  }

  handleUsePowerUp(socket) {
    if (!this.checkRateLimit(socket.id, 'action', 12)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleUsePowerUp(socket.id);
  }

  handleRpsSelect(socket, payload) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(code);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) {
      return { ok: false, error: 'No active Rock Paper Scissors match.' };
    }
    return room.simulation.handleRpsSelect(socket.id, payload?.choice);
  }

  handlePunch(socket) {
    if (!this.checkRateLimit(socket.id, 'action', 16)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleAttack(socket.id);
  }

  handleWeaponSwitch(socket, weapon) {
    if (!this.checkRateLimit(socket.id, 'weapon', 24)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    room.simulation.handleWeaponSwitch(socket.id, weapon);
  }

  handleCheckpointRespawn(socket) {
    if (!this.checkRateLimit(socket.id, 'lobby', 6)) return;
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.simulation || room.status !== ROOM_STATES.PLAYING) return;
    // Allow host or team member to respawn their own team at checkpoint
    room.simulation.respawnAtCheckpoint(socket.id);
  }

  getRoomForSocket(socketId) {
    const code = this.socketToRoom.get(socketId);
    return code ? this.rooms.get(code) : null;
  }

  _broadcastLobby(room) {
    const eligibility = this._evaluateStartEligibility(room);
    const now = Date.now();
    const disconnectedPlayers = [];
    if (room.disconnectedTokens) {
      for (const d of room.disconnectedTokens.values()) {
        if (now - d.leftAt < RECONNECT_GRACE_MS) {
          disconnectedPlayers.push({
            name: d.name,
            team: d.team,
            disconnectedAt: d.leftAt,
            expiresAt: d.leftAt + RECONNECT_GRACE_MS
          });
        }
      }
    }

    this.io.to(room.code).emit('lobby:state', {
      code: room.code,
      hostId: room.hostId,
      mode: room.mode,
      matchType: room.matchType,
      totalRounds: room.totalRounds,
      levelPool: room.levelPool,
      enableModifiers: room.enableModifiers,
      difficulty: room.difficulty,
      subLevel: room.subLevel,
      hazardOptions: room.hazardOptions,
      isPublic: room.isPublic,
      autoStartAtFour: Boolean(room.autoStartAtFour),
      status: room.status,
      canStart: eligibility.canStart,
      startBlockReason: eligibility.reason,
      readyCount: eligibility.readyCount,
      tournament: room.tournament ? room.tournament.getState() : null,
      disconnectedPlayers,
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        ready: p.ready,
        isHost: p.id === room.hostId,
        connected: true,
        cosmetics: p.cosmetics
      }))
    });
  }
}
