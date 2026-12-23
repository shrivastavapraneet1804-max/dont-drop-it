/**
 * Procedural Web Audio API + Meme Voiceover sound synthesizer (v7).
 * Includes weapon switch clicks, new animal SFX (goose honk, bear growl, rubber duck),
 * bathroom door slam, Grandpa dance + cartoon fart finale, subway bell, coins, and tournament fanfare.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterVolume = 0.75;
    this.enabled = true;
    this.platformMuted = false;
    this.lastFootstepMs = 0;
    this.lastSnoreMs = 0;
    this.lastWindMs = 0;
    this.memeToggle = 0;
  }

  _ensureCtx() {
    if (!this.enabled || this.platformMuted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setPlatformMuted(muted) {
    this.platformMuted = Boolean(muted);
    if (!this.ctx) return;
    if (this.platformMuted && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!this.platformMuted && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolume(vol, enabled = true) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.enabled = enabled;
  }

  _tone(freq, duration, type = 'sine', gainVal = 0.2, freqEnd = null, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal * this.masterVolume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, gainVal = 0.15, filterFreq = 1200, filterType = 'bandpass', delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainVal * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playFootstep(running = false) {
    const now = Date.now();
    const interval = running ? 220 : 340;
    if (now - this.lastFootstepMs < interval) return;
    this.lastFootstepMs = now;
    this._tone(running ? 135 : 105, 0.055, 'triangle', 0.09, 55);
  }

  playGrab() {
    this._tone(320, 0.09, 'triangle', 0.18, 520);
    this._tone(520, 0.08, 'sine', 0.12, 680, 0.06);
  }

  playRelease() {
    this._tone(420, 0.1, 'triangle', 0.15, 220);
  }

  playWeaponSwitch() {
    this._tone(680, 0.05, 'triangle', 0.14, 980, 0);
    this._tone(980, 0.06, 'sine', 0.1, 1240, 0.04);
  }

  playCrack(stage = 2) {
    const base = 1800 + stage * 350;
    this._noise(0.14, 0.22, base, 'highpass');
    this._tone(base, 0.09, 'sawtooth', 0.1, base * 0.65);
  }

  playGlassBreak() {
    this._noise(0.55, 0.35, 2400, 'highpass');
    for (let i = 0; i < 6; i++) {
      this._tone(1600 + Math.random() * 2600, 0.12, 'triangle', 0.12, 900, i * 0.045);
    }
  }

  playPizzaFall() {
    this._tone(380, 0.24, 'sine', 0.16, 130);
    this._noise(0.1, 0.1, 600, 'lowpass');
  }

  playGrandpaSnore() {
    const now = Date.now();
    if (now - this.lastSnoreMs < 2400) return;
    this.lastSnoreMs = now;
    this._tone(95, 0.55, 'sawtooth', 0.06, 135);
  }

  playGrandpaWake() {
    this._tone(440, 0.14, 'square', 0.2, 680);
    this._tone(680, 0.22, 'sawtooth', 0.22, 920, 0.14);
  }

  playWindGust() {
    const now = Date.now();
    if (now - this.lastWindMs < 1400) return;
    this.lastWindMs = now;
    this._noise(0.9, 0.08, 480, 'bandpass');
  }

  playCheckpoint() {
    this._tone(523.25, 0.12, 'triangle', 0.18, null, 0);
    this._tone(659.25, 0.12, 'triangle', 0.18, null, 0.1);
    this._tone(783.99, 0.22, 'triangle', 0.2, null, 0.2);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, i === 3 ? 0.45 : 0.14, 'triangle', 0.22, null, i * 0.11);
    });
  }

  playTournamentFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this._tone(n, i === 6 ? 0.65 : 0.14, 'triangle', 0.24, null, i * 0.12);
    });
  }

  playFailure() {
    this.playTrollingLose();
  }

  playTrollingLose() {
    if (!this.enabled) return;
    const mode = this.memeToggle % 2;
    this.memeToggle++;

    if (mode === 0) {
      const cackle = [740, 880, 740, 920, 680, 860, 620, 780, 520];
      cackle.forEach((f, i) => {
        this._tone(f, 0.09, 'sawtooth', 0.18, f * 1.18, i * 0.11);
      });
      this._tone(310, 0.45, 'triangle', 0.16, 140, 1.05);
      this._speakMeme('Ha ha ha ha! Cat laugh! Skill issue!');
    } else {
      this._tone(110, 0.35, 'sine', 0.35, 38, 0);
      const wah = [311, 293, 277, 261];
      wah.forEach((n, i) => {
        this._tone(n, i === 3 ? 0.55 : 0.2, 'sawtooth', 0.17, i === 3 ? 190 : n * 0.94, 0.22 + i * 0.21);
      });
      this._speakMeme('L M A O! Noob! Better luck next time!');
    }
  }

  _speakMeme(phrase) {
    if (typeof window === 'undefined' || !window.speechSynthesis || !this.enabled) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(phrase);
      u.rate = 1.25;
      u.pitch = 1.45;
      u.volume = Math.min(1, this.masterVolume);
      window.speechSynthesis.speak(u);
    } catch {
      // ignore if speech synthesis unavailable
    }
  }

  playClick() {
    this._tone(600, 0.05, 'sine', 0.12, 760);
  }

  playBullCharge() {
    this._tone(125, 0.32, 'sawtooth', 0.24, 62, 0);
    this._tone(105, 0.28, 'sawtooth', 0.2, 48, 0.16);
  }

  playCatFart() {
    this._tone(185, 0.38, 'sawtooth', 0.26, 52, 0);
    this._noise(0.32, 0.18, 340, 'lowpass');
    this._tone(110, 0.24, 'square', 0.16, 44, 0.18);
  }

  playGooseHonk() {
    this._tone(580, 0.14, 'sawtooth', 0.2, 430, 0);
    this._tone(520, 0.16, 'sawtooth', 0.18, 390, 0.14);
  }

  playAnimalHit() {
    this._tone(240, 0.14, 'sawtooth', 0.22, 90, 0);
    this._noise(0.1, 0.18, 800, 'bandpass');
  }

  playRubberDuck() {
    this._tone(920, 0.08, 'sine', 0.2, 1380, 0);
    this._tone(1320, 0.09, 'sine', 0.18, 880, 0.08);
  }

  playSlip() {
    this._tone(420, 0.18, 'sine', 0.18, 1250, 0);
    this._tone(1100, 0.15, 'triangle', 0.16, 260, 0.14);
  }

  playBathroomDoor() {
    this._tone(140, 0.16, 'triangle', 0.28, 48, 0);
    this._noise(0.12, 0.25, 420, 'lowpass');
  }

  /**
   * Toilet Paper Delivery Signature Finale Audio:
   * Happy Grandpa dance jingle -> whoosh flight -> big cartoon fart -> door slam!
   */
  playGrandpaDanceFinale() {
    // 1. Happy bouncy dance jingle (0s - 1.5s)
    const dance = [523, 659, 784, 659, 880, 784, 1046];
    dance.forEach((f, i) => this._tone(f, 0.14, 'triangle', 0.2, null, i * 0.18));
    // 2. Comic launch whoosh (1.6s)
    this._tone(260, 0.55, 'sine', 0.22, 1180, 1.55);
    // 3. Big cartoon fart inside Golden Restroom (2.35s)
    this._tone(165, 0.65, 'sawtooth', 0.3, 42, 2.35);
    this._noise(0.55, 0.22, 280, 'lowpass', 2.35);
    this._tone(95, 0.35, 'square', 0.2, 36, 2.7);
    // 4. Restroom door slam (3.25s)
    this._tone(130, 0.18, 'triangle', 0.32, 42, 3.25);
    this._noise(0.14, 0.28, 360, 'lowpass', 3.25);
  }

  playSubwayBell() {
    this._tone(880, 0.18, 'sine', 0.2, 880, 0);
    this._tone(660, 0.22, 'sine', 0.2, 660, 0.2);
  }

  playCoin() {
    this._tone(987.77, 0.07, 'sine', 0.18, 987.77, 0);
    this._tone(1318.51, 0.14, 'sine', 0.2, 1318.51, 0.06);
  }

  playPunch() {
    this._tone(260, 0.09, 'triangle', 0.28, 75, 0);
    this._tone(580, 0.11, 'sine', 0.2, 240, 0.04);
    this._noise(0.08, 0.22, 1600, 'bandpass');
  }

  playPanClang() {
    this._tone(980, 0.22, 'triangle', 0.25, 620, 0);
    this._tone(1480, 0.16, 'sine', 0.18, 920, 0.02);
    this._noise(0.06, 0.16, 2200, 'highpass');
  }

  playBlasterPew() {
    this._tone(1100, 0.13, 'sawtooth', 0.18, 280, 0);
    this._tone(740, 0.09, 'sine', 0.14, 190, 0.03);
  }

  playHammerSmash() {
    this._tone(140, 0.28, 'sine', 0.34, 42, 0);
    this._noise(0.2, 0.28, 520, 'lowpass');
  }

  playEnemyKO() {
    this._tone(520, 0.1, 'triangle', 0.22, 780, 0);
    this._tone(780, 0.18, 'triangle', 0.22, 1170, 0.09);
  }

  playGrannyYell() {
    this._tone(640, 0.18, 'sawtooth', 0.2, 420, 0);
    this._tone(760, 0.2, 'square', 0.16, 360, 0.12);
  }

  playLaserZap() {
    this._tone(1350, 0.18, 'sawtooth', 0.18, 220, 0);
    this._tone(900, 0.14, 'square', 0.12, 180, 0.05);
  }

  playMomoSplat() {
    this._tone(340, 0.12, 'sine', 0.2, 95, 0);
    this._noise(0.12, 0.16, 700, 'lowpass');
  }

  playWaterSplash() {
    this._noise(0.35, 0.2, 950, 'bandpass');
    this._tone(280, 0.15, 'sine', 0.12, 520, 0);
  }

  playRpsLock() {
    this._tone(520, 0.08, 'triangle', 0.16);
    setTimeout(() => this._tone(780, 0.09, 'triangle', 0.14), 55);
  }

  playRpsReveal() {
    this._tone(440, 0.11, 'sawtooth', 0.14);
    setTimeout(() => this._tone(660, 0.12, 'triangle', 0.16), 90);
    setTimeout(() => this._tone(880, 0.18, 'triangle', 0.18), 180);
  }

  playRpsDraw() {
    this._tone(360, 0.12, 'sine', 0.14);
    setTimeout(() => this._tone(360, 0.16, 'sine', 0.14), 140);
  }

  playRpsLaunch() {
    this._tone(240, 0.25, 'sawtooth', 0.16, 720);
    this._noise(0.18, 0.12);
  }

  playPowerUp() {
    this._tone(440, 0.12, 'triangle', 0.2, 660, 0);
    this._tone(660, 0.14, 'triangle', 0.2, 990, 0.1);
  }
}
