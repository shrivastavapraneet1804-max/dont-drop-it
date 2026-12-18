import * as CANNON from 'cannon-es';

/**
 * Computes 0..100 stability score based on tilt, conflicting inputs,
 * impacts, sudden acceleration, and environmental wind/forces.
 */
export class StabilitySystem {
  constructor() {
    this.stability = 100;
    this.tiltDegrees = 0;
    this.lastVelocity = new CANNON.Vec3();
    this._velInitialized = false;
    this.jerkMagnitude = 0;
    this.recentImpactPenalty = 0;
  }

  reset() {
    this.stability = 100;
    this.tiltDegrees = 0;
    this.lastVelocity.set(0, 0, 0);
    this._velInitialized = false;
    this.jerkMagnitude = 0;
    this.recentImpactPenalty = 0;
  }

  registerImpact(impactVelocity) {
    if (Number.isFinite(impactVelocity) && impactVelocity > 1.8) {
      const penalty = Math.min(35, (impactVelocity - 1.5) * 4.5);
      this.stability = Math.max(0, this.stability - penalty);
      this.recentImpactPenalty = Math.min(1, this.recentImpactPenalty + penalty / 30);
    }
  }

  update(dt, objectBody, { carrierCount = 0, inputConflict = 0, windStrength = 0, isSlippery = false } = {}) {
    if (!objectBody || !Number.isFinite(dt) || dt <= 0) return this.stability;

    // 1. Tilt angle from vertical up
    const localUp = objectBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    const dotUp = Math.max(-1, Math.min(1, localUp.y));
    const rawTilt = (Math.acos(dotUp) * 180) / Math.PI;
    this.tiltDegrees = Number.isFinite(rawTilt) ? rawTilt : 0;

    // 2. Sudden acceleration / jerk (initialized safely on first frame to avoid spawn spike)
    let accel = 0;
    if (!this._velInitialized) {
      this.lastVelocity.copy(objectBody.velocity);
      this._velInitialized = true;
    } else {
      const dv = objectBody.velocity.vsub(this.lastVelocity);
      accel = Math.min(60, dv.length() / dt);
      this.lastVelocity.copy(objectBody.velocity);
    }
    this.jerkMagnitude = accel;

    let drain = 0;

    // Tilt drain
    if (this.tiltDegrees > 12) {
      drain += (this.tiltDegrees - 12) * 0.55;
    }

    // Input conflict drain
    if (inputConflict > 0.25) {
      drain += inputConflict * 26;
    }

    // Sudden acceleration drain
    if (accel > 14) {
      drain += Math.min(25, (accel - 14) * 0.9);
    }

    // Environmental forces drain
    if (windStrength > 0.5) {
      drain += windStrength * 1.4;
    }
    if (isSlippery && objectBody.velocity.length() > 1.5) {
      drain += 6.5;
    }

    // Dropped object loses stability rapidly if tumbling
    if (carrierCount === 0 && (this.tiltDegrees > 20 || objectBody.angularVelocity.length() > 0.8)) {
      drain += 18;
    }

    // Recovery when coordinated and steady
    let recovery = 0;
    if (carrierCount > 0 && inputConflict < 0.25 && this.tiltDegrees < 14 && accel < 12) {
      recovery = 11 + (carrierCount > 1 ? 5 : 0);
    } else if (carrierCount === 0 && objectBody.velocity.length() < 0.3 && this.tiltDegrees < 10) {
      recovery = 6;
    }

    this.stability = Math.max(0, Math.min(100, this.stability + (recovery - drain) * dt));
    this.recentImpactPenalty = Math.max(0, this.recentImpactPenalty - dt * 1.2);
    return this.stability;
  }
}
