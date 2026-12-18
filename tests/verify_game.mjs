import { spawn } from 'child_process';
import assert from 'assert';
import * as CANNON from 'cannon-es';
import { io as Client } from 'socket.io-client';
import { PhysicsEngine } from '../public/js/PhysicsEngine.js';
import { LevelManager } from '../public/js/levels/LevelManager.js';
import { NetworkState } from '../public/js/multiplayer/NetworkState.js';
import { GrandpaSleepSystem } from '../public/js/objects/Grandpa.js';
import { createObjectPhysicsBody } from '../public/js/objects/ObjectFactory.js';
import { StabilitySystem } from '../public/js/physics/StabilitySystem.js';
import { GameCamera } from '../public/js/Camera.js';
import { TournamentManager, LEVEL_POOLS } from '../server/TournamentManager.js';
import { RoomManager, ROOM_STATES } from '../server/RoomManager.js';
import { AuthoritativeSimulation } from '../server/AuthoritativeSimulation.js';
import { RpsShowdownController, evaluateRpsOutcome } from '../public/js/levels/RockPaperScissors.js';

const PORT = 3199;
const URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const s = Client(URL, { transports: ['websocket'], reconnection: false });
    const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    s.on('connect', () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

/**
 * Lightweight in-memory Socket.IO mock for deterministic RoomManager 7-state machine stress tests.
 */
function createMockIoAndSockets() {
  const emitted = [];
  const io = {
    to(roomCode) {
      return {
        emit(event, payload) {
          emitted.push({ roomCode, event, payload });
        }
      };
    }
  };
  const mkSocket = (id) => ({
    id,
    events: [],
    join() {},
    leave() {},
    emit(event, payload) {
      this.events.push({ event, payload });
    }
  });
  return { io, emitted, mkSocket };
}

async function runTests() {
  console.log("=== DON'T DROP IT v8 — AUTOMATED REGRESSION & 4-CLIENT VERIFICATION ===\n");

  // =========================================================================
  // [1/26] NetworkState SLERP, RoundId Filtering & Monotonic Sequence
  // =========================================================================
  console.log('[1/26] Verifying NetworkState SLERP, RoundId Filtering & Monotonic Seq...');
  const qMid = NetworkState.slerpQuat([0, 0, 0, 1], [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)], 0.5);
  assert(Math.abs(Math.hypot(...qMid) - 1) < 0.001, 'SLERP quaternion must be unit length');
  assert(qMid[1] > 0.3 && qMid[1] < 0.45, 'SLERP midpoint y component should be ~0.383');

  const nsGuard = new NetworkState();
  nsGuard.setRoundId('R1');
  assert.strictEqual(nsGuard.pushSnapshot({ roundId: 'R1', seq: 1, t: 1000, players: [] }), true);
  assert.strictEqual(nsGuard.pushSnapshot({ roundId: 'R1', seq: 1, t: 1050, players: [] }), false, 'Duplicate seq must be dropped');
  assert.strictEqual(nsGuard.pushSnapshot({ roundId: 'R0_OLD', seq: 99, t: 1100, players: [] }), false, 'Stale roundId snapshot must be dropped');
  nsGuard.setRoundId('R2');
  assert.strictEqual(nsGuard.pushSnapshot({ roundId: 'R1', seq: 2, t: 1200, players: [] }), false, 'Previous round snapshot must be dropped after round switch');
  assert.strictEqual(nsGuard.pushSnapshot({ roundId: 'R2', seq: 1, t: 1250, players: [] }), true, 'New round seq=1 must be accepted after setRoundId');
  console.log('   ✔ Passed NetworkState SLERP, RoundId & Sequence checks!');

  // =========================================================================
  // [2/26] TournamentManager Shuffling (All Pools), Idempotency & Sudden Death
  // =========================================================================
  console.log('[2/26] Verifying TournamentManager Shuffling Across All Pools, Idempotency & Sudden Death...');
  for (const poolName of Object.keys(LEVEL_POOLS)) {
    const poolLen = LEVEL_POOLS[poolName].length;
    const tPool = new TournamentManager({ totalRounds: 5, levelPool: poolName, seed: 4242 });
    assert.strictEqual(tPool.playlist.length, 5, `Pool ${poolName} must produce 5 rounds`);
    const firstBatch = tPool.playlist.slice(0, Math.min(5, poolLen)).map((r) => r.mode);
    assert.strictEqual(new Set(firstBatch).size, firstBatch.length, `Pool ${poolName} must not repeat before exhausting pool`);
    for (const r of tPool.playlist) {
      assert(LEVEL_POOLS[poolName].includes(r.mode), `Mode ${r.mode} must belong to pool ${poolName}`);
      assert(typeof r.roundId === 'string' && r.roundId.length > 4, 'Every round config must have a unique roundId');
    }
  }

  const tm = new TournamentManager({ totalRounds: 5, levelPool: 'mixed', seed: 777 });
  const initialPlaylistSnapshot = tm.playlist.map((r) => `${r.roundId}:${r.mode}`);
  for (let i = 0; i < 5; i++) {
    const rc = tm.nextRoundConfig();
    const res1 = tm.recordRoundResult(rc, {
      red: { completed: true, durability: 90, avgStability: 85, finishTimeSec: 50, drops: 0 },
      blue: { completed: true, durability: 90, avgStability: 85, finishTimeSec: 50, drops: 0 }
    });
    const scoreAfterFirst = { ...tm.scores };
    // Duplicate recording for same round MUST be idempotent!
    const resDup = tm.recordRoundResult(rc, {
      red: { completed: true, durability: 90, avgStability: 85, finishTimeSec: 50, drops: 0 },
      blue: { completed: true, durability: 90, avgStability: 85, finishTimeSec: 50, drops: 0 }
    });
    assert.strictEqual(resDup.duplicate, true, 'Duplicate recordRoundResult must be flagged and ignored');
    assert.deepStrictEqual(tm.scores, scoreAfterFirst, 'Duplicate recordRoundResult must NOT double-score');
    assert(!res1.duplicate);
  }
  assert.deepStrictEqual(
    tm.playlist.map((r) => `${r.roundId}:${r.mode}`),
    initialPlaylistSnapshot,
    'Playlist must remain immutable throughout the championship'
  );
  const sd = tm.nextRoundConfig();
  assert(sd && sd.isSuddenDeath === true, 'Tied championship must trigger Sudden Death round');
  tm.recordRoundResult(sd, {
    red: { completed: true, durability: 100, avgStability: 95, finishTimeSec: 40, drops: 0 },
    blue: { completed: false, progress: 60, durability: 40, avgStability: 50, drops: 2, failed: true }
  });
  const finalSum = tm.getFinalSummary();
  assert.strictEqual(finalSum.winner, 'red');
  assert(finalSum.awards.bestPerformance.score > 0);
  assert(finalSum.awards.mostCoordinated.avgStability > 0);
  console.log('   ✔ Passed TournamentManager Shuffling, Idempotency & Sudden Death!');

  // =========================================================================
  // [3/26] Grandpa Physics Repair Audit (Unit + Stretcher Physics)
  // =========================================================================
  console.log('[3/26] Auditing Grandpa Physics (Velocity Tracking, Tilt Smoothing, Bounded Thrashing)...');
  const gpPhys = new PhysicsEngine();
  const { body: stretcher } = createObjectPhysicsBody(gpPhys, 'grandpa', [0, 1.35, -3]);
  const gp = new GrandpaSleepSystem();
  const stabSys = new StabilitySystem();

  // 3a. Initial non-zero velocity on frame 1 must NOT cause a fake jerk spike
  stretcher.velocity.set(0, 0, -5);
  gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 100, tiltDegrees: 0, elapsed: 2.5 });
  stabSys.update(1 / 60, stretcher, { carrierCount: 1 });
  assert(gp.sleepMeter >= 99.5, `Frame-1 velocity should not drain sleep meter (got ${gp.sleepMeter})`);
  assert(stabSys.stability >= 99.5, `Frame-1 velocity should not drain stability (got ${stabSys.stability})`);

  // 3b. Single-frame contact jitter (65 deg spike for 1 frame) must NOT falsely dump Grandpa
  const jitterRes = gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 90, tiltDegrees: 65, elapsed: 3.0 });
  assert.strictEqual(jitterRes.grandpaFellOff, false, 'Single-frame tilt jitter must NOT falsely dump Grandpa');

  // 3c. Wake-up thrashing must bound angular velocity & returning to sleep must NOT spike accel
  gp.sleepMeter = 1;
  gp.registerImpact(5.0, Date.now() + 1000);
  gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 80, tiltDegrees: 5, elapsed: 3.5 });
  assert.strictEqual(gp.isAwake, true, 'Grandpa should wake up when sleepMeter hits 0');
  for (let i = 0; i < 60; i++) {
    stretcher.velocity.set(Math.sin(i * 0.1) * 4, 0, -4);
    stretcher.angularVelocity.set(2.5, 2.5, 2.5);
    gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 80, tiltDegrees: 8, elapsed: 4.0 + i / 60 });
    assert(stretcher.angularVelocity.length() <= 3.05, `Wake-up thrashing angularVelocity must be bounded (got ${stretcher.angularVelocity.length()})`);
  }
  // Expire awake timer while moving steadily at -4 m/s
  gp.awakeTimer = 0.01;
  gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 85, tiltDegrees: 4, elapsed: 9.0 });
  assert.strictEqual(gp.isAwake, false, 'Grandpa should return to light sleep');
  const sleepRightAfterReturn = gp.sleepMeter;
  gp.update(1 / 60, stretcher, { carrierCount: 1, stability: 85, tiltDegrees: 4, elapsed: 9.02 });
  assert(gp.sleepMeter >= sleepRightAfterReturn - 0.5, 'Returning to sleep must NOT trigger a stale-velocity acceleration spike');

  // 3d. Sustained severe tilt (> 38 deg for > 1.2s) MUST still roll Grandpa off (real challenge preserved!)
  const gpTilt = new GrandpaSleepSystem();
  for (let i = 0; i < 90; i++) {
    gpTilt.update(1 / 60, stretcher, { carrierCount: 1, stability: 40, tiltDegrees: 48, elapsed: 3.0 + i / 60 });
  }
  assert.strictEqual(gpTilt.grandpaFellOff, true, 'Sustained 48-degree tilt must still cause Grandpa to roll off');

  // 3e. syncVelocity on respawn resets cleanly
  gp.syncVelocity(stretcher);
  assert.strictEqual(gp.smoothedTilt, 0);
  console.log('   ✔ Passed Grandpa Physics Repair Audit!');

  // =========================================================================
  // [4/26] Server 7-State Machine & Race Condition Stress Test (RoomManager)
  // =========================================================================
  console.log('[4/26] Testing RoomManager 7-State Machine, Duplicate Finish Guard & Stale Timer Immunity...');
  const { io: mockIo, emitted: mockEmitted, mkSocket } = createMockIoAndSockets();
  const rm = new RoomManager(mockIo, null, { countdownStepMs: 40, intermissionSeconds: 2 });
  const s1 = mkSocket('p1');
  const s2 = mkSocket('p2');
  const s3 = mkSocket('p3');
  const s4 = mkSocket('p4');
  const rCreated = rm.createRoom(s1, { name: 'Red1', matchType: 'championship', totalRounds: 3, levelPool: 'carrying' });
  const rCode = rCreated.room.code;
  rm.joinRoom(s2, { code: rCode, name: 'Blue1' });
  rm.joinRoom(s3, { code: rCode, name: 'Red2' });
  rm.joinRoom(s4, { code: rCode, name: 'Blue2' });
  rm.setReady(s2, true);
  rm.setReady(s3, true);
  rm.setReady(s4, true);

  const roomObj = rm.rooms.get(rCode);
  assert.strictEqual(roomObj.status, ROOM_STATES.LOBBY);

  // Host MUST also ready up — unready host must be rejected!
  const unreadyHostStart = rm.startMatch(s1, { skipCountdown: false });
  assert(unreadyHostStart.error, 'Unready host must NOT be allowed to start championship');
  rm.setReady(s1, true);
  const startOk = rm.startMatch(s1, { skipCountdown: false });
  assert.strictEqual(startOk.ok, true);
  assert.strictEqual(roomObj.status, ROOM_STATES.COUNTDOWN, 'Must enter COUNTDOWN state');

  // Wait for 3-tick countdown (3 * 40ms) -> Round 1 PLAYING
  await sleep(220);
  assert.strictEqual(roomObj.status, ROOM_STATES.PLAYING, 'Must transition to PLAYING after countdown');
  const r1Sim = roomObj.simulation;
  const r1Id = roomObj.currentRoundId;
  assert(r1Sim && r1Id, 'Round 1 simulation and roundId must exist');

  // Client nextSubLevel during championship MUST be ignored!
  rm.nextSubLevel(s1);
  assert.strictEqual(roomObj.currentRoundId, r1Id, 'Client nextSubLevel must NEVER hijack championship');

  // Finish Round 1 + fire a duplicate finish immediately
  r1Sim._finalizeMatch(true, 'TEST R1 COMPLETE');
  rm._handleRoundEnd(roomObj, r1Sim, r1Id, { victory: true, score: 100, mode: roomObj.mode, timeSec: 10 }, [...roomObj.players.values()]);
  assert.strictEqual(roomObj.status, ROOM_STATES.INTERMISSION, 'Must transition PLAYING -> ROUND_FINISHING -> ROUND_RESULTS -> INTERMISSION');
  assert.strictEqual(roomObj.tournament.roundHistory.length, 1, 'Duplicate finish must NOT double-score Round 1');
  assert.strictEqual(roomObj.simulation, null, 'Finished simulation must be stopped & cleared during intermission');

  // Wait for 2-tick intermission -> Round 2 PLAYING
  await sleep(160);
  assert.strictEqual(roomObj.status, ROOM_STATES.PLAYING, 'Must auto-launch Round 2 after intermission');
  const r2Sim = roomObj.simulation;
  const r2Id = roomObj.currentRoundId;
  assert.notStrictEqual(r2Id, r1Id, 'Round 2 must have a distinct roundId');

  // Stale Round 1 callback arriving during Round 2 MUST be completely ignored!
  rm._handleRoundEnd(roomObj, r1Sim, r1Id, { victory: false, score: 0, mode: 'glass_run', timeSec: 99 }, [...roomObj.players.values()]);
  assert.strictEqual(roomObj.status, ROOM_STATES.PLAYING, 'Stale Round 1 callback must NOT disturb Round 2');
  assert.strictEqual(roomObj.currentRoundId, r2Id);
  assert.strictEqual(roomObj.tournament.roundHistory.length, 1);

  // Finish Round 2 -> Intermission -> Round 3
  r2Sim._finalizeMatch(true, 'TEST R2 COMPLETE');
  assert.strictEqual(roomObj.status, ROOM_STATES.INTERMISSION);
  assert.strictEqual(roomObj.tournament.roundHistory.length, 2);

  await sleep(160);
  assert.strictEqual(roomObj.status, ROOM_STATES.PLAYING, 'Must auto-launch Round 3');
  const r3Sim = roomObj.simulation;
  const r3Id = roomObj.currentRoundId;
  assert.notStrictEqual(r3Id, r2Id);

  // Ensure unequal scores on Round 3 so championship finishes cleanly (no sudden death)
  if (r3Sim.teamObjectives.red) r3Sim.teamObjectives.red.status = 'completed';
  if (r3Sim.teamObjectives.blue) r3Sim.teamObjectives.blue.status = 'failed';
  r3Sim._finalizeMatch(true, 'TEST R3 COMPLETE');
  assert.strictEqual(roomObj.status, ROOM_STATES.CHAMPIONSHIP_RESULTS, 'Must reach CHAMPIONSHIP_RESULTS after final round');
  assert.strictEqual(roomObj.tournament.finished, true);
  assert(mockEmitted.some((e) => e.event === 'tournament:final_results'), 'Must emit tournament:final_results');

  // Rematch starts a brand-new championship cleanly
  rm.restartMatch(s1);
  assert.strictEqual(roomObj.status, ROOM_STATES.PLAYING, 'Rematch must start new championship Round 1');
  assert.strictEqual(roomObj.tournament.currentRound, 1);
  rm.returnToLobby(s1);
  assert.strictEqual(roomObj.status, ROOM_STATES.LOBBY);
  assert.strictEqual(roomObj.simulation, null);
  console.log('   ✔ Passed 7-State Machine, Duplicate Finish Guard & Stale Callback Immunity!');

  // =========================================================================
  // [5/26] All 14 Levels Physics, NaN/Infinity, Bounds & Cleanup Audit
  // =========================================================================
  console.log('[5/26] Auditing All 14 Levels (Load, 20-Frame Step, Zero NaN/Inf, Full Cleanup)...');
  const allModes = [
    'glass_run', 'pizza_panic', 'grandpa_express', 'giant_noodles',
    'protect_donut', 'car_race', 'protect_grandpa', 'endless_climb',
    'toilet_paper_delivery', 'subway_surfer', 'random_chaos',
    'mini_militia', 'pig_race', 'rps_showdown'
  ];
  const mockPlayers = [
    { id: 'r1', name: 'Red1', team: 'red', cosmetics: {} },
    { id: 'b1', name: 'Blue1', team: 'blue', cosmetics: {} },
    { id: 'r2', name: 'Red2', team: 'red', cosmetics: {} },
    { id: 'b2', name: 'Blue2', team: 'blue', cosmetics: {} }
  ];
  for (const m of allModes) {
    const sim = new AuthoritativeSimulation('AUDT', m, 'normal', mockPlayers, {}, { dualTeam: true, seed: 42, roundId: `audit_${m}` });
    for (let f = 0; f < 20; f++) {
      sim._stepFixed(1 / 60, Date.now() + f * 16);
    }
    const snap = sim.getSnapshot();
    assert.strictEqual(snap.roundId, `audit_${m}`);
    assert.strictEqual(snap.players.length, 4, `Mode ${m} must spawn all 4 players`);
    for (const p of snap.players) {
      assert(p.p.every((v) => Number.isFinite(v)), `Non-finite player pos in ${m}`);
    }
    if (snap.cargo) {
      assert(snap.cargo.p.every((v) => Number.isFinite(v)), `Non-finite cargo pos in ${m}`);
    }
    // Verify zone bounds
    for (const sz of sim.levelData.slipperyZones || []) {
      assert(sz.bounds && typeof sz.bounds.minX === 'number', `Missing slipperyZone.bounds in ${m}`);
    }
    for (const wz of sim.levelData.windZones || []) {
      assert(wz.bounds && typeof wz.bounds.minX === 'number', `Missing windZone.bounds in ${m}`);
    }
    for (const wz of sim.levelData.waterZones || []) {
      assert(wz.bounds && typeof wz.bounds.minX === 'number' && typeof wz.surfaceY === 'number', `Bad waterZone in ${m}`);
    }
    // Verify 100% cleanup on stop()
    sim.stop();
    assert.strictEqual(sim.physics.world.bodies.length, 0, `Mode ${m} leaked physics bodies after stop()`);
  }
  console.log('   ✔ Passed All 14 Levels Physics, NaN/Inf & Full Cleanup Audit!');

  // =========================================================================
  // Live Socket.IO Server Tests (Suites 6–12)
  // =========================================================================
  const serverProc = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Server startup timeout')), 8000);
    serverProc.stdout.on('data', (buf) => {
      if (buf.toString().includes('Server v8 running')) {
        clearTimeout(t);
        resolve();
      }
    });
    serverProc.stderr.on('data', (buf) => process.stderr.write(buf));
  });

  const clients = [];
  try {
    const healthRes = await fetch(`${URL}/api/health`).then((r) => r.json());
    assert.strictEqual(healthRes.ok, true);
    assert.strictEqual(healthRes.version, 'v8');

    // [6/26] Room Lifecycle, 4-Player Cap, Invalid Codes & Readiness
    console.log('[6/26] Testing Live Room Lifecycle, 4-Player Cap, Invalid Codes & Readiness...');
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();
    const c4 = await connectClient();
    const c5 = await connectClient();
    clients.push(c1, c2, c3, c4, c5);

    const created = await emitAck(c1, 'room:create', { name: 'HostRed1', mode: 'glass_run', matchType: 'versus' });
    assert(created.ok && /^[A-Z0-9]{4}$/.test(created.code) && created.token, 'Room creation failed');
    const code = created.code;

    const badJoin = await emitAck(c2, 'room:join', { code: 'ZZZZ', name: 'Bad' });
    assert.strictEqual(badJoin.ok, false, 'Invalid room code should be rejected');

    const j2 = await emitAck(c2, 'room:join', { code, name: 'Blue1' });
    const j3 = await emitAck(c3, 'room:join', { code, name: 'Red2' });
    const j4 = await emitAck(c4, 'room:join', { code, name: 'Blue2' });
    assert(j2.ok && j3.ok && j4.ok, 'Players 2-4 should join cleanly');

    const j5 = await emitAck(c5, 'room:join', { code, name: 'FifthPlayer' });
    assert.strictEqual(j5.ok, false, '5th player must be rejected (max 4)');

    assert((await emitAck(c2, 'lobby:start', { skipCountdown: true })).error, 'Non-host start must be rejected');
    assert((await emitAck(c1, 'lobby:start', { skipCountdown: true })).error, 'Start must require non-host readiness');

    c2.emit('lobby:ready', { ready: true });
    c3.emit('lobby:ready', { ready: true });
    c4.emit('lobby:ready', { ready: true });
    await sleep(120);
    // Verify unready host is rejected over live Socket.IO
    const badHostStart = await emitAck(c1, 'lobby:start', { skipCountdown: true });
    assert(badHostStart.error, 'Live server must reject start when host is not ready');
    c1.emit('lobby:ready', { ready: true });
    await sleep(80);
    console.log('   ✔ Passed Live Room Lifecycle, 4P Cap & Readiness!');

    // [7/26] Dual-Team Independent Objectives
    console.log('[7/26] Testing Live 4-Client Dual-Team (2 Red vs 2 Blue) Independent Objectives...');
    const startedPromise = new Promise((res) => c1.once('game:started', res));
    const startRes = await emitAck(c1, 'lobby:start', { skipCountdown: true });
    assert.strictEqual(startRes.ok, true);
    const initPayload = await startedPromise;
    assert.strictEqual(initPayload.dualTeam, true, '4P Versus match must enable dualTeam');
    assert(typeof initPayload.roundId === 'string' && initPayload.roundId.length > 0, 'Init payload must include roundId');

    const snaps = [];
    c1.on('game:snapshot', (s) => snaps.push(s));
    await sleep(350);
    assert(snaps.length >= 3, 'Should receive 20Hz snapshots');
    const firstSnap = snaps[0];
    const lastSnap = snaps[snaps.length - 1];
    assert(lastSnap.seq > firstSnap.seq, 'Snapshot sequence numbers must increase monotonically');
    assert.strictEqual(lastSnap.roundId, initPayload.roundId, 'Snapshots must match active roundId');
    assert(lastSnap.teamCargos?.red && lastSnap.teamCargos?.blue, 'Both Red & Blue cargos must exist in snapshot');
    assert(lastSnap.teamCargos.red.p[0] < 0 && lastSnap.teamCargos.blue.p[0] > 0, 'Red and Blue cargos must spawn on distinct sides');

    const redStartZ = lastSnap.teamCargos.red.p[2];
    const blueStartZ = lastSnap.teamCargos.blue.p[2];
    c1.emit('game:grab');
    c3.emit('game:grab');
    await sleep(80);
    for (let i = 0; i < 10; i++) {
      c1.emit('game:input', { moveX: 0, moveZ: -1, jump: false, sprint: true, yaw: Math.PI });
      c3.emit('game:input', { moveX: 0, moveZ: -1, jump: false, sprint: true, yaw: Math.PI });
      await sleep(35);
    }
    const afterSnap = snaps[snaps.length - 1];
    assert(afterSnap.teamCargos.red.p[2] < redStartZ - 0.1, 'Red cargo should physically move forward when Red team carries');
    assert(Math.abs(afterSnap.teamCargos.blue.p[2] - blueStartZ) < 0.25, 'Blue cargo must remain independent of Red team carrying');
    console.log('   ✔ Passed Live 4-Client Dual-Team Physics & Independent Carry!');

    // [8/26] Live 4-Client Shuffled Championship Sync
    console.log('[8/26] Testing Live 4-Client Fall Guys Shuffled Championship Room & Sync...');
    const ch1 = await connectClient();
    const ch2 = await connectClient();
    const ch3 = await connectClient();
    const ch4 = await connectClient();
    clients.push(ch1, ch2, ch3, ch4);

    const chCreate = await emitAck(ch1, 'room:create', { name: 'ChampR1', matchType: 'championship', totalRounds: 3, levelPool: 'mixed' });
    assert(chCreate.ok);
    const chCode = chCreate.code;
    assert((await emitAck(ch2, 'room:join', { code: chCode, name: 'ChampB1' })).ok);
    assert((await emitAck(ch3, 'room:join', { code: chCode, name: 'ChampR2' })).ok);
    assert((await emitAck(ch4, 'room:join', { code: chCode, name: 'ChampB2' })).ok);
    ch1.emit('lobby:ready', { ready: true });
    ch2.emit('lobby:ready', { ready: true });
    ch3.emit('lobby:ready', { ready: true });
    ch4.emit('lobby:ready', { ready: true });
    await sleep(100);

    const starts = [ch1, ch2, ch3, ch4].map((c) => new Promise((res) => c.once('game:started', res)));
    assert.strictEqual((await emitAck(ch1, 'lobby:start', { skipCountdown: true })).ok, true);
    const allInits = await Promise.all(starts);
    for (let i = 1; i < 4; i++) {
      assert.strictEqual(allInits[i].roundId, allInits[0].roundId, 'All 4 clients must receive identical roundId');
      assert.strictEqual(allInits[i].mode, allInits[0].mode, 'All 4 clients must receive identical shuffled level mode');
      assert.strictEqual(allInits[i].seed, allInits[0].seed, 'All 4 clients must receive identical level seed');
    }
    // Verify client nextSubLevel is ignored during live championship
    ch1.emit('game:next_sublevel');
    await sleep(150);
    const chSnap = await new Promise((res) => ch1.once('game:snapshot', res));
    assert.strictEqual(chSnap.roundId, allInits[0].roundId, 'Championship round must NOT be hijacked by client next_sublevel');
    console.log('   ✔ Passed Live 4-Client Shuffled Championship Sync!');

    // [9/26] Mode-Based Weapon Gating + Mini Militia 5-Weapon Sync
    console.log('[9/26] Testing Pan-Only Gating in Glass Run + Mini Militia 5-Weapon Rapid Switching...');
    const glassWeaponEvs = [];
    c1.on('game:event', (ev) => {
      if (ev.type === 'weapon_switch' && ev.playerId === c1.id) glassWeaponEvs.push(ev);
    });
    c1.emit('game:weapon_switch', { weapon: 'blaster' });
    c1.emit('game:weapon_switch', { weapon: 'bazooka' });
    c1.emit('game:weapon_switch', { weapon: 'invalid_nuke_999' });
    await sleep(120);
    assert.strictEqual(glassWeaponEvs.length, 0, 'Glass Run must strictly reject non-Pan weapons');

    const cMM = await connectClient();
    clients.push(cMM);
    const mmRoom = await emitAck(cMM, 'room:create', { name: 'Commando1', mode: 'mini_militia', matchType: 'practice' });
    assert(mmRoom.ok);
    const mmStarted = new Promise((res) => cMM.once('game:started', res));
    cMM.emit('lobby:ready', { ready: true }); await sleep(50);
    const startAck_cMM = await emitAck(cMM, 'lobby:start', { skipCountdown: true });
    assert.strictEqual(startAck_cMM.ok, true);
    await mmStarted;

    const netState = new NetworkState();
    const weaponEvents = [];
    cMM.on('game:event', (ev) => {
      if (ev.type === 'weapon_switch' && ev.playerId === cMM.id) {
        weaponEvents.push(ev);
        netState.applyWeaponSwitch(ev.playerId, ev.weapon, ev.weaponSeq);
      }
    });
    const seqWeapons = ['ak47', 'sniper', 'bazooka', 'shotgun', 'pan'];
    for (const w of seqWeapons) {
      cMM.emit('game:weapon_switch', { weapon: w });
      await sleep(30);
    }
    cMM.emit('game:weapon_switch', { weapon: 'invalid_nuke_999' });
    await sleep(120);
    assert.strictEqual(weaponEvents.length, 5);
    assert.deepStrictEqual(weaponEvents.map((e) => e.weapon), seqWeapons);
    netState.pushSnapshot({ seq: 1, t: Date.now(), players: [{ id: cMM.id, p: [0, 1, 0], yaw: 0, weapon: 'ak47', weaponSeq: 1 }] });
    assert.strictEqual(netState.getInterpolatedState().players[0].weapon, 'pan', 'NetworkState must never roll back weapon');
    console.log('   ✔ Passed Weapon Gating & 5-Weapon Rapid Switching!');

    // [10/26] Input Validation & Anti-NaN Security
    console.log('[10/26] Testing Input Validation & Anti-NaN Security...');
    c1.emit('game:input', { moveX: NaN, moveZ: Infinity, yaw: NaN });
    c1.emit('game:input', { moveX: 9999, moveZ: -9999, yaw: 99999 });
    c1.emit('game:input', null);
    await sleep(150);
    const secSnap = snaps[snaps.length - 1];
    const p1 = secSnap.players.find((p) => p.id === c1.id);
    assert(p1 && p1.p.every((v) => Number.isFinite(v)), 'Player coordinates must remain finite after malformed inputs');
    console.log('   ✔ Passed Input Sanitization & Security!');

    // [11/26] Mid-Match Disconnect & Token-Based Reconnection
    console.log('[11/26] Testing Mid-Match Disconnect & Token-Based Automatic Reconnection...');
    const p2Token = j2.token;
    c2.disconnect();
    await sleep(180);

    const c2Reconn = await connectClient();
    clients.push(c2Reconn);
    assert.strictEqual((await emitAck(c2Reconn, 'room:rejoin', { code, token: 'fake_invalid_token_12345' })).ok, false);
    const goodRejoin = await emitAck(c2Reconn, 'room:rejoin', { code, token: p2Token });
    assert.strictEqual(goodRejoin.ok, true, 'Valid token must reconnect player cleanly');
    assert.strictEqual(goodRejoin.reconnected, true);
    assert.strictEqual(goodRejoin.status, ROOM_STATES.PLAYING, 'Match must remain in PLAYING state without resetting');
    console.log('   ✔ Passed Mid-Match Reconnection & Token Security!');

    // [12/26] Subway Surfer Slide/Clamp/No-Auto-Win, Toilet Paper, Pig Race & Duplicate-Tab Join
    console.log('[12/26] Testing Subway Surfer, Toilet Paper, Pig Race & Duplicate-Tab Join...');
    const cSub = await connectClient();
    clients.push(cSub);
    const subRoom = await emitAck(cSub, 'room:create', { name: 'Runner1', mode: 'subway_surfer', matchType: 'practice' });
    assert(subRoom.ok);
    const subStarted = new Promise((res) => cSub.once('game:started', res));
    cSub.emit('lobby:ready', { ready: true }); await sleep(50);
    const startAck_cSub = await emitAck(cSub, 'lobby:start', { skipCountdown: true });
    assert.strictEqual(startAck_cSub.ok, true);
    await subStarted;

    let latestSubSnap = null;
    cSub.on('game:snapshot', (s) => { latestSubSnap = s; });
    const slideEv = new Promise((res) => cSub.on('game:event', (ev) => { if (ev.type === 'player_slide') res(ev); }));
    cSub.emit('game:slide');
    assert.strictEqual((await slideEv).type, 'player_slide');
    await sleep(500);
    assert(latestSubSnap && latestSubSnap.status === 'running', 'Subway Surfer must NEVER auto-win');
    for (let i = 0; i < 12; i++) {
      cSub.emit('game:input', { moveX: 1, moveZ: -1, jump: false, sprint: true, yaw: Math.PI });
      await sleep(25);
    }
    await sleep(80);
    assert(latestSubSnap && Math.abs(latestSubSnap.players[0].p[0]) <= 4.65, 'Subway Surfer lateral clamp must hold');

    const cDup = await connectClient();
    clients.push(cDup);
    const dupJoin = await emitAck(cDup, 'room:join', { code: subRoom.code, name: 'Tab2Player', token: subRoom.token });
    assert.strictEqual(dupJoin.ok, true);
    assert.notStrictEqual(dupJoin.token, subRoom.token);

    const cPig = await connectClient();
    clients.push(cPig);
    const pigRoom = await emitAck(cPig, 'room:create', { name: 'PigRider1', mode: 'pig_race', matchType: 'practice' });
    assert(pigRoom.ok);
    const pigStarted = new Promise((res) => cPig.once('game:started', res));
    cPig.emit('lobby:ready', { ready: true }); await sleep(50);
    const startAck_cPig = await emitAck(cPig, 'lobby:start', { skipCountdown: true });
    assert.strictEqual(startAck_cPig.ok, true);
    await pigStarted;
    const pigSnap = await new Promise((res) => cPig.once('game:snapshot', res));
    assert.strictEqual(pigSnap.players[0].driving, true, 'Pig Race player must start seated on a pig');
    console.log('   ✔ Passed Subway Surfer, Pig Race & Duplicate-Tab Join!');

    // [13/26] Strict 4-Player Lobby Permissions, MatchType Isolation, Host Transfer, Countdown Cancel & 5th Player Reject
    console.log('[13/26] Testing Strict Lobby Permissions, MatchType Isolation, Host Transfer & Countdown Cancel...');
    {
      const fakeIo = { to: () => ({ emit: () => {} }) };
      const rmStrict = new RoomManager(fakeIo, null, { countdownStepMs: 80, intermissionSeconds: 0.1 });
      const mkSock = (id) => ({ id, join: () => {}, leave: () => {}, emit: () => {} });
      const p1 = mkSock('sp1');
      const p2 = mkSock('sp2');
      const p3 = mkSock('sp3');
      const p4 = mkSock('sp4');
      const p5 = mkSock('sp5');

      const cr = rmStrict.createRoom(p1, { name: 'Host1', mode: 'glass_run', matchType: 'championship', isPublic: true });
      const rCode = cr.room.code;

      // 1-player championship must be rejected even if host is ready!
      rmStrict.setReady(p1, true);
      assert(rmStrict.startMatch(p1).error, '1-player championship must NEVER start silently');
      rmStrict.setReady(p1, false);

      // Wrong matchType quickMatch must NOT join championship room
      const vsSeek = mkSock('vs1');
      const vsQm = rmStrict.quickMatch(vsSeek, { name: 'VersusOnly', mode: 'any', matchType: 'versus' });
      assert.notStrictEqual(vsQm.room.code, rCode, 'quickMatch with matchType=versus must NOT join championship room');
      rmStrict.leaveRoom(vsSeek, { intentional: true });

      // Join players 2, 3, 4; 5th player must be rejected
      assert(!rmStrict.joinRoom(p2, { code: rCode, name: 'P2' }).error);
      assert(!rmStrict.joinRoom(p3, { code: rCode, name: 'P3' }).error);
      assert(!rmStrict.joinRoom(p4, { code: rCode, name: 'P4' }).error);
      assert(rmStrict.joinRoom(p5, { code: rCode, name: 'P5' }).error, '5th player must be rejected');

      // Non-host start must be rejected even when all 4 are ready
      rmStrict.setReady(p1, true);
      rmStrict.setReady(p2, true);
      rmStrict.setReady(p3, true);
      rmStrict.setReady(p4, true);
      assert(rmStrict.startMatch(p2).error, 'Non-host must NEVER be able to start championship');

      // Start countdown -> duplicate start rejected -> player leaves during countdown -> cancels back to LOBBY
      assert.strictEqual(rmStrict.startMatch(p1).ok, true);
      assert.strictEqual(cr.room.status, ROOM_STATES.COUNTDOWN);
      assert(rmStrict.startMatch(p1).error, 'Duplicate start during countdown must be rejected');
      rmStrict.leaveRoom(p4, { intentional: true });
      assert.strictEqual(cr.room.status, ROOM_STATES.LOBBY, 'Leaving during countdown must cancel countdown and return to LOBBY');

      // Host disconnects -> host transfers safely to next player
      const oldHostId = cr.room.hostId;
      rmStrict.leaveRoom(p1, { intentional: false });
      assert.notStrictEqual(cr.room.hostId, oldHostId, 'Host authority must transfer when host disconnects');
      assert(cr.room.players.has(cr.room.hostId), 'New host must be an active player in the room');

      // Cleanup
      for (const s of [p2, p3]) rmStrict.leaveRoom(s, { intentional: true });
    }
    console.log('   ✔ Passed Strict Lobby Permissions, MatchType Isolation, Host Transfer & Countdown Cancel!');

    // [14/26] Two-Team Independent Physics, Per-Team Hazard Isolation & Zero Duplicate Bodies on Reconnect
    console.log('[14/26] Testing Two-Team Physics Independence, Hazard Isolation & Reconnect Body Cleanup...');
    {
      const players4 = [
        { id: 'r1', name: 'Red1', team: 'red', cosmetics: {} },
        { id: 'b1', name: 'Blue1', team: 'blue', cosmetics: {} },
        { id: 'r2', name: 'Red2', team: 'red', cosmetics: {} },
        { id: 'b2', name: 'Blue2', team: 'blue', cosmetics: {} }
      ];
      const sim = new AuthoritativeSimulation('T2T', 'glass_run', 'normal', players4, {}, { dualTeam: true, seed: 4242 });
      assert.strictEqual(sim.dualTeam, true);
      assert(sim.teamObjectives.red && sim.teamObjectives.blue, 'Must create independent Red and Blue objectives');
      assert(sim.teamObjectives.red.body !== sim.teamObjectives.blue.body, 'Red and Blue cargos must be distinct physics bodies');

      // Verify Red cargo & Blue cargo spawned on opposite X sides (-3 and +3)
      assert(sim.teamObjectives.red.body.position.x < -1.5, 'Red cargo must spawn on left side');
      assert(sim.teamObjectives.blue.body.position.x > 1.5, 'Blue cargo must spawn on right side');

      // Verify players can grab their own team cargo and disconnect releases handle safely
      const redCargoPos = sim.teamObjectives.red.body.position;
      sim.players.get('r1').body.position.set(redCargoPos.x, redCargoPos.y, redCargoPos.z);
      const grabRes = sim.handleGrabToggle('r1');
      assert.strictEqual(grabRes.action, 'grab', 'Red player must grab Red cargo');
      assert.strictEqual(sim.teamObjectives.red.carryPhysics.getCarrierCount(), 1);
      assert.strictEqual(sim.teamObjectives.blue.carryPhysics.getCarrierCount(), 0);

      // Disconnect carrying player -> handle released & body removed; reconnect -> no duplicate body!
      const bodiesBefore = sim.physics.world.bodies.length;
      sim.removePlayer('r1', { allowReconnect: true });
      assert.strictEqual(sim.teamObjectives.red.carryPhysics.getCarrierCount(), 0, 'Disconnect must release cargo handle');
      assert.strictEqual(sim.physics.world.bodies.length, bodiesBefore - 1, 'Disconnect must remove player body');
      sim.reconnectPlayer('r1', { id: 'r1_new', name: 'Red1', team: 'red', cosmetics: {} });
      assert.strictEqual(sim.physics.world.bodies.length, bodiesBefore, 'Reconnect must restore exact body count with zero duplicates');

      // Verify Red team failure does NOT fail Blue team!
      sim._handleTeamFailure('red', 'TEST RED BREAK');
      assert.strictEqual(sim.teamObjectives.red.status, 'failed');
      assert.strictEqual(sim.teamObjectives.blue.status, 'active', 'Blue team must remain active when Red team fails');

      sim.stop();
      assert.strictEqual(sim.physics.world.bodies.length, 0, 'stop() must clear all physics bodies');
    }
    console.log('   ✔ Passed Two-Team Physics Independence, Hazard Isolation & Reconnect Body Cleanup!');

    // [15/26] All 13 Modes Verified in Solo (1P), 2-Player MP, and 4-Player MP (39 Full Physics Runs)
    console.log('[15/26] Auditing All 14 Levels in Solo (1P), 2-Player MP, and 4-Player MP (42 Simulations)...');
    {
      const all13 = [
        'glass_run', 'pizza_panic', 'grandpa_express', 'random_chaos', 'protect_donut',
        'giant_noodles', 'car_race', 'protect_grandpa', 'toilet_paper_delivery',
        'subway_surfer', 'mini_militia', 'pig_race', 'endless_climb', 'rps_showdown'
      ];
      for (const m of all13) {
        for (const count of [1, 2, 4]) {
          const plist = Array.from({ length: count }, (_, idx) => ({
            id: `p_${m}_${count}_${idx}`,
            name: `Bot${idx + 1}`,
            team: idx % 2 === 0 ? 'red' : 'blue',
            cosmetics: {}
          }));
          const sim = new AuthoritativeSimulation('AUD', m, 'normal', plist, {}, { dualTeam: count >= 2, seed: 777 + count });
          for (let f = 0; f < 35; f++) {
            sim._stepFixed(1 / 60, Date.now());
          }
          for (const pl of sim.players.values()) {
            const p = pl.body.position;
            assert(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `${m} (${count}P) produced NaN player coords`);
          }
          for (const obj of Object.values(sim.teamObjectives)) {
            const p = obj.body.position;
            assert(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `${m} (${count}P) produced NaN cargo coords`);
          }
          sim.stop();
          assert.strictEqual(sim.physics.world.bodies.length, 0, `${m} (${count}P) leaked physics bodies on stop()`);
        }
      }
    }
    console.log('   ✔ Passed All 14 Levels x (Solo 1P, 2P MP, 4P MP) = 42 Clean Physics Simulations!');

    // [16/26] Live Server Health, RTT net:ping & 4-Client Public Find Match Auto-Start
    console.log('[16/26] Testing Live /api/health, net:ping RTT & 4-Client Public Find Match Auto-Start...');
    {
      const healthRes = await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.json());
      assert.strictEqual(healthRes.ok, true, '/api/health must return ok: true');

      const qClients = [];
      for (let i = 0; i < 4; i++) {
        const s = await connectClient();
        clients.push(s);
        qClients.push(s);
      }
      // Verify net:ping RTT callback
      const pingRes = await emitAck(qClients[0], 'net:ping', { ts: Date.now() });
      assert(Number.isFinite(pingRes.serverTs), 'net:ping must return serverTs');

      // All 4 join via public Find Match (championship)
      const q1 = await emitAck(qClients[0], 'room:quick_match', { name: 'QM1', mode: 'any', matchType: 'championship' });
      const q2 = await emitAck(qClients[1], 'room:quick_match', { name: 'QM2', mode: 'any', matchType: 'championship' });
      const q3 = await emitAck(qClients[2], 'room:quick_match', { name: 'QM3', mode: 'any', matchType: 'championship' });
      const q4 = await emitAck(qClients[3], 'room:quick_match', { name: 'QM4', mode: 'any', matchType: 'championship' });
      assert.strictEqual(q2.code, q1.code);
      assert.strictEqual(q3.code, q1.code);
      assert.strictEqual(q4.code, q1.code);

      // When all 4 press Ready Up (including host), 3s countdown should auto-start!
      const cdPromise = new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('Auto-start countdown did not fire when 4/4 players readied up')), 2500);
        qClients[0].once('lobby:countdown', (d) => { clearTimeout(t); res(d); });
      });
      for (const s of qClients) s.emit('lobby:ready', { ready: true });
      const cd = await cdPromise;
      assert.strictEqual(cd.count, 3, '4/4 ready public Find Match must auto-start 3-second countdown');
    }
    console.log('   ✔ Passed Live Health, net:ping RTT & 4-Client Public Find Match Auto-Start!');

    // [17/26] Subway Surfer Walkable Moving Train Roofs & Side/Front Damage
    console.log('[17/26] Testing Subway Surfer Walkable Moving Train Roofs & Side/Front Damage...');
    {
      const sim = new AuthoritativeSimulation(
        'SUBW',
        'subway_surfer',
        'normal',
        [
          { id: 's1', name: 'RoofRunner', team: 'red', cosmetics: {} },
          { id: 's2', name: 'SideHit', team: 'blue', cosmetics: {} }
        ],
        {},
        { dualTeam: true }
      );
      assert(sim.levelManager.trainEntries.length > 0, 'Subway Surfer must have trains');
      const tr = sim.levelManager.trainEntries[0];
      assert(tr.body, 'Every Subway Surfer train must have a KINEMATIC Cannon-es physics body');
      const trainY = tr.def.y ?? 1.4;
      const roofY = trainY + 1.3;
      const p1 = sim.players.get('s1');
      const p2 = sim.players.get('s2');

      // Place P1 on top of the moving train roof
      p1.body.position.set(tr.def.laneX, roofY + 0.72, tr.z);
      p1.body.velocity.set(0, 0, 0);
      // Place P2 far away first while testing roof riding
      p2.body.position.set(tr.def.laneX + 8, 1.2, 0);

      const startZ = p1.body.position.z;
      for (let i = 0; i < 15; i++) sim._stepFixed(1 / 60, Date.now() + i * 16);
      assert.strictEqual(p1.hp, 100, 'Standing on moving train roof must deal ZERO damage');
      assert(p1.body.position.y >= roofY + 0.65, `Player on roof must stay above roofY (got ${p1.body.position.y})`);
      assert(p1.body.position.z > startZ + 1.0, `Player on moving train roof must move WITH train (${startZ} -> ${p1.body.position.z})`);
      assert.strictEqual(p1.jumpsUsed, 0, 'Player on train roof must be grounded and able to jump');

      // Now place P2 directly in front/side of the train body (below roof) -> must take damage & be pushed outside
      p2.body.position.set(tr.def.laneX + 0.4, trainY, tr.z);
      p2.body.velocity.set(0, 0, 0);
      tr.hitCooldown = 0;
      sim._stepFixed(1 / 60, Date.now() + 500);
      assert(p2.hp < 100, 'Front/side train collision must damage player');
      assert(Math.abs(p2.body.position.x - tr.def.laneX) >= 2.0, 'Front/side hit must push player cleanly outside train geometry');
      sim.stop();
    }
    console.log('   ✔ Passed Subway Surfer Walkable Moving Train Roofs & Side/Front Damage!');

    // [18/26] Team Object Failure -> Immediate Round End, 1-Point Championship Scoring & Simultaneous Draw
    console.log('[18/26] Testing Team Object Failure Immediate Round End, 1-Point Scoring & Simultaneous Draw...');
    {
      let endedResults = null;
      const sim = new AuthoritativeSimulation(
        'FAIL',
        'glass_run',
        'normal',
        [
          { id: 'r1', name: 'Red1', team: 'red', cosmetics: {} },
          { id: 'b1', name: 'Blue1', team: 'blue', cosmetics: {} }
        ],
        { onRoundEnd: (res) => { endedResults = res; } },
        { dualTeam: true }
      );
      sim._handleTeamFailure('red', 'GLASS SHATTERED!');
      assert(endedResults !== null, 'Breaking Red object in dualTeam must IMMEDIATELY end the round');
      assert.strictEqual(endedResults.teamPerformances.roundWinner, 'blue', 'Surviving opposing team (Blue) must win the round');

      const tm = new TournamentManager({ totalRounds: 3 });
      const r1 = tm.nextRoundConfig();
      const rec1 = tm.recordRoundResult(r1, endedResults.teamPerformances);
      assert.strictEqual(rec1.entry.roundWinner, 'blue');
      assert.strictEqual(rec1.entry.blueScore, 1, 'Round winner must earn strictly 1 championship point');
      assert.strictEqual(rec1.entry.redScore, 0, 'Losing team must earn 0 championship points');
      assert.strictEqual(tm.scores.blue, 1);
      assert.strictEqual(tm.scores.red, 0);

      // Duplicate round recording must be ignored
      const dup = tm.recordRoundResult(r1, endedResults.teamPerformances);
      assert.strictEqual(dup.duplicate, true);
      assert.strictEqual(tm.scores.blue, 1, 'Duplicate round finish must not double-award points');
      sim.stop();

      // Simultaneous same-tick failure -> Draw (0 points each)
      let drawRes = null;
      const simDraw = new AuthoritativeSimulation(
        'DRAW',
        'glass_run',
        'normal',
        [
          { id: 'r1', name: 'Red1', team: 'red', cosmetics: {} },
          { id: 'b1', name: 'Blue1', team: 'blue', cosmetics: {} }
        ],
        { onRoundEnd: (res) => { drawRes = res; } },
        { dualTeam: true }
      );
      simDraw._inStepFixed = true;
      simDraw._handleTeamFailure('red', 'SHATTERED');
      simDraw._handleTeamFailure('blue', 'SHATTERED');
      simDraw._inStepFixed = false;
      simDraw._flushDualTeamFailures();
      assert(drawRes !== null, 'Simultaneous failure must end the round');
      assert.strictEqual(drawRes.teamPerformances.roundWinner, 'tie', 'Simultaneous failure must be recorded as a draw');
      const r2 = tm.nextRoundConfig();
      const rec2 = tm.recordRoundResult(r2, drawRes.teamPerformances);
      assert.strictEqual(rec2.entry.redScore, 0);
      assert.strictEqual(rec2.entry.blueScore, 0);
      assert.strictEqual(tm.scores.blue, 1);
      assert.strictEqual(tm.scores.red, 0);
      simDraw.stop();
    }
    console.log('   ✔ Passed Team Object Failure Immediate End, 1-Point Scoring & Simultaneous Draw!');

    // [19/26] Glass Run Bull Targeting (Unladen Players & KO Immunity)
    console.log('[19/26] Testing Glass Run Bull Targeting (Unladen Players & KO Immunity)...');
    {
      const sim = new AuthoritativeSimulation(
        'BULL',
        'glass_run',
        'normal',
        [
          { id: 'r1', name: 'RedUnladen', team: 'red', cosmetics: {} },
          { id: 'b1', name: 'BlueUnladen', team: 'blue', cosmetics: {} }
        ],
        {},
        { dualTeam: true }
      );
      const bull = sim.levelManager.bullEntries[0];
      assert(bull, 'Glass Run must have a bull');
      assert.strictEqual(bull.def.chargeOnlyWhenCarrying, false, 'Glass Run bull must not require carrying to charge');

      const r1 = sim.players.get('r1');
      const b1 = sim.players.get('b1');
      // Place Red player nearby WITHOUT carrying glass (carrierCount === 0)
      r1.body.position.set(bull.pos.x - 4, bull.pos.y, bull.pos.z);
      b1.body.position.set(0, 1.2, 50); // far away
      let sawCharge = false;
      for (let i = 0; i < 60; i++) {
        sim._stepFixed(1 / 60, Date.now() + i * 16);
        if (bull.state === 'telegraph' || bull.state === 'charge') sawCharge = true;
      }
      assert(sawCharge, 'Glass Run bull must target and charge unladen players (carrierCount === 0)');

      // KO'd player must be ignored by bull targeting
      bull.state = 'patrol';
      bull.timer = 0;
      r1.koTimer = 3.0;
      r1.body.position.set(bull.pos.x - 3, bull.pos.y, bull.pos.z);
      sim._stepFixed(1 / 60, Date.now() + 2000);
      assert.strictEqual(bull.state, 'patrol', 'Bull must ignore KO/eliminated players');
      sim.stop();
    }
    console.log('   ✔ Passed Glass Run Bull Targeting (Unladen Players & KO Immunity)!');

    // [20/26] Mini Militia 15-Kill Immediate Win, No Friendly Fire, No Self-Kill, Spawn Protection
    console.log('[20/26] Testing Mini Militia 15-Kill Win, No Friendly Fire & Spawn Protection...');
    {
      let mmResults = null;
      const sim = new AuthoritativeSimulation(
        'MM15',
        'mini_militia',
        'normal',
        [
          { id: 'r1', name: 'Red1', team: 'red', cosmetics: {} },
          { id: 'r2', name: 'Red2', team: 'red', cosmetics: {} },
          { id: 'b1', name: 'Blue1', team: 'blue', cosmetics: {} },
          { id: 'b2', name: 'Blue2', team: 'blue', cosmetics: {} }
        ],
        { onRoundEnd: (res) => { mmResults = res; } },
        { dualTeam: true }
      );
      const r1 = sim.players.get('r1');
      const r2 = sim.players.get('r2');
      const b1 = sim.players.get('b1');
      const sniper = { id: 'sniper', name: 'Sniper', damage: 150 };

      // Friendly fire must deal 0 damage & 0 kills
      sim._onPvPHit(r1, r2, sniper);
      assert.strictEqual(r2.hp, r2.maxHp, 'Friendly fire must deal 0 damage');
      assert.strictEqual(sim.miniMilitiaKills.red, 0);

      // Self-kill must deal 0 damage & 0 kills
      sim._onPvPHit(r1, r1, sniper);
      assert.strictEqual(r1.hp, r1.maxHp, 'Self-kill must deal 0 damage');
      assert.strictEqual(sim.miniMilitiaKills.red, 0);

      // Legitimate enemy kill -> +1 kill & KO
      sim._onPvPHit(r1, b1, sniper);
      assert.strictEqual(sim.miniMilitiaKills.red, 1, 'Valid enemy elimination must increment team kill count');
      assert(b1.koTimer > 0, 'Eliminated player must enter KO state');

      // Hitting KO'd player again must NOT count as a second kill
      sim._onPvPHit(r1, b1, sniper);
      assert.strictEqual(sim.miniMilitiaKills.red, 1, 'Cannot double-count kills on KO target');

      // Advance until respawn -> spawn protection must block instant spawn-camp kill
      for (let i = 0; i < 160; i++) sim._stepFixed(1 / 60, Date.now() + i * 16);
      assert.strictEqual(b1.koTimer, 0, 'Player should have respawned');
      assert(b1.spawnProtectTimer > 0, 'Respawned player must have active spawn protection');
      sim._onPvPHit(r1, b1, sniper);
      assert.strictEqual(sim.miniMilitiaKills.red, 1, 'Spawn-protected player must not be killable');

      // Fast-forward to 14 kills then score 15th kill -> immediate round end
      sim.miniMilitiaKills.red = 14;
      b1.spawnProtectTimer = 0;
      b1.koTimer = 0;
      b1.hp = 100;
      sim._onPvPHit(r1, b1, sniper);
      assert.strictEqual(sim.miniMilitiaKills.red, 15);
      assert(mmResults !== null, 'Reaching 15 kills must IMMEDIATELY end the Mini Militia round');
      assert.strictEqual(mmResults.teamPerformances.roundWinner, 'red');

      // Post-round hit must NOT increment kills
      const b2 = sim.players.get('b2');
      b2.spawnProtectTimer = 0;
      sim._onPvPHit(b2, r2, sniper);
      assert.strictEqual(sim.miniMilitiaKills.blue, 0, 'Kills after round end must be ignored');
      sim.stop();
    }
    console.log('   ✔ Passed Mini Militia 15-Kill Win, No Friendly Fire & Spawn Protection!');

    // [21/26] Protect Grandpa New Animals + Giant Boss Granny Fight
    console.log('[21/26] Testing Protect Grandpa New Animals & Giant Boss Granny Fight...');
    {
      const events = [];
      const sim = new AuthoritativeSimulation(
        'BOSS',
        'protect_grandpa',
        'normal',
        [{ id: 'p1', name: 'Hero', team: 'red', cosmetics: {} }],
        { onEvent: (ev) => events.push(ev) },
        { dualTeam: false }
      );
      const species = new Set(sim.levelManager.extraAnimalEntries.map((a) => a.def.species));
      assert(species.has('wild_boar'), 'Protect Grandpa must include Wild Boar');
      assert(species.has('guard_dog'), 'Protect Grandpa must include Guard Dog');
      assert(species.has('giant_tortoise'), 'Protect Grandpa must include Giant Tortoise');

      const boss = sim.levelManager.grannyEntries.find((g) => g.isBoss);
      assert(boss, 'Protect Grandpa must include Giant Boss Granny');
      assert.strictEqual(boss.maxHp, 300, 'Giant Boss Granny must have 300 HP (3x player HP)');
      assert(boss.def.scale >= 2.0, 'Giant Boss Granny must be scaled larger than standard enemies');

      // Move player into Section 14 boss arena
      const p1 = sim.players.get('p1');
      p1.body.position.set(boss.pos.x, boss.pos.y, boss.pos.z + 6);
      let sawTelegraph = false;
      let sawVulnerable = false;
      for (let i = 0; i < 240; i++) {
        sim._stepFixed(1 / 60, Date.now() + i * 16);
        if (boss.bossState === 'telegraph') sawTelegraph = true;
        if (boss.bossState === 'vulnerable') sawVulnerable = true;
      }
      assert(sawTelegraph, 'Giant Boss Granny must telegraph attacks');
      assert(sawVulnerable, 'Giant Boss Granny must enter vulnerable recovery windows');

      const snap = sim.getSnapshot();
      assert(snap.obstacles.boss && snap.obstacles.boss.active, 'Snapshot must synchronize active boss HP bar state');

      // Defeat Boss Granny -> boss_defeated fires ONCE and boss minions are cleaned up
      sim.levelManager.damageEnemiesInRadius(boss.pos.x, boss.pos.y, boss.pos.z, 5.0, 400, 0, 0, 0, (ev) => events.push(ev));
      sim.levelManager.damageEnemiesInRadius(boss.pos.x, boss.pos.y, boss.pos.z, 5.0, 100, 0, 0, 0, (ev) => events.push(ev));
      const defeatedEvents = events.filter((e) => e.type === 'boss_defeated');
      assert.strictEqual(defeatedEvents.length, 1, 'boss_defeated must fire exactly ONCE');
      const livingMinions = sim.levelManager.extraAnimalEntries.filter((a) => a.def.isBossMinion && a.alive);
      assert.strictEqual(livingMinions.length, 0, 'All boss minions must be cleaned up when boss is defeated');
      sim.stop();
    }
    console.log('   ✔ Passed Protect Grandpa New Animals & Giant Boss Granny Fight!');

    // [22/26] Pizza Panic Natural Physics & Independent Dual-Team Stacks
    console.log('[22/26] Testing Pizza Panic Natural Physics & Independent Dual-Team Stacks...');
    {
      const sim = new AuthoritativeSimulation(
        'PIZZ',
        'pizza_panic',
        'normal',
        [
          { id: 'r1', name: 'RedPizza', team: 'red', cosmetics: {} },
          { id: 'b1', name: 'BluePizza', team: 'blue', cosmetics: {} }
        ],
        {},
        { dualTeam: true }
      );
      const redStack = sim.teamObjectives.red.pizzaStack;
      const blueStack = sim.teamObjectives.blue.pizzaStack;
      assert(redStack && blueStack, 'Both Red and Blue must have independent PizzaStackPhysics instances');
      assert(sim.physics.bodies.has('pizza_red_tier_0'), 'Red pizza bodies must have team-prefixed IDs');
      assert(sim.physics.bodies.has('pizza_blue_tier_0'), 'Blue pizza bodies must have team-prefixed IDs');

      // Sharply tilt ONLY Red's tray -> Red pizzas must detach under gravity while Blue remains 50/50
      sim.teamObjectives.red.body.quaternion.setFromEuler(0.95, 0, 0.85);
      for (let i = 0; i < 20; i++) sim._stepFixed(1 / 60, Date.now() + i * 16);
      const redDropped = redStack.tiers.filter((t) => t.state === 'dropped' || t.state === 'lost').length;
      const blueStacked = blueStack.tiers.filter((t) => t.state === 'stacked').length;
      assert(redDropped > 0, 'Tilted pizza tray must naturally drop pizzas under gravity');
      assert.strictEqual(blueStacked, blueStack.tierCount, 'Blue team pizza stack must remain unaffected by Red tilt');

      const snap = sim.getSnapshot();
      assert(snap.teamPizzas?.red && snap.teamPizzas?.blue, 'Snapshot must include independent teamPizzas for dualTeam');
      sim.stop();
    }
    console.log('   ✔ Passed Pizza Panic Natural Physics & Independent Dual-Team Stacks!');

    // [23/26] Player-Locked Camera Stability & Live 4-Client Mid-Round Restart/Level-Change Rejection
    console.log('[23/26] Testing Player-Locked Camera & Live 4-Client Server-Controlled Championship...');
    {
      const cam = new GameCamera(16 / 9);
      cam.setMode('play');
      cam.yaw = 0.75;
      cam.pitch = 0.45;
      const playerPos = { x: 2, y: 1, z: -10 };
      const farCargo = { x: 40, y: 12, z: -90 };

      for (let i = 0; i < 60; i++) cam.update(1 / 60, playerPos, null);
      const lookWithoutCargo = cam.currentLook.clone();
      for (let i = 0; i < 60; i++) cam.update(1 / 60, playerPos, farCargo);
      const lookWithFarCargo = cam.currentLook.clone();

      assert(lookWithoutCargo.distanceTo(lookWithFarCargo) < 0.01, 'Camera focus must stay strictly locked to player even when cargoPos is far away');
      assert.strictEqual(cam.yaw, 0.75, 'Camera yaw must never jump on cargo pickup/drop');
      assert.strictEqual(cam.pitch, 0.45, 'Camera pitch must never jump on cargo pickup/drop');

      // Live 4-client championship: verify host AND non-host cannot restart or change level mid-match
      const cList = [];
      for (let i = 0; i < 4; i++) {
        const s = await connectClient();
        clients.push(s);
        cList.push(s);
      }
      const cr = await emitAck(cList[0], 'room:create', { name: 'SrvHost', mode: 'glass_run', matchType: 'championship', isPublic: false });
      for (let i = 1; i < 4; i++) {
        await emitAck(cList[i], 'room:join', { code: cr.code, name: `SrvP${i + 1}` });
      }
      for (const s of cList) s.emit('lobby:ready', { ready: true });
      await sleep(120);
      const startedPromise = new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('Championship match did not start')), 6000);
        cList[0].once('game:started', (d) => { clearTimeout(t); res(d); });
      });
      const startAck = await emitAck(cList[0], 'lobby:start', { skipCountdown: true });
      assert.strictEqual(startAck.ok, true);
      await startedPromise;

      const hostRestart = await emitAck(cList[0], 'game:restart', {});
      assert.strictEqual(hostRestart.ok, false, 'Server must reject host mid-round restart in multiplayer');
      const guestRestart = await emitAck(cList[1], 'game:restart', {});
      assert.strictEqual(guestRestart.ok, false, 'Server must reject non-host mid-round restart');
      const hostNext = await emitAck(cList[0], 'game:next_sublevel', {});
      assert.strictEqual(hostNext.ok, false, 'Server must reject unauthorized level changes in multiplayer');
    }
    console.log('   ✔ Passed Player-Locked Camera & Live 4-Client Server-Controlled Championship!');


    // [24/26] RPS Showdown: Solo vs AI, Secret Commit-and-Reveal, Draw Replay, Timeout, Scripted Bull/Capybara & Respawn
    console.log('[24/26] Testing RPS Showdown (Solo vs AI, Draw, Timeout, Scripted Bull/Capybara, Respawn, Best-of-3)...');
    {
      // Verify core RPS rules
      assert.strictEqual(evaluateRpsOutcome('rock', 'scissors'), 'red');
      assert.strictEqual(evaluateRpsOutcome('scissors', 'paper'), 'red');
      assert.strictEqual(evaluateRpsOutcome('paper', 'rock'), 'red');
      assert.strictEqual(evaluateRpsOutcome('scissors', 'rock'), 'blue');
      assert.strictEqual(evaluateRpsOutcome('rock', 'rock'), 'draw');

      const phys = new PhysicsEngine();
      const lm = new LevelManager(phys);
      const levelData = lm.loadMode('rps_showdown', 'normal', 2026);
      assert(levelData.redSpawnPoints.length >= 2, 'RPS level must define Red team spawn points');
      assert(levelData.blueSpawnPoints.length >= 2, 'RPS level must define Blue team spawn points');
      assert(lm.capybaraEntries.length >= 2, 'RPS level must reuse Laser Capybaras');
      assert(lm.bullEntries.length >= 4, 'RPS level must reuse Raging Bulls');
      assert(lm.capybaraEntries.every((c) => c.def.scriptedOnly), 'RPS Laser Capybaras must be scriptedOnly');
      assert(lm.bullEntries.every((b) => b.def.scriptedOnly), 'RPS Bulls must be scriptedOnly');

      const redBody = new CANNON.Body({ mass: 5, shape: new CANNON.Sphere(0.5), position: new CANNON.Vec3(-10, 2.5, 0) });
      const blueBody = new CANNON.Body({ mass: 5, shape: new CANNON.Sphere(0.5), position: new CANNON.Vec3(10, 2.5, 0) });
      phys.world.addBody(redBody);
      phys.world.addBody(blueBody);
      const playersMap = new Map([
        ['solo_p1', { id: 'solo_p1', name: 'SoloHero', team: 'red', body: redBody, spawnPos: [-10, 2.5, 0], dead: false, eliminated: false, respawnTimer: 0 }],
        ['ai_rps_bot', { id: 'ai_rps_bot', name: 'AI Champion', team: 'blue', body: blueBody, spawnPos: [10, 2.5, 0], dead: false, eliminated: false, respawnTimer: 0, isAi: true }]
      ]);

      const events = [];
      let completedResult = null;
      const ctrl = new RpsShowdownController({
        soloAi: true,
        difficulty: 'normal',
        seed: 777,
        countdownDuration: 0.1,
        selectionDuration: 0.2,
        revealDuration: 0.1,
        warningDuration: 0.1,
        attackDuration: 0.4,
        respawnDuration: 0.1,
        onEvent: (ev) => events.push(ev),
        onMatchComplete: (res) => { completedResult = res; }
      });

      const stepCtrl = (seconds) => {
        const steps = Math.ceil(seconds / (1 / 60));
        for (let i = 0; i < steps; i++) {
          ctrl.update(1 / 60, playersMap, lm, levelData);
          lm.update(1 / 60, [redBody, blueBody], null);
          phys.step(1 / 60);
        }
      };

      // During countdown: no bull charge or laser beam allowed
      stepCtrl(0.05);
      assert.strictEqual(ctrl.phase, 'countdown');
      assert(lm.capybaraEntries.every((c) => !c.firing), 'Capybara must NEVER fire during countdown');
      assert(lm.bullEntries.every((b) => b.state !== 'charge'), 'Bulls must NEVER charge during countdown');

      // Advance into selecting: AI must have already committed BEFORE player submits, and public state hides it
      stepCtrl(0.1);
      assert.strictEqual(ctrl.phase, 'selecting');
      const aiCommittedR1 = ctrl._aiPrivateChoice;
      assert(['rock', 'paper', 'scissors'].includes(aiCommittedR1), 'AI must commit a valid choice before player submits');
      const pubDuringSelect = ctrl.getPublicState();
      assert.strictEqual(pubDuringSelect.revealedChoices, null, 'Opponent choice must NEVER leak during selecting');
      assert(lm.capybaraEntries.every((c) => !c.firing), 'Capybara must NEVER fire during selecting');
      assert(lm.bullEntries.every((b) => b.state !== 'charge'), 'Bulls must NEVER charge during selecting');

      // Force a DRAW in Round 1 by matching AI's pre-committed choice
      const drawSub = ctrl.submitChoice('solo_p1', aiCommittedR1, playersMap);
      assert.strictEqual(drawSub.ok, true);
      assert.strictEqual(ctrl.phase, 'reveal', 'Submitting in solo must immediately reveal once both sides locked');
      assert.strictEqual(ctrl.lastReveal.outcome, 'draw', 'Matching moves must resolve as draw');
      assert.strictEqual(ctrl.scores.red, 0, 'Draw must NOT award Red a point');
      assert.strictEqual(ctrl.scores.blue, 0, 'Draw must NOT award Blue a point');

      // Advance past draw reveal -> straight to replay countdown -> selecting (no punishment!)
      stepCtrl(0.12);
      assert.strictEqual(ctrl.phase, 'countdown', 'Draw must skip punishment and enter replay countdown');
      stepCtrl(0.12);
      assert.strictEqual(ctrl.phase, 'selecting', 'Draw replay must enter selecting without punishment');
      assert.strictEqual(ctrl.scores.red, 0);
      assert.strictEqual(ctrl.scores.blue, 0);

      // Test TIMEOUT handling: do not submit and let selectionDuration expire
      stepCtrl(0.25);
      assert(['reveal', 'punish_warning', 'punish_attack'].includes(ctrl.phase), 'Timeout must auto-resolve selection');
      assert.strictEqual(ctrl.lastReveal.timedOut.red, true, 'Timeout flag must be recorded for unsubmitted team');

      // Advance through whatever happened after timeout until we are back in selecting (or finished)
      let guard = 0;
      while (ctrl.phase !== 'selecting' && !ctrl.finished && guard++ < 40) {
        stepCtrl(0.05);
      }

      // Now play decisive wins for Red until Best-of-3 finishes, verifying punishment + respawn
      const beatMove = { rock: 'paper', paper: 'scissors', scissors: 'rock' };
      let sawWarning = false;
      let sawBeamOrCharge = false;
      let sawLaunch = false;
      let sawRespawn = false;

      let safety = 0;
      while (!ctrl.finished && safety++ < 10) {
        assert.strictEqual(ctrl.phase, 'selecting');
        const aiPick = ctrl._aiPrivateChoice;
        const winMove = beatMove[aiPick];
        const r = ctrl.submitChoice('solo_p1', winMove, playersMap);
        assert.strictEqual(r.ok, true);
        assert.strictEqual(ctrl.phase, 'reveal');
        assert.strictEqual(ctrl.lastReveal.winner, 'red');

        // Step frame-by-frame to observe warning -> attack (beam/bulls/launch) -> respawn
        for (let f = 0; f < 120 && !ctrl.finished; f++) {
          ctrl.update(1 / 60, playersMap, lm, levelData);
          phys.step(1 / 60);
          if (ctrl.phase === 'punish_warning') sawWarning = true;
          if (ctrl.phase === 'punish_attack') {
            if (lm.capybaraEntries.some((c) => c.firing) || lm.bullEntries.some((b) => b.state === 'charge')) {
              sawBeamOrCharge = true;
            }
            if (blueBody.velocity.y > 5 || Math.abs(blueBody.velocity.x) > 5) {
              sawLaunch = true;
            }
          }
          if (ctrl.phase === 'respawn') {
            sawRespawn = true;
          }
          if (ctrl.phase === 'selecting') break;
        }
      }

      assert.strictEqual(ctrl.finished, true, 'Best-of-3 match must finish at 2 decisive wins');
      assert.strictEqual(ctrl.scores.red, 2, 'Red must reach 2 wins');
      assert.strictEqual(completedResult?.winner, 'red', 'onMatchComplete must report Red winner');
      assert.strictEqual(sawWarning, true, 'Punishment warning phase must occur after decisive reveal');
      assert.strictEqual(sawBeamOrCharge, true, 'Laser Capybara and/or Raging Bulls must execute attack after reveal');
      assert.strictEqual(sawLaunch, true, 'Losing side must be launched off platform');
      assert.strictEqual(sawRespawn, true, 'Respawn phase must occur between rounds');

      // Verify losing player was respawned back near Blue platform (after first win respawn)
      lm.clear();
    }
    console.log('   ✔ Passed RPS Showdown Solo vs AI, Draw, Timeout, Scripted Punishment & Best-of-3!');

    // [25/26] RPS Showdown: 4P Team Disagreement + Captain Tie-Break, Disconnect During Selection, 2P 1v1 & Validation
    console.log('[25/26] Testing RPS Showdown (4P Tie-Break, Disconnect Takeover, 2P 1v1 & Anti-Cheat Validation)...');
    {
      const phys = new PhysicsEngine();
      const lm = new LevelManager(phys);
      const levelData = lm.loadMode('rps_showdown', 'normal', 404);

      const makeP = (id, team, x) => {
        const b = new CANNON.Body({ mass: 5, shape: new CANNON.Sphere(0.5), position: new CANNON.Vec3(x, 2.5, 0) });
        phys.world.addBody(b);
        return { id, name: id, team, body: b, spawnPos: [x, 2.5, 0], dead: false, eliminated: false, respawnTimer: 0 };
      };

      const pMap4 = new Map([
        ['r1', makeP('r1', 'red', -10)],
        ['r2', makeP('r2', 'red', -10)],
        ['b1', makeP('b1', 'blue', 10)],
        ['b2', makeP('b2', 'blue', 10)]
      ]);

      const ctrl4 = new RpsShowdownController({
        soloAi: false,
        countdownDuration: 0.05,
        selectionDuration: 5.0,
        revealDuration: 0.05,
        warningDuration: 0.05,
        attackDuration: 0.05,
        respawnDuration: 0.05
      });

      // Reject submission during countdown
      const earlyRes = ctrl4.submitChoice('r1', 'rock', pMap4);
      assert.strictEqual(earlyRes.ok, false, 'Server must reject RPS selection during countdown');

      for (let i = 0; i < 6; i++) ctrl4.update(1 / 60, pMap4, lm, levelData);
      assert.strictEqual(ctrl4.phase, 'selecting');

      // Invalid choice & non-participant rejection
      assert.strictEqual(ctrl4.submitChoice('r1', 'dynamite', pMap4).ok, false, 'Must reject invalid choice');
      assert.strictEqual(ctrl4.submitChoice('ghost', 'rock', pMap4).ok, false, 'Must reject unknown player');

      // Team Red DISAGREES: captain (r1) picks 'rock', teammate (r2) picks 'paper' -> captain breaks tie to 'rock'
      assert.strictEqual(ctrl4.captains.red, 'r1', 'First Red player must be designated Red captain');
      assert.strictEqual(ctrl4.submitChoice('r1', 'rock', pMap4).ok, true);
      // Duplicate submission rejected
      assert.strictEqual(ctrl4.submitChoice('r1', 'scissors', pMap4).ok, false, 'Must reject duplicate choice in same round');
      // Opponent choice still hidden!
      assert.strictEqual(ctrl4.getPublicState().revealedChoices, null, 'Must not reveal before both teams lock');

      assert.strictEqual(ctrl4.submitChoice('r2', 'paper', pMap4).ok, true);
      assert.strictEqual(ctrl4.teamLocked.red, true, 'Red team must lock once both teammates submit');
      assert.strictEqual(ctrl4.teamTieBreak.red, true, 'Red team disagreement must flag captain tie-break');

      // Team Blue: b1 picks 'scissors', then b2 DISCONNECTS during selection -> Blue locks using connected teammate b1!
      assert.strictEqual(ctrl4.submitChoice('b1', 'scissors', pMap4).ok, true);
      pMap4.delete('b2');
      ctrl4.handlePlayerDisconnect('b2', pMap4);
      assert.strictEqual(ctrl4.phase, 'reveal', 'Disconnecting remaining unsubmitted Blue teammate must immediately lock & reveal');
      assert.strictEqual(ctrl4.lastReveal.redChoice, 'rock', 'Captain tie-break must resolve Red to rock');
      assert.strictEqual(ctrl4.lastReveal.blueChoice, 'scissors', 'Connected Blue teammate choice must be used on disconnect');
      assert.strictEqual(ctrl4.lastReveal.winner, 'red', 'Rock must beat Scissors');
      assert.strictEqual(ctrl4.scores.red, 1);

      // Verify 2P 1v1 works cleanly
      const pMap2 = new Map([
        ['r1', makeP('r1', 'red', -10)],
        ['b1', makeP('b1', 'blue', 10)]
      ]);
      const ctrl2 = new RpsShowdownController({ soloAi: false, countdownDuration: 0.05, selectionDuration: 5.0 });
      for (let i = 0; i < 6; i++) ctrl2.update(1 / 60, pMap2, lm, levelData);
      assert.strictEqual(ctrl2.submitChoice('r1', 'paper', pMap2).ok, true);
      assert.strictEqual(ctrl2.submitChoice('b1', 'rock', pMap2).ok, true);
      assert.strictEqual(ctrl2.phase, 'reveal', '2P 1v1 must reveal immediately after both players submit');
      assert.strictEqual(ctrl2.lastReveal.winner, 'red');
      lm.clear();
    }
    console.log('   ✔ Passed RPS Showdown 4P Tie-Break, Disconnect Takeover, 2P 1v1 & Anti-Cheat Validation!');

    // [26/26] Live 4-Client Socket.IO RPS Showdown + Championship +1 Point + Auto Next Shuffled Level
    console.log('[26/26] Testing Live 4-Client Socket.IO RPS Showdown, +1 Championship Point & Auto Next Level...');
    {
      // Verify rps_showdown is registered in Championship pools
      assert(LEVEL_POOLS.mixed.includes('rps_showdown'), 'rps_showdown must be in mixed championship pool');
      assert(LEVEL_POOLS.combat.includes('rps_showdown'), 'rps_showdown must be in combat championship pool');
      assert(LEVEL_POOLS.all.includes('rps_showdown'), 'rps_showdown must be in all championship pool');

      // 1) Live 4-client Socket.IO test for game:rps_select + secret commit-and-reveal
      const cList = [];
      for (let i = 0; i < 4; i++) {
        const s = await connectClient();
        clients.push(s);
        cList.push(s);
      }
      const cr = await emitAck(cList[0], 'room:create', { name: 'RpsHost', mode: 'rps_showdown', matchType: 'quick', isPublic: false });
      assert.strictEqual(cr.ok, true, 'Must allow creating room with rps_showdown');
      for (let i = 1; i < 4; i++) {
        const jr = await emitAck(cList[i], 'room:join', { code: cr.code, name: `RpsP${i + 1}` });
        assert.strictEqual(jr.ok, true);
      }
      for (const s of cList) s.emit('lobby:ready', { ready: true });
      await sleep(120);

      let latestSnap = null;
      cList[0].on('game:snapshot', (snap) => { latestSnap = snap; });

      const startedP = new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('RPS match did not start')), 6000);
        cList[0].once('game:started', (d) => { clearTimeout(t); res(d); });
      });
      const startAck = await emitAck(cList[0], 'lobby:start', { skipCountdown: true });
      assert.strictEqual(startAck.ok, true);
      await startedP;

      // Wait for countdown (2.4s) to transition to 'selecting'
      const waitForPhase = async (targetPhase, timeoutMs = 6000) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          if (latestSnap?.rps?.phase === targetPhase) return latestSnap;
          await sleep(60);
        }
        throw new Error(`Timed out waiting for RPS phase '${targetPhase}', got '${latestSnap?.rps?.phase}'`);
      };

      const selSnap = await waitForPhase('selecting', 6000);
      assert.strictEqual(selSnap.rps.revealedChoices, null, 'Live snapshot must hide choices during selecting');

      // Determine team membership from snapshot
      const redIdx = [];
      const blueIdx = [];
      for (let i = 0; i < 4; i++) {
        const p = selSnap.players.find((pl) => pl.id === cList[i].id);
        if (p?.team === 'red') redIdx.push(i);
        else blueIdx.push(i);
      }
      assert.strictEqual(redIdx.length, 2, 'Must have 2 Red players');
      assert.strictEqual(blueIdx.length, 2, 'Must have 2 Blue players');

      // Red submits 'rock'; verify choices are STILL hidden before Blue locks
      const ackR0 = await emitAck(cList[redIdx[0]], 'game:rps_select', { choice: 'rock' });
      assert.strictEqual(ackR0.ok, true);
      const ackR1 = await emitAck(cList[redIdx[1]], 'game:rps_select', { choice: 'rock' });
      assert.strictEqual(ackR1.ok, true);
      await sleep(120);
      assert.strictEqual(latestSnap.rps.teamLocked.red, true, 'Red team must show locked');
      assert.strictEqual(latestSnap.rps.revealedChoices, null, 'Red choice must remain secret until Blue locks');

      // Blue submits 'scissors' -> simultaneous reveal!
      const ackB0 = await emitAck(cList[blueIdx[0]], 'game:rps_select', { choice: 'scissors' });
      assert.strictEqual(ackB0.ok, true);
      const ackB1 = await emitAck(cList[blueIdx[1]], 'game:rps_select', { choice: 'scissors' });
      assert.strictEqual(ackB1.ok, true);

      const revSnap = await waitForPhase('reveal', 3000);
      assert.strictEqual(revSnap.rps.revealedChoices.red, 'rock');
      assert.strictEqual(revSnap.rps.revealedChoices.blue, 'scissors');
      assert.strictEqual(revSnap.rps.scores.red, 1);
      assert.strictEqual(revSnap.rps.scores.blue, 0);

      // 2) Verify Championship +1 point award & automatic next shuffled level transition via RoomManager + TournamentManager
      const emittedRoomEvents = [];
      const mockIo = {
        to: () => ({ emit: (ev, data) => emittedRoomEvents.push({ ev, data }) }),
        emit: () => {}
      };
      const rm = new RoomManager(mockIo, null, { countdownStepMs: 25, intermissionSeconds: 2 });
      const fakeSockets = ['s1', 's2', 's3', 's4'].map((id) => ({ id, join: () => {}, leave: () => {}, emit: () => {} }));
      const createRes = rm.createRoom(fakeSockets[0], { name: 'ChampHost', mode: 'rps_showdown', matchType: 'championship', totalRounds: 3, isPublic: false });
      assert(createRes.room?.code, 'RoomManager.createRoom must return room with code');
      const code2 = createRes.room.code;
      for (let i = 1; i < 4; i++) rm.joinRoom(fakeSockets[i], { code: code2, name: `ChampP${i + 1}` });
      for (const s of fakeSockets) rm.setReady(s, true);

      const room = rm.rooms.get(code2);
      rm.startMatch(fakeSockets[0], { skipCountdown: true });
      // Force Round 1 to rps_showdown and relaunch if shuffle picked another mode first
      if (room.mode !== 'rps_showdown') {
        if (room.simulation) room.simulation.stop();
        room.tournament.playlist[0].mode = 'rps_showdown';
        if (room.tournament.playlist[1].mode === 'rps_showdown') room.tournament.playlist[1].mode = 'glass_run';
        room.mode = 'rps_showdown';
        rm._launchSimulation(room, { roundId: room.currentRoundId });
      }
      assert.strictEqual(room.status, ROOM_STATES.PLAYING);
      assert.strictEqual(room.mode, 'rps_showdown');

      // Trigger Best-of-3 completion for Red team
      room.simulation.rpsController.scores = { red: 2, blue: 0 };
      room.simulation.rpsController.finished = true;
      room.simulation.rpsController.matchWinner = 'red';
      room.simulation.raceWinnerTeam = 'red'; room.simulation._explicitRoundWinner = 'red'; room.simulation._finalizeMatch(true, 'RED TEAM WINS ROCK PAPER SCISSORS SHOWDOWN (2–0)!');

      // Verify +1 Championship Point to Red, 0 to Blue
      assert.strictEqual(room.tournament.scores.red, 1, 'RPS Showdown winner must receive strictly +1 championship point');
      assert.strictEqual(room.tournament.scores.blue, 0, 'RPS Showdown loser must receive 0 championship points');

      // Wait for automatic intermission -> next shuffled level transition!
      const tStart = Date.now();
      while (Date.now() - tStart < 3000) {
        if (room.status === ROOM_STATES.PLAYING && room.tournament.currentRound === 2) break;
        await sleep(30);
      }
      assert.strictEqual(room.status, ROOM_STATES.PLAYING, 'Championship must automatically start Round 2 after intermission');
      assert.strictEqual(room.tournament.currentRound, 2, 'Championship must advance to Round 2');
      assert.strictEqual(room.mode, room.tournament.playlist[1].mode, 'Round 2 must match the next shuffled level');
      assert.notStrictEqual(room.mode, 'rps_showdown', 'Next shuffled level must not repeat rps_showdown');
      if (room.simulation) room.simulation.stop();
      rm._clearTimers(room);
    }
    console.log('   ✔ Passed Live 4-Client RPS Showdown, +1 Championship Point & Auto Next Level!');

    console.log('\n🎉 ALL 26 AUTOMATED v8 REGRESSION, GAMEPLAY, BOSS, RPS SHOWDOWN & 4-CLIENT SUITES PASSED (100%)!');
  } finally {
    for (const s of clients) {
      try { s.disconnect(); } catch {}
    }
    serverProc.kill('SIGTERM');
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  });
