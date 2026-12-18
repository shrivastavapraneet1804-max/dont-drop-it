import * as CANNON from 'cannon-es';
import { COLLISION_GROUPS } from '../physics/CollisionSystem.js';

/**
 * Pure physics & gameplay specification for every carryable object across all modes (v7).
 * Shared between Node.js authoritative server and browser client.
 */
export const OBJECT_SPECS = {
  glass: {
    type: 'glass',
    name: 'Oversized Glass Pane',
    size: [3.2, 2.2, 0.22],
    mass: 6.0,
    materialName: 'glass',
    fragility: 1.0,
    minImpactVelocity: 2.3,
    carryStiffness: 38,
    carryDamping: 8.2,
    carryHeightOffset: 0.75,
    handles: [
      { id: 'fl', label: 'Left Handle', offset: [-1.75, -0.35, 0.15] },
      { id: 'fr', label: 'Right Handle', offset: [1.75, -0.35, 0.15] },
      { id: 'bl', label: 'Back-Left Handle', offset: [-1.75, -0.35, -0.15] },
      { id: 'br', label: 'Back-Right Handle', offset: [1.75, -0.35, -0.15] }
    ]
  },
  pizza_tower: {
    type: 'pizza_tower',
    name: '50-Pizza Tower',
    size: [1.9, 0.26, 1.9],
    mass: 5.5,
    materialName: 'pizza',
    fragility: 0.35,
    minImpactVelocity: 4.5,
    carryStiffness: 34,
    carryDamping: 10.5,
    carryHeightOffset: 0.1,
    totalPizzas: 50,
    tierCount: 10,
    pizzasPerTier: 5,
    handles: [
      { id: 'l', label: 'Left Tray Grip', offset: [-1.15, 0.0, 0] },
      { id: 'r', label: 'Right Tray Grip', offset: [1.15, 0.0, 0] },
      { id: 'f', label: 'Front Tray Grip', offset: [0, 0.0, 1.15] },
      { id: 'b', label: 'Back Tray Grip', offset: [0, 0.0, -1.15] }
    ]
  },
  grandpa: {
    type: 'grandpa',
    name: 'Grandpa on Stretcher',
    size: [1.45, 0.38, 3.1],
    mass: 7.5,
    materialName: 'stretcher',
    fragility: 0.35,
    minImpactVelocity: 4.2,
    carryStiffness: 40,
    carryDamping: 8.8,
    carryHeightOffset: 0.35,
    handles: [
      { id: 'fl', label: 'Front-Left Pole', offset: [-0.65, 0, 1.72] },
      { id: 'fr', label: 'Front-Right Pole', offset: [0.65, 0, 1.72] },
      { id: 'bl', label: 'Rear-Left Pole', offset: [-0.65, 0, -1.72] },
      { id: 'br', label: 'Rear-Right Pole', offset: [0.65, 0, -1.72] }
    ]
  },
  toilet_paper: {
    type: 'toilet_paper',
    name: 'Giant Toilet Paper Roll Stack',
    size: [1.85, 2.25, 1.85],
    mass: 4.8,
    materialName: 'bouncy',
    fragility: 0.72,
    minImpactVelocity: 3.1,
    carryStiffness: 40,
    carryDamping: 8.4,
    carryHeightOffset: 0.45,
    handles: [
      { id: 'l', label: 'Left Roll Strap', offset: [-1.1, -0.45, 0] },
      { id: 'r', label: 'Right Roll Strap', offset: [1.1, -0.45, 0] },
      { id: 'f', label: 'Front Roll Strap', offset: [0, -0.45, 1.1] },
      { id: 'b', label: 'Back Roll Strap', offset: [0, -0.45, -1.1] }
    ]
  },
  birthday_cake: {
    type: 'birthday_cake',
    name: 'Giant 4-Tier Birthday Cake',
    size: [1.9, 2.0, 1.9],
    mass: 5.0,
    materialName: 'default',
    fragility: 1.15,
    minImpactVelocity: 2.1,
    carryStiffness: 38,
    carryDamping: 8.0,
    carryHeightOffset: 0.45,
    handles: [
      { id: 'l', label: 'Left Cake Board', offset: [-1.15, -0.75, 0] },
      { id: 'r', label: 'Right Cake Board', offset: [1.15, -0.75, 0] },
      { id: 'f', label: 'Front Cake Board', offset: [0, -0.75, 1.15] },
      { id: 'b', label: 'Back Cake Board', offset: [0, -0.75, -1.15] }
    ]
  },
  aquarium: {
    type: 'aquarium',
    name: 'Sloshing Tropical Aquarium',
    size: [2.4, 1.45, 1.2],
    mass: 9.0,
    materialName: 'glass',
    fragility: 1.2,
    minImpactVelocity: 2.2,
    carryStiffness: 36,
    carryDamping: 7.4,
    carryHeightOffset: 0.4,
    sloshFactor: 1.0,
    handles: [
      { id: 'fl', label: 'Front-Left Grip', offset: [-1.3, -0.35, 0.55] },
      { id: 'fr', label: 'Front-Right Grip', offset: [1.3, -0.35, 0.55] },
      { id: 'bl', label: 'Back-Left Grip', offset: [-1.3, -0.35, -0.55] },
      { id: 'br', label: 'Back-Right Grip', offset: [1.3, -0.35, -0.55] }
    ]
  },
  gift_box: {
    type: 'gift_box',
    name: 'Mystery Bouncy Gift Box',
    size: [1.9, 1.9, 1.9],
    mass: 4.2,
    materialName: 'bouncy',
    fragility: 0.9,
    minImpactVelocity: 2.6,
    carryStiffness: 40,
    carryDamping: 7.2,
    carryHeightOffset: 0.45,
    handles: [
      { id: 'l', label: 'Left Ribbon', offset: [-1.1, -0.25, 0] },
      { id: 'r', label: 'Right Ribbon', offset: [1.1, -0.25, 0] },
      { id: 'f', label: 'Front Ribbon', offset: [0, -0.25, 1.1] },
      { id: 'b', label: 'Back Ribbon', offset: [0, -0.25, -1.1] }
    ]
  },
  heavy_furniture: {
    type: 'heavy_furniture',
    name: 'Antique Grand Sofa',
    size: [3.1, 1.35, 1.35],
    mass: 13.5,
    materialName: 'heavy',
    fragility: 0.65,
    minImpactVelocity: 3.1,
    carryStiffness: 34,
    carryDamping: 8.6,
    carryHeightOffset: 0.35,
    handles: [
      { id: 'fl', label: 'Left Armrest', offset: [-1.68, -0.15, 0.45] },
      { id: 'fr', label: 'Right Armrest', offset: [1.68, -0.15, 0.45] },
      { id: 'bl', label: 'Back-Left Frame', offset: [-1.68, -0.15, -0.45] },
      { id: 'br', label: 'Back-Right Frame', offset: [1.68, -0.15, -0.45] }
    ]
  },
  fragile_sculpture: {
    type: 'fragile_sculpture',
    name: 'Museum Marble Sculpture',
    size: [1.3, 2.35, 1.3],
    mass: 7.2,
    materialName: 'glass',
    fragility: 1.35,
    minImpactVelocity: 1.95,
    carryStiffness: 38,
    carryDamping: 8.4,
    carryHeightOffset: 0.55,
    handles: [
      { id: 'l', label: 'Left Pedestal', offset: [-0.85, -0.8, 0] },
      { id: 'r', label: 'Right Pedestal', offset: [0.85, -0.8, 0] },
      { id: 'f', label: 'Front Pedestal', offset: [0, -0.8, 0.85] },
      { id: 'b', label: 'Back Pedestal', offset: [0, -0.8, -0.85] }
    ]
  },
  donut: {
    type: 'donut',
    name: 'Giant Glazed Donut',
    size: [2.2, 0.9, 2.2],
    mass: 4.4,
    materialName: 'bouncy',
    fragility: 0.25,
    minImpactVelocity: 6.0,
    carryStiffness: 42,
    carryDamping: 8.5,
    carryHeightOffset: 0.45,
    handles: [
      { id: 'l', label: 'Left Glaze Grip', offset: [-1.15, 0, 0] },
      { id: 'r', label: 'Right Glaze Grip', offset: [1.15, 0, 0] },
      { id: 'f', label: 'Front Glaze Grip', offset: [0, 0, 1.15] },
      { id: 'b', label: 'Back Glaze Grip', offset: [0, 0, -1.15] }
    ]
  },
  noodle_bowl: {
    type: 'noodle_bowl',
    name: 'Giant Steaming Bowl of Noodles',
    size: [2.5, 1.4, 2.5],
    mass: 8.2,
    materialName: 'default',
    fragility: 0.95,
    minImpactVelocity: 2.5,
    carryStiffness: 36,
    carryDamping: 8.2,
    carryHeightOffset: 0.45,
    sloshFactor: 1.3,
    handles: [
      { id: 'fl', label: 'Left Bowl Rim', offset: [-1.35, 0.15, 0.4] },
      { id: 'fr', label: 'Right Bowl Rim', offset: [1.35, 0.15, 0.4] },
      { id: 'bl', label: 'Back-Left Rim', offset: [-1.35, 0.15, -0.4] },
      { id: 'br', label: 'Back-Right Rim', offset: [1.35, 0.15, -0.4] }
    ]
  }
};

export function getObjectSpec(type) {
  return OBJECT_SPECS[type] || OBJECT_SPECS.glass;
}

export function createObjectPhysicsBody(physicsEngine, type, spawnPos, options = {}) {
  const spec = getObjectSpec(type);
  const body = physicsEngine.createBoxBody({
    id: options.bodyId || 'cargo_main',
    size: spec.size,
    position: spawnPos,
    mass: spec.mass,
    materialName: spec.materialName,
    group: COLLISION_GROUPS.OBJECT,
    mask: COLLISION_GROUPS.WORLD | COLLISION_GROUPS.HAZARD | COLLISION_GROUPS.PIZZA,
    linearDamping: spec.type === 'grandpa' ? 0.22 : 0.16,
    angularDamping: spec.type === 'grandpa' ? 0.44 : 0.28,
    userData: { kind: 'cargo', objectType: spec.type }
  });
  return { spec, body };
}
