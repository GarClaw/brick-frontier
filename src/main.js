// main.js — bootstrap: profile gate, engine, world modules, autosave.
import { showAuth, getSave, putSave, snapshot, restore, frontierScoreFromSave, pushBoard } from './core/profiles.js';

const qs = new URLSearchParams(location.search);
const skipAuth = qs.has('autostart'); // test harness / dev bypass

async function startGame(name, save) {
  // engine
  const { initEngine } = await import('./core/engine.js');
  const ctx = await initEngine();

  // world modules (same as before, order matters: world before collect before speeder)
  try { const { buildSkyDome } = await import('./world/sky.js'); if (!qs.has('no_sky')) buildSkyDome(ctx); } catch (e) { console.warn('sky.js pending:', e.message); }
  try { const { initAudio } = await import('./core/audio.js'); initAudio(ctx); } catch (e) { console.warn('audio.js pending:', e.message); }
  try { const { buildWorld } = await import('./world/world.js'); await buildWorld(ctx); } catch (e) { console.warn('world.js pending:', e.message); }
  try { const { initQuests } = await import('./quests/quest.js'); initQuests(ctx); } catch (e) { console.warn('quest.js pending:', e.message); }
  try { const { spawnCharacters } = await import('./characters/characters.js'); spawnCharacters(ctx); } catch (e) { console.warn('characters.js pending:', e.message); }
  try { const { initSpeeder } = await import('./vehicles/speeder.js'); if (!qs.has('no_speeder')) initSpeeder(ctx); } catch (e) { console.warn('speeder.js pending:', e.message); }
  try { const { initMinimap } = await import('./world/minimap.js'); if (!qs.has('no_map')) initMinimap(ctx); } catch (e) { console.warn('minimap.js pending:', e.message); }
  try { const { initCollect } = await import('./world/collect.js'); if (!qs.has('no_collect')) initCollect(ctx); } catch (e) { console.warn('collect.js pending:', e.message); }
  try { const { initDust } = await import('./world/dust.js'); if (!qs.has('no_dust') && window.BRICK_PERFMODE !== 'low') initDust(ctx); } catch (e) { console.warn('dust.js pending:', e.message); }
  try { const { initFx } = await import('./world/fx.js'); if (!qs.has('no_fx') && window.BRICK_PERFMODE !== 'low') initFx(ctx); } catch (e) { console.warn('fx.js pending:', e.message); }
  try { const { initWildlife } = await import('./world/wildlife.js'); if (!qs.has('no_wild')) initWildlife(ctx); } catch (e) { console.warn('wildlife.js pending:', e.message); }

  // restore AFTER all modules registered their studs/quest state
  if (save && name) {
    restore(ctx, save);
    setTimeout(() => ctx.hud.msg('Welcome back, ' + name + ' — adventure resumed.', 3200), 900);
  } else if (name) {
    setTimeout(() => ctx.hud.msg('Welcome, ' + name + '! Press H any time for a hint.', 3600), 900);
  }

  ctx.start();
  window.BRICK_CTX = ctx; // debug/test hook

  if (name) {
    setInterval(() => putSave(name, snapshot(ctx, name)), 5000);
    // leaderboard: refresh this player's entry on every autosave too (not just unload,
    // which headless/quick reloads often skip)
    setInterval(() => {
      try {
        const snap = snapshot(ctx, name);
        pushBoard(name, { score: frontierScoreFromSave(snap), powerGot: snap.powerGot, powerTotal: ctx.studs.powerTotal || 25 });
      } catch {}
    }, 8000);
    window.addEventListener('beforeunload', () => {
      try {
        const snap = snapshot(ctx, name);
        putSave(name, snap);
        pushBoard(name, {
          score: frontierScoreFromSave(snap),
          powerGot: snap.powerGot,
          powerTotal: ctx.studs.powerTotal || 25,
        });
      } catch {}
    });
  }
}

if (skipAuth) {
  await startGame(null, null);
} else {
  const name = await showAuth({ hasSaves: true });
  window.BRICK_PLAYER = name;
  await startGame(name, getSave(name));
}
