import * as CANNON from 'cannon-es';

export const COLLISION_GROUPS = {
  WORLD: 1,
  PLAYER: 2,
  OBJECT: 4,
  PIZZA: 8,
  FRAGMENT: 16,
  HAZARD: 32,
  ALL: 63
};

export class CollisionSystem {
  constructor(world) {
    this.world = world;
    this.materials = {};
    this.impactListeners = [];
    this._setupMaterials();
  }

  _setupMaterials() {
    const m = this.materials;
    m.default = new CANNON.Material('default');
    m.player = new CANNON.Material('player');
    m.glass = new CANNON.Material('glass');
    m.pizza = new CANNON.Material('pizza');
    m.stretcher = new CANNON.Material('stretcher');
    m.slippery = new CANNON.Material('slippery');
    m.bouncy = new CANNON.Material('bouncy');
    m.heavy = new CANNON.Material('heavy');

    this.world.defaultContactMaterial.friction = 0.45;
    this.world.defaultContactMaterial.restitution = 0.08;

    const pairs = [
      [m.player, m.default, 0.02, 0.01],
      [m.player, m.slippery, 0.02, 0.02],
      [m.player, m.player, 0.1, 0.15],
      [m.glass, m.default, 0.42, 0.12],
      [m.glass, m.slippery, 0.05, 0.08],
      [m.glass, m.bouncy, 0.3, 0.65],
      [m.pizza, m.default, 0.52, 0.04],
      [m.pizza, m.pizza, 0.44, 0.02],
      [m.pizza, m.slippery, 0.08, 0.04],
      [m.stretcher, m.default, 0.5, 0.06],
      [m.stretcher, m.slippery, 0.04, 0.05],
      [m.heavy, m.default, 0.65, 0.04]
    ];

    for (const [a, b, friction, restitution] of pairs) {
      this.world.addContactMaterial(
        new CANNON.ContactMaterial(a, b, {
          friction,
          restitution,
          contactEquationStiffness: 1e7,
          contactEquationRelaxation: 3
        })
      );
    }
  }

  getMaterial(name) {
    return this.materials[name] || this.materials.default;
  }

  registerImpactBody(body, callback) {
    const handler = (event) => {
      const other = event.body;
      if (!other) return;
      // Ignore gentle player contact on handles
      if (other.userData?.kind === 'player') return;

      let impactVelocity = 0;
      if (event.contact && typeof event.contact.getImpactVelocityAlongNormal === 'function') {
        impactVelocity = Math.abs(event.contact.getImpactVelocityAlongNormal());
      } else {
        const rv = body.velocity.vsub(other.velocity);
        impactVelocity = rv.length();
      }

      const contactPoint = new CANNON.Vec3();
      if (event.contact) {
        const isBi = event.contact.bi === body;
        const r = isBi ? event.contact.ri : event.contact.rj;
        body.position.vadd(r, contactPoint);
      } else {
        contactPoint.copy(body.position);
      }

      callback({
        body,
        other,
        impactVelocity,
        contactPoint,
        otherKind: other.userData?.kind || 'world',
        surfaceHardness: other.userData?.hardness ?? 1.0
      });
    };

    body.addEventListener('collide', handler);
    this.impactListeners.push({ body, handler });
    return () => {
      body.removeEventListener('collide', handler);
    };
  }

  clearListeners() {
    for (const { body, handler } of this.impactListeners) {
      body.removeEventListener('collide', handler);
    }
    this.impactListeners = [];
  }
}
