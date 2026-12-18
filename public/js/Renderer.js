import * as THREE from 'three';
import { GlassVisual } from './objects/Glass.js';
import { PlayerManager } from './multiplayer/PlayerManager.js';

/**
 * Stylized 3D Three.js Renderer for DON'T DROP IT.
 * Renders the modern skyscraper skyline, Main Menu 3D diorama, all 5 game mode levels,
 * all 8 detailed carryable objects, animated characters, wind streaks, dust, seagulls, and confetti.
 */
export class Renderer {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x38bdf8);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0052);

    this.webgl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.webgl.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(this.webgl.domElement);

    this.playerManager = new PlayerManager(this.scene);

    this.levelGroup = new THREE.Group();
    this.skylineGroup = new THREE.Group();
    this.menuDioramaGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.skylineGroup, this.levelGroup, this.menuDioramaGroup, this.vfxGroup);

    this.movingMeshes = new Map();
    this.swingMeshes = new Map();
    this.crumblingMeshes = new Map();
    this.bullMeshes = new Map();
    this.catMeshes = new Map();
    this.vehicleMeshes = new Map();
    this.extraAnimalMeshes = new Map();
    this.cartoonHazardMeshes = new Map();
    this.coinMeshes = new Map();
    this.blueCargoVisual = null;
    this.restroomFinale = null;
    this.powerUpMeshes = new Map();
    this.bananaMeshes = new Map();
    this.grannyMeshes = new Map();
    this.pandaMeshes = new Map();
    this.projectileMeshes = new Map();
    this.capybaraMeshes = new Map();
    this.momoMeshes = new Map();
    this.trainMeshes = new Map();
    this.sectionMeshes = new Map();
    this.checkpointMeshes = [];
    this.windParticles = [];
    this.dustParticles = [];
    this.confettiParticles = [];
    this.seagulls = [];

    // Active cargo visuals
    this.cargoVisual = null;
    this.cargoType = null;
    this.glassVisual = null;
    this.pizzaTierMeshes = [];
    if (this.blueCargoVisual) {
      this.scene.remove(this.blueCargoVisual);
      this.blueCargoVisual = null;
    }
    this.grandpaParts = null;
    this.aquariumFish = [];

    this._setupLighting();
    this._buildSkyscraperBackdrop();
    this._buildMenuDiorama();
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.dirLight.position.set(35, 65, 30);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 220;
    const d = 48;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
  }

  setQuality(quality) {
    if (quality === 'low') {
      this.webgl.setPixelRatio(1);
      this.webgl.shadowMap.enabled = false;
    } else if (quality === 'medium') {
      this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.webgl.shadowMap.enabled = true;
    } else {
      this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.webgl.shadowMap.enabled = true;
    }
  }

  setSkyTheme(theme) {
    if (theme === 'sunset') {
      this.scene.background.setHex(0xfb923c);
      this.scene.fog.color.setHex(0xfdba74);
      this.dirLight.color.setHex(0xffedd5);
    } else if (theme === 'hospital') {
      this.scene.background.setHex(0xbae6fd);
      this.scene.fog.color.setHex(0xe0f2fe);
      this.dirLight.color.setHex(0xffffff);
    } else if (theme === 'chaos') {
      this.scene.background.setHex(0x312e81);
      this.scene.fog.color.setHex(0x4c1d95);
      this.dirLight.color.setHex(0xf5d0fe);
    } else if (theme === 'vibrant') {
      this.scene.background.setHex(0x22d3ee);
      this.scene.fog.color.setHex(0x67e8f9);
      this.dirLight.color.setHex(0xfffbeb);
      if (this.hemiLight) this.hemiLight.intensity = 1.15;
    } else {
      this.scene.background.setHex(0x38bdf8);
      this.scene.fog.color.setHex(0x7dd3fc);
      this.dirLight.color.setHex(0xfffbeb);
      if (this.hemiLight) this.hemiLight.intensity = 1.05;
    }
  }

  _buildSkyscraperBackdrop() {
    // Stylized modern city skyline flanking the construction course
    const buildingColors = [0xec4899, 0x3b82f6, 0x8b5cf6, 0x10b981, 0xf59e0b, 0x06b6d4, 0xf43f5e];
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const glassWallMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.7, roughness: 0.2 });

    for (let i = 0; i < 42; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (26 + ((i * 19) % 45));
      const z = 25 - i * 11;
      const w = 10 + ((i * 7) % 14);
      const d = 10 + ((i * 11) % 14);
      const h = 45 + ((i * 23) % 85);

      const mat = new THREE.MeshStandardMaterial({
        color: buildingColors[i % buildingColors.length],
        roughness: 0.55,
        metalness: 0.35
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      bldg.position.set(x, h / 2 - 42, z);
      this.skylineGroup.add(bldg);

      // Glass accent strip
      if (i % 3 === 0) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h * 0.7, d * 0.4), glassWallMat);
        strip.position.copy(bldg.position);
        this.skylineGroup.add(strip);
      }

      // Glowing rooftop beacon
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.5, d * 0.6), winMat);
      beacon.position.set(x, h - 41.5, z);
      this.skylineGroup.add(beacon);
    }

    // Stylized floating clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    for (let c = 0; c < 18; c++) {
      const cg = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.4 + p * 0.4, 10, 8), cloudMat);
        puff.position.set(p * 2.1 - 2.1, (p % 2) * 0.6, 0);
        cg.add(puff);
      }
      cg.position.set(((c * 37) % 90) - 45, 22 + (c % 4) * 6, 15 - c * 22);
      this.skylineGroup.add(cg);
    }
  }

  _buildMenuDiorama() {
    // Rooftop girder stage + 2 animated stylized characters holding a gleaming glass pane
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    floor.position.set(0, -0.4, -5);
    floor.receiveShadow = true;
    this.menuDioramaGroup.add(floor);

    const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.35, 0.35), railMat);
    beam.position.set(0, 0.15, -8.8);
    this.menuDioramaGroup.add(beam);

    // Oversized menu glass pane
    this.menuGlass = new THREE.Group();
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.2, 0.18),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.66,
        roughness: 0.08,
        metalness: 0.15
      })
    );
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 0.24), frameMat);
    fTop.position.y = 1.1;
    const fBot = fTop.clone();
    fBot.position.y = -1.1;
    this.menuGlass.add(pane, fTop, fBot);
    this.menuGlass.position.set(0, 1.75, -5.0);
    this.menuDioramaGroup.add(this.menuGlass);

    // Two diorama crew characters
    const makeMiniChar = (x, colorHex) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.38), new THREE.MeshStandardMaterial({ color: colorHex }));
      body.position.y = 0.86;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
      head.position.y = 1.46;
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
      hat.position.y = 1.65;
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.52, 0.28), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      legs.position.y = 0.26;
      g.add(body, head, hat, legs);
      g.position.set(x, 0, -5.0);
      g.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      return g;
    };

    this.menuCharL = makeMiniChar(-2.15, 0x3b82f6);
    this.menuCharR = makeMiniChar(2.15, 0xef4444);
    this.menuDioramaGroup.add(this.menuCharL, this.menuCharR);
  }

  _ensureBullMesh(id, pos = [0, 0.65, 0]) {
    if (this.bullMeshes.has(id)) return this.bullMeshes.get(id);
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0x450a0a, emissiveIntensity: 0.25, roughness: 0.45 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.2, roughness: 0.25 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 2.15), bodyMat);
    torso.position.y = 0.92;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.88), bodyMat);
    head.position.set(0, 1.12, 1.3);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 8), hornMat);
    hornL.position.set(-0.6, 1.55, 1.42);
    hornL.rotation.z = 0.65;
    hornL.rotation.x = 0.35;
    const hornR = hornL.clone();
    hornR.position.x = 0.6;
    hornR.rotation.z = -0.65;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), eyeMat);
    eyeL.position.set(-0.26, 1.25, 1.75);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.26;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 }));
    ring.position.set(0, 0.86, 1.76);
    const rageRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.45, 20),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    rageRing.rotation.x = -Math.PI / 2;
    rageRing.position.y = 0.08;
    const legMat = new THREE.MeshStandardMaterial({ color: 0x270e02 });
    for (const [lx, lz] of [[-0.46, 0.72], [0.46, 0.72], [-0.46, -0.72], [0.46, -0.72]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.28), legMat);
      leg.position.set(lx, 0.31, lz);
      g.add(leg);
    }
    g.add(torso, head, hornL, hornR, eyeL, eyeR, ring, rageRing);
    g.position.set(pos[0], (pos[1] ?? 0.65) - 0.55, pos[2]);
    this.levelGroup.add(g);
    const entry = { group: g, torso };
    this.bullMeshes.set(id, entry);
    return entry;
  }

  setMenuMode(active) {
    this.menuDioramaGroup.visible = active;
    this.levelGroup.visible = !active;
    if (active) {
      this.setSkyTheme('daylight');
    }
  }

  updateMenuDiorama(t) {
    if (!this.menuDioramaGroup.visible) return;
    if (this.menuGlass) {
      this.menuGlass.rotation.z = Math.sin(t * 1.4) * 0.08;
      this.menuGlass.rotation.x = Math.cos(t * 1.1) * 0.04;
      this.menuGlass.position.y = 1.78 + Math.sin(t * 2.2) * 0.08;
    }
    if (this.menuCharL) this.menuCharL.position.y = Math.abs(Math.sin(t * 2.2)) * 0.06;
    if (this.menuCharR) this.menuCharR.position.y = Math.abs(Math.cos(t * 2.2)) * 0.06;
  }

  clearLevel() {
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.movingMeshes.clear();
    this.swingMeshes.clear();
    this.crumblingMeshes.clear();
    this.bullMeshes.clear();
    this.catMeshes.clear();
    this.vehicleMeshes.clear();
    this.extraAnimalMeshes.clear();
    this.cartoonHazardMeshes.clear();
    this.coinMeshes.clear();
    if (this.restroomFinale) {
      this.scene.remove(this.restroomFinale.group);
      this.restroomFinale = null;
    }
    this.powerUpMeshes.clear();
    this.bananaMeshes.clear();
    this.grannyMeshes.clear();
    this.pandaMeshes.clear();
    this.projectileMeshes.clear();
    this.capybaraMeshes.clear();
    this.momoMeshes.clear();
    this.trainMeshes.clear();
    this.sectionMeshes.clear();
    this.checkpointMeshes = [];
    this.clearCargo();
    this.playerManager.clear();
    this._clearVfx();
  }

  buildLevel(levelData) {
    this.clearLevel();
    this.setMenuMode(false);
    this.setSkyTheme(levelData.skyTheme || 'daylight');
    this.addLevelChunk(levelData);

    if (levelData.isRpsShowdown) {
      const stage = new THREE.Group();
      const rockMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.15, 0),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75, metalness: 0.15 })
      );
      rockMesh.position.set(-3.2, 2.5, -8.5);
      const paperMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 2.15, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.25, roughness: 0.3 })
      );
      paperMesh.position.set(0, 2.7, -8.5);
      const scGroup = new THREE.Group();
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.2 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.16), bladeMat);
      b1.rotation.z = 0.45;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.16), bladeMat);
      b2.rotation.z = -0.45;
      scGroup.add(b1, b2);
      scGroup.position.set(3.2, 2.5, -8.5);

      const redRing = new THREE.Mesh(
        new THREE.BoxGeometry(11.4, 0.25, 12.4),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.55 })
      );
      redRing.position.set(-10, -0.52, 0);
      const blueRing = new THREE.Mesh(
        new THREE.BoxGeometry(11.4, 0.25, 12.4),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.55 })
      );
      blueRing.position.set(10, -0.52, 0);

      stage.add(rockMesh, paperMesh, scGroup, redRing, blueRing);
      this.levelGroup.add(stage);
      this.rpsEmblems = { rock: rockMesh, paper: paperMesh, scissors: scGroup };
    } else {
      this.rpsEmblems = null;
    }

    // Protect Your Donut Red & Blue Base Rings
    if (levelData.isDonutBattle) {
      const makeBase = (pos, col, em) => {
        const rad = levelData.baseRadius || 6.5;
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(rad, rad, 0.16, 32),
          new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 0.55, roughness: 0.3 })
        );
        ring.position.set(pos[0], pos[1] - 0.04, pos[2]);
        this.levelGroup.add(ring);
      };
      if (levelData.redBasePos) makeBase(levelData.redBasePos, 0xef4444, 0xb91c1c);
      if (levelData.blueBasePos) makeBase(levelData.blueBasePos, 0x3b82f6, 0x1d4ed8);
    }

    // Finish Helipad visual
    if (levelData.finishPos) {
      const fp = levelData.finishPos;
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(levelData.finishRadius || 5.0, levelData.finishRadius || 5.0, 0.14, 32),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, roughness: 0.3 })
      );
      ring.position.set(fp[0], fp[1] - 0.48, fp[2]);
      this.levelGroup.add(ring);

      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry((levelData.finishRadius || 5.0) - 0.65, (levelData.finishRadius || 5.0) - 0.65, 0.16, 32),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35 })
      );
      inner.position.set(fp[0], fp[1] - 0.46, fp[2]);
      this.levelGroup.add(inner);
    }
  }

  _trackSectionMesh(sectionIdx, mesh) {
    if (sectionIdx === undefined || sectionIdx === null) return;
    if (!this.sectionMeshes.has(sectionIdx)) this.sectionMeshes.set(sectionIdx, []);
    this.sectionMeshes.get(sectionIdx).push(mesh);
  }

  addLevelChunk(chunk) {
    for (const p of chunk.platforms || []) {
      const isSlippery = p.theme === 'slippery' || p.materialName === 'slippery';
      const mat = new THREE.MeshStandardMaterial({
        color: p.color || 0x475569,
        roughness: isSlippery ? 0.12 : 0.72,
        metalness: p.theme === 'steel' || p.theme === 'catwalk' ? 0.45 : isSlippery ? 0.25 : 0.1
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]), mat);
      mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
      if (p.rot) mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this._trackSectionMesh(p.sectionIdx, mesh);
    }

    for (const w of chunk.walls || []) {
      const mat = new THREE.MeshStandardMaterial({ color: w.color || 0x94a3b8, roughness: 0.55 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.size[0], w.size[1], w.size[2]), mat);
      mesh.position.set(w.pos[0], w.pos[1], w.pos[2]);
      if (w.rot) mesh.rotation.set(w.rot[0], w.rot[1], w.rot[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this._trackSectionMesh(w.sectionIdx, mesh);
    }

    for (const mp of chunk.movingPlatforms || []) {
      const mat = new THREE.MeshStandardMaterial({
        color: mp.color || 0x0284c7,
        roughness: 0.35,
        metalness: 0.4,
        emissive: mp.isElevator ? 0x78350f : 0x000000,
        emissiveIntensity: mp.isElevator ? 0.25 : 0
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(mp.size[0], mp.size[1], mp.size[2]), mat);
      mesh.position.set(mp.basePos[0], mp.basePos[1], mp.basePos[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this.movingMeshes.set(mp.id, mesh);
      this._trackSectionMesh(mp.sectionIdx, mesh);
    }

    for (const sw of chunk.swingingObstacles || []) {
      const group = new THREE.Group();
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(sw.size[0], sw.size[1], sw.size[2]),
        new THREE.MeshStandardMaterial({ color: sw.color || 0xef4444, roughness: 0.35, metalness: 0.5 })
      );
      beam.castShadow = true;
      group.add(beam);

      // Visual suspension cables
      const cableMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, sw.armLength, 6), cableMat);
      cableL.position.set(-sw.size[0] * 0.35, sw.armLength / 2, 0);
      const cableR = cableL.clone();
      cableR.position.x = sw.size[0] * 0.35;
      group.add(cableL, cableR);

      group.position.set(sw.pivot[0], sw.pivot[1] - sw.armLength, sw.pivot[2]);
      this.levelGroup.add(group);
      this.swingMeshes.set(sw.id, group);
      this._trackSectionMesh(sw.sectionIdx, group);
    }

    // Fall Guys Crumbling Tiles
    for (const ct of chunk.crumblingTiles || []) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0e7490,
        emissiveIntensity: 0.35,
        roughness: 0.3
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(ct.size[0], ct.size[1], ct.size[2]), mat);
      mesh.position.set(ct.pos[0], ct.pos[1], ct.pos[2]);
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this.crumblingMeshes.set(ct.id, { mesh, mat, baseY: ct.pos[1] });
    }

    // Raging Grannies (purple dress, white bun, spectacles, giant swinging rolling pin!)
    for (const gr of chunk.grannies || []) {
      const g = new THREE.Group();
      const dressMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.5 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.6 });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
      const dress = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.35, 12), dressMat);
      dress.position.y = 0.72;
      dress.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), skinMat);
      head.position.set(0, 1.62, 0);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), hairMat);
      bun.position.set(0, 1.88, -0.2);
      const browMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      const browL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), browMat);
      browL.position.set(-0.11, 1.72, 0.28);
      browL.rotation.z = -0.35;
      const browR = browL.clone();
      browR.position.x = 0.11;
      browR.rotation.z = 0.35;
      const pinPivot = new THREE.Group();
      pinPivot.position.set(0.45, 1.15, 0.18);
      const pinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 10), woodMat);
      pinBody.rotation.z = Math.PI / 2;
      pinBody.position.set(0.15, 0, 0.48);
      pinPivot.add(pinBody);
      if (gr.isBoss) {
        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.24, 0.28, 6),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.65, roughness: 0.25 })
        );
        crown.position.set(0, 2.38, 0);
        g.add(crown);
        g.scale.setScalar(gr.scale || 2.3);
      }
      g.add(dress, head, bun, browL, browR, pinPivot);
      g.position.set(gr.homePos[0], gr.homePos[1] - 0.55, gr.homePos[2]);
      this.levelGroup.add(g);
      this.grannyMeshes.set(gr.id, { group: g, pinPivot });
    }

    // Raging Bulls (high-visibility 3D bull with curved horns, glowing red eyes & ground rage ring!)
    for (const bull of chunk.bulls || []) {
      this._ensureBullMesh(bull.id, bull.homePos);
    }

    // Farting Cats (stylized orange tabby + expanding green comic fart cloud)
    for (const cat of chunk.fartingCats || []) {
      const g = new THREE.Group();
      const catMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      ped.position.y = 0.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.88), catMat);
      body.position.y = 0.68;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), catMat);
      head.position.set(0, 1.05, 0.32);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), catMat);
      earL.position.set(-0.18, 1.35, 0.3);
      const earR = earL.clone();
      earR.position.x = 0.18;
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.65, 6), catMat);
      tail.position.set(0, 1.05, -0.45);
      tail.rotation.x = -0.5;
      // Giant green comic fart cloud!
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.58
      });
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(cat.radius * 0.45, 14, 12), cloudMat);
      cloud.position.set(0, 0.75, -1.9);
      cloud.visible = false;
      g.add(ped, body, head, earL, earR, tail, cloud);
      g.position.set(cat.pos[0], cat.pos[1] - 0.5, cat.pos[2]);
      // Aim cat's rear toward facing direction so it farts across the bridge!
      g.rotation.y = Math.atan2(-cat.facing[0], -cat.facing[2]);
      this.levelGroup.add(g);
      this.catMeshes.set(cat.id, { group: g, cloud, tail });
    }

    // Drivable Delivery Pickup Trucks & Water Rapids Motor Boats
    for (const v of chunk.vehicles || []) {
      const g = new THREE.Group();
      if (v.kind === 'boat') {
        const hullMat = new THREE.MeshStandardMaterial({ color: v.color || 0x06b6d4, roughness: 0.25, metalness: 0.35 });
        const deckMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
        const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 5.4), hullMat);
        hull.position.y = 0.45;
        const bow = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.8, 4), hullMat);
        bow.rotation.x = Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.48, 3.3);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 4.6), deckMat);
        deck.position.set(0, 0.86, -0.1);
        const shield = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.65, 0.14),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.1 })
        );
        shield.position.set(0, 1.25, 1.2);
        shield.rotation.x = -0.35;
        const motor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
        motor.position.set(0, 0.65, -2.85);
        g.add(hull, bow, deck, shield, motor);
      } else if (v.kind === 'pig') {
        const pinkMat = new THREE.MeshStandardMaterial({ color: v.color || 0xf472b6, roughness: 0.45 });
        const snoutMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.35 });
        const saddleMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.95), pinkMat);
        body.position.y = 0.78;
        body.castShadow = true;
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.85), saddleMat);
        saddle.position.set(0, 1.28, 0.0);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.75), pinkMat);
        head.position.set(0, 1.0, 1.18);
        const snout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.24), snoutMat);
        snout.position.set(0, 0.9, 1.62);
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), darkMat);
        eyeL.position.set(-0.26, 1.14, 1.56);
        const eyeR = eyeL.clone();
        eyeR.position.x = 0.26;
        const earL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.12), pinkMat);
        earL.position.set(-0.42, 1.38, 1.12);
        earL.rotation.z = 0.35;
        const earR = earL.clone();
        earR.position.x = 0.42;
        earR.rotation.z = -0.35;
        const tail = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 10), pinkMat);
        tail.position.set(0, 0.95, -1.04);
        for (const [lx, lz] of [[-0.4, 0.68], [0.4, 0.68], [-0.4, -0.68], [0.4, -0.68]]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.24), pinkMat);
          leg.position.set(lx, 0.23, lz);
          g.add(leg);
        }
        g.add(body, saddle, head, snout, eyeL, eyeR, earL, earR, tail);
      } else if (v.kind === 'race_car') {
        const bodyMat = new THREE.MeshStandardMaterial({ color: v.color || 0xef4444, roughness: 0.2, metalness: 0.55 });
        const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.62, 4.9), bodyMat);
        chassis.position.y = 0.46;
        chassis.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 4.95), stripeMat);
        stripe.position.y = 0.48;
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.58, 2.0),
          new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.8, roughness: 0.1 })
        );
        canopy.position.set(0, 0.98, 0.15);
        const spoilerPostL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.2), bodyMat);
        spoilerPostL.position.set(-0.9, 0.95, -2.15);
        const spoilerPostR = spoilerPostL.clone();
        spoilerPostR.position.x = 0.9;
        const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.62), bodyMat);
        spoilerWing.position.set(0, 1.25, -2.2);
        const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const hlL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), hlMat);
        hlL.position.set(-0.85, 0.52, 2.45);
        const hlR = hlL.clone();
        hlR.position.x = 0.85;
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
        for (const [wx, wz] of [[-1.35, 1.55], [1.35, 1.55], [-1.35, -1.55], [1.35, -1.55]]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 12), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.4, wz);
          g.add(w);
        }
        g.add(chassis, stripe, canopy, spoilerPostL, spoilerPostR, spoilerWing, hlL, hlR);
      } else {
        const bodyMat = new THREE.MeshStandardMaterial({ color: v.color || 0xf59e0b, roughness: 0.35, metalness: 0.3 });
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.75, 5.2), bodyMat);
        chassis.position.y = 0.55;
        chassis.castShadow = true;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 2.0), bodyMat);
        cab.position.set(0, 1.45, 1.15);
        cab.castShadow = true;
        const windshield = new THREE.Mesh(
          new THREE.BoxGeometry(2.35, 0.72, 0.12),
          new THREE.MeshStandardMaterial({ color: 0x7dd3fc, metalness: 0.7, roughness: 0.1 })
        );
        windshield.position.set(0, 1.5, 2.16);
        const bedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
        const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.15, 2.7), bedMat);
        bedFloor.position.set(0, 0.96, -1.1);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 2.8), bodyMat);
        sideL.position.set(-1.42, 1.15, -1.1);
        const sideR = sideL.clone();
        sideR.position.x = 1.42;
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
        for (const [wx, wz] of [[-1.5, 1.6], [1.5, 1.6], [-1.5, -1.6], [1.5, -1.6]]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.42, wz);
          g.add(w);
        }
        g.add(chassis, cab, windshield, bedFloor, sideL, sideR);
      }
      g.position.set(v.pos[0], v.pos[1] - 0.65, v.pos[2]);
      g.rotation.y = Math.PI;
      this.levelGroup.add(g);
      this.vehicleMeshes.set(v.id, g);
    }

    // Water Rapids translucent surface
    for (const wz of chunk.waterZones || []) {
      const b = wz.bounds || {
        minX: wz.pos[0] - wz.size[0] / 2, maxX: wz.pos[0] + wz.size[0] / 2,
        minZ: wz.pos[2] - wz.size[2] / 2, maxZ: wz.pos[2] + wz.size[2] / 2
      };
      const wMesh = new THREE.Mesh(
        new THREE.BoxGeometry(b.maxX - b.minX, 0.35, b.maxZ - b.minZ),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: 0x0369a1,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.62,
          roughness: 0.1
        })
      );
      wMesh.position.set((b.minX + b.maxX) / 2, (wz.surfaceY ?? wz.waterY ?? 0) - 0.18, (b.minZ + b.maxZ) / 2);
      this.levelGroup.add(wMesh);
    }

    // 6 New Cartoon Animal Enemies (Goose, Monkey, Raccoon, Chicken, Goat, Sleepy Bear)
    for (const ani of chunk.extraAnimals || []) {
      const g = new THREE.Group();
      const sp = ani.species;
      if (sp === 'angry_goose') {
        const wMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
        const oMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), wMat);
        body.scale.set(0.9, 0.75, 1.25); body.position.y = 0.55;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.75, 8), wMat);
        neck.position.set(0, 1.05, 0.42); neck.rotation.x = 0.25;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), wMat);
        head.position.set(0, 1.4, 0.52);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 6), oMat);
        beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.38, 0.78);
        g.add(body, neck, head, beak);
      } else if (sp === 'monkey_trouble') {
        const br = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
        const tan = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.85, 10), br);
        body.position.y = 0.65;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), br);
        head.position.y = 1.22;
        const face = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), tan);
        face.position.set(0, 1.18, 0.18);
        const banana = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 10, Math.PI), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
        banana.position.set(0.45, 1.1, 0.2);
        g.add(body, head, face, banana);
      } else if (sp === 'giant_raccoon') {
        const gr = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 });
        const dk = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 1.3), gr);
        body.position.y = 0.65;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), gr);
        head.position.set(0, 1.05, 0.72);
        const mask = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.2), dk);
        mask.position.set(0, 1.1, 0.98);
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 8), dk);
        tail.rotation.x = -0.8; tail.position.set(0, 0.7, -0.85);
        g.add(body, head, mask, tail);
      } else if (sp === 'chaos_chicken') {
        const wMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
        const red = new THREE.MeshStandardMaterial({ color: 0xef4444 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 10), wMat);
        body.position.y = 0.52;
        const comb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 0.35), red);
        comb.position.set(0, 0.98, 0.12);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
        beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.72, 0.5);
        g.add(body, comb, beak);
      } else if (sp === 'wild_goat') {
        const fur = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });
        const horn = new THREE.MeshStandardMaterial({ color: 0x44403c });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 1.35), fur);
        body.position.y = 0.68;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.6), fur);
        head.position.set(0, 1.08, 0.78);
        const hL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 6), horn);
        hL.position.set(-0.18, 1.42, 0.7); hL.rotation.x = -0.4;
        const hR = hL.clone(); hR.position.x = 0.18;
        g.add(body, head, hL, hR);
      } else {
        // Sleepy Bear
        const bearMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
        const snoutMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 12), bearMat);
        body.scale.set(1.15, 0.9, 1.25); body.position.y = 0.85;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), bearMat);
        head.position.set(0, 1.35, 0.95);
        const snout = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), snoutMat);
        snout.position.set(0, 1.25, 1.42);
        const earL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bearMat);
        earL.position.set(-0.42, 1.78, 0.9);
        const earR = earL.clone(); earR.position.x = 0.42;
        g.add(body, head, snout, earL, earR);
      }
      g.position.set(ani.homePos[0], ani.homePos[1] - 0.5, ani.homePos[2]);
      this.levelGroup.add(g);
      this.extraAnimalMeshes.set(ani.id, g);
    }

    // Cartoon Hazards (Rubber Ducks & Harmless Smiling Cartoon Poop)
    for (const ch of chunk.cartoonHazards || []) {
      const g = new THREE.Group();
      if (ch.kind === 'rubber_duck') {
        const yMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
        const oMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 12), yMat);
        body.scale.set(1.0, 0.75, 1.2); body.position.y = 0.5;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), yMat);
        head.position.set(0, 1.05, 0.4);
        const bill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.35), oMat);
        bill.position.set(0, 0.98, 0.82);
        g.add(body, head, bill);
      } else {
        // Harmless smiling cartoon poop swirl
        const bMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 });
        const t1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.24, 8, 16), bMat);
        t1.rotation.x = Math.PI / 2; t1.position.y = 0.26;
        const t2 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.2, 8, 16), bMat);
        t2.rotation.x = Math.PI / 2; t2.position.y = 0.58;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.4, 10), bMat);
        tip.position.y = 0.92;
        const eyeW = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyeB = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        const eL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeW);
        eL.position.set(-0.18, 0.58, 0.52);
        const eR = eL.clone(); eR.position.x = 0.18;
        const pL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), eyeB);
        pL.position.set(-0.18, 0.58, 0.61);
        const pR = pL.clone(); pR.position.x = 0.18;
        g.add(t1, t2, tip, eL, eR, pL, pR);
      }
      g.position.set(ch.pos[0], ch.pos[1] - 0.5, ch.pos[2]);
      this.levelGroup.add(g);
      this.cartoonHazardMeshes.set(ch.id, g);
    }

    // Overhead Subway Signs (SLIDE under!)
    for (const os of chunk.overheadSigns || []) {
      const g = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 });
      const signMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 0.22), postMat);
      pL.position.set(-1.55, 1.5, 0);
      const pR = pL.clone(); pR.position.x = 1.55;
      const board = new THREE.Mesh(new THREE.BoxGeometry(os.size[0], os.size[1], os.size[2]), signMat);
      board.position.set(0, os.pos[1], 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(os.size[0] + 0.04, 0.25, os.size[2] + 0.04), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      stripe.position.set(0, os.pos[1] - 0.42, 0);
      g.add(pL, pR, board, stripe);
      g.position.set(os.pos[0], 0, os.pos[2]);
      this.levelGroup.add(g);
    }

    // Collectible Spinning Coins
    for (const cn of chunk.coins || []) {
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.8, roughness: 0.2 })
      );
      coin.rotation.x = Math.PI / 2;
      coin.position.set(cn.pos[0], cn.pos[1], cn.pos[2]);
      this.levelGroup.add(coin);
      this.coinMeshes.set(cn.id, coin);
    }

    // Laser-Eyed Capybaras (brown chill capybara + sweeping twin red laser beams!)
    for (const capy of chunk.capybaras || []) {
      const g = new THREE.Group();
      const furMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      ped.position.y = 0.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.68, 1.25), furMat);
      body.position.y = 0.72;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.78), furMat);
      head.position.set(0, 1.12, 0.68);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
      eyeL.position.set(-0.2, 1.2, 1.05);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.2;

      const beamPivot = new THREE.Group();
      beamPivot.position.set(0, 1.18, 0.7);
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 });
      const len = capy.range || 16;
      const beamL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 8), beamMat);
      beamL.rotation.x = Math.PI / 2;
      beamL.position.set(-0.18, 0, len / 2);
      const beamR = beamL.clone();
      beamR.position.x = 0.18;
      beamPivot.add(beamL, beamR);
      beamPivot.visible = false;

      g.add(ped, body, head, eyeL, eyeR, beamPivot);
      g.position.set(capy.pos[0], capy.pos[1] - 0.5, capy.pos[2]);
      this.levelGroup.add(g);
      this.capybaraMeshes.set(capy.id, { group: g, beamPivot });
    }

    // Meditating Pandas (floating lotus-pose panda throwing Momos!)
    for (const panda of chunk.pandas || []) {
      const g = new THREE.Group();
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
      const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0x991b1b }));
      cushion.position.y = 0.15;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), whiteMat);
      belly.position.y = 0.95;
      const shoulders = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 0.55), blackMat);
      shoulders.position.y = 1.28;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), whiteMat);
      head.position.y = 1.78;
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), blackMat);
      earL.position.set(-0.34, 2.15, 0);
      const earR = earL.clone();
      earR.position.x = 0.34;
      const patchL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), blackMat);
      patchL.position.set(-0.16, 1.82, 0.38);
      const patchR = patchL.clone();
      patchR.position.x = 0.16;
      g.add(cushion, belly, shoulders, head, earL, earR, patchL, patchR);
      g.position.set(panda.pos[0], panda.pos[1] - 0.45, panda.pos[2]);
      this.levelGroup.add(g);
      this.pandaMeshes.set(panda.id, g);
    }

    // Subway Surfer Express Trains
    for (const tr of chunk.subwayTrains || []) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: tr.color || 0xef4444, roughness: 0.3, metalness: 0.45 });
      const tSize = tr.size || [3.4, 2.8, tr.length || 14];
      const car = new THREE.Mesh(new THREE.BoxGeometry(tSize[0], tSize[1], tSize[2]), bodyMat);
      car.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(tSize[0] + 0.08, 0.45, tSize[2] + 0.08),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 })
      );
      stripe.position.y = -0.35;
      const headL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      headL.position.set(-0.85, -0.5, tSize[2] / 2 + 0.05);
      const headR = headL.clone();
      headR.position.x = 0.85;
      g.add(car, stripe, headL, headR);
      g.position.set(tr.laneX, tr.y ?? 1.4, tr.startZ);
      this.levelGroup.add(g);
      this.trainMeshes.set(tr.id, g);
    }

    // Glowing Power-Up Pads
    const puColors = { speed: 0x38bdf8, shield: 0x22c55e, shove: 0xf97316, magnet: 0xa855f7, banana: 0xfacc15 };
    for (const pu of chunk.powerUpPads || []) {
      const g = new THREE.Group();
      const col = puColors[pu.type] || 0x38bdf8;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.95, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 })
      );
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: col, emissiveIntensity: 0.85 })
      );
      orb.position.y = 0.95;
      g.add(base, orb);
      g.position.set(pu.pos[0], pu.pos[1] - 0.45, pu.pos[2]);
      this.levelGroup.add(g);
      this.powerUpMeshes.set(pu.id, { group: g, orb });
    }

    // Checkpoints (glowing twin pylons)
    for (const cp of chunk.checkpoints || []) {
      if (cp.id === 0) continue;
      const g = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.65 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.8, 10), postMat);
      pL.position.set(-4.2, 1.4, 0);
      const pR = pL.clone();
      pR.position.x = 4.2;
      const arch = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.25, 0.25), postMat);
      arch.position.set(0, 2.8, 0);
      g.add(pL, pR, arch);
      g.position.set(cp.pos[0], cp.pos[1], cp.pos[2]);
      this.levelGroup.add(g);
      this.checkpointMeshes.push({ id: cp.id, group: g, mat: postMat });
    }
  }

  removeEndlessSections(sectionIds) {
    for (const secIdx of sectionIds || []) {
      const meshes = this.sectionMeshes.get(secIdx) || [];
      for (const m of meshes) {
        this.levelGroup.remove(m);
      }
      this.sectionMeshes.delete(secIdx);
    }
  }

  buildCargoVisual(spec) {
    this.clearCargo();
    this.cargoType = spec.type;

    if (spec.type === 'glass') {
      this.glassVisual = new GlassVisual(this.scene, spec);
      this.cargoVisual = this.glassVisual.group;
      return;
    }

    const group = new THREE.Group();
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.38 });

    if (spec.type === 'pizza_tower') {
      // Delivery tray
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.3 })
      );
      tray.castShadow = true;
      tray.receiveShadow = true;
      group.add(tray);

      // Build 10 physical tier visuals (each shows 5 crisp pizza boxes = 50 total!)
      this.pizzaTierMeshes = [];
      const boxMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
      const topRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });

      for (let t = 0; t < (spec.tierCount || 10); t++) {
        const tg = new THREE.Group();
        for (let b = 0; b < 5; b++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.048, 1.32), boxMat);
          box.position.y = -0.11 + b * 0.056;
          box.rotation.y = ((t * 5 + b) % 3 - 1) * 0.04;
          box.castShadow = true;
          const label = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.052, 0.68), topRedMat);
          label.position.copy(box.position);
          tg.add(box, label);
        }
        this.scene.add(tg);
        this.pizzaTierMeshes.push(tg);
      }
    } else if (spec.type === 'grandpa') {
      // Physical Stretcher Frame
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 });
      const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 10), poleMat);
      poleL.rotation.x = Math.PI / 2;
      poleL.position.set(-0.65, 0, 0);
      const poleR = poleL.clone();
      poleR.position.x = 0.65;
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.22, 2.55),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
      );
      mattress.castShadow = true;
      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.34, 1.48),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.8 })
      );
      blanket.position.set(0, 0.22, -0.22);
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.18, 0.48),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 })
      );
      pillow.position.set(0, 0.2, 0.92);

      // Stylized Grandpa Character
      const gpGroup = new THREE.Group();
      gpGroup.position.set(0, 0.36, 0.85);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.6 }));
      // Grey hair tufts + mustache
      const hairMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.8 });
      const hairL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hairMat);
      hairL.position.set(-0.24, 0.02, 0);
      const hairR = hairL.clone();
      hairR.position.x = 0.24;
      const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.07), hairMat);
      mustache.position.set(0, 0.25, -0.08);
      // Nightcap
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 10), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
      cap.position.set(0, 0.08, 0.32);
      cap.rotation.x = Math.PI * 0.42;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      pom.position.set(0, 0.12, 0.56);
      // Expressive eyes (red/white shocked spheres hidden while sleeping)
      const eyeAwakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeAwakeMat);
      eyeL.position.set(-0.1, 0.24, 0.05);
      eyeL.visible = false;
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;

      gpGroup.add(head, hairL, hairR, mustache, cap, pom, eyeL, eyeR);
      group.add(poleL, poleR, mattress, blanket, pillow, gpGroup);
      this.grandpaParts = { gpGroup, blanket, eyeL, eyeR };
    } else if (spec.type === 'birthday_cake') {
      const colors = [0xfda4af, 0xfef3c7, 0xf9a8d4, 0xfffbeb];
      for (let i = 0; i < 4; i++) {
        const r = 0.92 - i * 0.18;
        const tier = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, 0.44, 18),
          new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.5 })
        );
        tier.position.y = -0.72 + i * 0.44;
        tier.castShadow = true;
        group.add(tier);
      }
      // Golden candles
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      for (let c = 0; c < 4; c++) {
        const a = (c / 4) * Math.PI * 2;
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
        candle.position.set(Math.cos(a) * 0.2, 0.92, Math.sin(a) * 0.2);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), flameMat);
        flame.position.set(Math.cos(a) * 0.2, 1.1, Math.sin(a) * 0.2);
        group.add(candle, flame);
      }
    } else if (spec.type === 'aquarium') {
      const tank = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]),
        new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.55, roughness: 0.08 })
      );
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0] + 0.08, 0.16, spec.size[2] + 0.08),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
      );
      base.position.y = -spec.size[1] / 2;
      group.add(tank, base);

      this.aquariumFish = [];
      const fishMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.3 });
      for (let f = 0; f < 3; f++) {
        const fish = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), fishMat);
        fish.scale.set(1.5, 0.9, 0.6);
        fish.position.set((f - 1) * 0.5, (f % 2) * 0.2 - 0.1, 0);
        group.add(fish);
        this.aquariumFish.push(fish);
      }
    } else if (spec.type === 'gift_box') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
      );
      const ribMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.25 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(spec.size[0] + 0.06, spec.size[1] + 0.06, 0.26), ribMat);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, spec.size[1] + 0.06, spec.size[2] + 0.06), ribMat);
      box.castShadow = true;
      group.add(box, r1, r2);
    } else if (spec.type === 'donut') {
      const dough = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.38, 16, 28),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 })
      );
      dough.rotation.x = Math.PI / 2;
      dough.castShadow = true;
      const frosting = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.39, 14, 28, Math.PI * 2),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.25, metalness: 0.08 })
      );
      frosting.rotation.x = Math.PI / 2;
      frosting.position.y = 0.09;
      group.add(dough, frosting);
      const spCols = [0xfacc15, 0x38bdf8, 0x4ade80, 0xffffff, 0xef4444];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const r = 0.82 + (i % 3) * 0.12;
        const spr = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.05, 0.05),
          new THREE.MeshStandardMaterial({ color: spCols[i % spCols.length] })
        );
        spr.position.set(Math.cos(a) * r, 0.48, Math.sin(a) * r);
        spr.rotation.y = a * 2.1;
        group.add(spr);
      }
    } else if (spec.type === 'noodle_bowl') {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 0.82, 1.05, 24),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25, metalness: 0.15 })
      );
      bowl.castShadow = true;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.08, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.52;
      const broth = new THREE.Mesh(
        new THREE.CylinderGeometry(1.26, 1.26, 0.08, 22),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.25, roughness: 0.15 })
      );
      broth.position.y = 0.42;
      const noodleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
      for (let n = 0; n < 6; n++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.45 + n * 0.11, 0.07, 8, 16), noodleMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set((n % 2 === 0 ? -0.15 : 0.15), 0.48 + (n % 2) * 0.05, (n % 3 - 1) * 0.14);
        group.add(coil);
      }
      // Boiled egg + chopsticks
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      egg.scale.set(1.2, 0.45, 0.9);
      egg.position.set(0.55, 0.52, 0.35);
      const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
      yolk.position.set(0.55, 0.58, 0.35);
      const chopMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 });
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.5, 6), chopMat);
      c1.position.set(-0.2, 0.95, -0.35);
      c1.rotation.z = 0.65;
      const c2 = c1.clone();
      c2.position.z = -0.18;
      c2.rotation.z = 0.58;
      group.add(bowl, rim, broth, egg, yolk, c1, c2);
    } else if (spec.type === 'toilet_paper') {
      const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
      const tubeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.68, 20), paperMat);
        roll.position.y = -0.68 + i * 0.7;
        roll.castShadow = true;
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 12), tubeMat);
        tube.position.y = roll.position.y;
        group.add(roll, tube);
      }
      const strap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.24, 1.62), strapMat);
      strap.position.y = -0.45;
      group.add(strap);
    } else if (spec.type === 'heavy_furniture') {
      const sofaMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.75 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 1.25), sofaMat);
      seat.position.y = -0.25;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.35), sofaMat);
      back.position.set(0, 0.35, -0.45);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 1.25), sofaMat);
      armL.position.set(-1.35, 0.05, 0);
      const armR = armL.clone();
      armR.position.x = 1.35;
      group.add(seat, back, armL, armR);
    } else {
      // Fragile Marble Sculpture
      const marble = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.1 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.2 });
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 1.15), marble);
      ped.position.y = -0.8;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.14, 12, 24), gold);
      torus.position.y = 0.25;
      const bust = new THREE.Mesh(new THREE.OctahedronGeometry(0.36), marble);
      bust.position.y = 0.25;
      group.add(ped, torus, bust);
    }

    // Add glowing handle markers at exact physics handle offsets
    for (const h of spec.handles || []) {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), handleMat);
      marker.position.set(h.offset[0], h.offset[1], h.offset[2]);
      group.add(marker);
    }

    this.scene.add(group);
    this.cargoVisual = group;
  }

  clearCargo() {
    if (this.glassVisual) {
      this.glassVisual.dispose();
      this.glassVisual = null;
    } else if (this.cargoVisual) {
      this.scene.remove(this.cargoVisual);
    }
    this.cargoVisual = null;
    this.grandpaParts = null;
    this.aquariumFish = [];

    for (const m of this.pizzaTierMeshes) {
      this.scene.remove(m);
    }
    this.pizzaTierMeshes = [];
  }

  syncState(dt, snapshot, physicsEngine = null) {
    if (!snapshot) return;
    if (this.rpsEmblems) {
      this._rpsAnimT = (this._rpsAnimT || 0) + dt;
      this.rpsEmblems.rock.rotation.y += dt * 1.1;
      this.rpsEmblems.paper.rotation.y = Math.sin(this._rpsAnimT * 1.8) * 0.45;
      this.rpsEmblems.scissors.rotation.z = Math.sin(this._rpsAnimT * 2.4) * 0.18;
      this.rpsEmblems.rock.position.y = 2.5 + Math.sin(this._rpsAnimT * 2.0) * 0.2;
      this.rpsEmblems.paper.position.y = 2.7 + Math.sin(this._rpsAnimT * 2.0 + 1.2) * 0.2;
      this.rpsEmblems.scissors.position.y = 2.5 + Math.sin(this._rpsAnimT * 2.0 + 2.4) * 0.2;
    }

    // Move directional shadow frustum near cargo
    if (snapshot.cargo) {
      const cp = snapshot.cargo.p;
      this.dirLight.position.set(cp[0] + 35, cp[1] + 65, cp[2] + 30);
      this.dirLight.target.position.set(cp[0], cp[1], cp[2]);
    }

    // Sync cargo
    if (snapshot.cargo && this.cargoVisual) {
      const [px, py, pz] = snapshot.cargo.p;
      const [qx, qy, qz, qw] = snapshot.cargo.q;
      if (this.glassVisual) {
        this.glassVisual.syncTransform({ x: px, y: py, z: pz }, { x: qx, y: qy, z: qz, w: qw });
        this.glassVisual.setCrackStage(snapshot.crackStage || 1);
        const taken = new Set((snapshot.players || []).filter((p) => p.carrying).map((p) => p.handleIndex));
        this.glassVisual.highlightHandles(taken);
        this.glassVisual.updateFragments(dt, physicsEngine);
      } else {
        this.cargoVisual.position.set(px, py, pz);
        this.cargoVisual.quaternion.set(qx, qy, qz, qw);
      }
    }

    // Dual-Team Blue Objective simultaneous 3D rendering!
    if (snapshot.dualTeam && snapshot.teamCargos?.blue) {
      if (!this.blueCargoVisual && this.cargoVisual) {
        this.blueCargoVisual = this.cargoVisual.clone();
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.45, 24),
          new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.6;
        this.blueCargoVisual.add(ring);
        this.scene.add(this.blueCargoVisual);
      }
      if (this.blueCargoVisual) {
        const bc = snapshot.teamCargos.blue;
        this.blueCargoVisual.visible = snapshot.teamStates?.blue?.status !== 'failed';
        this.blueCargoVisual.position.set(bc.p[0], bc.p[1], bc.p[2]);
        this.blueCargoVisual.quaternion.set(bc.q[0], bc.q[1], bc.q[2], bc.q[3]);
      }
    }

    // Update Toilet Paper Delivery Grandpa Restroom Finale animation!
    if (this.restroomFinale) {
      const f = this.restroomFinale;
      f.elapsed += dt;
      if (f.elapsed < 1.6) {
        // Exaggerated funny dance!
        f.grandpa.position.y = f.origin[1] + Math.abs(Math.sin(f.elapsed * 12)) * 0.7;
        f.grandpa.rotation.y = f.elapsed * 9.5;
        f.grandpa.rotation.z = Math.sin(f.elapsed * 16) * 0.35;
      } else if (f.elapsed < 2.35) {
        // Controlled comic arc flight into the Golden Restroom!
        const t = (f.elapsed - 1.6) / 0.75;
        f.grandpa.position.z = f.origin[2] - t * 4.8;
        f.grandpa.position.y = f.origin[1] + Math.sin(t * Math.PI) * 3.4;
        f.grandpa.rotation.x = t * Math.PI * 2;
      } else if (f.elapsed < 3.25) {
        // Comic green fart cloud erupts from the restroom!
        f.grandpa.visible = false;
        f.cloud.visible = true;
        const s = 1 + (f.elapsed - 2.35) * 2.2;
        f.cloud.scale.set(s, s, s);
      } else {
        // Golden Restroom door swings shut!
        const t = Math.min(1, (f.elapsed - 3.25) / 0.6);
        f.door.rotation.y = -Math.PI * 0.55 * (1 - t);
      }
    }

    // Sync pizza tiers (with Red/Blue 2-team colors & dropped pickup highlight!)
    if (snapshot.pizza && this.pizzaTierMeshes.length > 0) {
      const tPulse = (Math.sin(performance.now() * 0.008) * 0.5 + 0.5) * 0.45;
      for (const tier of snapshot.pizza.tiers || []) {
        const mesh = this.pizzaTierMeshes[tier.i];
        if (!mesh) continue;
        mesh.visible = tier.s !== 'delivered' && tier.s !== 'lost';
        mesh.position.set(tier.p[0], tier.p[1], tier.p[2]);
        mesh.quaternion.set(tier.q[0], tier.q[1], tier.q[2], tier.q[3]);
        if (mesh.material) {
          if (tier.c === 'red') mesh.material.color.setHex(0xef4444);
          else if (tier.c === 'blue') mesh.material.color.setHex(0x3b82f6);
          if (tier.s === 'dropped') {
            mesh.material.emissive.setHex(tier.c === 'blue' ? 0x2563eb : tier.c === 'red' ? 0xdc2626 : 0xfacc15);
            mesh.material.emissiveIntensity = 0.25 + tPulse;
          } else {
            mesh.material.emissiveIntensity = 0;
          }
        }
      }
    }

    // Animate Grandpa snoring vs awake
    if (this.grandpaParts && snapshot.grandpa) {
      const awake = snapshot.grandpa.isAwake;
      const t = performance.now() * 0.005;
      this.grandpaParts.eyeL.visible = awake;
      this.grandpaParts.eyeR.visible = awake;
      if (awake) {
        this.grandpaParts.gpGroup.rotation.z = Math.sin(t * 4.5) * 0.35;
        this.grandpaParts.gpGroup.position.y = 0.44 + Math.abs(Math.sin(t * 4)) * 0.1;
      } else {
        this.grandpaParts.gpGroup.rotation.z = 0;
        this.grandpaParts.gpGroup.position.y = 0.36;
        this.grandpaParts.blanket.scale.y = 1 + Math.sin(t * 0.8) * 0.08;
      }
    }

    // Animate aquarium fish
    if (this.aquariumFish.length > 0) {
      const t = performance.now() * 0.003;
      this.aquariumFish.forEach((f, idx) => {
        f.position.x = Math.sin(t + idx * 2) * 0.65;
        f.position.z = Math.cos(t * 1.2 + idx) * 0.25;
      });
    }

    // Sync dynamic obstacles
    if (snapshot.obstacles) {
      for (const mp of snapshot.obstacles.moving || []) {
        const mesh = this.movingMeshes.get(mp.id);
        if (mesh) mesh.position.set(mp.p[0], mp.p[1], mp.p[2]);
      }
      for (const sw of snapshot.obstacles.swinging || []) {
        const mesh = this.swingMeshes.get(sw.id);
        if (mesh) {
          mesh.position.set(sw.p[0], sw.p[1], sw.p[2]);
          mesh.quaternion.set(sw.q[0], sw.q[1], sw.q[2], sw.q[3]);
        }
      }
      const nowT = performance.now() * 0.004;
      for (const ct of snapshot.obstacles.crumbling || []) {
        const entry = this.crumblingMeshes.get(ct.id);
        if (!entry) continue;
        entry.mesh.visible = ct.s !== 'fallen';
        entry.mesh.position.y = ct.y;
        if (ct.s === 'shaking') {
          entry.mat.color.setHex(0xf97316);
          entry.mat.emissive.setHex(0xea580c);
          entry.mat.emissiveIntensity = 0.75;
        } else {
          entry.mat.color.setHex(0x06b6d4);
          entry.mat.emissive.setHex(0x0e7490);
          entry.mat.emissiveIntensity = 0.35;
        }
      }
      for (const a of snapshot.obstacles.extraAnimals || []) {
        const mesh = this.extraAnimalMeshes.get(a.id);
        if (!mesh) continue;
        mesh.visible = a.alive !== false;
        mesh.position.set(a.p[0], a.p[1] - 0.5, a.p[2]);
        mesh.rotation.y = a.yaw || 0;
        if (a.species === 'chaos_chicken' && a.alive) {
          mesh.position.y += Math.abs(Math.sin(nowT * 4)) * 0.25;
        }
      }
      for (const ch of snapshot.obstacles.cartoonHazards || []) {
        const mesh = this.cartoonHazardMeshes.get(ch.id);
        if (mesh) {
          mesh.position.set(ch.p[0], ch.p[1] - 0.5, ch.p[2]);
          if (ch.kind === 'rubber_duck') mesh.rotation.y = Math.sin(nowT * 1.5) * 0.5;
        }
      }
      for (const cn of snapshot.obstacles.coins || []) {
        const mesh = this.coinMeshes.get(cn.id);
        if (mesh) {
          mesh.visible = !cn.collected;
          mesh.rotation.z = nowT * 1.6;
        }
      }
      for (const gr of snapshot.obstacles.grannies || []) {
        const entry = this.grannyMeshes.get(gr.id);
        if (!entry) continue;
        entry.group.visible = gr.alive !== false;
        if (!entry.group.visible) continue;
        entry.group.position.set(gr.p[0], gr.p[1] - 0.55, gr.p[2]);
        entry.group.rotation.y = gr.yaw;
        entry.pinPivot.rotation.x = gr.swing ? -1.4 + Math.sin(nowT * 14) * 1.1 : Math.sin(nowT * 4) * 0.25;
      }
      for (const b of snapshot.obstacles.bulls || []) {
        const entry = this.bullMeshes.get(b.id) || this._ensureBullMesh(b.id, b.p);
        entry.group.visible = b.alive !== false;
        if (!entry.group.visible) continue;
        entry.group.position.set(b.p[0], b.p[1] - 0.55, b.p[2]);
        entry.group.rotation.y = b.yaw;
        entry.torso.position.y = b.s === 'charge' ? 0.92 + Math.abs(Math.sin(nowT * 7)) * 0.24 : 0.92;
      }
      for (const c of snapshot.obstacles.cats || []) {
        const entry = this.catMeshes.get(c.id);
        if (!entry) continue;
        entry.group.visible = c.alive !== false;
        if (!entry.group.visible) continue;
        entry.cloud.visible = Boolean(c.puff);
        if (c.puff) {
          const s = 0.85 + Math.sin(nowT * 5) * 0.25;
          entry.cloud.scale.set(s, s, s);
          entry.tail.rotation.z = Math.sin(nowT * 10) * 0.4;
        } else {
          entry.tail.rotation.z = Math.sin(nowT) * 0.12;
        }
      }
      for (const cp of snapshot.obstacles.capybaras || []) {
        const entry = this.capybaraMeshes.get(cp.id);
        if (!entry) continue;
        entry.group.visible = cp.alive !== false;
        if (!entry.group.visible) continue;
        entry.beamPivot.visible = Boolean(cp.fire);
        entry.beamPivot.rotation.y = cp.angle || 0;
      }
      for (const pd of snapshot.obstacles.pandas || []) {
        const g = this.pandaMeshes.get(pd.id);
        if (g) g.visible = pd.alive !== false;
      }
      // Sync Weapon Projectiles (Slingshot, AK-47, Sniper, Bazooka Rocket, Shotgun)
      const activeProjs = new Set();
      for (const pr of snapshot.obstacles.projectiles || []) {
        activeProjs.add(pr.id);
        let mesh = this.projectileMeshes.get(pr.id);
        if (!mesh) {
          const isBazooka = pr.w === 'bazooka';
          const isSniper = pr.w === 'sniper';
          const geom = isBazooka
            ? new THREE.SphereGeometry(0.42, 10, 8)
            : isSniper
              ? new THREE.BoxGeometry(0.14, 0.14, 0.9)
              : new THREE.SphereGeometry(0.2, 8, 6);
          mesh = new THREE.Mesh(
            geom,
            new THREE.MeshBasicMaterial({ color: pr.c || 0xfacc15 })
          );
          this.levelGroup.add(mesh);
          this.projectileMeshes.set(pr.id, mesh);
        }
        mesh.position.set(pr.p[0], pr.p[1], pr.p[2]);
      }
      for (const [id, mesh] of this.projectileMeshes.entries()) {
        if (!activeProjs.has(id)) {
          this.levelGroup.remove(mesh);
          this.projectileMeshes.delete(id);
        }
      }
      // Sync flying Panda Momos
      const activeMomos = new Set();
      for (const m of snapshot.obstacles.momos || []) {
        activeMomos.add(m.id);
        let mesh = this.momoMeshes.get(m.id);
        if (!mesh) {
          mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.36, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.5 })
          );
          mesh.scale.set(1.25, 0.82, 1.0);
          this.levelGroup.add(mesh);
          this.momoMeshes.set(m.id, mesh);
        }
        mesh.position.set(m.p[0], m.p[1], m.p[2]);
        mesh.rotation.y += dt * 8;
        mesh.rotation.x += dt * 5;
      }
      for (const [id, mesh] of this.momoMeshes.entries()) {
        if (!activeMomos.has(id)) {
          this.levelGroup.remove(mesh);
          this.momoMeshes.delete(id);
        }
      }
      // Sync Subway Surfer Express Trains
      for (const tr of snapshot.obstacles.trains || []) {
        const g = this.trainMeshes.get(tr.id);
        if (g) g.position.z = tr.z;
      }
      for (const v of snapshot.obstacles.vehicles || []) {
        const g = this.vehicleMeshes.get(v.id);
        if (!g) continue;
        g.position.set(v.p[0], v.p[1] - 0.65, v.p[2]);
        g.rotation.y = v.yaw;
      }
      if (snapshot.obstacles.powerUps) {
        for (const p of snapshot.obstacles.powerUps.pads || []) {
          const entry = this.powerUpMeshes.get(p.id);
          if (!entry) continue;
          entry.orb.visible = p.active;
          if (p.active) {
            entry.orb.rotation.y = nowT * 1.4;
            entry.orb.position.y = 0.95 + Math.sin(nowT * 2.2) * 0.16;
          }
        }
        // Sync dropped banana traps
        const activeIds = new Set();
        for (const h of snapshot.obstacles.powerUps.hazards || []) {
          activeIds.add(h.id);
          if (!this.bananaMeshes.has(h.id)) {
            const bm = new THREE.Mesh(
              new THREE.ConeGeometry(0.38, 0.35, 6),
              new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 })
            );
            bm.position.set(h.pos[0], h.pos[1], h.pos[2]);
            this.levelGroup.add(bm);
            this.bananaMeshes.set(h.id, bm);
          }
        }
        for (const [id, bm] of this.bananaMeshes.entries()) {
          if (!activeIds.has(id)) {
            this.levelGroup.remove(bm);
            this.bananaMeshes.delete(id);
          }
        }
      }
    }

    // Sync players
    this.playerManager.syncPlayers(dt, snapshot.players || [], snapshot.status === 'victory');

    // Chaos seagulls visual
    if (snapshot.chaosEvent?.id === 'seagull_swarm' && snapshot.cargo) {
      this._updateSeagulls(dt, snapshot.cargo.p);
    } else if (this.seagulls.length > 0) {
      this._clearSeagulls();
    }

    this._updateVfx(dt);
  }

  triggerGlassBreak(pos, vel, physicsEngine = null) {
    if (this.glassVisual) {
      this.glassVisual.setCrackStage(5);
      this.glassVisual.spawnBreakFragments(pos, vel, physicsEngine);
    }
    this.spawnImpactDust(pos, 0x7dd3fc, 16);
  }

  spawnImpactDust(pos, colorHex = 0xe2e8f0, count = 10) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12 + Math.random() * 0.14, 6, 6), mat.clone());
      m.position.set(pos.x, pos.y, pos.z);
      this.vfxGroup.add(m);
      this.dustParticles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: 1.5 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 6,
        life: 0.85
      });
    }
  }

  spawnVictoryConfetti(origin) {
    const colors = [0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899, 0xf97316];
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.04),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
      );
      m.position.set(origin[0] + (Math.random() - 0.5) * 6, origin[1] + 3 + Math.random() * 4, origin[2] + (Math.random() - 0.5) * 6);
      this.vfxGroup.add(m);
      this.confettiParticles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 5,
        vy: 3 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 5,
        life: 4.0
      });
    }
  }

  _updateSeagulls(dt, cargoPos) {
    if (this.seagulls.length === 0) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      for (let i = 0; i < 4; i++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.6), mat);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.25), mat);
        g.add(body, wing);
        this.vfxGroup.add(g);
        this.seagulls.push({ group: g, wing, angle: i * 1.5 });
      }
    }
    const t = performance.now() * 0.004;
    for (const s of this.seagulls) {
      s.angle += dt * 2.4;
      s.group.position.set(
        cargoPos[0] + Math.cos(s.angle) * 4.5,
        cargoPos[1] + 2.4 + Math.sin(t + s.angle) * 0.8,
        cargoPos[2] + Math.sin(s.angle) * 4.5
      );
      s.group.rotation.y = -s.angle;
      s.wing.rotation.z = Math.sin(t * 4 + s.angle) * 0.45;
    }
  }

  _clearSeagulls() {
    for (const s of this.seagulls) {
      this.vfxGroup.remove(s.group);
    }
    this.seagulls = [];
  }

  _updateVfx(dt) {
    for (let i = this.dustParticles.length - 1; i >= 0; i--) {
      const p = this.dustParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.vfxGroup.remove(p.mesh);
        this.dustParticles.splice(i, 1);
        continue;
      }
      p.vy -= 9 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = Math.max(0, p.life);
    }

    for (let i = this.confettiParticles.length - 1; i >= 0; i--) {
      const p = this.confettiParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.vfxGroup.remove(p.mesh);
        this.confettiParticles.splice(i, 1);
        continue;
      }
      p.vy -= 5.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
    }
  }

  _clearVfx() {
    while (this.vfxGroup.children.length > 0) {
      this.vfxGroup.remove(this.vfxGroup.children[0]);
    }
    this.dustParticles = [];
    this.confettiParticles = [];
    this.seagulls = [];
  }

  resize(width, height) {
    this.webgl.setSize(width, height);
  }

  render(camera) {
    this.webgl.render(this.scene, camera);
  }

  startGrandpaRestroomFinale(finishPos = [0, 0.5, -244]) {
    if (this.restroomFinale) {
      this.scene.remove(this.restroomFinale.group);
    }
    const group = new THREE.Group();
    const gp = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.15, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    robe.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfde68a }));
    head.position.y = 1.42;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    hair.position.y = 1.46;
    gp.add(robe, head, hair);
    gp.position.set(finishPos[0], finishPos[1] + 0.1, finishPos[2] + 1.2);

    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.72 })
    );
    cloud.position.set(finishPos[0], finishPos[1] + 2.1, finishPos[2] - 3.6);
    cloud.visible = false;

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 4.6, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.25 })
    );
    door.position.set(finishPos[0], finishPos[1] + 2.3, finishPos[2] - 1.2);
    door.rotation.y = -Math.PI * 0.55;

    group.add(gp, cloud, door);
    this.scene.add(group);
    this.restroomFinale = {
      group,
      grandpa: gp,
      cloud,
      door,
      origin: [finishPos[0], finishPos[1] + 0.1, finishPos[2] + 1.2],
      elapsed: 0
    };
  }
}
