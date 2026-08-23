# BRICK FRONTIER — Agent Builder Contract

First-person LEGO-style exploration game (Three.js homage to LSW: Complete Saga's visual language).
Single-page app, ES modules, vendored libs. NO build step. NO external fetches at runtime (everything under src/lib).

## Hard rules for every builder agent

1. **Write ONLY your assigned file(s).** Never touch another agent's file — including engine.js, main.js, index.html, test/* (orchestrator-owned). If you need a change there, note it in your final report under "SEAM REQUESTS".
2. **ES modules only.** Import three RELATIVE TO YOUR OWN FILE: files in `src/world/*` or `src/characters/*` use `import * as THREE from '../lib/three.module.js'`; files in `src/core/*` use `'../lib/three.module.js'` as well (lib sits at src/lib). Postprocessing addons live at src/lib/addons/postprocessing/*.js and import their shaders from ../shaders/*.js — never from URLs.
3. **No textures loaded from network.** Procedural CanvasTextures only.
4. **Performance budget:** reuse geometries/materials aggressively (module-level caches, InstancedMesh where >20 repeats). Target ≤200 draw calls world-side; 60 fps on Apple Silicon.
5. **Determinism:** no bare Math.random() for placed content — use a seeded LCG helper so rebuilds are stable across screenshot rounds.
6. **Everything visual must survive a screenshot review** by a harsh critic comparing against official LEGO Star Wars screenshots.

## Integration contract (the seam)

`main.js` (owned by orchestrator) does exactly this:

```js
import { initEngine } from './core/engine.js';
import { MAT, studTexture, makeStud, brickBox } from './world/materials.js';
import { buildWorld } from './world/world.js';
import { spawnCharacters } from './characters/characters.js';
const ctx = await initEngine(document.getElementById('app'), {
  autostart: new URLSearchParams(location.search).has('autostart'),
});
buildWorld(ctx);      // registers colliders + props + studs into ctx
spawnCharacters(ctx); // registers NPCs into ctx.npcs, wires interactions
ctx.start();
```

### ctx (engine context) API — engine.js is source of truth

- `ctx.scene`, `ctx.camera`, `ctx.renderer`, `ctx.composer`
- `ctx.clock`; `ctx.onFrame(fn)` → per-frame callback `(dt, t)`
- `ctx.player` — `{ obj (camera parent), pos, vel, yaw, pitch, onGround, height, update(dt), teleport(x,y,z,yawDeg) }`. Capsule-vs-AABB physics vs `ctx.colliders`. Controls: WASD/arrows, Shift sprint, Space jump, mouse look via Pointer Lock.
- `ctx.colliders` — array of `{min:Vector3,max:Vector3}` AABBs. World pushes into this BEFORE ctx.start().
- `ctx.interactables` — array of `{ pos:Vector3, radius, label, onUse }`; E key uses nearest.
- `ctx.studs` — `{ group, spawn(pos, kind), collected, total }` stud economy w/ magnet pickup.
- `ctx.hud` — `{ msg(text, ms), studPop(n), objective(text) }`
- `ctx.setTime(t01)` — 0=dawn … 0.5=noon … 1=dusk twin-sunset peak. Default scene ships locked near 0.85.
- `ctx.sun` (DirectionalLight w/ shadows), `ctx.hemi`, `ctx.fog`
- `ctx.npcs` — array populated by characters.js
- `ctx.quality` — `{ pixelRatio, shadows }`

### File ownership

| File | Owner |
|---|---|
| src/core/engine.js, src/main.js, index.html, test/* | ORCHESTRATOR (do not edit) |
| src/world/materials.js (+ src/world/sky.js optional) | MATERIALS agent |
| src/world/world.js | WORLD agent |
| src/characters/characters.js | CHARACTERS agent |

Optional files agents may CREATE (only in their area): `src/world/<extra>.js`, `src/characters/<extra>.js`.

## Visual bar (memorize)

- Glossy plastic: MeshStandardMaterial roughness ~0.25–0.45; strong saturated LEGO palette (bright red #C4281B, yellow #F5CD2F, blue #0055BF, sand #DEC69C, tan #E4CD9E).
- EVERYTHING studded. Studs are geometry (cylinders, instanced), never flat circles painted on.
- Golden-hour Tatooine: warm key light ~#FFB367, sky gradient deep blue→amber→rose horizon, twin suns visible (one large pale gold, one smaller white-hot), long soft shadows, warm dust haze fog (#E8A06A-ish), bloom kissing the suns.
- Chunky proportions, beveled-looking assemblies, greebles everywhere, nothing flat or untextured-feeling.
