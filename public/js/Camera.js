import * as THREE from 'three';

/**
 * Smooth third-person orbit/follow camera with Menu diorama mode
 * and cinematic failure slow-orbit focus.
 */
export class GameCamera {
  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 500);
    this.yaw = 0;
    this.pitch = 0.42;
    this.distance = 11.5;
    this.sensitivity = 1.0;

    this.currentPos = new THREE.Vector3(0, 8, 12);
    this.currentLook = new THREE.Vector3(0, 1.5, -2);
    this.shakeAmount = 0;
    this.mode = 'menu'; // menu | play | failure | victory
    this.menuTime = 0;
    this.cinematicTarget = new THREE.Vector3(0, 1, -4);
  }

  resize(width, height) {
    this.camera.aspect = Math.max(0.1, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  setMode(mode, focusPos = null) {
    this.mode = mode;
    if (focusPos) {
      this.cinematicTarget.set(focusPos.x, focusPos.y, focusPos.z);
    }
  }

  addShake(amount = 0.35) {
    this.shakeAmount = Math.min(1.2, this.shakeAmount + amount);
  }

  applyLookDelta(dx, dy) {
    if (this.mode !== 'play') return;
    this.yaw -= dx * 0.0045 * this.sensitivity;
    this.pitch = Math.max(0.16, Math.min(1.15, this.pitch + dy * 0.0038 * this.sensitivity));
  }

  update(dt, targetPos, cargoPos = null) {
    this.menuTime += dt;

    if (this.mode === 'menu') {
      // Sweeping skyscraper diorama angle showing characters holding giant glass pane
      const angle = Math.sin(this.menuTime * 0.28) * 0.55 + 0.35;
      const desiredPos = new THREE.Vector3(
        Math.sin(angle) * 9.5,
        3.6 + Math.sin(this.menuTime * 0.5) * 0.4,
        -2.5 + Math.cos(angle) * 9.5
      );
      const desiredLook = new THREE.Vector3(0, 1.8, -5.0);
      this.currentPos.lerp(desiredPos, Math.min(1, dt * 3));
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 4));
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'failure' || this.mode === 'victory') {
      const orbitAngle = this.menuTime * (this.mode === 'victory' ? 0.65 : 0.45);
      const dist = this.mode === 'victory' ? 9.5 : 8.2;
      const desiredPos = new THREE.Vector3(
        this.cinematicTarget.x + Math.sin(orbitAngle) * dist,
        this.cinematicTarget.y + 4.2,
        this.cinematicTarget.z + Math.cos(orbitAngle) * dist
      );
      this.currentPos.lerp(desiredPos, Math.min(1, dt * 2.5));
      this.currentLook.lerp(this.cinematicTarget, Math.min(1, dt * 4));
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // Active play mode: strictly lock focus to the local player character (never shift to cargo)
    const focus = new THREE.Vector3();
    if (targetPos) {
      focus.set(targetPos.x, targetPos.y + 1.25, targetPos.z);
    } else {
      focus.copy(this.currentLook);
    }

    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    const desiredPos = new THREE.Vector3(
      focus.x + Math.sin(this.yaw) * horiz,
      focus.y + vert,
      focus.z + Math.cos(this.yaw) * horiz
    );

    const smooth = 1 - Math.exp(-dt * 8.5);
    this.currentPos.lerp(desiredPos, smooth);
    this.currentLook.lerp(focus, smooth * 1.15);

    this.camera.position.copy(this.currentPos);

    if (this.shakeAmount > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.6);
    }

    this.camera.lookAt(this.currentLook);
  }
}
