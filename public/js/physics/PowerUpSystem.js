import * as CANNON from 'cannon-es';

/**
 * Competitive & Cooperative Power-Up System (shared by server & solo client).
 * Supports 5 power-ups placed on glowing rotating pads:
 *  - speed:  Turbo Boost (+45% speed for 5s)
 *  - shield: Bumper Shield (blocks bull charges, fart clouds, and rival shoves for 8s)
 *  - shove:  Rival Shockwave (press Q to blast nearby rivals back & rattle their cargo)
 *  - magnet: Stabilizer Magnet (6s extra stability & pulls nearby dropped pizzas)
 *  - banana: Slip Trap (press Q to drop a banana peel behind you that trips chasing rivals)
 */
export const POWERUP_TYPES = {
  speed: { id: 'speed', name: 'Turbo Boost', icon: '🚀', color: 0x38bdf8, duration: 5.5, instant: true },
  shield: { id: 'shield', name: 'Bumper Shield', icon: '🛡️', color: 0x22c55e, duration: 8.5, instant: true },
  shove: { id: 'shove', name: 'Rival Shockwave [Q]', icon: '💨', color: 0xf97316, duration: 0, instant: false },
  magnet: { id: 'magnet', name: 'Cargo Magnet', icon: '🧲', color: 0xa855f7, duration: 6.5, instant: true },
  banana: { id: 'banana', name: 'Banana Trap [Q]', icon: '🍌', color: 0xfacc15, duration: 0, instant: false }
};

export class PowerUpSystem {
  constructor() {
    this.pads = [];      // { id, type, pos:[x,y,z], active, respawnTimer }
    this.hazards = [];   // dropped banana peels { id, ownerId, pos:[x,y,z], ttl }
    this.playerState = new Map(); // playerId -> { heldPowerUp, speedTimer, shieldTimer, magnetTimer, stunnedTimer }
    this.nextHazardId = 1;
  }

  loadPads(padDefs = []) {
    this.pads = padDefs.map((p, idx) => ({
      id: p.id || `pu_${idx}`,
      type: POWERUP_TYPES[p.type] ? p.type : 'speed',
      pos: [...p.pos],
      active: true,
      respawnTimer: 0
    }));
    this.hazards = [];
    this.playerState.clear();
  }

  getState(playerId) {
    if (!this.playerState.has(playerId)) {
      this.playerState.set(playerId, {
        heldPowerUp: null,
        speedTimer: 0,
        shieldTimer: 0,
        magnetTimer: 0,
        stunnedTimer: 0
      });
    }
    return this.playerState.get(playerId);
  }

  hasShield(playerId) {
    return (this.getState(playerId).shieldTimer || 0) > 0;
  }

  getSpeedMultiplier(playerId) {
    const st = this.getState(playerId);
    if (st.stunnedTimer > 0) return 0.45;
    return st.speedTimer > 0 ? 1.45 : 1.0;
  }

  hasMagnet(playerId) {
    return (this.getState(playerId).magnetTimer || 0) > 0;
  }

