import { NetworkState } from './multiplayer/NetworkState.js';
import { ClientRoomManager } from './multiplayer/RoomManager.js';
import { getServerBaseUrl, isPlaygamaAvailable } from './PlaygamaBridge.js';

const SESSION_KEY = 'ddi_mp_session_v7';

/**
 * Socket.IO Multiplayer Client Manager (v7).
 * Supports automatic token-based reconnection across lobby, countdown, playing, and results,
 * immediate weaponSeq synchronization, team swapping, slide input, and Points Championship events.
 */
export class MultiplayerManager {
  constructor(callbacks = {}) {
    this.socket = null;
    this.connected = false;
    this.socketId = null;
    this.playerToken = null;
    this.activeRoomCode = null;
    this.networkState = new NetworkState();
    this.roomManager = new ClientRoomManager();
    this.callbacks = callbacks;
    this.lastInputSentMs = 0;
    this.rttMs = null;
    this._pingTimer = null;

    this._loadStoredSession();
  }

  _loadStoredSession() {
    if (isPlaygamaAvailable() || typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.token) this.playerToken = parsed.token;
        if (parsed.code) this.activeRoomCode = parsed.code;
      }
    } catch {
      // ignore storage errors
    }
  }

  _saveSession(code, token) {
    if (token) this.playerToken = token;
    if (code !== undefined) this.activeRoomCode = code;
    if (isPlaygamaAvailable() || typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        code: this.activeRoomCode,
        token: this.playerToken
      }));
    } catch {
      // ignore storage errors
    }
  }

  _clearSessionRoom() {
    this.activeRoomCode = null;
    this._saveSession(null, this.playerToken);
  }

  connect() {
    if (this.socket) return this.socket;
    if (typeof window.io !== 'function') {
      console.warn('[MultiplayerManager] Socket.IO client not loaded.');
      return null;
    }

    const serverUrl = getServerBaseUrl();
    const ioOpts = {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000
    };
    this.socket = serverUrl ? window.io(serverUrl, ioOpts) : window.io(ioOpts);

    const startPingLoop = () => {
      if (this._pingTimer) clearInterval(this._pingTimer);
      const sendPing = () => {
        if (!this.socket || !this.connected) return;
        const sentAt = performance.now();
        this.socket.emit('net:ping', { ts: Date.now() }, () => {
          const rtt = Math.max(1, Math.round(performance.now() - sentAt));
          this.rttMs = rtt;
          const status = rtt >= 250 ? 'high_latency' : 'connected';
          this.callbacks.onConnectionChange?.(status, this.socketId, { rttMs: rtt });
        });
      };
      sendPing();
      this._pingTimer = setInterval(sendPing, 3000);
    };

    this.socket.on('connect', () => {
      const wasInRoom = Boolean(this.activeRoomCode && this.playerToken);
      const roomCode = this.activeRoomCode;
      this.connected = true;
      this.socketId = this.socket.id;
      this.roomManager.setLocalPlayerId(this.socket.id);
      console.info(`[Multiplayer] Connected (socket=${this.socket.id}, room=${roomCode || 'none'})`);

      if (wasInRoom) {
        this.callbacks.onConnectionChange?.('reconnecting', this.socket.id, { restoring: true });
        this.rejoinRoom(roomCode, this.playerToken).then((res) => {
          if (res?.ok) {
            console.info(`[Multiplayer] Room ${roomCode} restored (socket=${this.socket.id}, status=${res.status})`);
            this.callbacks.onConnectionChange?.('connected', this.socket.id, { rttMs: this.rttMs });
            startPingLoop();
            this.callbacks.onReconnected?.(res);
          } else {
            console.warn(`[Multiplayer] Room ${roomCode} restoration failed: ${res?.error || 'unknown'}`);
            this._clearSessionRoom();
            this.roomManager.clear();
            this.networkState.reset();
            this.callbacks.onConnectionChange?.('connected', this.socket.id, { rttMs: this.rttMs });
            startPingLoop();
            this.callbacks.onReconnectFailed?.(res?.error || 'Could not restore previous room session.');
          }
        });
      } else {
        this.callbacks.onConnectionChange?.('connected', this.socket.id, { rttMs: this.rttMs });
        startPingLoop();
      }
    });

    this.socket.io?.on?.('reconnect_attempt', (attempt) => {
      this.connected = false;
      console.info(`[Multiplayer] Reconnect attempt #${attempt} (room=${this.activeRoomCode || 'none'})`);
      this.callbacks.onConnectionChange?.('reconnecting', null, { attempt });
    });

    this.socket.io?.on?.('reconnect_failed', () => {
      this.connected = false;
      if (this._pingTimer) {
        clearInterval(this._pingTimer);
        this._pingTimer = null;
      }
      console.warn(`[Multiplayer] Reconnection failed after max retries (room=${this.activeRoomCode || 'none'})`);
      this.callbacks.onConnectionChange?.('disconnected', null, { reason: 'reconnect_failed' });
      this.callbacks.onReconnectFailed?.('Connection lost. Please check your network and reconnect.');
    });

    this.socket.on('connect_error', (err) => {
      if (!this.connected) {
        console.warn(`[Multiplayer] Connection error: ${err?.message || 'unknown'}`);
      }
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      if (this._pingTimer) {
        clearInterval(this._pingTimer);
        this._pingTimer = null;
      }
      console.info(`[Multiplayer] Disconnected (reason=${reason}, room=${this.activeRoomCode || 'none'})`);
      const noRetry = reason === 'io client disconnect' || reason === 'io server disconnect';
      this.callbacks.onConnectionChange?.(noRetry ? 'disconnected' : 'reconnecting', null, { reason });
    });

    this.socket.on('lobby:state', (state) => {
      this.roomManager.update(state);
      if (state?.code) this._saveSession(state.code, this.playerToken);
      this.callbacks.onLobbyState?.(state);
    });

    this.socket.on('lobby:notice', (notice) => {
      this.callbacks.onLobbyNotice?.(notice);
    });

    this.socket.on('lobby:countdown', ({ count, cancelled }) => {
      this.callbacks.onCountdown?.(count, Boolean(cancelled));
    });

    this.socket.on('lobby:returned', () => {
      this.networkState.reset();
      this.callbacks.onReturnedToLobby?.();
    });

    this.socket.on('game:started', (payload) => {
      this.networkState.reset();
      if (payload.roundId) this.networkState.setRoundId(payload.roundId);
      if (payload.snapshot) this.networkState.pushSnapshot(payload.snapshot);
      this.callbacks.onGameStarted?.(payload);
    });

    this.socket.on('game:snapshot', (snap) => {
      this.networkState.pushSnapshot(snap);
    });

    this.socket.on('game:event', (ev) => {
      if (ev?.type === 'weapon_switch' && ev.playerId && ev.weapon) {
        this.networkState.applyWeaponSwitch(ev.playerId, ev.weapon, ev.weaponSeq || 0);
      }
      this.callbacks.onGameEvent?.(ev);
    });

    this.socket.on('tournament:state', (state) => {
      this.callbacks.onTournamentState?.(state);
    });

    this.socket.on('tournament:round_results', (payload) => {
      this.callbacks.onTournamentRoundResults?.(payload);
    });

    this.socket.on('tournament:countdown', (payload) => {
      this.callbacks.onTournamentCountdown?.(payload);
    });

    this.socket.on('tournament:final_results', (summary) => {
      this.callbacks.onTournamentFinalResults?.(summary);
    });

    return this.socket;
  }

  createRoom({
    name,
    mode,
    difficulty,
    subLevel = 1,
    matchType = 'versus',
    totalRounds = 5,
    levelPool = 'mixed',
    enableModifiers = true,
    hazardOptions = null,
    isPublic = true,
    cosmetics,
    token
  }) {
    this.connect();
    const useToken = token || this.playerToken;
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ ok: false, error: 'Offline' });
      this.socket.emit('room:create', {
        name,
        mode,
        difficulty,
        subLevel,
        matchType,
        totalRounds,
        levelPool,
        enableModifiers,
        hazardOptions,
        isPublic,
        cosmetics,
        token: useToken
      }, (res) => {
        if (res?.ok) this._saveSession(res.code, res.token || useToken);
        resolve(res || { ok: false, error: 'Failed to create room' });
      });
    });
  }

  quickMatch({ name, mode = 'any', matchType = 'championship', difficulty = 'normal', subLevel = 1, cosmetics, token }) {
    this.connect();
    const useToken = token || this.playerToken;
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ ok: false, error: 'Offline' });
      this.socket.emit('room:quick_match', { name, mode, matchType, difficulty, subLevel, cosmetics, token: useToken }, (res) => {
        if (res?.ok) this._saveSession(res.code, res.token || useToken);
        resolve(res || { ok: false, error: 'Matchmaking unavailable' });
      });
    });
  }

  listPublicRooms(mode = 'any', matchType = 'any') {
    this.connect();
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ ok: false, rooms: [] });
      this.socket.emit('room:list_public', { mode, matchType }, (res) => {
        resolve(res || { ok: true, rooms: [] });
      });
    });
  }

  joinRoom({ code, name, cosmetics, token }) {
    this.connect();
    const useToken = token || this.playerToken;
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ ok: false, error: 'Offline' });
      this.socket.emit('room:join', { code, name, cosmetics, token: useToken }, (res) => {
        if (res?.ok) this._saveSession(res.code, res.token || useToken);
        resolve(res || { ok: false, error: 'Failed to join room' });
      });
    });
  }

  rejoinRoom(code, token) {
    this.connect();
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ ok: false, error: 'Offline' });
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Reconnection timed out.' });
      }, 8000);
      this.socket.emit('room:rejoin', { code, token }, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (res?.ok) this._saveSession(res.code, res.token || token);
        resolve(res || { ok: false, error: 'Failed to reconnect' });
      });
    });
  }

  leaveRoom() {
    if (this.socket) this.socket.emit('room:leave');
    this._clearSessionRoom();
    this.roomManager.clear();
    this.networkState.reset();
  }

  setReady(ready) {
    if (this.socket) this.socket.emit('lobby:ready', { ready });
  }

  swapTeam(playerId = null) {
    if (this.socket) this.socket.emit('lobby:swap_team', { playerId });
  }

  updateLobbySettings(settings) {
    if (this.socket) this.socket.emit('lobby:settings', settings);
  }

  startMatch() {
    return new Promise((resolve) => {
      if (!this.socket) return resolve({ error: 'Offline' });
      this.socket.emit('lobby:start', {}, (res) => resolve(res || {}));
    });
  }

  sendInput(input) {
    if (!this.socket || !this.connected) return;
    const now = performance.now();
    if (now - this.lastInputSentMs < 28) return;
    this.lastInputSentMs = now;
    this.socket.emit('game:input', input);
  }

  sendGrabToggle() {
    if (this.socket && this.connected) this.socket.emit('game:grab');
  }

  sendSlide() {
    if (this.socket && this.connected) this.socket.emit('game:slide');
  }

  sendVehicleToggle() {
    if (this.socket && this.connected) this.socket.emit('game:vehicle');
  }

  sendUsePowerUp() {
    if (this.socket && this.connected) this.socket.emit('game:powerup');
  }

  sendPunch() {
    if (this.socket && this.connected) this.socket.emit('game:attack');
  }

  sendRpsChoice(choice, cb = null) {
    if (!this.socket || !this.connected) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Not connected to server.' });
      return;
    }
    this.socket.emit('game:rps_select', { choice }, (res) => {
      if (typeof cb === 'function') cb(res || { ok: false, error: 'No response.' });
    });
  }

  sendAttack() {
    if (this.socket && this.connected) this.socket.emit('game:attack');
  }

  sendWeaponSwitch(weapon) {
    if (this.socket && this.connected) {
      this.socket.emit('game:weapon_switch', { weapon });
    }
  }

  sendRespawnCheckpoint() {
    if (this.socket && this.connected) this.socket.emit('game:respawn_checkpoint');
  }

  sendRestart() {
    if (this.socket && this.connected) this.socket.emit('game:restart');
  }

  sendNextSubLevel() {
    if (this.socket && this.connected) this.socket.emit('game:next_sublevel');
  }

  sendReturnToLobby() {
    if (this.socket && this.connected) this.socket.emit('game:return_lobby');
  }
}
