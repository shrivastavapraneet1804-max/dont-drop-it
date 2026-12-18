import * as CANNON from 'cannon-es';

/**
 * Physical handle-based cooperative carry system (v7).
 * Connects player hands to actual local handle anchors on the carried rigid body
 * using spring-damper forces & torque — never teleporting or using fixed offsets.
 * Includes grab cooldown validation, handle availability checks, opposing-input torque,
 * and safe carrier disconnect cleanup.
 */
export class CarryPhysics {
  constructor() {
    this.attachments = new Map(); // playerId -> { handleIndex, grabTime }
    this.lastGrabTimes = new Map(); // playerId -> timestamp ms
    this.grabCooldownMs = 220;
    this.grabRadius = 3.25;
    this.maxStretchBreak = 4.6;
    this.inputConflict = 0; // 0..1
    this.warningActive = false;
    this.warningText = '';
    this.totalDrops = 0;
  }

  reset() {
    this.attachments.clear();
    this.lastGrabTimes.clear();
    this.inputConflict = 0;
    this.warningActive = false;
    this.warningText = '';
    this.totalDrops = 0;
  }

  isPlayerCarrying(playerId) {
    return this.attachments.has(playerId);
  }

  getCarrierCount() {
    return this.attachments.size;
  }

  getAttachedHandleIndex(playerId) {
    return this.attachments.get(playerId)?.handleIndex ?? -1;
  }

  getHandleWorldPosition(objectBody, handle) {
    const local = new CANNON.Vec3(handle.offset[0], handle.offset[1], handle.offset[2]);
    return objectBody.pointToWorldFrame(local);
  }

  findNearestAvailableHandle(playerPos, objectBody, handles) {
    const taken = new Set([...this.attachments.values()].map((a) => a.handleIndex));
    let bestIndex = -1;
    let bestDist = Infinity;

    for (let i = 0; i < handles.length; i++) {
      if (taken.has(i)) continue;
      const worldPos = this.getHandleWorldPosition(objectBody, handles[i]);
      const dx = playerPos.x - worldPos.x;
      const dy = (playerPos.y + 0.5) - worldPos.y;
      const dz = playerPos.z - worldPos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist <= this.grabRadius && dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }
    return bestIndex;
  }

  toggleGrab(playerId, playerPos, objectBody, handles, now = Date.now()) {
    if (!objectBody || !handles || handles.length === 0) {
      return { action: 'none' };
    }
    if (this.attachments.has(playerId)) {
      const prev = this.attachments.get(playerId);
      this.attachments.delete(playerId);
      this.lastGrabTimes.set(playerId, now);
      if (this.attachments.size === 0) {
        this.totalDrops++;
      }
      return { action: 'release', handleIndex: prev.handleIndex };
    }

    // Grab cooldown check
    const lastGrab = this.lastGrabTimes.get(playerId) || 0;
    if (now - lastGrab < this.grabCooldownMs) {
      return { action: 'cooldown' };
    }

    const handleIndex = this.findNearestAvailableHandle(playerPos, objectBody, handles);
    if (handleIndex === -1) {
      return { action: 'out_of_range' };
    }
    this.attachments.set(playerId, { handleIndex, grabTime: now });
    this.lastGrabTimes.set(playerId, now);
    return { action: 'grab', handleIndex };
  }

  releasePlayer(playerId) {
    if (this.attachments.has(playerId)) {
      const prev = this.attachments.get(playerId);
      this.attachments.delete(playerId);
      if (this.attachments.size <= 1) {
        this.inputConflict = 0;
      }
      return { released: true, handleIndex: prev.handleIndex };
    }
    return { released: false, handleIndex: -1 };
  }

  releaseAll() {
    this.attachments.clear();
    this.inputConflict = 0;
    this.warningActive = false;
    this.warningText = '';
  }

