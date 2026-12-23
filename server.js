import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { StorageAdapter } from './server/StorageAdapter.js';
import { RoomManager } from './server/RoomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 20000
});

const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const storage = new StorageAdapter(dataDir);
const roomManager = new RoomManager(io, storage);

app.use(express.json({ limit: '100kb' }));

// Allow cross-origin REST API requests from external static embeds (e.g. Playgama)
app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Serve Three.js and Cannon-es directly from node_modules so the game works 100% locally with zero CDN dependency
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use('/vendor/cannon-es', express.static(path.join(__dirname, 'node_modules/cannon-es/dist')));
app.use(express.static(path.join(__dirname, 'public')));

// REST API for health, persistent profiles, and leaderboards
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    game: "DON'T DROP IT",
    version: 'v8',
    activeRooms: roomManager.rooms.size,
    uptimeSec: Math.round(process.uptime())
  });
});

app.get('/api/rooms', (req, res) => {
  const mode = typeof req.query.mode === 'string' ? req.query.mode : 'any';
  const matchType = typeof req.query.matchType === 'string' ? req.query.matchType : 'any';
  res.json({ ok: true, rooms: roomManager.listPublicRooms(mode, matchType) });
});

app.get('/api/profile/:id', async (req, res) => {
  const profile = await storage.getProfile(req.params.id);
  res.json({ ok: true, profile });
});

app.post('/api/profile/:id', async (req, res) => {
  const saved = await storage.saveProfile(req.params.id, req.body || {});
  res.json({ ok: true, profile: saved });
});

app.get('/api/leaderboard/:mode', async (req, res) => {
  const entries = await storage.getLeaderboard(req.params.mode);
  res.json({ ok: true, entries });
});

app.post('/api/leaderboard/:mode', async (req, res) => {
  const entries = await storage.recordLeaderboard(req.params.mode, req.body || {});
  res.json({ ok: true, entries });
});

function safeObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

// Socket.IO Multiplayer Events
io.on('connection', (socket) => {
  socket.on('room:create', (payload, cb) => {
    const res = roomManager.createRoom(socket, safeObj(payload));
    if (typeof cb === 'function') cb({ ok: true, code: res.room.code, token: res.token });
  });

  socket.on('room:join', (payload, cb) => {
    const res = roomManager.joinRoom(socket, safeObj(payload));
    if (typeof cb === 'function') {
      cb(res.error
        ? { ok: false, error: res.error }
        : { ok: true, code: res.room.code, token: res.token, reconnected: Boolean(res.reconnected) });
    }
  });

  socket.on('room:rejoin', (payload, cb) => {
    const p = safeObj(payload);
    const res = roomManager.rejoinRoom(socket, p);
    console.info(`[MP] room:rejoin socket=${socket.id} room=${p.code || 'none'} result=${res.error ? `FAILED(${res.error})` : `OK(${res.status})`}`);
    if (typeof cb === 'function') {
      cb(res.error
        ? { ok: false, error: res.error }
        : { ok: true, code: res.room.code, token: res.token, reconnected: true, status: res.status });
    }
  });

  socket.on('room:quick_match', (payload, cb) => {
    const res = roomManager.quickMatch(socket, safeObj(payload));
    if (typeof cb === 'function') {
      cb({ ok: true, code: res.room.code, token: res.token, matched: res.matched });
    }
  });

  socket.on('room:list_public', (payload, cb) => {
    const p = safeObj(payload);
    const mode = typeof p.mode === 'string' ? p.mode : 'any';
    const matchType = typeof p.matchType === 'string' ? p.matchType : 'any';
    if (typeof cb === 'function') {
      cb({ ok: true, rooms: roomManager.listPublicRooms(mode, matchType) });
    }
  });

  socket.on('room:leave', () => {
    roomManager.leaveRoom(socket, { intentional: true });
  });

  socket.on('lobby:ready', (payload) => {
    const { ready } = safeObj(payload);
    roomManager.setReady(socket, ready);
  });

  socket.on('lobby:swap_team', (payload) => {
    const { playerId } = safeObj(payload);
    roomManager.swapTeam(socket, typeof playerId === 'string' ? playerId : null);
  });

  socket.on('lobby:settings', (settings) => {
    roomManager.updateSettings(socket, safeObj(settings));
  });

  socket.on('lobby:start', (opts, cb) => {
    const res = roomManager.startMatch(socket, safeObj(opts));
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:input', (input) => {
    roomManager.handleInput(socket, input);
  });

  socket.on('game:grab', () => {
    roomManager.handleGrab(socket);
  });

  socket.on('game:slide', () => {
    roomManager.handleSlide(socket);
  });

  socket.on('game:vehicle', () => {
    roomManager.handleVehicleToggle(socket);
  });

  socket.on('game:powerup', () => {
    roomManager.handleUsePowerUp(socket);
  });

  socket.on('game:punch', () => {
    roomManager.handlePunch(socket);
  });

  socket.on('game:rps_select', (payload, cb) => {
    const res = roomManager.handleRpsSelect(socket, safeObj(payload));
    if (typeof cb === 'function') cb(res || { ok: false, error: 'Selection rejected.' });
  });

  socket.on('game:attack', () => {
    roomManager.handlePunch(socket);
  });

  socket.on('game:weapon_switch', (payload) => {
    const p = safeObj(payload);
    roomManager.handleWeaponSwitch(socket, p.weapon ?? null);
  });

  socket.on('game:respawn_checkpoint', () => {
    roomManager.handleCheckpointRespawn(socket);
  });

  socket.on('game:restart', (...args) => {
    const cb = args.find((a) => typeof a === 'function');
    const res = roomManager.restartMatch(socket);
    if (cb) cb(res || { ok: false, error: 'Restart not permitted.' });
  });

  socket.on('game:next_sublevel', (...args) => {
    const cb = args.find((a) => typeof a === 'function');
    const res = roomManager.nextSubLevel(socket);
    if (cb) cb(res || { ok: false, error: 'Level change not permitted.' });
  });

  socket.on('game:return_lobby', () => {
    roomManager.returnToLobby(socket);
  });

  socket.on('net:ping', (payload, cb) => {
    const clientTs = Number(payload?.ts) || Date.now();
    const res = { clientTs, serverTs: Date.now() };
    if (typeof cb === 'function') cb(res);
    else socket.emit('net:pong', res);
  });

  socket.on('disconnect', () => {
    roomManager.leaveRoom(socket, { intentional: false });
  });
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[DON'T DROP IT] Server v8 running at http://localhost:${PORT}`);
});
