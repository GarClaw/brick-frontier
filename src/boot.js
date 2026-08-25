// boot.js — profile layer on top of the untouched orchestrator bootstrap.
// Flow: sign-in screen (unless ?autostart) → import('./main.js') unchanged →
// once window.BRICK_CTX exists, restore save + start autosave/leaderboard loops.
import { showAuth, getSave, putSave, snapshot, restore, frontierScore, pushBoard, showBoard } from './core/profiles.js';

(async () => {
  let name = null, save = null;
  if (!new URLSearchParams(location.search).has('autostart')) {
    try {
      const picked = await showAuth();
      name = picked.name;
      save = picked.save || null;
      window.BRICK_PLAYER = name;
      console.log('[boot] picked', name, 'saveKeys', save ? Object.keys(save).length : -1);
    } catch (e) { console.warn('profile-gate skipped:', e.message); }
  }

  // hand off to the original bootstrap — unmodified
  await import('./main.js');

  // attach persistence once the engine context is live
  let attached = false;
  const t = setInterval(() => {
    const ctx = window.BRICK_CTX;
    if (!ctx || attached) return;
    attached = true;
    clearInterval(t);
    console.log('[boot] attach', { name, saveKeys: save ? Object.keys(save).length : -1 });

    if (name && save && Object.keys(save).length) {
      const ok = restore(ctx, save);
      console.log('[boot] restore', name, ok ? 'ok' : 'FAILED', JSON.stringify(save).slice(0, 80));
      setTimeout(() => ctx.hud.msg('Welcome back, ' + name + ' — adventure resumed.', 3200), 900);
    } else if (name) {
      setTimeout(() => ctx.hud.msg('Welcome, ' + name + '! Press H any time for a hint.', 3600), 900);
    }

    if (!name) return;

    setInterval(() => { try { putSave(name, snapshot(ctx)); } catch {} }, 5000);
    setInterval(() => {
      try {
        const snap = snapshot(ctx);
        pushBoard(name, {
          score: frontierScore(snap),
          powerGot: snap.powerGot,
          powerTotal: snap.powerTotal || 25,
        });
      } catch {}
    }, 8000);
    window.addEventListener('beforeunload', () => {
      try {
        const snap = snapshot(ctx);
        putSave(name, snap);
        pushBoard(name, { score: frontierScore(snap), powerGot: snap.powerGot, powerTotal: snap.powerTotal || 25 });
      } catch {}
    });
  }, 60);
})();