  /**
   * Apply spring-damper carrying forces and realistic opposing-input torque.
   * playersMap: Map<playerId, { body, moveDir: {x,z}, yaw, isGrounded, isRunning }>
   * teamPlayerCount: number of players assigned to THIS cargo's team (1 for solo or 1v1; 2+ for co-op/2v2).
   */
  update(dt, playersMap, objectBody, objectConfig, teamPlayerCount = 1) {
    if (!objectBody || !objectConfig) {
      this.inputConflict = 0;
      this.warningActive = false;
      this.warningText = '';
      return { carrierCount: 0, inputConflict: 0, forcedReleases: [] };
    }

    const handles = objectConfig.handles || [];
    const forcedReleases = [];
    const activeCarriers = [];

    for (const [playerId, att] of this.attachments.entries()) {
      const player = playersMap.get(playerId);
      if (!player || !player.body || player.respawning || player.disconnected) {
        this.attachments.delete(playerId);
        forcedReleases.push(playerId);
        continue;
      }
      const handle = handles[att.handleIndex];
      if (!handle) {
        this.attachments.delete(playerId);
        forcedReleases.push(playerId);
        continue;
      }

      const anchorWorld = this.getHandleWorldPosition(objectBody, handle);
      const forwardX = Math.sin(player.yaw || 0);
      const forwardZ = Math.cos(player.yaw || 0);
      const handTarget = new CANNON.Vec3(
        player.body.position.x + forwardX * 0.65,
        player.body.position.y + 0.55 + (objectConfig.carryHeightOffset || 0),
        player.body.position.z + forwardZ * 0.65
      );

      const diff = handTarget.vsub(anchorWorld);
      const stretch = diff.length();

      if (stretch > this.maxStretchBreak) {
        this.attachments.delete(playerId);
        forcedReleases.push(playerId);
        if (this.attachments.size === 0) this.totalDrops++;
        continue;
      }

      const ramp = Math.min(1, Math.max(0.25, (Date.now() - (att.grabTime || 0)) / 450));
      activeCarriers.push({ playerId, player, handle, anchorWorld, handTarget, diff, stretch, ramp });
    }

    if (activeCarriers.length === 0) {
      this.inputConflict = Math.max(0, this.inputConflict - dt * 2.5);
      this.warningActive = false;
      this.warningText = '';
      return { carrierCount: 0, inputConflict: this.inputConflict, forcedReleases };
    }

    // Evaluate cooperation / conflict between carriers
    let conflict = 0;
    if (activeCarriers.length >= 2) {
      let pairCount = 0;
      let conflictSum = 0;
      for (let i = 0; i < activeCarriers.length; i++) {
        for (let j = i + 1; j < activeCarriers.length; j++) {
          const a = activeCarriers[i].player.moveDir || { x: 0, z: 0 };
          const b = activeCarriers[j].player.moveDir || { x: 0, z: 0 };
          const magA = Math.hypot(a.x, a.z);
          const magB = Math.hypot(b.x, b.z);
          if (magA > 0.15 || magB > 0.15) {
            if (magA > 0.15 && magB > 0.15) {
              const dot = (a.x * b.x + a.z * b.z) / (magA * magB);
              conflictSum += (1 - dot) * 0.5;
            } else {
              conflictSum += 0.35;
            }
            pairCount++;
          }
        }
      }
      if (pairCount > 0) conflict = Math.min(1, conflictSum / pairCount);
    }

    this.inputConflict += (conflict - this.inputConflict) * Math.min(1, dt * 6);
    this.warningActive = this.inputConflict > 0.45;
    this.warningText = this.inputConflict > 0.72
      ? 'OPPOSING PULL! COORDINATE!'
      : this.inputConflict > 0.45
        ? 'UNBALANCED CARRY!'
        : '';

    // MULTIPLAYER 2-PLAYER REQUIREMENT for Glass Run & Grandpa Express when team has 2+ players
    const mpRequiresTeam = teamPlayerCount >= 2 && (objectConfig.type === 'glass' || objectConfig.type === 'grandpa');
    const mpSoloDrag = mpRequiresTeam && activeCarriers.length === 1;
    let soloDragDamage = 0;

    if (mpSoloDrag) {
      const c0 = activeCarriers[0];
      const moveMag = Math.hypot(c0.player.moveDir?.x || 0, c0.player.moveDir?.z || 0);
      this.warningActive = true;
      this.warningText = objectConfig.type === 'glass'
        ? 'TOO HEAVY FOR 1 PLAYER! DRAGGING WILL BREAK THE GLASS!'
        : 'TOO HEAVY FOR 1 PLAYER! NEED A PARTNER FOR GRANDPA!';
      if (moveMag > 0.2 || c0.stretch > 1.35) {
        soloDragDamage = 44 * dt;
      }
    }

    const mass = Math.max(1, objectBody.mass);
    const stiffness = (objectConfig.carryStiffness ?? 36) * mass;
    const damping = (objectConfig.carryDamping ?? 7.5) * mass;
    const maxForce = mass * 115;

    for (const c of activeCarriers) {
      const pointVel = objectBody.getVelocityAtWorldPoint(c.anchorWorld, new CANNON.Vec3());
      const relVel = c.player.body.velocity.vsub(pointVel);

      const effStiff = stiffness * c.ramp;
      const force = new CANNON.Vec3(
        c.diff.x * effStiff + relVel.x * damping,
        c.diff.y * (effStiff * 1.1) + relVel.y * (damping * 1.35),
        c.diff.z * effStiff + relVel.z * damping
      );

      const fLen = force.length();
      if (fLen > maxForce) {
        force.scale(maxForce / fLen, force);
      }

      if (mpSoloDrag) {
        force.y = Math.min(force.y, mass * 2.5);
        force.x *= 0.28;
        force.z *= 0.28;
        c.player.body.velocity.x *= 0.25;
        c.player.body.velocity.z *= 0.25;
      }
      const relPoint = c.anchorWorld.vsub(objectBody.position);
      objectBody.applyForce(force, relPoint);

      // Weight-based pull-back feel on player (clamped)
      const pullBack = force.scale(-0.016 / Math.max(1, c.player.body.mass));
      pullBack.y = 0;
      const pbLen = Math.hypot(pullBack.x, pullBack.z);
      if (pbLen > 1.8) {
        pullBack.x *= 1.8 / pbLen;
        pullBack.z *= 1.8 / pbLen;
      }
      c.player.body.velocity.x += pullBack.x * dt;
      c.player.body.velocity.z += pullBack.z * dt;
    }

    // Single-carrier counterbalance for Solo Practice or 1v1 teams
    const isSingleCarrierTeam = teamPlayerCount <= 1 && activeCarriers.length === 1;
    const localUp = objectBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    const worldUp = new CANNON.Vec3(0, 1, 0);
    const tiltAxis = localUp.cross(worldUp);

    if (isSingleCarrierTeam) {
      const c = activeCarriers[0];
      const comLift = new CANNON.Vec3(0, mass * Math.abs(objectBody.world?.gravity.y || 18) * 0.82, 0);
      objectBody.applyForce(comLift);

      const stabilizeStrength = mass * 36;
      objectBody.torque.x += tiltAxis.x * stabilizeStrength - objectBody.angularVelocity.x * mass * 6.0;
      objectBody.torque.z += tiltAxis.z * stabilizeStrength - objectBody.angularVelocity.z * mass * 6.0;

      const objForward = objectBody.quaternion.vmult(new CANNON.Vec3(0, 0, 1));
      const targetYaw = c.player.yaw || 0;
      const desiredFwd = new CANNON.Vec3(Math.sin(targetYaw), 0, Math.cos(targetYaw));
      const yawCross = objForward.x * desiredFwd.z - objForward.z * desiredFwd.x;
      objectBody.torque.y -= yawCross * mass * 7.5 + objectBody.angularVelocity.y * mass * 2.5;
    } else if (activeCarriers.length >= 2) {
      const coopFactor = Math.max(0.15, 1 - this.inputConflict * 0.85);
      const stabilizeStrength = mass * 38 * coopFactor;
      objectBody.torque.x += tiltAxis.x * stabilizeStrength - objectBody.angularVelocity.x * mass * 6.5;
      objectBody.torque.z += tiltAxis.z * stabilizeStrength - objectBody.angularVelocity.z * mass * 6.5;

      if (this.inputConflict > 0.35) {
        const wobbleTorque = this.inputConflict * mass * 6.5;
        objectBody.torque.x += Math.sin(Date.now() * 0.012) * wobbleTorque;
        objectBody.torque.z += Math.cos(Date.now() * 0.015) * wobbleTorque;
      }
    }

    // Clamp excessive angular velocity during active carry to prevent stretcher/cargo spin explosions
    const maxCarryAngVel = objectConfig.type === 'grandpa' ? 3.2 : 5.5;
    const angMag = objectBody.angularVelocity.length();
    if (angMag > maxCarryAngVel) {
      objectBody.angularVelocity.scale(maxCarryAngVel / angMag, objectBody.angularVelocity);
    }

    return {
      carrierCount: activeCarriers.length,
      inputConflict: this.inputConflict,
      forcedReleases,
      mpSoloDrag,
      soloDragDamage
    };
  }
}
