/**
 * Snapshot buffer & smooth interpolation for authoritative server state (v7).
 * Features:
 * - Monotonic sequence number validation (drops out-of-order packets)
 * - Server timestamp tracking & stale-snapshot detection
 * - Position linear interpolation + Quaternion SLERP for single & dual-team cargos
 * - Shortest-arc yaw interpolation for players
 * - Bounded extrapolation (max 140ms) during brief jitter
 * - Authoritative weaponSeq override map to eliminate weapon-switch flicker/rollback
 */
export class NetworkState {
  constructor() {
    this.snapshots = [];
    this.maxBuffer = 16;
    this.interpDelayMs = 75;
    this.maxExtrapolateMs = 140;
    this.staleThresholdMs = 2500;
    this.latest = null;
    this.activeRoundId = null;
    this.lastSeq = -1;
    this.lastServerTime = 0;
    this.lastReceivedAt = 0;
    this.weaponOverrides = new Map(); // playerId -> { weapon, weaponSeq }
  }

  reset() {
    this.snapshots = [];
    this.latest = null;
    this.activeRoundId = null;
    this.lastSeq = -1;
    this.lastServerTime = 0;
    this.lastReceivedAt = 0;
    this.weaponOverrides.clear();
  }

  applyWeaponSwitch(playerId, weapon, weaponSeq = 0) {
    if (!playerId || !weapon) return;
    const prev = this.weaponOverrides.get(playerId);
    if (!prev || weaponSeq >= prev.weaponSeq) {
      this.weaponOverrides.set(playerId, { weapon, weaponSeq });
    }
    // Also patch the latest snapshot immediately for zero-latency HUD & 3D update
    if (this.latest?.players) {
      const p = this.latest.players.find((pl) => pl.id === playerId);
      if (p && weaponSeq >= (p.weaponSeq || 0)) {
        p.weapon = weapon;
        p.weaponSeq = weaponSeq;
      }
    }
  }

  setRoundId(roundId) {
    if (roundId && roundId !== this.activeRoundId) {
      this.reset();
      this.activeRoundId = roundId;
    }
  }

  pushSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return false;
    if (this.activeRoundId && snap.roundId && snap.roundId !== this.activeRoundId) {
      return false; // Drop stale snapshot from a previous round
    }
    if (!this.activeRoundId && snap.roundId) {
      this.activeRoundId = snap.roundId;
    }
    const seq = Number.isFinite(snap.seq) ? snap.seq : this.lastSeq + 1;
    // Drop out-of-order / duplicate snapshots
    if (this.lastSeq >= 0 && seq <= this.lastSeq) {
      return false;
    }
    this.lastSeq = seq;
    if (Number.isFinite(snap.t)) {
      this.lastServerTime = snap.t;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastReceivedAt = now;

    // Sync weapon overrides with newer server-confirmed weaponSeq
    if (Array.isArray(snap.players)) {
      for (const p of snap.players) {
        const ov = this.weaponOverrides.get(p.id);
        const pSeq = p.weaponSeq || 0;
        if (ov) {
          if (pSeq >= ov.weaponSeq) {
            this.weaponOverrides.set(p.id, { weapon: p.weapon, weaponSeq: pSeq });
          } else {
            p.weapon = ov.weapon;
            p.weaponSeq = ov.weaponSeq;
          }
        }
      }
    }

    this.latest = snap;
    this.snapshots.push({ receivedAt: now, seq, serverTime: snap.t || now, data: snap });
    if (this.snapshots.length > this.maxBuffer) {
      this.snapshots.shift();
    }
    return true;
  }

  isStale() {
    if (!this.lastReceivedAt) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return (now - this.lastReceivedAt) > this.staleThresholdMs;
  }

  static lerpArr3(a, b, alpha) {
    if (!a || !b) return b || a || [0, 0, 0];
    return [
      a[0] + (b[0] - a[0]) * alpha,
      a[1] + (b[1] - a[1]) * alpha,
      a[2] + (b[2] - a[2]) * alpha
    ];
  }

  static lerpAngle(a, b, alpha) {
    if (!Number.isFinite(a)) return b || 0;
    if (!Number.isFinite(b)) return a || 0;
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * alpha;
  }

