// profile-gate.js — runs BEFORE main.js.
// Shows the player picker, stores choice in sessionStorage, then boots the game.
import { showAuth, getSave, putSave, snapshot, restore, frontierScore, pushBoard, loadProfiles } from './core/profiles.js';

const name = await showAuth({ hasSaves: loadProfiles().length > 0 });
sessionStorage.setItem('bf.player', name);
sessionStorage.setItem('bf.save', JSON.stringify(getSave(name) || {}));

// kick off the real bootstrap
await import('./main.js');

// ---- post-boot: attach save/leaderboard loop to the running ctx ----
const waitForCtx = setInterval(() => {
  const ctx = window.BRICK_CTX;
  if (!ctx) return;
  clearInterval(waitForCtx);
  const save = JSON.parse(sessionStorage.getItem('bf.save') || '{}');
  if (save && Object.keys(save).length) {
    restore(ctx, save);
    ctx.hud.msg('Welcome back, ' + name + ' — adventure resumed.', 3200);
  } else {
    setTimeout(() => ctx.hud.msg('Welcome, ' + name + '! Press H any time for a hint.', 3600), 800);
  }
  sessionStorage.removeItem('bf.save');
  setInterval(() => putSave(name, snapshot(ctx)), 5000);
  setInterval(() => pushBoard(name, { score: frontierScore(snapshot(ctx)) }), 8000);
  window.addEventListener('beforeunload', () => {
    try { putSave(name, snapshot(ctx)); pushBoard(name, { score: frontierScore(snapshot(ctx)) }); } catch {}
  });
}, 50);
