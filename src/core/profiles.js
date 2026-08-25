// BRICK FRONTIER — player profiles, save/resume, leaderboard.
// Storage: localStorage keyed per profile name. Same-computer separation for
// multiple kids; cross-device sync would need a backend (out of scope).
const K = {
  profiles: 'bf.profiles',     // JSON array of names
  save: n => 'bf.save.' + n,   // per-profile game state
  board: 'bf.board',           // leaderboard entries
};

export function loadProfiles() {
  try { return JSON.parse(localStorage.getItem(K.profiles)) || []; } catch { return []; }
}
function saveProfiles(list) {
  localStorage.setItem(K.profiles, JSON.stringify(list));
}

export function getSave(name) {
  try { return JSON.parse(localStorage.getItem(K.save(name))); } catch { return null; }
}
export function putSave(name, data) {
  localStorage.setItem(K.save(name), JSON.stringify(data));
}

export function getBoard() {
  try { return JSON.parse(localStorage.getItem(K.board)) || []; } catch { return []; }
}
export function pushBoard(name, entry) {
  const b = getBoard();
  b.push({ name, ...entry, t: Date.now() });
  b.sort((a, b2) => b2.score - a.score);
  localStorage.setItem(K.board, JSON.stringify(b.slice(0, 20)));
}

// ---------------- UI ----------------
const css = `
#bfAuth{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(10,6,2,.82);font-family:Trebuchet MS,sans-serif}
.bfCard{background:#2a1a0c;border:3px solid #ffd27a;border-radius:14px;padding:26px 30px;color:#ffe9c4;max-width:430px;width:92%}
.bfCard h2{margin:0 0 6px;font-size:22px;color:#ffd27a}
.bfCard p{margin:4px 0 14px;font-size:13px;opacity:.85}
.bfRow{display:flex;gap:8px;margin:8px 0}
.bfBtn{flex:1;padding:9px;border-radius:8px;border:1px solid #ffd27a;background:#4a3010;color:#ffe9c4;font-weight:bold;cursor:pointer;font-size:15px}
.bfBtn:hover{background:#6a4518}
.bfBtn.primary{background:#ffd27a;color:#3a2408}
.bfInput{width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid #b08a50;background:#1d1108;color:#fff;font-size:16px}
.bfList{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;max-height:200px;overflow:auto}
.bfP{display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:#3a2510;cursor:pointer;border:1px solid transparent}
.bfP:hover{border-color:#ffd27a}
.bfDel{background:none;border:none;color:#c98;font-size:15px;cursor:pointer;padding:2px 6px}
.bfTable{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}
.bfTable td,.bfTable th{padding:3px 6px;text-align:left;border-bottom:1px solid #5a3a18}
.bfTable td:nth-child(2),.bfTable th:nth-child(2){text-align:right}
`;

export function showAuth({ hasSaves }) {
  return new Promise(resolve => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const root = document.createElement('div');
    root.id = 'bfAuth';

    function renderPick() {
      const profiles = loadProfiles();
      root.innerHTML = `<div class="bfCard">
        <h2>🧱 Who's playing?</h2>
        <p>Pick your builder — your studs, quests and trophies are saved.</p>
        <div class="bfList">${profiles.map(p => {
          const s = getSave(p);
          const meta = s ? `⚡${s.powerGot || 0}/25 · ${s.studValue || 0} studs` : 'new';
          return `<div class="bfP" data-name="${p}"><span><b>${p}</b> &nbsp;<small style="opacity:.7">${meta}</small></span><button class="bfDel" title="delete" data-del="${p}">✕</button></div>`;
        }).join('')}</div>
        <div class="bfRow"><input class="bfInput" id="bfNew" placeholder="New builder's name…" maxlength="16"></div>
        <div class="bfRow"><button class="bfBtn primary" id="bfGo">Start adventure →</button></div>
        <div class="bfRow"><button class="bfBtn" id="bfBoard">🏆 Leaderboard</button></div>
      </div>`;
      root.querySelectorAll('.bfP').forEach(el => el.addEventListener('click', e => {
        if (e.target.dataset.del) return;
        finish(el.dataset.name);
      }));
      root.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        const n = b.dataset.del;
        if (!confirm('Delete ' + n + "'s save? This can't be undone.")) return;
        saveProfiles(loadProfiles().filter(x => x !== n));
        localStorage.removeItem(K.save(n));
        renderPick();
      }));
      root.querySelector('#bfBoard').addEventListener('click', renderBoard);
      root.querySelector('#bfGo').addEventListener('click', () => {
        const n = (root.querySelector('#bfNew').value || '').trim();
        if (!n) return;
        finish(n);
      });
    }

    function renderBoard() {
      const rows = getBoard().map((e, i) =>
        `<tr><td>${i + 1}. <b>${e.name}</b></td><td>${e.score}</td><td>⚡${e.powerGot}/${e.powerTotal}</td></tr>`).join('');
      root.innerHTML = `<div class="bfCard"><h2>🏆 Frontier Leaderboard</h2>
        ${rows ? `<table class="bfTable"><tr><th>Builder</th><th>Score</th><th>Studs</th></tr>${rows}</table>`
               : '<p>No entries yet — go collect!</p>'}
        <div class="bfRow" style="margin-top:14px"><button class="bfBtn primary" id="bfBack">← Back</button></div></div>`;
      root.querySelector('#bfBack').addEventListener('click', renderPick);
    }

    function finish(name) {
      let list = loadProfiles();
      if (!list.includes(name)) { list.push(name); saveProfiles(list); }
      root.remove(); st.remove();
      resolve(name);
    }

    root.appendChild((() => { const d = document.createElement('div'); return d; })());
    document.body.appendChild(root);
    renderPick();
  });
}

// ---- snapshot / restore ----
export function snapshot(ctx, name) {
  return {
    name,
    studValue: ctx.studs.value,
    powerGot: ctx.studs.powerGot,
    crystalGot: ctx.studs.crystalGot,
    quest: ctx.quest ? JSON.parse(JSON.stringify(ctx.quest)) : null,
    boots: !!(ctx.player.speedMul && ctx.player.speedMul > 1),
    achievements: [...(ctx.achievements || [])],
  };
}

export function frontierScoreFromSave(s) {
  return Math.round(
    (s.studValue || 0) * 0.5 +
    (s.powerGot || 0) * 40 +
    (s.crystalGot || 0) * 80 +
    (s.quest?.stage === 'done' ? 300 : 0)
  );
}

export function restore(ctx, data) {
  if (!data) return false;
  try {
    if (data.studValue) ctx.studs.addRaw(data.studValue);
    ctx.studs.powerGotSet(data.powerGot || 0);
    ctx.studs.crystalGotSet(data.crystalGot || 0);
    if (ctx.quest && data.quest) Object.assign(ctx.quest, data.quest);
    if (data.boots) ctx.player.speedMul = 1.45;
    // re-mark achievements silently (no toast spam on load)
    if (Array.isArray(data.achievements)) for (const id of data.achievements) {
      if (!ctx.achievements.includes(id)) ctx.achievements.push(id);
    }
    return true;
  } catch (e) { console.warn('restore failed', e); return false; }
}
