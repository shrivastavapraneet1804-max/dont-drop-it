/**
 * Durability & 5-stage visual damage system driven by physical impact velocity
 * and direct hazard damage (Bull hits, PvP punches, MP solo-drag, broth spill).
 * Stage 1: 81–100% (Perfect)
 * Stage 2: 61–80%  (Small cracks)
 * Stage 3: 36–60%  (Multiple cracks)
 * Stage 4: 1–35%   (Critical damage)
 * Stage 5: 0%      (Complete breakage)
 */
export class DurabilitySystem {
  constructor(options = {}) {
    this.maxDurability = options.maxDurability ?? 100;
    this.durability = this.maxDurability;
    this.fragility = options.fragility ?? 1.0;
    this.minImpactVelocity = options.minImpactVelocity ?? 2.3;
    this.cooldownMs = options.cooldownMs ?? 240;
    this.lastImpactTime = 0;
    this.broken = false;
    this.impactHistory = [];
  }

  reset(options = {}) {
    if (options.fragility !== undefined) this.fragility = options.fragility;
    if (options.minImpactVelocity !== undefined) this.minImpactVelocity = options.minImpactVelocity;
    this.durability = this.maxDurability;
    this.broken = false;
    this.lastImpactTime = 0;
    this.impactHistory = [];
  }

  getCrackStage() {
    if (this.broken || this.durability <= 0) return 5;
    const pct = (this.durability / this.maxDurability) * 100;
    if (pct > 80) return 1;
    if (pct > 60) return 2;
    if (pct > 35) return 3;
    return 4;
  }

  applyDirectDamage(rawAmount, now = Date.now()) {
    if (this.broken || rawAmount <= 0) {
      return { damaged: false, damage: 0, prevStage: this.getCrackStage(), stage: this.getCrackStage(), stageChanged: false, brokeNow: false, durability: this.durability };
    }
    const prevStage = this.getCrackStage();
    const damage = Math.min(this.durability, Math.round(rawAmount * 10) / 10);
    this.durability = Math.max(0, this.durability - damage);
    const stage = this.getCrackStage();
    const brokeNow = this.durability <= 0;
    if (brokeNow) this.broken = true;

    this.impactHistory.push({ time: now, velocity: 0, damage, stage });
    if (this.impactHistory.length > 30) this.impactHistory.shift();

    return {
      damaged: damage > 0,
      damage,
      prevStage,
      stage,
      stageChanged: stage !== prevStage,
      brokeNow,
      durability: this.durability
    };
  }

  applyImpact(impactVelocity, surfaceHardness = 1.0, now = Date.now()) {
    if (this.broken) return { damaged: false, damage: 0, stage: 5, brokeNow: false };
    if (impactVelocity < this.minImpactVelocity) {
      return { damaged: false, damage: 0, stage: this.getCrackStage(), brokeNow: false };
    }
    if (now - this.lastImpactTime < this.cooldownMs) {
      return { damaged: false, damage: 0, stage: this.getCrackStage(), brokeNow: false };
    }

    this.lastImpactTime = now;
    const prevStage = this.getCrackStage();

    // Non-linear damage curve: gentle bumps chip; hard slams shatter
    const excess = impactVelocity - this.minImpactVelocity;
    const rawDamage = (4.5 + excess * 6.2 + excess * excess * 0.55) * this.fragility * surfaceHardness;
    const damage = Math.min(this.durability, Math.round(rawDamage * 10) / 10);

    this.durability = Math.max(0, this.durability - damage);
    const stage = this.getCrackStage();
    const brokeNow = this.durability <= 0;
    if (brokeNow) {
      this.broken = true;
    }

    this.impactHistory.push({ time: now, velocity: impactVelocity, damage, stage });
    if (this.impactHistory.length > 30) this.impactHistory.shift();

    return {
      damaged: damage > 0,
      damage,
      prevStage,
      stage,
      stageChanged: stage !== prevStage,
      brokeNow,
      durability: this.durability
    };
  }
}
