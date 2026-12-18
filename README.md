# DON'T DROP IT

A complete, playable HTML5 cooperative multiplayer 3D physics-comedy browser game built with **Three.js**, **Cannon-es**, **Node.js**, **Express.js**, and **Socket.IO**.

## Features
- **True 3D Rigid-Body Physics (`cannon-es`)**: Gravity, mass, inertia, angular velocity, friction, restitution, handle-based spring-damper carrying constraints, opposing-input torque, impact velocity damage, and controlled 3D glass fragmentation.
- **Stylized 3D Rendering (`three`)**: Modern skyscraper skyline, live 3D main menu diorama, 8 distinct carryable 3D objects, animated crew characters with hats & uniforms, wind/dust/confetti VFX, and cinematic failure/victory camera.
- **5 Complete Game Modes**:
  1. **Glass Run** — 10 progressive skyscraper sections with 5 crack stages, glass shattering, and checkpoints.
  2. **Pizza Panic** — Physical 50-pizza delivery stack (10 stacked Cannon-es tiers) with sliding, toppling, falling counter, slopes, narrow doors, wind, and elevator.
  3. **Grandpa Express** — Physical stretcher with snoring Grandpa, sleep meter, wake-up thrashing challenge, rolling hospital beds, and slippery mopped floors.
  4. **Random Chaos** — 7 random physics objects + synchronized fair random events (crosswinds, low gravity, oil spill, swooping seagulls, overdrive platforms, storm front).
  5. **Endless Climb** — Procedurally generated skyscraper course with difficulty scaling, checkpoints, distance records, and automatic old-section cleanup.
- **Server-Authoritative Online Multiplayer (2–4 Players)**: Fixed-timestep 60Hz Cannon-es server simulation, 20Hz interpolated snapshots, 4-letter shareable room codes, ready system, host controls, disconnect/rejoin handling, and Solo Practice Mode.
- **Progression & UI**: Coins, XP, Levels, Cosmetics shop, 6 Achievements (duplicate-claim protected), Settings, Server Leaderboards, Procedural Web Audio SFX, Desktop + Mobile touch controls.

## Quick Start
```bash
npm install
npm start
```
Then open `http://localhost:3000` in your browser.

## Testing Multiplayer
1. Run `npm start`.
2. Open `http://localhost:3000` in 2 to 4 browser tabs (or devices on your network).
3. In Tab 1, click **MULTIPLAYER -> Create Room** and copy the 4-letter Room Code.
4. In Tabs 2–4, click **MULTIPLAYER -> Join** with the Room Code, click **Ready Up**, and let the host click **Start Match**.
5. Run automated verification: `npm test`.
