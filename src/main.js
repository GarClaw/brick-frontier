// BRICK FRONTIER — orchestrator-owned integration point.
import { initEngine } from './core/engine.js';
import { MAT, studTexture, makeStud, brickBox } from './world/materials.js';
import { buildWorld } from './world/world.js';
import { spawnCharacters } from './characters/characters.js';

const opts = {
  autostart: new URLSearchParams(location.search).has('autostart'),
  timeOfDay: parseFloat(new URLSearchParams(location.search).get('t') || '0.84'),
};
const ctx = await initEngine(document.getElementById('app'), opts);
buildWorld(ctx);
spawnCharacters(ctx);
// optional modules — light up as agents deliver them
try { const { buildSkyDome } = await import('./world/sky.js'); if (!new URLSearchParams(location.search).has('no_sky')) buildSkyDome(ctx); } catch (e) { console.warn('sky.js pending:', e.message); }
try { const { initAudio } = await import('./core/audio.js'); if (!new URLSearchParams(location.search).has('no_audio')) initAudio(ctx); } catch (e) { console.warn('audio.js pending:', e.message); }
// optional modules — light up as agents deliver them
try { const { initDust } = await import('./world/dust.js'); if (!new URLSearchParams(location.search).has('no_dust') && window.BRICK_PERFMODE !== 'low') initDust(ctx); } catch (e) { console.warn('dust.js pending:', e.message); }
try { const { initQuests } = await import('./quests/quest.js'); if (!new URLSearchParams(location.search).has('no_quest')) initQuests(ctx); } catch (e) { console.warn('quest.js pending:', e.message); }
try { const { initFx } = await import('./world/fx.js'); if (!new URLSearchParams(location.search).has('no_fx') && window.BRICK_PERFMODE !== 'low') initFx(ctx); } catch (e) { console.warn('fx.js pending:', e.message); }
try { const { initWildlife } = await import('./world/wildlife.js'); if (!new URLSearchParams(location.search).has('no_wild')) initWildlife(ctx); } catch (e) { console.warn('wildlife.js pending:', e.message); }
try { const { initWurm } = await import('./world/wurm.js'); if (!new URLSearchParams(location.search).has('no_wurm')) initWurm(ctx); } catch (e) { console.warn('wurm.js pending:', e.message); }
try { const { initSpeeder } = await import('./vehicles/speeder.js'); if (!new URLSearchParams(location.search).has('no_speeder')) initSpeeder(ctx); } catch (e) { console.warn('speeder.js pending:', e.message); }
try { const { initMinimap } = await import('./world/minimap.js'); if (!new URLSearchParams(location.search).has('no_map')) initMinimap(ctx); } catch (e) { console.warn('minimap.js pending:', e.message); }
try { const { initCollect } = await import('./world/collect.js'); initCollect(ctx); } catch (e) { console.warn('collect.js pending:', e.message); }
ctx.start();
window.BRICK_CTX = ctx; // debug/test hook
