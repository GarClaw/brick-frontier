// BRICK FRONTIER — profile gate, save/resume, leaderboard.
// Adds a sign-in/resume screen on top of the game without touching main.js bootstrap.
export function showAuth(opts = {}) {
  return new Promise(resolve => {
    const existing = localStorage.getItem('bf.profiles');
    const list = existing ? JSON.parse(existing) : [];
    let name = '', save = null;

    // inject UI once
    const root = document.createElement('div');
    root.id = 'bfAuth';
    Object.assign(root.style, {
      position: 'fixed', inset: '0', zIndex: '60',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(10,6,2,.88)', fontFamily: 'Trebuchet MS, sans-serif',
      color: '#f5e6d0', padding: '16px',
    });
    root.innerHTML = `
      <div style="background:#1e1410;border:2px solid #6b4c35;border-radius:12px;padding:20px 22px;max-width:360px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,.7);">
        <div style="font-size:22px;font-weight:bold;color:#ffd9a0;margin-bottom:4px;">Brick Frontier</div>
        <div style="font-size:12px;color:#c4a882;margin-bottom:14px;">Who's playing?</div>
        <div id="bfChips" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;"></div>
        <div style="display:flex;gap:8px;">
          <input id="bfNew" class="bfInput" type="text" placeholder="New player name…" maxlength="16"
            style="flex:1;background:#0c0a07;border:1px solid #6b4c35;border-radius:6px;padding:8px 10px;color:#f5e6d0;font:14px Trebuchet MS,sans-serif;outline:none;" />
          <button id="bfGo" style="background:#d4782a;color:#1e1410;border:none;border-radius:6px;padding:8px 14px;font:bold 14px Trebuchet MS,sans-serif;cursor:pointer;">Start</button>
        </div>
        <div style="margin-top:10px;font-size:11px;color:#8a7260;">Saves live in this browser only · High score ranks by frontier score</div>
      </div>`;
    document.body.appendChild(root);

    const chips = root.querySelector('#bfChips');
    const input = root.querySelector('#bfNew');
    const btn = root.querySelector('#bfGo');

    function renderChips() {
      chips.innerHTML = '';
      for (const p of list) {
        const s = getSave(p);
        const score = s ? frontierScore(s) : 0;
        const power = s ? (s.powerGot || 0) : 0;
        const total = window.BRICK_STUD_TOTAL || 25;
        const el = document.createElement('div');
        el.className = 'bfP';
        el.setAttribute('data-name', p);
        el.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#0c0a07;border:1px solid #6b4c35;border-radius:20px;padding:5px 10px;font:12px Trebuchet MS,sans-serif;cursor:pointer;';
        el.innerHTML = `<span style="color:#ffd9a0;">${escapeHtml(p)}</span>
          <span style="color:#c4a882;">⚡${power}/${total} · ${score} pts</span>
          <span data-x style="color:#a06040;cursor:pointer;margin-left:2px;">✕</span>`;
        el.addEventListener('click', e => {
          if (e.target.getAttribute('data-x')) {
            e.stopPropagation();
            if (!confirm('Delete save for ' + p + '?')) return;
            const i = list.indexOf(p); if (i >= 0) list.splice(i, 1);
            localStorage.setItem('bf.profiles', JSON.stringify(list));
            localStorage.removeItem('bf.save.' + p);
            localStorage.removeItem('bf.board');
            renderChips(); return;
          }
          localStorage.setItem('bf.last', p);
          root.remove();
          resolve({ name: p, save: getSave(p) });
        });
        chips.appendChild(el);
      }
    }

    function start() {
      name = input.value.trim();
      if (!name) return;
      if (!list.includes(name)) { list.push(name); localStorage.setItem('bf.profiles', JSON.stringify(list)); }
      localStorage.setItem('bf.last', name);
      root.remove();
      resolve({ name, save: getSave(name) });
    }

    btn.addEventListener('click', start);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
    // pre-filled name should vanish as soon as the player types their own
    input.addEventListener('focus', () => input.select());
    renderChips();

    // if player recently played, auto-pick
    const last = localStorage.getItem('bf.last');
    if (last && list.includes(last) && !opts.forceNew) {
      input.value = last;
    }
  });
}

