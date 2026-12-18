import * as CANNON from 'cannon-es';
import { COLLISION_GROUPS } from '../physics/CollisionSystem.js';

/**
 * Physical 50-Pizza Tower Simulation (runs identically on server & solo client).
 * Features:
 *  - 10 physical Cannon-es rigid-body bundles (5 pizzas per tier = 50 pizzas)
 *  - Dropped-on-base individual pickup: if a pizza tier drops onto a platform
 *    (above fallLimitY), a player can walk up and press E to pick it up individually
 *    and carry/deliver it to the finish zone!
 *  - Permanent abyss loss: if a pizza falls off the base (below fallLimitY), it is
 *    permanently lost with zero chance to recover it.
 *  - 4-Player 2-Team Mode (Red Team vs Blue Team): alternates Red & Blue pizza boxes
 *    (25 Red + 25 Blue). Each team picks up & delivers their own color; delivered pizzas
 *    decide the winning team when the run ends or remaining pizzas fall off!
 */
export class PizzaStackPhysics {
  constructor(physicsEngine, trayBody, tierCount = 10, pizzasPerTier = 5, { teamMode = false, teamKey = 'red', fallLimitY = -10 } = {}) {
    this.physics = physicsEngine;
    this.trayBody = trayBody;
    this.tierCount = tierCount;
    this.pizzasPerTier = pizzasPerTier;
    this.totalPizzas = tierCount * pizzasPerTier;
    this.tierHeight = 0.27;
    this.teamMode = Boolean(teamMode);
    this.teamKey = teamKey || 'red';
    this.fallLimitY = fallLimitY;
    this.tiers = [];
    this.remainingPizzas = this.totalPizzas;
    this.lostPizzas = 0;
    this.deliveredPizzas = 0;
    this.teamDelivered = { red: 0, blue: 0 };
    this.teamLost = { red: 0, blue: 0 };
    this.prevTrayVel = new CANNON.Vec3();
    this._spawnTiers();
  }

  _spawnTiers() {
    this.clear();
    const trayPos = this.trayBody.position;
    const tierSize = [1.35, this.tierHeight, 1.35];

    for (let i = 0; i < this.tierCount; i++) {
      const y = trayPos.y + 0.27 + i * this.tierHeight;
      const teamColor = this.teamMode ? (i % 2 === 0 ? 'red' : 'blue') : 'classic';
      const body = this.physics.createBoxBody({
        id: `pizza_${this.teamKey}_tier_${i}`,
        size: tierSize,
        position: [trayPos.x, y, trayPos.z],
        mass: 0.28,
        materialName: 'pizza',
        group: COLLISION_GROUPS.PIZZA,
        mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.HAZARD,
        linearDamping: 0.22,
        angularDamping: 0.35,
        userData: { kind: 'pizza_tier', tierIndex: i, teamColor }
      });

      this.tiers.push({
        index: i,
        teamColor,
        body,
        state: 'stacked', // 'stacked' | 'dropped' | 'carried' | 'delivered' | 'lost'
        carrierId: null,
        detached: false,
        lost: false,
        lostAt: 0,
        swayX: 0,
        swayZ: 0,
        swayVx: 0,
        swayVz: 0
      });
    }
    this._recount();
    this.prevTrayVel.copy(this.trayBody.velocity);
  }

  resetToTray() {
    const trayPos = this.trayBody.position;
    this.prevTrayVel.set(0, 0, 0);

    for (const tier of this.tiers) {
      if (tier.state === 'delivered' || tier.state === 'lost') continue;
      tier.state = 'stacked';
      tier.carrierId = null;
      tier.detached = false;
      tier.lost = false;
      tier.lostAt = 0;
      tier.swayX = 0;
      tier.swayZ = 0;
      tier.swayVx = 0;
      tier.swayVz = 0;
      tier.body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.HAZARD;
      tier.body.position.set(trayPos.x, trayPos.y + 0.27 + tier.index * this.tierHeight, trayPos.z);
      tier.body.velocity.set(0, 0, 0);
      tier.body.angularVelocity.set(0, 0, 0);
      tier.body.quaternion.set(0, 0, 0, 1);
    }
    this._recount();
  }