  update(dt, playersMap, onEvent = null) {
    // Tick timers for players
    for (const st of this.playerState.values()) {
      if (st.speedTimer > 0) st.speedTimer = Math.max(0, st.speedTimer - dt);
      if (st.shieldTimer > 0) st.shieldTimer = Math.max(0, st.shieldTimer - dt);
      if (st.magnetTimer > 0) st.magnetTimer = Math.max(0, st.magnetTimer - dt);
      if (st.stunnedTimer > 0) st.stunnedTimer = Math.max(0, st.stunnedTimer - dt);
    }

    // Tick pad respawns & pickups
    for (const pad of this.pads) {
      if (!pad.active) {
        pad.respawnTimer -= dt;
        if (pad.respawnTimer <= 0) {
          pad.active = true;
          pad.respawnTimer = 0;
        }
        continue;
      }

      for (const pl of playersMap.values()) {
        const dx = pl.body.position.x - pad.pos[0];
        const dy = pl.body.position.y - pad.pos[1];
        const dz = pl.body.position.z - pad.pos[2];
        if (dx * dx + dz * dz < 1.9 * 1.9 && Math.abs(dy) < 2.2) {
          const spec = POWERUP_TYPES[pad.type];
          const st = this.getState(pl.id);
          if (spec.instant) {
            if (pad.type === 'speed') st.speedTimer = spec.duration;
            if (pad.type === 'shield') st.shieldTimer = spec.duration;
            if (pad.type === 'magnet') st.magnetTimer = spec.duration;
          } else {
            st.heldPowerUp = pad.type;
          }
          pad.active = false;
          pad.respawnTimer = 14.0;
          onEvent?.({
            type: 'powerup_pickup',
            playerId: pl.id,
            playerName: pl.name,
            powerUp: pad.type,
            label: `${spec.icon} ${spec.name}`
          });
          break;
        }
      }
    }

    // Tick dropped banana traps & check rival collisions
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.ttl -= dt;
      if (hz.ttl <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }
      for (const pl of playersMap.values()) {
        if (pl.id === hz.ownerId && hz.ttl > 10.8) continue; // brief grace for dropper
        const dx = pl.body.position.x - hz.pos[0];
        const dz = pl.body.position.z - hz.pos[2];
        if (dx * dx + dz * dz < 1.35 * 1.35 && Math.abs(pl.body.position.y - hz.pos[1]) < 1.8) {
          const st = this.getState(pl.id);
          if (st.shieldTimer > 0) {
            st.shieldTimer = 0;
            onEvent?.({ type: 'powerup_blocked', playerId: pl.id, reason: 'Shield blocked Banana Trap!' });
          } else {
            st.stunnedTimer = 2.0;
            pl.body.velocity.x += (Math.random() - 0.5) * 8;
            pl.body.velocity.y = Math.max(pl.body.velocity.y, 4.5);
            pl.body.velocity.z += 5.5;
            onEvent?.({ type: 'banana_slip', playerId: pl.id, playerName: pl.name });
          }
          this.hazards.splice(i, 1);
          break;
        }
      }
    }
  }

  /**
   * Trigger held active power-up (Q key / mobile Power button).
   */
  usePowerUp(playerId, playersMap, cargoBody = null, onEvent = null) {
    const pl = playersMap.get(playerId);
    if (!pl) return { used: false };
    const st = this.getState(playerId);
    if (!st.heldPowerUp) return { used: false };

    const kind = st.heldPowerUp;
    st.heldPowerUp = null;

    if (kind === 'shove') {
      let hitCount = 0;
      for (const other of playersMap.values()) {
        if (other.id === playerId) continue;
        // Don't blast teammates if team colors match
        if (pl.team && other.team && pl.team === other.team) continue;
        const dx = other.body.position.x - pl.body.position.x;
        const dz = other.body.position.z - pl.body.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 7.5 && dist > 0.01) {
          const ost = this.getState(other.id);
          if (ost.shieldTimer > 0) {
            ost.shieldTimer = 0;
            onEvent?.({ type: 'powerup_blocked', playerId: other.id, reason: 'Shield blocked Shockwave!' });
          } else {
            const nx = dx / dist;
            const nz = dz / dist;
            other.body.velocity.x += nx * 14;
            other.body.velocity.y = Math.max(other.body.velocity.y, 5.2);
            other.body.velocity.z += nz * 14;
            ost.stunnedTimer = 1.4;
            hitCount++;
          }
        }
      }
      // Also push nearby cargo slightly in solo/competitive chaos
      if (cargoBody) {
        const dx = cargoBody.position.x - pl.body.position.x;
        const dz = cargoBody.position.z - pl.body.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 6.0 && dist > 0.5 && hitCount > 0) {
          cargoBody.velocity.x += (dx / dist) * 3.5;
          cargoBody.velocity.z += (dz / dist) * 3.5;
        }
      }
      onEvent?.({ type: 'powerup_used', playerId, playerName: pl.name, powerUp: 'shove', hitCount });
      return { used: true, kind };
    }

    if (kind === 'banana') {
      const behindX = pl.body.position.x - Math.sin(pl.yaw || 0) * 1.4;
      const behindZ = pl.body.position.z - Math.cos(pl.yaw || 0) * 1.4;
      this.hazards.push({
        id: `ban_${this.nextHazardId++}`,
        ownerId: playerId,
        pos: [behindX, pl.body.position.y - 0.35, behindZ],
        ttl: 12.0
      });
      onEvent?.({ type: 'powerup_used', playerId, playerName: pl.name, powerUp: 'banana' });
      return { used: true, kind };
    }

    return { used: false };
  }

  serialize() {
    return {
      pads: this.pads.map((p) => ({
        id: p.id,
        type: p.type,
        pos: p.pos,
        active: p.active
      })),
      hazards: this.hazards.map((h) => ({
        id: h.id,
        pos: h.pos
      }))
    };
  }
}
