/**
 * Shared Combat, Weapons & Health System for DON'T DROP IT (v8).
 * Runs identically in Solo Mode and Server-Authoritative Multiplayer!
 *
 * Mode-Restricted Weapon Rules:
 *  - `mini_militia`   : AK-47, Sniper Rifle, Bazooka (explosive splash!), Shotgun, Frying Pan
 *  - `protect_grandpa` & `protect_donut` : Frying Pan, Slingshot Blaster, Mega Hammer
 *  - ALL OTHER MODES  : Frying Pan ONLY!
 */
export const WEAPONS = {
  pan: { id: 'pan', name: 'Frying Pan', icon: '🏏', type: 'melee', damage: 35, range: 3.8, knockback: 18, cooldownMs: 440, color: 0x94a3b8 },
  blaster: { id: 'blaster', name: 'Slingshot', icon: '🔫', type: 'ranged', damage: 28, speed: 32, ttl: 0.95, knockback: 12, cooldownMs: 380, color: 0xfacc15 },
  hammer: { id: 'hammer', name: 'Mega Hammer', icon: '🔨', type: 'aoe', damage: 55, range: 4.5, knockback: 24, cooldownMs: 1050, color: 0xf97316 },
  // Mini Militia Arsenal
  ak47: { id: 'ak47', name: 'AK-47', icon: '🔫', type: 'ranged', damage: 19, speed: 46, ttl: 0.95, knockback: 8, cooldownMs: 145, color: 0xfacc15 },
  sniper: { id: 'sniper', name: 'Sniper', icon: '🎯', type: 'ranged', damage: 72, speed: 82, ttl: 1.15, knockback: 18, cooldownMs: 1120, color: 0x38bdf8 },
  bazooka: { id: 'bazooka', name: 'Bazooka', icon: '🚀', type: 'ranged', damage: 62, splashDamage: 48, splashRadius: 5.0, speed: 27, ttl: 1.5, knockback: 28, cooldownMs: 1400, color: 0xef4444 },
  shotgun: { id: 'shotgun', name: 'Shotgun', icon: '💥', type: 'ranged', damage: 17, pellets: 5, spread: 0.24, speed: 36, ttl: 0.45, knockback: 14, cooldownMs: 760, color: 0xfb923c }
};

export const WEAPON_ORDER = ['pan', 'blaster', 'hammer'];
export const MINI_MILITIA_WEAPONS = ['ak47', 'sniper', 'bazooka', 'shotgun', 'pan'];
export const COMBAT_MODE_WEAPONS = ['pan', 'blaster', 'hammer'];
export const PAN_ONLY_WEAPONS = ['pan'];

export function getAllowedWeaponsForMode(mode) {
  if (mode === 'mini_militia') return MINI_MILITIA_WEAPONS;
  if (mode === 'protect_grandpa' || mode === 'protect_donut') return COMBAT_MODE_WEAPONS;
  return PAN_ONLY_WEAPONS;
}

export function getDefaultWeaponForMode(mode) {
  return getAllowedWeaponsForMode(mode)[0] || 'pan';
}

export function isValidWeaponId(weaponId) {
  return typeof weaponId === 'string' && Object.prototype.hasOwnProperty.call(WEAPONS, weaponId);
}

export class CombatSystem {
  constructor() {
    this.projectiles = [];
    this.nextProjId = 1;
    this.totalEliminations = 0;
  }

  reset() {
    this.projectiles = [];
    this.nextProjId = 1;
    this.totalEliminations = 0;
  }

  ensurePlayerCombatState(pl, allowedWeapons = null) {
    if (pl.hp === undefined) pl.hp = 100;
    if (pl.maxHp === undefined) pl.maxHp = 100;
    const pool = Array.isArray(allowedWeapons) && allowedWeapons.length > 0 ? allowedWeapons : null;
    if (!pl.weapon || !WEAPONS[pl.weapon] || (pool && !pool.includes(pl.weapon))) {
      pl.weapon = pool ? pool[0] : 'pan';
    }
    if (pl.weaponSeq === undefined) pl.weaponSeq = 0;
    if (pl.lastAttackMs === undefined) pl.lastAttackMs = 0;
    if (pl.attackSwingTimer === undefined) pl.attackSwingTimer = 0;
    if (pl.koTimer === undefined) pl.koTimer = 0;
  }

