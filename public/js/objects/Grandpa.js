import * as CANNON from 'cannon-es';

/**
 * Grandpa Express Sleep, Wake-Up & Roll-Off Physics Controller (v8).
 * Shared identically between authoritative server & solo client.
 * - Tracks Grandpa's sleep meter (100 -> 0) and bounded wake-up thrashing.
 * - Smooths tilt angles to reject single-frame physics contact jitter while preserving
 *   real roll-off danger when players tilt the stretcher past safe limits or suffer violent impacts.
 * - Always tracks stretcher velocity continuously (including while awake) so returning to sleep
 *   never creates a false acceleration spike.
 */
export class GrandpaSleepSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.sleepMeter = 100;
    this.isAwake = false;
    this.awakeTimer = 0;
    this.timesWoken = 0;
    this.snorePhase = 0;
    this.reactionMessage = '';
    this.lastImpactMs = 0;
    this.lastVelocity = new CANNON.Vec3();
    this._velInitialized = false;
    this.smoothedTilt = 0;
    this.dangerTiltTimer = 0;
    this.grandpaFellOff = false;
    this.slipWarning = false;
  }

  syncVelocity(stretcherBody) {
    if (stretcherBody?.velocity) {
      this.lastVelocity.copy(stretcherBody.velocity);
      this._velInitialized = true;
    } else {
      this.lastVelocity.set(0, 0, 0);
      this._velInitialized = false;
    }
    this.smoothedTilt = 0;
    this.dangerTiltTimer = 0;
    this.slipWarning = false;
  }

  registerImpact(impactVelocity, now = Date.now()) {
    if (!Number.isFinite(impactVelocity)) return;
    if (impactVelocity > 2.4 && now - this.lastImpactMs >= 240) {
      this.lastImpactMs = now;
      const shock = Math.min(32, (impactVelocity - 2.2) * 5.8);
      this.sleepMeter = Math.max(0, this.sleepMeter - shock);
      // Violent slam while already awake or massive impact can toss Grandpa off
      if (impactVelocity > 15.0 || (this.isAwake && impactVelocity > 9.5)) {
        this.grandpaFellOff = true;
        this.reactionMessage = 'WHOA!! GRANDPA FLEW OFF THE STRETCHER!';
      }
    }
  }

  update(dt, stretcherBody, { carrierCount = 0, stability = 100, tiltDegrees = 0, elapsed = 2.0 } = {}) {
    if (!stretcherBody || !Number.isFinite(dt) || dt <= 0) return this.getState();

    this.snorePhase += dt * 2.4;
    let wokeUpNow = false;
    let fellOffNow = false;

    // Continuous velocity tracking (prevents false acceleration spikes on first frame or sleep recovery)
    let accel = 0;
    if (!this._velInitialized) {
      this.lastVelocity.copy(stretcherBody.velocity);
      this._velInitialized = true;
    } else {
      const dv = stretcherBody.velocity.vsub(this.lastVelocity);
      // Clamp huge teleport/respawn spikes (> 60 m/s^2 single-frame jump) while preserving real impacts
      accel = Math.min(55, dv.length() / dt);
      this.lastVelocity.copy(stretcherBody.velocity);
    }

    // Smooth tilt to eliminate single-frame collision jitter false positives
    const safeTilt = Number.isFinite(tiltDegrees) ? Math.max(0, Math.min(180, tiltDegrees)) : 0;
    const tiltAlpha = Math.min(1, dt * 10);
    this.smoothedTilt += (safeTilt - this.smoothedTilt) * tiltAlpha;

    // 1.8s spawn grace so initial floor settle never falsely dumps Grandpa
    if (elapsed > 1.8 && !this.grandpaFellOff) {
      if (this.smoothedTilt > 34) {
        this.slipWarning = true;
        this.dangerTiltTimer += dt * (this.isAwake ? 1.45 : 1.0);
        if (this.dangerTiltTimer >= 1.05 || this.smoothedTilt > 60) {
          this.grandpaFellOff = true;
          fellOffNow = true;
          this.reactionMessage = 'GRANDPA ROLLED OFF THE BED! Keep the stretcher level!';
        }
      } else {
        this.slipWarning = this.smoothedTilt > 24;
        this.dangerTiltTimer = Math.max(0, this.dangerTiltTimer - dt * 1.6);
      }
    }

    if (this.grandpaFellOff) {
      return { ...this.getState(), wokeUpNow: false, fellOffNow };
    }

    if (this.isAwake) {
      this.awakeTimer -= dt;
      // Comical but bounded thrashing while players carry him — forces stabilization without physics explosions
      if (carrierCount > 0) {
        const m = Math.max(1, stretcherBody.mass);
        const thrashTorque = Math.sin(this.snorePhase * 4.4) * m * 7.5;
        stretcherBody.torque.z += thrashTorque;
        stretcherBody.torque.x += Math.cos(this.snorePhase * 3.6) * m * 4.8;
        stretcherBody.torque.y += Math.cos(this.snorePhase * 2.8) * m * 2.8;

        // Clamp angular velocity so thrashing never spirals into an unrecoverable flip
        const av = stretcherBody.angularVelocity;
        const maxAng = 3.0;
        const angLen = av.length();
        if (angLen > maxAng) {
          av.scale(maxAng / angLen, av);
        }
      }

      if (this.awakeTimer <= 0) {
        this.isAwake = false;
        this.awakeTimer = 0;
        this.sleepMeter = 52; // Grumbles back into light sleep
        this.reactionMessage = 'Grandpa grumbled back to sleep... slow down!';
      }
      return { ...this.getState(), wokeUpNow: false, fellOffNow: false };
    }

    const speed = stretcherBody.velocity.length();

    let drain = 0;
    if (accel > 13.5) drain += Math.min(28, (accel - 13.5) * 1.05);
    if (speed > 11.5 && carrierCount > 0) drain += (speed - 11.5) * 2.0; // reckless sprinting rattles Grandpa
    if (this.smoothedTilt > 16) drain += (this.smoothedTilt - 16) * 0.85;
    if (stability < 52) drain += (52 - stability) * 0.24;
    if (carrierCount === 0 && speed > 1.8) drain += 12;

    // Gentle recovery when moving calmly and smoothly
    let recover = 0;
    if (carrierCount > 0 && stability > 72 && this.smoothedTilt < 13 && accel < 11 && speed < 9.8) {
      recover = 2.8;
    } else if (carrierCount === 0 && speed < 0.45 && this.smoothedTilt < 12) {
      recover = 1.6;
    }

    if (this.sleepMeter > 0) {
      this.sleepMeter = Math.max(0, Math.min(100, this.sleepMeter + (recover - drain) * dt));
    }

    if (this.sleepMeter <= 0) {
      this.isAwake = true;
      this.awakeTimer = 5.0;
      this.timesWoken++;
      wokeUpNow = true;
      const lines = [
        'WHOA! WATCH THE BUMPS, KIDDOS!',
        'HEY! WHERE ARE MY SLIPPERS?!',
        'STOP SHAKING MY BED!!',
        'IS THIS AN EARTHQUAKE?!'
      ];
      this.reactionMessage = lines[(this.timesWoken - 1) % lines.length];
    }

    return { ...this.getState(), wokeUpNow, fellOffNow: false };
  }

  getState() {
    return {
      sleepMeter: Math.round(this.sleepMeter * 10) / 10,
      isAwake: this.isAwake,
      awakeTimer: Math.max(0, Math.round(this.awakeTimer * 10) / 10),
      timesWoken: this.timesWoken,
      reactionMessage: this.reactionMessage,
      grandpaFellOff: this.grandpaFellOff,
      slipWarning: this.slipWarning,
      smoothedTilt: Math.round(this.smoothedTilt * 10) / 10
    };
  }
}
