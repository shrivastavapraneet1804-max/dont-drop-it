import * as THREE from 'three';

/**
 * Creates and animates stylized 3D characters with hats, outfit colors,
 * expressive faces, name tags, 3 switchable 3D weapons (Frying Pan, Blaster, Mega Hammer),
 * KO state, and physics-reactive animations:
 * idle, walk, run, carry_idle, carry_walk, struggling, falling, victory.
 */
export class PlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.characters = new Map(); // id -> { group, parts, weapons, animTime, targetPos, targetYaw }
  }

  _makeNameTag(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(16, 10, 224, 44, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(name || 'Carrier').slice(0, 14), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.1, 0.52, 1);
    sprite.position.set(0, 2.25, 0);
    return sprite;
  }

  _buildHat(hatId) {
    const hatGroup = new THREE.Group();
    if (hatId === 'chef') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.22, 12), mat);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), mat);
      puff.position.y = 0.2;
      hatGroup.add(base, puff);
    } else if (hatId === 'crown') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.24, 6), mat);
      hatGroup.add(ring);
    } else if (hatId === 'cap') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.3), mat);
      brim.position.set(0, 0.02, 0.22);
      hatGroup.add(dome, brim);
    } else if (hatId === 'viking') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.35 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
      const hL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 8), hornMat);
      hL.position.set(-0.32, 0.14, 0);
      hL.rotation.z = 0.8;
      const hR = hL.clone();
      hR.position.x = 0.32;
      hR.rotation.z = -0.8;
      hatGroup.add(dome, hL, hR);
    } else {
      // Classic safety hardhat
      const mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.1 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 14), mat);
      hatGroup.add(dome, brim);
    }
    hatGroup.position.set(0, 0.24, 0);
    return hatGroup;
  }

  _buildWeapons() {
    const mount = new THREE.Group();
    mount.position.set(0, -0.44, 0.14);

    // 1. Frying Pan
    const pan = new THREE.Group();
    const panMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
    const panHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), panMat);
    panHandle.rotation.x = Math.PI / 2;
    panHandle.position.z = 0.18;
    const panHead = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.08, 14), panMat);
    panHead.position.z = 0.52;
    pan.add(panHandle, panHead);

    // 2. Slingshot Blaster
    const blaster = new THREE.Group();
    const bBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.18, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.25 })
    );
    bBody.position.z = 0.24;
    const bNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 })
    );
    bNozzle.rotation.x = Math.PI / 2;
    bNozzle.position.z = 0.54;
    blaster.add(bBody, bNozzle);
    blaster.visible = false;

    // 3. Mega Hammer
    const hammer = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.78, 8),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.34;
    const mallet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.52, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.35, roughness: 0.3 })
    );
    mallet.rotation.z = Math.PI / 2;
    mallet.position.z = 0.72;
    const capL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 })
    );
    capL.rotation.z = Math.PI / 2;
    capL.position.set(-0.26, 0, 0.72);
    const capR = capL.clone();
    capR.position.x = 0.26;
    hammer.add(shaft, mallet, capL, capR);
    hammer.visible = false;

    mount.add(pan, blaster, hammer);
    return { mount, pan, blaster, hammer };
  }

  createCharacter(id, name = 'Carrier', cosmetics = {}) {
    if (this.characters.has(id)) return this.characters.get(id);

    const group = new THREE.Group();
    const outfitHex = cosmetics.outfitColor || '#3b82f6';
    const outfitMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(outfitHex), roughness: 0.45 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.55 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.38), outfitMat);
    torso.position.y = 0.86;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // High-vis stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.4), vestMat);
    stripe.position.y = 0.78;
    bodyPivot.add(stripe);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.46, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eyeL.position.set(-0.1, 0.04, 0.25);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    headGroup.add(eyeL, eyeR);

    const hat = this._buildHat(cosmetics.hat || 'hardhat');
    headGroup.add(hat);
    bodyPivot.add(headGroup);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.42, 1.12, 0);
    const armL = new THREE.Mesh(armGeo, outfitMat);
    armL.position.y = -0.22;
    armL.castShadow = true;
    armLPivot.add(armL);
    bodyPivot.add(armLPivot);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.42, 1.12, 0);
    const armR = new THREE.Mesh(armGeo, outfitMat);
    armR.position.y = -0.22;
    armR.castShadow = true;
    armRPivot.add(armR);

    // Attach 3D weapons to right hand
    const weapons = this._buildWeapons();
    armRPivot.add(weapons.mount);
    bodyPivot.add(armRPivot);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.52, 0.22);
    const legLPivot = new THREE.Group();
    legLPivot.position.set(-0.17, 0.52, 0);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.y = -0.26;
    legL.castShadow = true;
    legLPivot.add(legL);
    bodyPivot.add(legLPivot);

    const legRPivot = new THREE.Group();
    legRPivot.position.set(0.17, 0.52, 0);
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.y = -0.26;
    legR.castShadow = true;
    legRPivot.add(legR);
    bodyPivot.add(legRPivot);

    const nameTag = this._makeNameTag(name);
    group.add(nameTag);

    this.scene.add(group);
    const entry = {
      id,
      group,
      bodyPivot,
      headGroup,
      armLPivot,
      armRPivot,
      legLPivot,
      legRPivot,
      weapons,
      animTime: Math.random() * 10,
      cosmetics
    };
    this.characters.set(id, entry);
    return entry;
  }

  syncPlayers(dt, playersList, victoryMode = false) {
    const activeIds = new Set();

    for (const p of playersList) {
      activeIds.add(p.id);
      const char = this.characters.get(p.id) || this.createCharacter(p.id, p.name, p.cosmetics || {});
      char.animTime += dt;

      // Physics cylinder center is at y; character feet are at y - 0.75
      char.group.position.set(p.p[0], p.p[1] - 0.75, p.p[2]);
      char.group.rotation.y = p.yaw || 0;

      // Weapon visibility (hide while driving, carrying cargo, or KO'd)
      const showWeapon = !p.driving && !p.carrying && !p.ko;
      const wId = p.weapon || 'pan';
      char.weapons.pan.visible = showWeapon && wId === 'pan';
      char.weapons.blaster.visible = showWeapon && wId === 'blaster';
      char.weapons.hammer.visible = showWeapon && wId === 'hammer';

      const anim = victoryMode ? 'victory' : (p.anim || 'idle');
      this._animateCharacter(char, anim, p.cosmetics?.carryStyle || 'classic', Boolean(p.swinging), Boolean(p.ko));
    }

    // Remove disconnected players
    for (const [id, char] of this.characters.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(char.group);
        this.characters.delete(id);
      }
    }
  }

  _animateCharacter(c, anim, carryStyle, swinging = false, ko = false) {
    const t = c.animTime;
    // Reset defaults
    c.bodyPivot.position.y = 0;
    c.bodyPivot.rotation.set(0, 0, 0);
    c.headGroup.rotation.set(0, 0, 0);

    if (ko) {
      c.bodyPivot.rotation.z = Math.PI / 2;
      c.bodyPivot.position.y = 0.25;
      c.armLPivot.rotation.x = -0.4;
      c.armRPivot.rotation.x = 0.4;
      c.legLPivot.rotation.x = 0.1;
      c.legRPivot.rotation.x = -0.1;
      return;
    }

    if (anim === 'walk' || anim === 'run') {
      const freq = anim === 'run' ? 14 : 9.5;
      const amp = anim === 'run' ? 0.85 : 0.55;
      c.legLPivot.rotation.x = Math.sin(t * freq) * amp;
      c.legRPivot.rotation.x = -Math.sin(t * freq) * amp;
      c.armLPivot.rotation.x = -Math.sin(t * freq) * amp * 0.75;
      c.armRPivot.rotation.x = Math.sin(t * freq) * amp * 0.75;
      c.bodyPivot.position.y = Math.abs(Math.sin(t * freq)) * 0.08;
      c.bodyPivot.rotation.x = anim === 'run' ? 0.14 : 0.05;
    } else if (anim === 'carry_idle' || anim === 'carry_walk') {
      const walking = anim === 'carry_walk';
      const freq = carryStyle === 'tiptoe' ? 13 : 8.5;
      const amp = walking ? 0.45 : 0.0;
      c.legLPivot.rotation.x = Math.sin(t * freq) * amp;
      c.legRPivot.rotation.x = -Math.sin(t * freq) * amp;
      // Arms raised forward holding handles
      c.armLPivot.rotation.x = -1.35 + Math.sin(t * 4) * 0.05;
      c.armRPivot.rotation.x = -1.35 - Math.sin(t * 4) * 0.05;
      c.bodyPivot.rotation.x = carryStyle === 'dramatic' ? -0.14 : -0.06;
      c.bodyPivot.position.y = walking ? Math.abs(Math.sin(t * freq)) * 0.06 : 0;
    } else if (anim === 'struggling') {
      c.armLPivot.rotation.x = -1.45 + Math.sin(t * 22) * 0.22;
      c.armRPivot.rotation.x = -1.45 - Math.sin(t * 22) * 0.22;
      c.bodyPivot.rotation.z = Math.sin(t * 18) * 0.22;
      c.headGroup.rotation.y = Math.sin(t * 16) * 0.35;
      c.legLPivot.rotation.x = Math.sin(t * 16) * 0.35;
      c.legRPivot.rotation.x = -Math.sin(t * 16) * 0.35;
    } else if (anim === 'falling') {
      c.armLPivot.rotation.x = -2.6 + Math.sin(t * 24) * 0.4;
      c.armRPivot.rotation.x = -2.6 - Math.sin(t * 24) * 0.4;
      c.legLPivot.rotation.x = Math.sin(t * 20) * 0.6;
      c.legRPivot.rotation.x = -Math.sin(t * 20) * 0.6;
    } else if (anim === 'victory') {
      c.bodyPivot.position.y = Math.abs(Math.sin(t * 7)) * 0.42;
      c.armLPivot.rotation.x = -2.75 + Math.sin(t * 10) * 0.25;
      c.armRPivot.rotation.x = -2.75 - Math.sin(t * 10) * 0.25;
      c.legLPivot.rotation.x = 0;
      c.legRPivot.rotation.x = 0;
    } else {
      // Idle gentle breathing
      c.legLPivot.rotation.x = 0;
      c.legRPivot.rotation.x = 0;
      c.armLPivot.rotation.x = Math.sin(t * 2.2) * 0.05;
      c.armRPivot.rotation.x = -Math.sin(t * 2.2) * 0.05;
      c.bodyPivot.position.y = Math.sin(t * 2.2) * 0.025;
    }

    // Active weapon swing overrides right arm
    if (swinging) {
      c.armRPivot.rotation.x = -1.9 + Math.sin(t * 36) * 1.15;
    }
  }

  clear() {
    for (const char of this.characters.values()) {
      this.scene.remove(char.group);
    }
    this.characters.clear();
  }
}
