/**
 * MAJOR EXPANSION (v7): PROTECT GRANDPA — 12-SECTION CHAOS ESCAPE!
 * Defend sleeping Grandpa across 12 vibrant sections against Raging Grannies,
 * original animals (Bull, Farting Cat, Laser Capybara, Momo Panda) AND 6 NEW cartoon animals:
 *  - Angry Goose (fast honking sprints & pecks)
 *  - Monkey Trouble (throws slippery bananas)
 *  - Giant Raccoon (steals/nudges cargo & darts sideways)
 *  - Chaos Chicken (erratic feather dashes)
 *  - Wild Goat (headbutt charge knockback)
 *  - Sleepy Bear (blocks narrow corridor until disturbed/woken)
 */
export function buildProtectGrandpaLevel(difficulty = 'normal') {
  const diffMult = difficulty === 'hard' ? 1.25 : difficulty === 'easy' ? 0.85 : 1.0;

  const platforms = [
    // 1. Hospital Escape
    { id: 'pg_s1', pos: [0, -0.5, -4], size: [22, 1, 26], color: 0x10b981, theme: 'tile' },
    // 2. Raging Granny Ambush
    { id: 'pg_s2', pos: [0, -0.5, -31], size: [24, 1, 28], color: 0x0ea5e9, theme: 'concrete' },
    // 3. Goose Chaos
    { id: 'pg_s3', pos: [0, -0.5, -58], size: [22, 1, 26], color: 0x38bdf8, theme: 'concrete' },
    // 4. Slippery Hospital Floor
    { id: 'pg_s4', pos: [0, -0.5, -84], size: [20, 1, 26], color: 0x67e8f9, theme: 'ice', materialName: 'ice' },
    // 5. Bull Stampede
    { id: 'pg_s5', pos: [0, -0.5, -112], size: [24, 1, 30], color: 0xf97316, theme: 'concrete' },
    // 6. Monkey Trouble
    { id: 'pg_s6', pos: [0, -0.5, -141], size: [22, 1, 28], color: 0xfacc15, theme: 'concrete' },
    // 7. Elevator Nightmare landing
    { id: 'pg_s7_end', pos: [0, -0.5, -172], size: [18, 1, 14], color: 0xa855f7, theme: 'steel' },
    // 8. Animal Arena
    { id: 'pg_s8', pos: [0, -0.5, -200], size: [28, 1, 42], color: 0xec4899, theme: 'concrete' },
    // 9. Sleepy Bear Corridor
    { id: 'pg_s9', pos: [0, -0.5, -234], size: [15, 1, 26], color: 0x14b8a6, theme: 'steel' },
    // 10. Final Granny Boss
    { id: 'pg_s10', pos: [0, -0.5, -264], size: [24, 1, 34], color: 0xef4444, theme: 'concrete' },
    // 11. Sanctuary Bridge landing
    { id: 'pg_s11', pos: [0, -0.5, -296], size: [18, 1, 28], color: 0x8b5cf6, theme: 'steel' },
    // 12. Twin Bull Stampede Runway
    { id: 'pg_s12', pos: [0, -0.5, -326], size: [22, 1, 32], color: 0xf97316, theme: 'concrete' },
    // 13. Slippery Laser Alley
    { id: 'pg_s13', pos: [0, -0.5, -356], size: [18, 1, 28], color: 0x67e8f9, theme: 'ice', materialName: 'ice' },
    // 14. Mega Granny Citadel
    { id: 'pg_s14', pos: [0, -0.5, -388], size: [26, 1, 36], color: 0xdc2626, theme: 'concrete' },
    // 15. Grandpa's Golden Sanctuary
    { id: 'pg_s15', pos: [0, -0.5, -420], size: [24, 1, 30], color: 0xf59e0b, theme: 'helipad' }
  ];

  const walls = [
    { id: 'pg_p1', pos: [-6.5, 1.2, -26], size: [2.4, 2.4, 2.4], color: 0xf43f5e, kind: 'pillar' },
    { id: 'pg_p2', pos: [6.5, 1.2, -26], size: [2.4, 2.4, 2.4], color: 0xfacc15, kind: 'pillar' },
    { id: 'pg_soap1', pos: [-4, 0.6, -80], size: [3.0, 1.1, 1.8], color: 0xf9a8d4, kind: 'soap_bar' },
    { id: 'pg_soap2', pos: [4, 0.6, -88], size: [3.0, 1.1, 1.8], color: 0x86efac, kind: 'soap_bar' },
    { id: 'pg_p3', pos: [-8, 1.4, -198], size: [2.6, 2.8, 2.6], color: 0x22d3ee, kind: 'pillar' },
    { id: 'pg_p4', pos: [8, 1.4, -198], size: [2.6, 2.8, 2.6], color: 0xfbbf24, kind: 'pillar' }
  ];

  // Moving hospital beds, elevators, and timed gates!
  const movingPlatforms = [
    // Section 1: Rolling hospital bed obstacle
    { id: 'pg_bed_1', basePos: [0, 0.8, -11], size: [3.8, 1.4, 2.0], axis: 'x', amplitude: 6.0, speed: 1.5 * diffMult, phase: 0, color: 0xf8fafc, isObstacle: true },
    // Section 7: Elevator Nightmare platforms!
    { id: 'pg_elev_1', basePos: [-3.8, -0.4, -160], size: [6.8, 0.9, 9.0], axis: 'y', amplitude: 1.4, speed: 1.2 * diffMult, phase: 0, color: 0x818cf8, isObstacle: false },
    { id: 'pg_elev_2', basePos: [3.8, -0.4, -160], size: [6.8, 0.9, 9.0], axis: 'y', amplitude: 1.4, speed: 1.2 * diffMult, phase: Math.PI, color: 0xc084fc, isObstacle: false },
    // Section 11: Timed Sanctuary Gate
    { id: 'pg_gate_1', basePos: [0, 1.9, -296], size: [9.0, 3.8, 1.0], axis: 'x', amplitude: 5.5, speed: 1.3 * diffMult, phase: 0, color: 0xf43f5e, isObstacle: true }
  ];

  // Swinging hospital signs & rotating barriers
  const swingingObstacles = [
    { id: 'pg_sign_1', pivot: [0, 8.0, -258], armLength: 6.0, size: [4.8, 1.2, 1.0], maxAngle: 0.85, speed: 1.75 * diffMult, phase: 0, color: 0xfef08a },
    { id: 'pg_sign_2', pivot: [0, 8.0, -272], armLength: 6.0, size: [4.8, 1.2, 1.0], maxAngle: 0.85, speed: 1.85 * diffMult, phase: Math.PI, color: 0xfda4af }
  ];

  const windZones = [
    {
      id: 'pg_wind_1',
      pos: [0, 1.8, -298],
      size: [18, 4, 22],
      bounds: { minX: -9, maxX: 9, minY: -0.2, maxY: 3.8, minZ: -309, maxZ: -287 },
      force: [13.5 * diffMult, 0, 0]
    }
  ];

  const slipperyZones = [
    {
      id: 'pg_slip_4',
      pos: [0, 0.1, -84],
      size: [20, 1.4, 26],
      bounds: { minX: -10, maxX: 10, minY: -0.6, maxY: 0.8, minZ: -97, maxZ: -71 }
    },
    {
      id: 'pg_slip_13',
      pos: [0, 0.1, -356],
      size: [18, 1.4, 28],
      bounds: { minX: -9, maxX: 9, minY: -0.6, maxY: 0.8, minZ: -370, maxZ: -342 }
    }
  ];

  const crumblingTiles = [
    { id: 'pg_cr_1', pos: [-4, -0.5, -288], size: [5, 0.9, 5], color: 0xfb7185 },
    { id: 'pg_cr_2', pos: [4, -0.5, -288], size: [5, 0.9, 5], color: 0xfb7185 },
    { id: 'pg_cr_3', pos: [0, -0.5, -304], size: [6, 0.9, 5], color: 0xfbbf24 }
  ];

  // Raging Grannies
  const grannies = [
    {
      id: 'granny_boss_1',
      name: 'Raging Granny 👵',
      homePos: [0, 0.75, -32],
      patrolBounds: { minX: -10, maxX: 10, minZ: -44, maxZ: -16 },
      speed: 7.4 * diffMult,
      aggroRadius: 30,
      maxHp: Math.round(160 * diffMult),
      damage: 16
    },
    {
      id: 'granny_boss_2',
      name: 'Final Boss Turbo Granny 👵🔥',
      homePos: [0, 0.75, -264],
      patrolBounds: { minX: -10, maxX: 10, minZ: -280, maxZ: -248 },
      speed: 9.0 * diffMult,
      aggroRadius: 34,
      maxHp: Math.round(230 * diffMult),
      damage: 22
    },
    {
      id: 'granny_boss_3',
      name: 'GIANT BOSS GRANNY 👵👑',
      isBoss: true,
      scale: 2.3,
      homePos: [0, 0.75, -388],
      patrolBounds: { minX: -11, maxX: 11, minZ: -404, maxZ: -372 },
      speed: 8.6 * diffMult,
      aggroRadius: 42,
      maxHp: 300, // Strictly 3x standard player HP (100)
      damage: 24,
      attackPatterns: ['stomp_shockwave', 'rolling_sweep', 'short_charge', 'summon_minions']
    }
  ];

  // Original Animals preserved!
  const bulls = [
    {
      id: 'pg_bull_1',
      homePos: [-7.5, 0.65, -108],
      patrolBounds: { minX: -11, maxX: 11, minZ: -124, maxZ: -98 },
      triggerRadius: 24,
      chargeSpeed: 18.5 * diffMult,
      chargeOnlyWhenCarrying: false,
      maxHp: 120
    },
    {
      id: 'pg_bull_2',
      homePos: [7.5, 0.65, -118],
      patrolBounds: { minX: -11, maxX: 11, minZ: -126, maxZ: -102 },
      triggerRadius: 24,
      chargeSpeed: 19.2 * diffMult,
      chargeOnlyWhenCarrying: false,
      maxHp: 130
    },
    {
      id: 'pg_bull_3',
      homePos: [-7.5, 0.65, -322],
      patrolBounds: { minX: -10, maxX: 10, minZ: -340, maxZ: -312 },
      triggerRadius: 26,
      chargeSpeed: 20.5 * diffMult,
      chargeOnlyWhenCarrying: false,
      maxHp: 145
    },
    {
      id: 'pg_bull_4',
      homePos: [7.5, 0.65, -332],
      patrolBounds: { minX: -10, maxX: 10, minZ: -342, maxZ: -314 },
      triggerRadius: 26,
      chargeSpeed: 21.0 * diffMult,
      chargeOnlyWhenCarrying: false,
      maxHp: 145
    }
  ];

  const fartingCats = [
    { id: 'pg_cat_1', pos: [9.5, 0.45, -192], facing: [-1, 0, 0], interval: 3.6 / diffMult, puffDuration: 1.5, radius: 5.0, force: 19 * diffMult, maxHp: 80 }
  ];

  const capybaras = [
    { id: 'pg_capy_1', pos: [-9.5, 0.5, -206], facing: [1, 0, 0], interval: 3.6 / diffMult, beamDuration: 1.5, range: 14, maxHp: 110 },
    { id: 'pg_capy_2', pos: [8.0, 0.5, -356], facing: [-1, 0, 0], interval: 3.2 / diffMult, beamDuration: 1.6, range: 15, maxHp: 120 }
  ];

  const pandas = [
    { id: 'pg_panda_1', pos: [8.5, 1.4, -260], interval: 2.4 / diffMult, range: 22, momoSpeed: 16.0 * diffMult, maxHp: 120 },
    { id: 'pg_panda_2', pos: [-9.0, 1.4, -384], interval: 2.1 / diffMult, range: 24, momoSpeed: 17.0 * diffMult, maxHp: 130 }
  ];

  // DISTINCT CARTOON ANIMAL ENEMIES (including Wild Boar, Guard Dog, Giant Tortoise)
  const extraAnimals = [
    // Section 4: Wild Boar (fast lane rusher)
    {
      id: 'pg_boar_1',
      species: 'wild_boar',
      name: 'Wild Boar 🐗',
      homePos: [-7.5, 0.55, -84],
      patrolBounds: { minX: -10, maxX: 10, minZ: -94, maxZ: -74 },
      speed: 13.0 * diffMult,
      aggroRadius: 24,
      maxHp: 110,
      damage: 16
    },
    // Section 9: Guard Dog (bark warning + pursuit)
    {
      id: 'pg_dog_1',
      species: 'guard_dog',
      name: 'Guard Dog 🐕',
      homePos: [6.0, 0.55, -232],
      patrolBounds: { minX: -10, maxX: 10, minZ: -244, maxZ: -220 },
      speed: 12.2 * diffMult,
      aggroRadius: 26,
      maxHp: 95,
      damage: 15
    },
    // Section 11: Giant Tortoise (slow heavy armored blocker)
    {
      id: 'pg_tortoise_1',
      species: 'giant_tortoise',
      name: 'Giant Tortoise 🐢',
      homePos: [0, 0.65, -292],
      patrolBounds: { minX: -8, maxX: 8, minZ: -304, maxZ: -280 },
      speed: 4.5 * diffMult,
      aggroRadius: 24,
      maxHp: 185,
      damage: 18
    },
    // Section 3: Angry Goose
    {
      id: 'pg_goose_1',
      species: 'angry_goose',
      name: 'Angry Goose 🪿',
      homePos: [-5, 0.55, -56],
      patrolBounds: { minX: -9, maxX: 9, minZ: -68, maxZ: -46 },
      speed: 11.2 * diffMult,
      aggroRadius: 22,
      maxHp: 85,
      damage: 12
    },
    {
      id: 'pg_goose_2',
      species: 'angry_goose',
      name: 'Honking Goose 🪿',
      homePos: [5, 0.55, -62],
      patrolBounds: { minX: -9, maxX: 9, minZ: -70, maxZ: -48 },
      speed: 11.6 * diffMult,
      aggroRadius: 22,
      maxHp: 85,
      damage: 12
    },
    // Section 6: Monkey Trouble (throws bananas!)
    {
      id: 'pg_monkey_1',
      species: 'monkey_trouble',
      name: 'Monkey Trouble 🐒',
      homePos: [0, 0.65, -141],
      patrolBounds: { minX: -9, maxX: 9, minZ: -152, maxZ: -130 },
      speed: 9.5 * diffMult,
      aggroRadius: 26,
      maxHp: 100,
      damage: 14
    },
    // Section 8: Animal Arena (Giant Raccoon, Chaos Chicken, Wild Goat)
    {
      id: 'pg_raccoon_1',
      species: 'giant_raccoon',
      name: 'Giant Raccoon 🦝',
      homePos: [-6, 0.65, -196],
      patrolBounds: { minX: -12, maxX: 12, minZ: -216, maxZ: -182 },
      speed: 8.8 * diffMult,
      aggroRadius: 26,
      maxHp: 115,
      damage: 15
    },
    {
      id: 'pg_chicken_1',
      species: 'chaos_chicken',
      name: 'Chaos Chicken 🐔',
      homePos: [6, 0.5, -200],
      patrolBounds: { minX: -12, maxX: 12, minZ: -218, maxZ: -184 },
      speed: 12.8 * diffMult,
      aggroRadius: 24,
      maxHp: 75,
      damage: 11
    },
    {
      id: 'pg_goat_1',
      species: 'wild_goat',
      name: 'Wild Goat 🐐',
      homePos: [0, 0.65, -210],
      patrolBounds: { minX: -12, maxX: 12, minZ: -218, maxZ: -188 },
      speed: 14.0 * diffMult,
      aggroRadius: 25,
      maxHp: 125,
      damage: 18
    },
    // Section 9: Sleepy Bear Corridor
    {
      id: 'pg_bear_1',
      species: 'sleepy_bear',
      name: 'Sleepy Bear 🐻',
      homePos: [0, 0.9, -234],
      patrolBounds: { minX: -6, maxX: 6, minZ: -244, maxZ: -224 },
      speed: 6.4 * diffMult,
      aggroRadius: 11,
      maxHp: 190,
      damage: 24,
      sleeping: true
    }
  ];

  const powerUpPads = [
    { id: 'pg_pu_1', type: 'shield', pos: [-5, 0.55, -12] },
    { id: 'pg_pu_2', type: 'speed', pos: [5, 0.55, -45] },
    { id: 'pg_pu_3', type: 'shove', pos: [0, 0.55, -104] },
    { id: 'pg_pu_4', type: 'shield', pos: [0, 0.55, -172] },
    { id: 'pg_pu_5', type: 'speed', pos: [0, 0.55, -222] },
    { id: 'pg_pu_6', type: 'shield', pos: [0, 0.55, -278] }
  ];

  const checkpoints = [
    { id: 0, pos: [0, 0.1, 2], section: 1, name: 'Hospital Ward' },
    { id: 1, pos: [0, 0.1, -46], section: 3, name: 'Goose Courtyard' },
    { id: 2, pos: [0, 0.1, -98], section: 5, name: 'Bull Stampede' },
    { id: 3, pos: [0, 0.1, -172], section: 8, name: 'Animal Arena' },
    { id: 4, pos: [0, 0.1, -246], section: 10, name: 'Turbo Granny Boss' },
    { id: 5, pos: [0, 0.1, -314], section: 12, name: 'Bull Stampede II' },
    { id: 6, pos: [0, 0.1, -372], section: 14, name: 'Mega Granny Citadel' }
  ];

  const sections = [
    { id: 1, name: 'Hospital Escape', startZ: 12, endZ: -17, hint: 'Grab Grandpa [E] and dodge the runaway hospital bed!' },
    { id: 2, name: 'Raging Granny Ambush', startZ: -17, endZ: -45, hint: 'Use Weapons [1/2/3] + [V] to fight off Raging Granny!' },
    { id: 3, name: 'Goose Chaos', startZ: -45, endZ: -71, hint: 'Angry Geese incoming! Honk-dodge or whack them!' },
    { id: 4, name: 'Slippery Hospital Floor', startZ: -71, endZ: -97, hint: 'Soapy floor! Watch your balance around the soap bars!' },
    { id: 5, name: 'Bull Stampede', startZ: -97, endZ: -127, hint: 'Two Raging Bulls! Keep Grandpa safe from their charge!' },
    { id: 6, name: 'Monkey Trouble', startZ: -127, endZ: -154, hint: 'Watch out for Monkey Trouble throwing bananas!' },
    { id: 7, name: 'Elevator Nightmare', startZ: -154, endZ: -179, hint: 'Cross the moving hospital elevators together!' },
    { id: 8, name: 'Animal Arena', startZ: -179, endZ: -221, hint: 'Giant Raccoon, Chaos Chicken, Wild Goat, Cat & Capybara!' },
    { id: 9, name: 'Sleepy Bear Corridor', startZ: -221, endZ: -247, hint: 'Sneak past the Sleepy Bear or wake & fight it!' },
    { id: 10, name: 'Final Granny Boss', startZ: -247, endZ: -281, hint: 'Defeat Turbo Granny under the swinging hospital signs!' },
    { id: 11, name: 'Sanctuary Bridge', startZ: -281, endZ: -310, hint: 'Cross crumbling tiles & timed gates into the wind!' },
    { id: 12, name: 'Twin Bull Stampede II', startZ: -310, endZ: -342, hint: 'Two enraged bulls charge down the runway!' },
    { id: 13, name: 'Slippery Laser Alley', startZ: -342, endZ: -370, hint: 'Ice floor + sweeping Laser Capybara beams!' },
    { id: 14, name: 'Mega Granny Citadel', startZ: -370, endZ: -406, hint: 'Defeat Mega Overlord Granny & Momo Panda!' },
    { id: 15, name: "Grandpa's Golden Sanctuary", startZ: -406, endZ: -440, hint: 'Deliver Grandpa safely to the Golden Sanctuary!' }
  ];

  return {
    mode: 'protect_grandpa',
    title: 'Protect Grandpa — 15-Section Hardcore Escape!',
    objectType: 'grandpa',
    skyTheme: 'vibrant',
    isProtectGrandpa: true,
    spawnPos: [0, 1.0, 2],
    objectSpawnPos: [0, 1.15, -3.5],
    finishPos: [0, 0.1, -422],
    finishRadius: 7.5,
    totalLength: 424,
    fallLimitY: -12,
    platforms,
    walls,
    movingPlatforms,
    swingingObstacles,
    windZones,
    slipperyZones,
    crumblingTiles,
    grannies,
    bulls,
    fartingCats,
    capybaras,
    pandas,
    extraAnimals,
    cartoonHazards: [],
    waterZones: [],
    subwayTrains: [],
    overheadSigns: [],
    coins: [],
    vehicles: [],
    powerUpPads,
    checkpoints,
    sections
  };
}