  /**
   * Instant, cooldown-independent weapon switch with monotonic weaponSeq.
   * Strictly enforces `allowedWeapons` for the active game mode!
   */
  switchWeapon(pl, weaponIdOrNext, allowedWeapons = null) {
    const pool = Array.isArray(allowedWeapons) && allowedWeapons.length > 0 ? allowedWeapons : WEAPON_ORDER;
    this.ensurePlayerCombatState(pl, pool);
    if (weaponIdOrNext === null || weaponIdOrNext === undefined) {
      const idx = pool.indexOf(pl.weapon);
      pl.weapon = pool[(idx + 1) % pool.length];
      pl.weaponSeq = (pl.weaponSeq || 0) + 1;
      return WEAPONS[pl.weapon];
    }
    if (!isValidWeaponId(weaponIdOrNext) || !pool.includes(weaponIdOrNext)) {
      return null;
    }
    pl.weapon = weaponIdOrNext;
    pl.weaponSeq = (pl.weaponSeq || 0) + 1;
    return WEAPONS[pl.weapon];
  }

  damagePlayer(pl, amount, onEvent, sourceName = 'Hazard', respawnPos = [0, 1.5, 0], onDropCargo = null) {
    this.ensurePlayerCombatState(pl);
    if (pl.koTimer > 0 || (pl.spawnProtectTimer || 0) > 0 || amount <= 0) return { ko: false, hp: pl.hp, protected: (pl.spawnProtectTimer || 0) > 0 };
    pl.hp = Math.max(0, Math.round(pl.hp - amount));
    if (pl.hp <= 0) {
      pl.koTimer = 2.4;
      pl.hp = 0;
      if (onDropCargo) onDropCargo(pl.id);
      onEvent?.({
        type: 'player_ko',
        playerId: pl.id,
        playerName: pl.name,
        team: pl.team || null,
        sourceName,
        pos: [pl.body.position.x, pl.body.position.y + 0.8, pl.body.position.z]
      });
      pl._koRespawnPos = respawnPos;
      return { ko: true, hp: 0 };
    }
    onEvent?.({
      type: 'player_damaged',
      playerId: pl.id,
      hp: pl.hp,
      damage: amount,
      sourceName
    });
    return { ko: false, hp: pl.hp };
  }

