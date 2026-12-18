/**
 * Unified Desktop (WASD, E, F, Q, V, 1-5/Numpad1-5/C, Space, Shift, S/Ctrl Slide, Tab Scoreboard, Mouse)
 * & Mobile InputManager (v8).
 */
export class InputManager {
  constructor() {
    this.keys = new Set();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.isDraggingCamera = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this._bound = false;

    // Mobile virtual joystick state
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchSprint = false;
    this.touchJumpQueued = false;
    this.touchSlideQueued = false;

    this.onGrabToggle = null;
    this.onVehicleToggle = null;
    this.onPowerUpUse = null;
    this.onPunch = null;
    this.onWeaponSwitch = null;
    this.onSlide = null;
    this.onScoreboardToggle = null;
    this.onRespawnCheckpoint = null;
    this.onPauseToggle = null;

    this._bindDesktop();
  }

  _isTypingTarget(el) {
    if (!el) return false;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return true;
    if (el.isContentEditable) return true;
    return false;
  }

  _bindDesktop() {
    if (this._bound) return;
    this._bound = true;

    window.addEventListener('keydown', (e) => {
      if (this._isTypingTarget(document.activeElement)) return;
      const code = e.code;
      if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }

      if (code === 'Tab') {
        e.preventDefault();
        if (!e.repeat && this.onScoreboardToggle) this.onScoreboardToggle(true);
        this.keys.add(code);
        return;
      }

      if (!e.repeat && !this.keys.has(code)) {
        if (code === 'KeyE' && this.onGrabToggle) this.onGrabToggle();
        if (code === 'KeyF' && this.onVehicleToggle) this.onVehicleToggle();
        if (code === 'KeyQ' && this.onPowerUpUse) this.onPowerUpUse();
        if (code === 'KeyV' && this.onPunch) this.onPunch();
        // Number keys 1-5 select weapon slot index 0..4 (resolved per mode by Game.js)
        const slotMap = {
          Digit1: 0, Numpad1: 0,
          Digit2: 1, Numpad2: 1,
          Digit3: 2, Numpad3: 2,
          Digit4: 3, Numpad4: 3,
          Digit5: 4, Numpad5: 4
        };
        if (slotMap[code] !== undefined && this.onWeaponSwitch) {
          e.preventDefault();
          this.onWeaponSwitch(slotMap[code]);
        }
        if (code === 'KeyC' && this.onWeaponSwitch) {
          this.onWeaponSwitch(null);
        }
        if ((code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyS' || code === 'ArrowDown') && this.onSlide) {
          this.onSlide();
        }
        if (code === 'KeyR' && this.onRespawnCheckpoint) this.onRespawnCheckpoint();
        if (code === 'Escape' && this.onPauseToggle) this.onPauseToggle();
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab' && this.onScoreboardToggle) {
        this.onScoreboardToggle(false);
      }
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isDraggingCamera = false;
      if (this.onScoreboardToggle) this.onScoreboardToggle(false);
    });

    window.addEventListener('mousedown', (e) => {
      if (e.target.closest('.ui-interactive, button, input, select, .modal-card, .menu-panel')) return;
      if (e.button === 0 || e.button === 2) {
        this.isDraggingCamera = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) {
        this.mouseDeltaX += e.movementX || 0;
        this.mouseDeltaY += e.movementY || 0;
      } else if (this.isDraggingCamera) {
        this.mouseDeltaX += e.clientX - this.lastMouseX;
        this.mouseDeltaY += e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDraggingCamera = false;
    });
  }

  bindMobileControls({ joystickBase, joystickKnob, grabBtn, jumpBtn, punchBtn, slideBtn, vehicleBtn, powerupBtn, weaponBtns, cameraArea }) {
    if (joystickBase && joystickKnob) {
      let activeTouchId = null;
      const maxRadius = 44;

      const updateStick = (clientX, clientY) => {
        const rect = joystickBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) {
          dx = (dx / dist) * maxRadius;
          dy = (dy / dist) * maxRadius;
        }
        joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMoveX = dx / maxRadius;
        this.touchMoveZ = dy / maxRadius;
      };

      joystickBase.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        activeTouchId = t.identifier;
        updateStick(t.clientX, t.clientY);
      }, { passive: false });

