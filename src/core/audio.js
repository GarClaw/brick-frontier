// src/core/audio.js — procedural SFX upgrade for Brick Frontier
// Pure WebAudio synthesis. Never throws: every entry point is wrapped.
// Exports initAudio(ctx) which UPGRADES ctx.audio in place, keeping the
// engine's existing ensure()/blip()/pluck() contract working.

export function initAudio(ctx) {
  try {
    const A = ctx && ctx.audio;
    if (!A) return;

    let ac = null;        // live AudioContext ref (lazily valid)
    let master = null;    // engine's master gain (destination for all nodes)
    let noiseBuf = null;  // shared 1s white-noise buffer
    let started = false;  // ambience started?
    let stepAlt = 0;      // footstep pitch alternator
    let banthaTimer = 0;  // setTimeout id for the distant bantha
    let alive = true;     // lets timers self-cancel if re-inited

    const safe = (fn) => { try { return fn(); } catch (e) { /* audio optional */ } };

    // ---- shared resources -------------------------------------------------
    function ensureRefs() {
      if (!A.ctx || !A.master) return false;
      ac = A.ctx; master = A.master;
      return true;
    }

    function getNoise() {
      if (noiseBuf || !ac) return noiseBuf;
      const len = Math.floor(ac.sampleRate);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return noiseBuf;
    }

    // One-shot filtered noise burst. opts: {dur, type, f0, f1, q, vol, when}
    function noiseBurst(o) {
      if (!ensureRefs() || A.muted) return;
      const t = ac.currentTime + (o.when || 0);
      const src = ac.createBufferSource();
      src.buffer = getNoise(); src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ac.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.Q.value = o.q != null ? o.q : 1;
      f.frequency.setValueAtTime(o.f0, t);
      if (o.f1 && o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + o.dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.vol, t + (o.attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + o.dur + 0.05);
    }

    // One-shot oscillator tone. opts: {f0, f1, dur, type, vol, when, attack}
    function tone(o) {
      if (!ensureRefs() || A.muted) return;
      const t = ac.currentTime + (o.when || 0);
      const osc = ac.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.f0), t);
      if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.vol, t + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      osc.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + o.dur + 0.05);
    }

    // Optional stereo pan wrapper (falls back to straight connect).
    function panned(node, pan) {
      if (ac.createStereoPanner) {
        const p = ac.createStereoPanner();
        p.pan.value = pan;
        node.connect(p); return p;
      }
      return node;
    }

    // ---- 1) sand footsteps --------------------------------------------------
    A.footstep = () => safe(() => {
      if (!ensureRefs() || A.muted) return;
      stepAlt ^= 1;
      const base = stepAlt ? 520 : 340;           // two alternating low bands
      const f0 = base * (0.9 + Math.random() * 0.2);   // organic variation
      noiseBurst({ dur: 0.09, type: 'bandpass', f0, f1: f0 * 0.72, q: 0.85, vol: 0.32 });
      // faint gritty top for the "sand" sizzle
      noiseBurst({ dur: 0.05, type: 'highpass', f0: 2600, vol: 0.05 });
    });

    // ---- 2) jump / land ------------------------------------------------------
    A.jump = () => safe(() => {
      if (!ensureRefs() || A.muted) return;
      noiseBurst({ dur: 0.22, type: 'bandpass', f0: 320, f1: 1400, q: 1.4, vol: 0.16, attack: 0.03 });
      tone({ f0: 240, f1: 430, dur: 0.14, type: 'triangle', vol: 0.08 });
    });

    A.land = (intensity) => safe(() => {
      if (!ensureRefs() || A.muted) return;
      const i = Math.min(2, Math.max(0.2, intensity == null ? 1 : intensity));
      tone({ f0: 170, f1: 55, dur: 0.16, type: 'sine', vol: 0.22 * i });
      noiseBurst({ dur: 0.12, type: 'lowpass', f0: 900 * i, q: 0.7, vol: 0.2 * i });
    });

    // ---- 3) stud pickup: 3-note ascending arpeggio ---------------------------
    // Signature-compatible: pluck([base]) — defaults near the old 1180Hz.
    A.pluck = (base) => safe(() => {
      if (!ensureRefs() || A.muted) return;
      const b = base || 1180;
      const ratio = b > 2400 ? [1, 1.122, 1.26] : [1, 1.26, 1.498]; // maj 3rd + 5th
      const step = 0.055;
      for (let k = 0; k < 3; k++) {
        tone({ f0: b * ratio[k], dur: 0.11 + k * 0.02, type: 'sine', vol: 0.17 - k * 0.02, when: step * k });
        tone({ f0: b * ratio[k] * 2, dur: 0.07, type: 'triangle', vol: 0.04, when: step * k }); // sparkle
      }
    });

    // ---- 4) ambient wind (LFO-swept) ----------------------------------------
    function startWind() {
      if (!ensureRefs()) return;
      const len = ac.sampleRate * 3;
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0; // brown-ish noise, softer than white
      for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 3; }
      const src = ac.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0.12;
      // slow gust LFO (~0.07Hz) breathing on the cutoff
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
      const lfoAmt = ac.createGain(); lfoAmt.gain.value = 190;
      lfo.connect(lfoAmt); lfoAmt.connect(f.frequency);
      // faint level swell so it never feels static
      const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.113;
      const lfo2Amt = ac.createGain(); lfo2Amt.gain.value = 0.035;
      lfo2.connect(lfo2Amt); lfo2Amt.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(); lfo.start(); lfo2.start();
    }

    // ---- 5) distant bantha moan ----------------------------------------------
    function banthaCall() {
      if (!ensureRefs() || A.muted) return;
      const t = ac.currentTime;
      const dur = 2.4 + Math.random() * 0.8;
      const f0 = 130 + Math.random() * 40;
      const out = ac.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.linearRampToValueAtTime(0.13, t + 0.7);            // slow moan attack
      out.gain.setValueAtTime(0.13, t + dur * 0.55);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let head = out;
      if (ac.createStereoPanner) {
        const p = ac.createStereoPanner();
        p.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.2);
        out.connect(p); head = p;
      }
      head.connect(master);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = 420; lp.Q.value = 0.8;
      lp.connect(out);
      // two detuned saws = throaty pair, plus a soft octave harmonic
      [[f0, 'sawtooth', 1], [f0 * 1.012, 'sawtooth', 0.8], [f0 * 2, 'triangle', 0.22]].forEach(([fr, ty, amp]) => {
        const o = ac.createOscillator(); o.type = ty;
        o.frequency.setValueAtTime(fr, t);
        o.frequency.exponentialRampToValueAtTime(fr * 0.48, t + dur); // descending groan
        const og = ac.createGain(); og.gain.value = amp;
        // vibrato for animal life
        const vib = ac.createOscillator(); vib.frequency.value = 4.2 + Math.random();
        const vibAmt = ac.createGain(); vibAmt.gain.value = fr * 0.03;
        vib.connect(vibAmt); vibAmt.connect(o.frequency);
        o.connect(og); og.connect(lp);
        o.start(t); o.stop(t + dur + 0.1); vib.start(t); vib.stop(t + dur + 0.1);
      });
    }

    function scheduleBantha(first) {
      if (!alive) return;
      const delay = first ? 14000 + Math.random() * 8000 : 25000 + Math.random() * 20000; // 25–45s
      clearTimeout(banthaTimer);
      banthaTimer = setTimeout(() => safe(() => { banthaCall(); scheduleBantha(false); }), delay);
    }
    if (typeof setTimeout === 'function' && typeof clearTimeout === 'function') scheduleBantha(true);

    // ---- hook ensure(): ambience begins on first user gesture -----------------
    const origEnsure = A.ensure;
    A.ensure = () => {
      safe(() => origEnsure && origEnsure());
      safe(() => {
        if (started || !A.ctx) return;
        started = true;
        startWind();
      });
    };
    // If a gesture already happened before initAudio ran, start now.
    safe(() => { if (A.ctx && !started) { started = true; startWind(); } });
  } catch (e) { /* audio must never break gameplay */ }
}