  /**
   * Perform weapon attack for `attacker` against all living enemies in `levelManager`
   * AND rival players in `playersMap`.
   */
  performAttack(attacker, playersMap, levelManager, onEvent, onPlayerHitCallback = null, allowedWeapons = null) {
    this.ensurePlayerCombatState(attacker, allowedWeapons);
    if (attacker.koTimer > 0) return { fired: false };
    const now = Date.now();
    const w = WEAPONS[attacker.weapon] || WEAPONS.pan;
    if (now - attacker.lastAttackMs < w.cooldownMs) return { fired: false, reason: 'cooldown' };
    attacker.lastAttackMs = now;
    attacker.attackSwingTimer = 0.25;

    const ax = attacker.body.position.x;
    const ay = attacker.body.position.y;
    const az = attacker.body.position.z;
    const baseYaw = attacker.yaw || 0;
    const fx = Math.sin(baseYaw);
    const fz = Math.cos(baseYaw);

    if (w.type === 'ranged') {
      const pellets = w.pellets || 1;
      const spread = w.spread || 0;
      for (let i = 0; i < pellets; i++) {
        const offsetAngle = pellets > 1
          ? ((i / (pellets - 1)) - 0.5) * spread * 2
          : 0;
        const yaw = baseYaw + offsetAngle;
        const dx = Math.sin(yaw);
        const dz = Math.cos(yaw);
        this.projectiles.push({
          id: `wp_${this.nextProjId++}`,
          weaponId: w.id,
          color: w.color || 0xfacc15,
          ownerId: attacker.id,
          ownerName: attacker.name,
          ownerTeam: attacker.team || null,
          x: ax + dx * 0.9,
          y: ay + 0.65,
          z: az + dz * 0.9,
          vx: dx * w.speed,
          vy: w.id === 'bazooka' ? 0.35 : 0.2,
          vz: dz * w.speed,
          damage: w.damage,
          splashDamage: w.splashDamage || 0,
          splashRadius: w.splashRadius || 0,
          knockback: w.knockback,
          ttl: w.ttl
        });
      }
      onEvent?.({ type: 'weapon_attack', weapon: w.id, attackerId: attacker.id, pos: [ax, ay + 0.7, az] });
      return { fired: true, weapon: w.id, hits: 0 };
    }

    // Melee (Frying Pan) or AoE (Mega Hammer)
    let hits = 0;
    const enemyHits = levelManager.damageEnemiesInRadius(ax + fx * 1.1, ay, az + fz * 1.1, w.range, w.damage, w.knockback, fx, fz, (ev) => {
      if (ev.eliminated) this.totalEliminations++;
      onEvent?.({ ...ev, attackerId: attacker.id, attackerTeam: attacker.team || null });
    });
    hits += enemyHits;

    // Also hit rival players!
    for (const other of playersMap.values()) {
      if (other.id === attacker.id || other.koTimer > 0 || (other.spawnProtectTimer || 0) > 0) continue;
      if (attacker.team && other.team && attacker.team === other.team) continue;
      const dist = Math.hypot(other.body.position.x - ax, other.body.position.z - az);
      if (dist <= w.range && Math.abs(other.body.position.y - ay) < 2.5) {
        const dx = other.body.position.x - ax;
        const dz = other.body.position.z - az;
        const d = Math.hypot(dx, dz) || 1;
        other.body.velocity.x += (dx / d) * w.knockback;
        other.body.velocity.z += (dz / d) * w.knockback;
        other.body.velocity.y = Math.max(other.body.velocity.y, 6.8);
        hits++;
        if (onPlayerHitCallback) onPlayerHitCallback(attacker, other, w);
      }
    }

    onEvent?.({
      type: 'weapon_attack',
      weapon: w.id,
      attackerId: attacker.id,
      hits,
      pos: [ax + fx * 1.1, ay + 0.7, az + fz * 1.1]
    });
    return { fired: true, weapon: w.id, hits };
  }

  _triggerBazookaExplosion(pr, playersMap, levelManager, onEvent, onPlayerHitCallback) {
    const r = pr.splashRadius || 5.0;
    const owner = playersMap.get(pr.ownerId);
    onEvent?.({ type: 'bazooka_explosion', pos: [pr.x, pr.y, pr.z], radius: r });

    levelManager.damageEnemiesInRadius(pr.x, pr.y, pr.z, r, pr.splashDamage || pr.damage, pr.knockback, 0, 0, (ev) => {
      if (ev.eliminated) this.totalEliminations++;
      onEvent?.({ ...ev, attackerId: pr.ownerId, attackerTeam: pr.ownerTeam || null });
    });

    for (const other of playersMap.values()) {
      if (other.id === pr.ownerId || other.koTimer > 0 || (other.spawnProtectTimer || 0) > 0) continue;
      if (pr.ownerTeam && other.team && pr.ownerTeam === other.team) continue;
      const dx = other.body.position.x - pr.x;
      const dz = other.body.position.z - pr.z;
      const d = Math.hypot(dx, dz);
      if (d <= r && Math.abs(other.body.position.y - pr.y) < 3.5) {
        const len = d || 1;
        const falloff = Math.max(0.45, 1 - d / (r + 1));
        other.body.velocity.x += (dx / len) * pr.knockback * falloff;
        other.body.velocity.z += (dz / len) * pr.knockback * falloff;
        other.body.velocity.y = Math.max(other.body.velocity.y, 8.5 * falloff);
        if (onPlayerHitCallback && owner) {
          onPlayerHitCallback(owner, other, { ...WEAPONS.bazooka, damage: Math.round((pr.splashDamage || 48) * falloff) });
        }
      }
    }
  }