export function getSave(name) {
  try { return JSON.parse(localStorage.getItem('bf.save.' + name) || 'null'); } catch { return null; }
}
export function putSave(name, data) {
  localStorage.setItem('bf.save.' + name, JSON.stringify(data));
}

export function snapshot(ctx) {
  return {
    studValue: ctx.studs.value,
    powerGot: ctx.studs.powerGot,
    crystalGot: ctx.studs.crystalGot,
    powerTotal: ctx.studs.powerTotal || 25,
    crystalTotal: ctx.studs.crystalTotal || 8,
    quest: ctx.quest ? JSON.parse(JSON.stringify(ctx.quest)) : null,
    boots: !!ctx.player.speedMul && ctx.player.speedMul > 1,
    upgrades: JSON.parse(JSON.stringify(ctx.player.upgrades || {})),
    time: Date.now(),
  };
}

export function restore(ctx, data) {
  if (!data) return false;
  try {
    if (data.studValue) ctx.studs.addRaw(data.studValue);
    ctx.studs.powerGotSet(data.powerGot || 0);
    ctx.studs.crystalGotSet(data.crystalGot || 0);
    if (ctx.quest && data.quest) Object.assign(ctx.quest, data.quest);
    if (data.boots) ctx.player.speedMul = 1.45;
    if (data.upgrades) { if (!ctx.player.upgrades) ctx.player.upgrades = {}; Object.assign(ctx.player.upgrades, data.upgrades); }
    // re-mark achievements silently
    if ((data.powerGot || 0) >= 1 && ctx.fireAchievement) ctx.fireAchievement('power1', '');
    if ((data.powerGot || 0) >= (data.powerTotal || 25) && ctx.fireAchievement) ctx.fireAchievement('master', '');
    return true;
  } catch { return false; }
}

export function frontierScore(s) {
  return Math.round(
    (s.studValue || 0) * 0.5 +
    (s.powerGot || 0) * 40 +
    (s.crystalGot || 0) * 80 +
    (s.quest && s.quest.stage === 'done' ? 300 : 0) +
    (s.boots ? 100 : 0)
  );
}

export function loadProfiles() {
  try { return JSON.parse(localStorage.getItem('bf.profiles') || '[]'); } catch { return []; }
}

export function pushBoard(name, entry) {
  const raw = localStorage.getItem('bf.board') || '[]';
  const board = JSON.parse(raw);
  const i = board.findIndex(e => e.name === name);
  if (i >= 0) board[i] = { name, ...entry, ts: Date.now() }; else board.push({ name, ...entry, ts: Date.now() });
  board.sort((a, b) => b.score - a.score);
  while (board.length > 20) board.pop();
  localStorage.setItem('bf.board', JSON.stringify(board));
}

export function getBoard() {
  try { return JSON.parse(localStorage.getItem('bf.board') || '[]'); } catch { return []; }
}

export function showBoard() {
  const board = getBoard();
  const root = document.createElement('div');
  root.id = 'bfBoard';
  Object.assign(root.style, {
    position: 'fixed', inset: '0', zIndex: '60',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(10,6,2,.88)', fontFamily: 'Trebuchet MS,sans-serif', color: '#f5e6d0', padding: '16px',
  });
  const rows = board.slice(0, 20).map((e, i) =>
    `<div style="display:flex;justify-content:space-between;padding:5px 8px;background:${i<3?'#2a1c10':'transparent'};border-radius:4px;margin:2px 0;">
      <span>${i+1}. ${escapeHtml(e.name)}</span>
      <span style="color:#ffd9a0;">${e.score} pts</span>
    </div>`
  ).join('') || '<div style="color:#8a7260;">No scores yet — go play!</div>';
  root.innerHTML = `
    <div style="background:#1e1410;border:2px solid #6b4c35;border-radius:12px;padding:18px 20px;max-width:340px;width:100%;max-height:80vh;overflow:auto;">
      <div style="font-size:20px;font-weight:bold;color:#ffd9a0;margin-bottom:10px;">🏆 Frontier Leaderboard</div>
      <div id="bfRows">${rows}</div>
      <button id="bfClose" style="margin-top:12px;background:#d4782a;color:#1e1410;border:none;border-radius:6px;padding:7px 14px;font:bold 13px Trebuchet MS,sans-serif;cursor:pointer;">Close</button>
    </div>`;
  document.body.appendChild(root);
  root.querySelector('#bfClose').addEventListener('click', () => root.remove());
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
