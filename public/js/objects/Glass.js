import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { COLLISION_GROUPS } from '../physics/CollisionSystem.js';

/**
 * Glass visual mesh, 5-stage procedural crack textures, glowing handles,
 * and controlled 3D glass fragmentation with automatic cleanup.
 */
export class GlassVisual {
  constructor(scene, spec) {
    this.scene = scene;
    this.spec = spec;
    this.crackStage = 1;
    this.crackTextures = this._buildCrackTextures();
    this.fragments = [];
    this.group = this._buildMesh();
    this.scene.add(this.group);
  }

  _buildCrackTextures() {
    const textures = {};
    for (let stage = 1; stage <= 5; stage++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);

      // Subtle glossy diagonal sheen
      const grad = ctx.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, 'rgba(255,255,255,0.28)');
      grad.addColorStop(0.35, 'rgba(186,230,253,0.08)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
      grad.addColorStop(1, 'rgba(125,211,252,0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Draw deterministic cracks by stage
      if (stage >= 2) {
        this._drawSpiderCrack(ctx, 170, 200, 6, 85, 2.2);
      }
      if (stage >= 3) {
        this._drawSpiderCrack(ctx, 355, 290, 9, 130, 2.6);
        this._drawSpiderCrack(ctx, 240, 110, 6, 95, 2.0);
      }
      if (stage >= 4) {
        this._drawSpiderCrack(ctx, 256, 256, 14, 220, 3.2);
        this._drawSpiderCrack(ctx, 110, 370, 8, 120, 2.5);
        this._drawSpiderCrack(ctx, 410, 130, 8, 120, 2.5);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
        ctx.fillRect(0, 0, 512, 512);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      textures[stage] = tex;
    }
    return textures;
  }

  _drawSpiderCrack(ctx, cx, cy, rays, maxLen, lineWidth) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = lineWidth;
    ctx.shadowColor = 'rgba(14, 165, 233, 0.7)';
    ctx.shadowBlur = 4;

    for (let i = 0; i < rays; i++) {
      const baseAngle = (i / rays) * Math.PI * 2 + (cx * 0.01);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let x = cx;
      let y = cy;
      const segs = 4;
      for (let s = 1; s <= segs; s++) {
        const jitter = Math.sin(i * 13.7 + s * 7.3) * 0.32;
        const step = (maxLen / segs) * (0.75 + (s % 2) * 0.35);
        x += Math.cos(baseAngle + jitter) * step;
        y += Math.sin(baseAngle + jitter) * step;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const [w, h, d] = this.spec.size;

    // Main translucent glass pane
    this.paneMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      map: this.crackTextures[1],
      transparent: true,
      opacity: 0.68,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.25,
      side: THREE.DoubleSide
    });
    this.paneMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h - 0.12, d * 0.65), this.paneMat);
    this.paneMesh.castShadow = true;
    group.add(this.paneMesh);

    // Metallic protective edge frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.28 });
    const t = 0.09;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), frameMat);
    topBar.position.y = h / 2 - t / 2;
    const botBar = topBar.clone();
    botBar.position.y = -h / 2 + t / 2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), frameMat);
    leftBar.position.x = -w / 2 + t / 2;
    const rightBar = leftBar.clone();
    rightBar.position.x = w / 2 - t / 2;
    group.add(topBar, botBar, leftBar, rightBar);

    // Suction-cup carry handles at exact physics offsets
    this.handleMeshes = [];
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.35, roughness: 0.35 });
    const cupMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

    for (const hSpec of this.spec.handles) {
      const hg = new THREE.Group();
      hg.position.set(hSpec.offset[0], hSpec.offset[1], hSpec.offset[2]);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10), gripMat.clone());
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), cupMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.x = hSpec.offset[0] > 0 ? -0.1 : 0.1;
      hg.add(bar, cup);
      group.add(hg);
      this.handleMeshes.push(bar);
    }

    return group;
  }

  setCrackStage(stage) {
    const clamped = Math.max(1, Math.min(5, stage));
    if (clamped === this.crackStage) return;
    this.crackStage = clamped;

    if (clamped >= 5) {
      this.paneMesh.visible = false;
    } else {
      this.paneMesh.visible = true;
      this.paneMat.map = this.crackTextures[clamped];
      this.paneMat.color.setHex(clamped === 4 ? 0xfecaca : 0xbae6fd);
      this.paneMat.opacity = 0.68 + (clamped - 1) * 0.06;
      this.paneMat.needsUpdate = true;
    }
  }

  highlightHandles(takenSet) {
    this.handleMeshes.forEach((mesh, idx) => {
      if (takenSet && takenSet.has(idx)) {
        mesh.material.color.setHex(0x22c55e);
        mesh.material.emissive.setHex(0x15803d);
      } else {
        mesh.material.color.setHex(0xfacc15);
        mesh.material.emissive.setHex(0x854d0e);
      }
    });
  }

  spawnBreakFragments(originPos, baseVel, physicsEngine = null) {
    this.clearFragments(physicsEngine);
    const count = 28; // Controlled particle count for 60fps performance
    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      roughness: 0.1,
      metalness: 0.15,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < count; i++) {
      const sx = 0.18 + Math.random() * 0.34;
      const sy = 0.18 + Math.random() * 0.34;
      const sz = 0.05 + Math.random() * 0.05;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), shardMat.clone());
      const px = originPos.x + (Math.random() - 0.5) * 2.4;
      const py = originPos.y + (Math.random() - 0.5) * 1.6;
      const pz = originPos.z + (Math.random() - 0.5) * 0.4;
      mesh.position.set(px, py, pz);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.scene.add(mesh);

      const vx = (baseVel?.x || 0) * 0.5 + (Math.random() - 0.5) * 9;
      const vy = Math.abs(baseVel?.y || 0) * 0.3 + 2.5 + Math.random() * 5.5;
      const vz = (baseVel?.z || 0) * 0.5 + (Math.random() - 0.5) * 9;

      let body = null;
      if (physicsEngine) {
        body = new CANNON.Body({
          mass: 0.18,
          position: new CANNON.Vec3(px, py, pz),
          collisionFilterGroup: COLLISION_GROUPS.FRAGMENT,
          collisionFilterMask: COLLISION_GROUPS.WORLD
        });
        body.addShape(new CANNON.Box(new CANNON.Vec3(sx / 2, sy / 2, sz / 2)));
        body.velocity.set(vx, vy, vz);
        body.angularVelocity.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        physicsEngine.addBody(`shard_${Date.now()}_${i}`, body);
      }

      this.fragments.push({
        mesh,
        body,
        vx,
        vy,
        vz,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        life: 4.5,
        maxLife: 4.5
      });
    }
  }

  updateFragments(dt, physicsEngine = null) {
    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const f = this.fragments[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        if (f.body && physicsEngine) physicsEngine.removeBody(f.body);
        this.fragments.splice(i, 1);
        continue;
      }
      if (f.body) {
        f.mesh.position.set(f.body.position.x, f.body.position.y, f.body.position.z);
        f.mesh.quaternion.set(f.body.quaternion.x, f.body.quaternion.y, f.body.quaternion.z, f.body.quaternion.w);
      } else {
        f.vy -= 18 * dt;
        f.mesh.position.x += f.vx * dt;
        f.mesh.position.y += f.vy * dt;
        f.mesh.position.z += f.vz * dt;
        f.mesh.rotation.x += f.rx * dt;
        f.mesh.rotation.y += f.ry * dt;
      }
      if (f.life < 1.2) {
        f.mesh.material.opacity = Math.max(0, (f.life / 1.2) * 0.78);
      }
    }
  }

  clearFragments(physicsEngine = null) {
    for (const f of this.fragments) {
      this.scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      f.mesh.material.dispose();
      if (f.body && physicsEngine) physicsEngine.removeBody(f.body);
    }
    this.fragments = [];
  }

  syncTransform(pos, quat) {
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.quaternion.set(quat.x, quat.y, quat.z, quat.w);
  }

  dispose(physicsEngine = null) {
    this.clearFragments(physicsEngine);
    this.scene.remove(this.group);
  }
}