      joystickBase.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === activeTouchId) {
            updateStick(t.clientX, t.clientY);
          }
        }
      }, { passive: false });

      const resetStick = () => {
        activeTouchId = null;
        joystickKnob.style.transform = 'translate(0px, 0px)';
        this.touchMoveX = 0;
        this.touchMoveZ = 0;
      };
      joystickBase.addEventListener('touchend', resetStick);
      joystickBase.addEventListener('touchcancel', resetStick);
    }

    if (grabBtn) {
      grabBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.onGrabToggle) this.onGrabToggle();
      }, { passive: false });
      grabBtn.addEventListener('click', () => {
        if (this.onGrabToggle) this.onGrabToggle();
      });
    }

    if (punchBtn) {
      punchBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.onPunch) this.onPunch();
      }, { passive: false });
      punchBtn.addEventListener('click', () => {
        if (this.onPunch) this.onPunch();
      });
    }

    if (slideBtn) {
      slideBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.touchSlideQueued = true;
        if (this.onSlide) this.onSlide();
      }, { passive: false });
      slideBtn.addEventListener('click', () => {
        this.touchSlideQueued = true;
        if (this.onSlide) this.onSlide();
      });
    }

    if (weaponBtns && typeof weaponBtns === 'object') {
      for (const [wId, btn] of Object.entries(weaponBtns)) {
        if (!btn) continue;
        btn.addEventListener('touchstart', (e) => {
          e.preventDefault();
          if (this.onWeaponSwitch) this.onWeaponSwitch(wId);
        }, { passive: false });
        btn.addEventListener('click', () => {
          if (this.onWeaponSwitch) this.onWeaponSwitch(wId);
        });
      }
    }

    if (jumpBtn) {
      jumpBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.touchJumpQueued = true;
      }, { passive: false });
      jumpBtn.addEventListener('click', () => {
        this.touchJumpQueued = true;
      });
    }

    if (vehicleBtn) {
      vehicleBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.onVehicleToggle) this.onVehicleToggle();
      }, { passive: false });
      vehicleBtn.addEventListener('click', () => {
        if (this.onVehicleToggle) this.onVehicleToggle();
      });
    }

    if (powerupBtn) {
      powerupBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.onUsePowerUp) this.onUsePowerUp();
      }, { passive: false });
      powerupBtn.addEventListener('click', () => {
        if (this.onUsePowerUp) this.onUsePowerUp();
      });
    }

    if (cameraArea) {
      let camTouchId = null;
      let lastX = 0;
      let lastY = 0;
      cameraArea.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (camTouchId !== null) return;
        const t = e.changedTouches[0];
        camTouchId = t.identifier;
        lastX = t.clientX;
        lastY = t.clientY;
      }, { passive: false });
      cameraArea.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === camTouchId) {
            this.mouseDeltaX += (t.clientX - lastX) * 1.4;
            this.mouseDeltaY += (t.clientY - lastY) * 1.4;
            lastX = t.clientX;
            lastY = t.clientY;
          }
        }
      }, { passive: false });
      const endCam = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === camTouchId) camTouchId = null;
        }
      };
      cameraArea.addEventListener('touchend', endCam);
      cameraArea.addEventListener('touchcancel', endCam);
    }
  }

  consumeMouseDelta() {
    const dx = this.mouseDeltaX;
    const dy = this.mouseDeltaY;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    return { dx, dy };
  }

  getMovementInput(cameraYaw = 0) {
    let forward = 0;
    let right = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    if (Math.abs(this.touchMoveX) > 0.08 || Math.abs(this.touchMoveZ) > 0.08) {
      right += this.touchMoveX;
      forward -= this.touchMoveZ;
    }

    const len = Math.hypot(right, forward);
    if (len > 1) {
      right /= len;
      forward /= len;
    }

    const sinY = Math.sin(cameraYaw);
    const cosY = Math.cos(cameraYaw);
    const moveX = right * cosY - forward * sinY;
    const moveZ = -right * sinY - forward * cosY;

    const jump = this.keys.has('Space') || this.touchJumpQueued;
    this.touchJumpQueued = false;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    const slide = this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.touchSlideQueued;
    this.touchSlideQueued = false;

    return { moveX, moveZ, jump, sprint, slide, yaw: cameraYaw };
  }
}