  _recount() {
    let lost = 0;
    let delivered = 0;
    let redDel = 0;
    let blueDel = 0;
    let redLost = 0;
    let blueLost = 0;

    for (const t of this.tiers) {
      if (t.state === 'lost') {
        lost += this.pizzasPerTier;
        if (t.teamColor === 'red') redLost += this.pizzasPerTier;
        if (t.teamColor === 'blue') blueLost += this.pizzasPerTier;
      } else if (t.state === 'delivered') {
        delivered += this.pizzasPerTier;
        if (t.teamColor === 'red') redDel += this.pizzasPerTier;
        if (t.teamColor === 'blue') blueDel += this.pizzasPerTier;
      }
    }

    this.lostPizzas = lost;
    this.deliveredPizzas = delivered;
    this.remainingPizzas = Math.max(0, this.totalPizzas - lost);
    this.teamDelivered = { red: redDel, blue: blueDel };
    this.teamLost = { red: redLost, blue: blueLost };
  }

  /**
   * Player attempts to pick up or drop an individual pizza bundle resting on the base.
   * In 2-team mode, players can only pick up pizzas matching their team color!
   */
  toggleIndividualPickup(playerId, playerPos, playerTeam = null) {
    // If already carrying an individual pizza bundle, release it onto the floor
    const held = this.tiers.find((t) => t.state === 'carried' && t.carrierId === playerId);
    if (held) {
      held.state = 'dropped';
      held.carrierId = null;
      held.body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.OBJECT | COLLISION_GROUPS.PIZZA | COLLISION_GROUPS.HAZARD;
      return { action: 'drop_pizza', tierIndex: held.index, teamColor: held.teamColor };
    }

    // Otherwise find the nearest dropped pizza on the base within 2.9m
    let best = null;
    let bestDist = 2.9;
    let wrongColorHit = false;
    for (const t of this.tiers) {
      if (t.state !== 'dropped') continue;
      const dist = Math.hypot(t.body.position.x - playerPos.x, t.body.position.z - playerPos.z);
      if (dist < bestDist && Math.abs(t.body.position.y - playerPos.y) < 2.2) {
        if (this.teamMode && playerTeam && t.teamColor !== playerTeam) {
          wrongColorHit = true;
          continue;
        }
        best = t;
        bestDist = dist;
      }
    }

    if (best) {
      best.state = 'carried';
      best.carrierId = playerId;
      best.body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.HAZARD;
      return { action: 'pickup_pizza', tierIndex: best.index, teamColor: best.teamColor };
    }
    if (wrongColorHit) {
      return { action: 'wrong_team_color' };
    }
    return { action: 'none' };
  }

  releasePlayerCarriedPizza(playerId) {
    for (const t of this.tiers) {
      if (t.state === 'carried' && t.carrierId === playerId) {
        t.state = 'dropped';
        t.carrierId = null;
        t.body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.OBJECT | COLLISION_GROUPS.PIZZA | COLLISION_GROUPS.HAZARD;
      }
    }
  }

  isPlayerCarryingIndividual(playerId) {
    return this.tiers.some((t) => t.state === 'carried' && t.carrierId === playerId);
  }

  /**
   * Deliver all pizzas currently stacked on the main tray (called when tray reaches finish).
   */
  deliverStackedOnTray() {
    let count = 0;
    for (const t of this.tiers) {
      if (t.state === 'stacked') {
        t.state = 'delivered';
        t.carrierId = null;
        count += this.pizzasPerTier;
      }
    }
    this._recount();
    return count;
  }

  /**
   * Count active (still playable: stacked, dropped on base, or carried) pizzas.
   */
  getActivePlayableCount() {
    let active = 0;
    for (const t of this.tiers) {
      if (t.state === 'stacked' || t.state === 'dropped' || t.state === 'carried') {
        active += this.pizzasPerTier;
      }
    }
    return active;
  }