  /**
   * Spherical linear interpolation (SLERP) for [x, y, z, w] quaternions.
   */
  static slerpQuat(qa, qb, alpha) {
    if (!qa || !qb) return qb || qa || [0, 0, 0, 1];
    let ax = qa[0], ay = qa[1], az = qa[2], aw = qa[3];
    let bx = qb[0], by = qb[1], bz = qb[2], bw = qb[3];

    let dot = ax * bx + ay * by + az * bz + aw * bw;
    if (dot < 0) {
      dot = -dot;
      bx = -bx; by = -by; bz = -bz; bw = -bw;
    }

    let rx, ry, rz, rw;
    if (dot > 0.9995) {
      rx = ax + (bx - ax) * alpha;
      ry = ay + (by - ay) * alpha;
      rz = az + (bz - az) * alpha;
      rw = aw + (bw - aw) * alpha;
    } else {
      const theta0 = Math.acos(Math.min(1, Math.max(-1, dot)));
      const sinTheta0 = Math.sin(theta0);
      const theta = theta0 * alpha;
      const sinTheta = Math.sin(theta);
      const s0 = Math.cos(theta) - dot * sinTheta / sinTheta0;
      const s1 = sinTheta / sinTheta0;
      rx = s0 * ax + s1 * bx;
      ry = s0 * ay + s1 * by;
      rz = s0 * az + s1 * bz;
      rw = s0 * aw + s1 * bw;
    }

    const len = Math.hypot(rx, ry, rz, rw) || 1;
    return [rx / len, ry / len, rz / len, rw / len];
  }

  _interpolateCargo(oldCargo, newCargo, alpha, extrapSec = 0) {
    if (!newCargo) return null;
    if (!oldCargo) return newCargo;
    let p;
    if (extrapSec > 0 && Array.isArray(newCargo.v)) {
      p = [
        newCargo.p[0] + newCargo.v[0] * extrapSec,
        newCargo.p[1] + newCargo.v[1] * extrapSec,
        newCargo.p[2] + newCargo.v[2] * extrapSec
      ];
    } else {
      p = NetworkState.lerpArr3(oldCargo.p, newCargo.p, alpha);
    }
    const q = NetworkState.slerpQuat(oldCargo.q, newCargo.q, alpha);
    return {
      ...newCargo,
      p,
      q
    };
  }

  getInterpolatedState() {
    if (this.snapshots.length === 0) return null;
    if (this.snapshots.length === 1) return this.snapshots[0].data;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const renderTime = now - this.interpDelayMs;
    const latestSnap = this.snapshots[this.snapshots.length - 1];

    let older = this.snapshots[0];
    let newer = latestSnap;
    let extrapSec = 0;

    if (renderTime >= latestSnap.receivedAt) {
      // Bounded extrapolation when packet is slightly delayed
      older = this.snapshots[this.snapshots.length - 2];
      newer = latestSnap;
      const extrapMs = Math.min(this.maxExtrapolateMs, renderTime - latestSnap.receivedAt);
      extrapSec = Math.max(0, extrapMs / 1000);
    } else {
      for (let i = 0; i < this.snapshots.length - 1; i++) {
        if (this.snapshots[i].receivedAt <= renderTime && this.snapshots[i + 1].receivedAt >= renderTime) {
          older = this.snapshots[i];
          newer = this.snapshots[i + 1];
          break;
        }
      }
    }

    const span = Math.max(1, newer.receivedAt - older.receivedAt);
    const alpha = extrapSec > 0 ? 1 : Math.max(0, Math.min(1, (renderTime - older.receivedAt) / span));

    const oldPlayers = new Map((older.data.players || []).map((p) => [p.id, p]));
    const players = (newer.data.players || []).map((np) => {
      const op = oldPlayers.get(np.id);
      const ov = this.weaponOverrides.get(np.id);
      const weapon = (ov && ov.weaponSeq >= (np.weaponSeq || 0)) ? ov.weapon : np.weapon;
      const weaponSeq = Math.max(ov?.weaponSeq || 0, np.weaponSeq || 0);

      if (!op) return { ...np, weapon, weaponSeq };
      let p;
      if (extrapSec > 0 && Array.isArray(np.v)) {
        p = [
          np.p[0] + np.v[0] * extrapSec,
          np.p[1] + np.v[1] * extrapSec,
          np.p[2] + np.v[2] * extrapSec
        ];
      } else {
        p = NetworkState.lerpArr3(op.p, np.p, alpha);
      }
      return {
        ...np,
        p,
        yaw: NetworkState.lerpAngle(op.yaw, np.yaw, alpha),
        weapon,
        weaponSeq
      };
    });

    const cargo = this._interpolateCargo(older.data.cargo, newer.data.cargo, alpha, extrapSec);

    let teamCargos = newer.data.teamCargos || null;
    if (newer.data.teamCargos) {
      teamCargos = {};
      for (const teamKey of Object.keys(newer.data.teamCargos)) {
        teamCargos[teamKey] = this._interpolateCargo(
          older.data.teamCargos?.[teamKey],
          newer.data.teamCargos[teamKey],
          alpha,
          extrapSec
        );
      }
    }

    return {
      ...newer.data,
      players,
      cargo,
      teamCargos,
      stale: this.isStale()
    };
  }
}