  update(dt, playersMap, levelManager, onEvent, onPlayerHitCallback = null) {
    for (const pl of playersMap.values()) {
      this.ensurePlayerCombatState(pl);
      if (pl.attackSwingTimer > 0) pl.attackSwingTimer = Math.max(0, pl.attackSwingTimer - dt);
      if (pl.spawnProtectTimer > 0) pl.spawnProtectTimer = Math.max(0, pl.spawnProtectTimer - dt);
      if (pl.koTimer > 0) {
        pl.koTimer -= dt;
        if (pl.koTimer <= 0) {
          pl.koTimer = 0;
          pl.hp = pl.maxHp;
          pl.spawnProtectTimer = 2.0; // 2s spawn protection prevents spawn-camping
          const rp = pl._koRespawnPos || [0, 1.5, 0];
          pl.body.position.set(rp[0], rp[1] + 1.2, rp[2]);
          pl.body.velocity.set(0, 0, 0);
        }
      } else if (pl.hp < pl.maxHp) {
        pl.hp = Math.min(pl.maxHp, pl.hp + 2.5 * dt);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.ttl -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      if (pr.ttl <= 0) {
        if (pr.splashRadius > 0) {
          this._triggerBazookaExplosion(pr, playersMap, levelManager, onEvent, onPlayerHitCallback);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      const len = Math.hypot(pr.vx, pr.vz) || 1;
      const hitEnemy = levelManager.damageEnemiesInRadius(pr.x, pr.y, pr.z, 1.65, pr.damage, pr.knockback, pr.vx / len, pr.vz / len, (ev) => {
        if (ev.eliminated) this.totalEliminations++;
        onEvent?.({ ...ev, attackerId: pr.ownerId, attackerTeam: pr.ownerTeam || null });
      });
      if (hitEnemy > 0) {
        if (pr.splashRadius > 0) {
          this._triggerBazookaExplosion(pr, playersMap, levelManager, onEvent, onPlayerHitCallback);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      let hitPlayer = false;
      for (const other of playersMap.values()) {
        if (other.id === pr.ownerId || other.koTimer > 0 || (other.spawnProtectTimer || 0) > 0) continue;
        if (pr.ownerTeam && other.team && pr.ownerTeam === other.team) continue;
        const d = Math.hypot(other.body.position.x - pr.x, other.body.position.z - pr.z);
        if (d < 1.2 && Math.abs(other.body.position.y - pr.y) < 1.8) {
          if (pr.splashRadius > 0) {
            this._triggerBazookaExplosion(pr, playersMap, levelManager, onEvent, onPlayerHitCallback);
          } else {
            other.body.velocity.x += (pr.vx / len) * pr.knockback;
            other.body.velocity.z += (pr.vz / len) * pr.knockback;
            other.body.velocity.y = Math.max(other.body.velocity.y, 5.2);
            const owner = playersMap.get(pr.ownerId);
            const wObj = WEAPONS[pr.weaponId] || WEAPONS.blaster;
            if (onPlayerHitCallback && owner) onPlayerHitCallback(owner, other, wObj);
          }
          hitPlayer = true;
          break;
        }
      }
      if (hitPlayer) this.projectiles.splice(i, 1);
    }
  }

  serializeProjectiles() {
    return this.projectiles.map((p) => ({
      id: p.id,
      w: p.weaponId || 'blaster',
      c: p.color || 0xfacc15,
      p: [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(p.z * 100) / 100]
    }));
  }
}