  update(dt, windForce = null, playersMap = null, finishPos = null, finishRadius = 5.5, magnetActive = false) {
    let newlyLost = 0;
    let newlyDropped = 0;
    let newlyDelivered = 0;
    const trayPos = this.trayBody.position;
    const trayVel = this.trayBody.velocity;
    const trayUp = this.trayBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));

    const accelX = dt > 0 ? (trayVel.x - this.prevTrayVel.x) / dt : 0;
    const accelZ = dt > 0 ? (trayVel.z - this.prevTrayVel.z) / dt : 0;
    this.prevTrayVel.copy(trayVel);

    const tiltSeverity = Math.max(0, 1 - trayUp.y);
    let stackBrokenAbove = false;

    for (const tier of this.tiers) {
      if (tier.state === 'lost' || tier.state === 'delivered') continue;
      const b = tier.body;

      // 1. Stacked on the main tray
      if (tier.state === 'stacked') {
        if (stackBrokenAbove) {
          this._detachTier(tier, trayVel);
          newlyDropped += this.pizzasPerTier;
          continue;
        }

        const heightRatio = (tier.index + 1) / this.tierCount;
        const windX = windForce ? windForce.x * 0.048 * heightRatio : 0;
        const windZ = windForce ? windForce.z * 0.048 * heightRatio : 0;

        const magnetScale = magnetActive ? 0.45 : 1.0;
        const pushX = (-accelX * 0.025 * heightRatio + trayUp.x * 6.8 * heightRatio + windX) * magnetScale;
        const pushZ = (-accelZ * 0.025 * heightRatio + trayUp.z * 6.8 * heightRatio + windZ) * magnetScale;

        const restoreK = (14 - heightRatio * 5.5) * (magnetActive ? 1.5 : 1.0);
        const dampC = 4.6;
        tier.swayVx += (pushX - tier.swayX * restoreK - tier.swayVx * dampC) * dt;
        tier.swayVz += (pushZ - tier.swayZ * restoreK - tier.swayVz * dampC) * dt;
        tier.swayX += tier.swayVx * dt;
        tier.swayZ += tier.swayVz * dt;

        const stackOffset = 0.27 + tier.index * this.tierHeight;
        const targetX = trayPos.x + trayUp.x * stackOffset + tier.swayX;
        const targetY = trayPos.y + trayUp.y * stackOffset;
        const targetZ = trayPos.z + trayUp.z * stackOffset + tier.swayZ;

        const wallDrift = Math.hypot(b.position.x - targetX, b.position.z - targetZ);
        const swayMag = Math.hypot(tier.swayX, tier.swayZ);

        if (swayMag > 0.65 || tiltSeverity > 0.42 || wallDrift > 0.95) {
          this._detachTier(tier, trayVel);
          stackBrokenAbove = true;
          newlyDropped += this.pizzasPerTier;
        } else {
          const pull = Math.min(0.85, 24 * dt);
          b.position.x += (targetX - b.position.x) * pull;
          b.position.y += (targetY - b.position.y) * pull;
          b.position.z += (targetZ - b.position.z) * pull;
          b.velocity.set(trayVel.x + tier.swayVx, trayVel.y, trayVel.z + tier.swayVz);

          const tiltQ = new CANNON.Quaternion();
          tiltQ.setFromEuler(tier.swayZ * 0.25, 0, -tier.swayX * 0.25);
          this.trayBody.quaternion.mult(tiltQ, b.quaternion);
          b.angularVelocity.set(0, 0, 0);
        }
      }
      // 2. Individually carried by a player!
      else if (tier.state === 'carried') {
        const carrier = playersMap?.get(tier.carrierId);
        if (!carrier) {
          tier.state = 'dropped';
          tier.carrierId = null;
          continue;
        }
        const yaw = carrier.yaw || 0;
        const holdX = carrier.body.position.x + Math.sin(yaw) * 0.85;
        const holdY = carrier.body.position.y + 0.55;
        const holdZ = carrier.body.position.z + Math.cos(yaw) * 0.85;
        b.position.set(holdX, holdY, holdZ);
        b.velocity.copy(carrier.body.velocity);
        b.angularVelocity.set(0, 0, 0);
        b.quaternion.setFromEuler(0, yaw, 0);

        // Check if carried pizza reached the finish delivery zone!
        if (finishPos) {
          const df = Math.hypot(b.position.x - finishPos[0], b.position.z - finishPos[2]);
          if (df <= finishRadius + 1.2 && Math.abs(b.position.y - finishPos[1]) < 4.5) {
            tier.state = 'delivered';
            tier.carrierId = null;
            newlyDelivered += this.pizzasPerTier;
          }
        }
      }
      // 3. Dropped onto the base — stays pickable as long as it hasn't fallen off the edge!
      else if (tier.state === 'dropped') {
        if (windForce) {
          b.applyForce(new CANNON.Vec3(windForce.x * 0.06, 0, windForce.z * 0.06));
        }
        // Fell off the base into the abyss -> permanently lost!
        if (b.position.y < this.fallLimitY + 2.5) {
          tier.state = 'lost';
          tier.lost = true;
          tier.lostAt = Date.now();
          newlyLost += this.pizzasPerTier;
        } else if (finishPos) {
          // If slid right onto the finish pad, count it as delivered!
          const df = Math.hypot(b.position.x - finishPos[0], b.position.z - finishPos[2]);
          if (df <= finishRadius && Math.abs(b.position.y - finishPos[1]) < 3.5) {
            tier.state = 'delivered';
            newlyDelivered += this.pizzasPerTier;
          }
        }
      }
    }

    if (newlyLost > 0 || newlyDelivered > 0) {
      this._recount();
    }

    return {
      newlyLost,
      newlyDropped,
      newlyDelivered,
      remainingPizzas: this.remainingPizzas,
      lostPizzas: this.lostPizzas,
      deliveredPizzas: this.deliveredPizzas,
      activePlayable: this.getActivePlayableCount(),
      teamMode: this.teamMode,
      teamDelivered: { ...this.teamDelivered }
    };
  }

  _detachTier(tier, trayVel) {
    tier.detached = true;
    tier.state = 'dropped';
    tier.body.collisionFilterMask = COLLISION_GROUPS.WORLD | COLLISION_GROUPS.OBJECT | COLLISION_GROUPS.PIZZA | COLLISION_GROUPS.HAZARD;
    tier.body.velocity.set(
      trayVel.x + tier.swayVx * 2.0 + (Math.random() - 0.5) * 2.2,
      trayVel.y + 1.1,
      trayVel.z + tier.swayVz * 2.0 + (Math.random() - 0.5) * 2.2
    );
    tier.body.angularVelocity.set(
      (Math.random() - 0.5) * 4.5,
      (Math.random() - 0.5) * 2.5,
      (Math.random() - 0.5) * 4.5
    );
  }

  serialize() {
    return {
      remainingPizzas: this.remainingPizzas,
      lostPizzas: this.lostPizzas,
      deliveredPizzas: this.deliveredPizzas,
      teamMode: this.teamMode,
      teamDelivered: { ...this.teamDelivered },
      tiers: this.tiers.map((t) => ({
        i: t.index,
        c: t.teamColor,
        s: t.state,
        lost: t.state === 'lost',
        p: [
          Math.round(t.body.position.x * 100) / 100,
          Math.round(t.body.position.y * 100) / 100,
          Math.round(t.body.position.z * 100) / 100
        ],
        q: [
          Math.round(t.body.quaternion.x * 1000) / 1000,
          Math.round(t.body.quaternion.y * 1000) / 1000,
          Math.round(t.body.quaternion.z * 1000) / 1000,
          Math.round(t.body.quaternion.w * 1000) / 1000
        ]
      }))
    };
  }

  clear() {
    for (const tier of this.tiers) {
      this.physics.removeBody(tier.body);
    }
    this.tiers = [];
  }
}
