import * as CANNON from 'cannon-es';
import { CollisionSystem, COLLISION_GROUPS } from './physics/CollisionSystem.js';

export { COLLISION_GROUPS };

export class PhysicsEngine {
  constructor(options = {}) {
    this.gravity = options.gravity ?? -18;
    this.fixedTimeStep = options.fixedTimeStep ?? 1 / 60;
    this.maxSubSteps = options.maxSubSteps ?? 4;

    this.world = new CANNON.World();
    this.world.gravity.set(0, this.gravity, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.solver.iterations = 12;
    this.world.solver.tolerance = 0.001;

    this.collisionSystem = new CollisionSystem(this.world);
    this.bodies = new Map();
    this.dynamicUpdateCallbacks = [];
    this.stepCount = 0;
  }

  setGravity(y) {
    this.gravity = y;
    this.world.gravity.set(0, y, 0);
  }

  addBody(id, body) {
    body.userData = body.userData || {};
    body.userData.id = id;
    this.world.addBody(body);
    this.bodies.set(id, body);
    return body;
  }

  removeBody(idOrBody) {
    let id = null;
    let body = null;
    if (typeof idOrBody === 'string') {
      id = idOrBody;
      body = this.bodies.get(id);
    } else if (idOrBody) {
      body = idOrBody;
      id = body.userData?.id;
    }
    if (body) {
      this.world.removeBody(body);
    }
    if (id && this.bodies.has(id)) {
      this.bodies.delete(id);
    }
  }

  getBody(id) {
    return this.bodies.get(id) || null;
  }

  createBoxBody({
    id,
    size,
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    mass = 0,
    materialName = 'default',
    group = COLLISION_GROUPS.WORLD,
    mask = COLLISION_GROUPS.ALL,
    linearDamping = 0.05,
    angularDamping = 0.05,
    fixedRotation = false,
    type = null,
    userData = {}
  }) {
    const halfExtents = new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2);
    const body = new CANNON.Body({
      mass,
      material: this.collisionSystem.getMaterial(materialName),
      position: new CANNON.Vec3(position[0], position[1], position[2]),
      linearDamping,
      angularDamping,
      fixedRotation,
      collisionFilterGroup: group,
      collisionFilterMask: mask
    });
    if (type !== null) {
      body.type = type;
    }
    body.addShape(new CANNON.Box(halfExtents));
    if (rotation[0] || rotation[1] || rotation[2]) {
      body.quaternion.setFromEuler(rotation[0], rotation[1], rotation[2]);
    }
    body.userData = { ...userData, id, size };
    return this.addBody(id, body);
  }

  createCylinderBody({
    id,
    radiusTop,
    radiusBottom,
    height,
    numSegments = 12,
    position = [0, 0, 0],
    mass = 1,
    materialName = 'player',
    group = COLLISION_GROUPS.PLAYER,
    mask = COLLISION_GROUPS.ALL,
    linearDamping = 0.25,
    angularDamping = 0.9,
    fixedRotation = true,
    userData = {}
  }) {
    const body = new CANNON.Body({
      mass,
      material: this.collisionSystem.getMaterial(materialName),
      position: new CANNON.Vec3(position[0], position[1], position[2]),
      linearDamping,
      angularDamping,
      fixedRotation,
      collisionFilterGroup: group,
      collisionFilterMask: mask
    });
    // Use a 2-sphere capsule instead of a Cannon Cylinder to avoid Cannon-es cylinder-vs-box
    // edge-snagging (which stalls horizontal movement on flat floors and ramp seams).
    const r = Math.max(0.25, radiusBottom || radiusTop || 0.38);
    const halfSpan = Math.max(0.1, height / 2 - r);
    body.addShape(new CANNON.Sphere(r), new CANNON.Vec3(0, -halfSpan, 0));
    body.addShape(new CANNON.Sphere(r), new CANNON.Vec3(0, halfSpan, 0));
    body.userData = { ...userData, id };
    return this.addBody(id, body);
  }

  /**
   * True whenever the body has an active floor/platform contact in world.contacts.
   * Works while standing still, walking, or riding elevators, and is always false in mid-air.
   */
  isBodyGrounded(body) {
    if (!body) return false;
    for (const c of this.world.contacts) {
      if (c.bi === body || c.bj === body) {
        const other = c.bi === body ? c.bj : c.bi;
        if (other?.userData?.kind === 'player') continue;
        // Normal must be mostly vertical AND contact point below player center
        if (Math.abs(c.ni.y) > 0.52) {
          const r = c.bi === body ? c.ri : c.rj;
          if (r.y < -0.25) return true;
        }
      }
    }
    return false;
  }

  step(dt) {
    const clampedDt = Math.min(dt, 0.05);
    this.world.step(this.fixedTimeStep, clampedDt, this.maxSubSteps);
    this.stepCount++;
  }

  reset() {
    for (const body of [...this.world.bodies]) {
      this.world.removeBody(body);
    }
    this.bodies.clear();
    this.collisionSystem.clearListeners();
    this.setGravity(-18);
    this.stepCount = 0;
  }
}
