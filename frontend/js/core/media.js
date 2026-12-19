/* Shared audio engine (music + radio): Web Audio graph with 10-band EQ, analyser, recorder, sleep timer, visualizers. */
(function () {
  'use strict';
  const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass Boost': [7, 6, 4, 2, 0, 0, 0, 0, 0, 0], 'Bass Cut': [-6, -5, -3, -1, 0, 0, 0, 0, 0, 0],
    'Treble Boost': [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], Vocal: [-2, -2, -1, 1, 4, 4, 3, 1, 0, -1], Rock: [5, 4, 2, -1, -2, -1, 2, 4, 5, 5],
    Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 0, 1], Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], Classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
    Electronic: [5, 4, 1, 0, -2, 2, 1, 1, 4, 5], 'Hip-Hop': [5, 4, 1, 2, -1, -1, 1, -1, 2, 3], Acoustic: [4, 3, 2, 1, 2, 2, 3, 3, 2, 1],
    Podcast: [-4, -3, -1, 2, 4, 4, 3, 1, -1, -3], 'Late Night': [3, 2, 1, 0, -1, -1, -1, 0, 1, 1], Loudness: [6, 4, 0, 0, -2, 0, -1, -4, 4, 2],
  };
  const audio = new Audio();
  audio.preload = 'auto';
  let ctx = null, src = null, filters = [], analyser = null, gain = null, pre = null, recDest = null, recorder = null, recChunks = [];
  let current = null; let sleepTimer = null; let sleepAt = null;

  function graph() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    src = ctx.createMediaElementSource(audio);
    pre = ctx.createGain();
    filters = BANDS.map((f, i) => { const b = ctx.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0; return b; });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.78;
    gain = ctx.createGain();
    recDest = ctx.createMediaStreamDestination();
    let node = src.connect(pre); filters.forEach((f) => { node = node.connect(f); });
    node.connect(analyser); analyser.connect(gain); gain.connect(ctx.destination); gain.connect(recDest);
    applyEq(Store.get('media.eq')); gain.gain.value = 1;
  }
  function applyEq(gains) { if (!filters.length) return; (gains || []).forEach((g, i) => { if (filters[i]) filters[i].gain.value = g; }); }
  const emit = () => Bus.emit('media:state', Media.state());

  ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange', 'waiting', 'playing', 'error', 'stalled'].forEach((e) => audio.addEventListener(e, () => {
    if (e === 'ended') Bus.emit('media:ended', current);
    if (e === 'error' && current) { Bus.emit('media:error', { item: current, error: audio.error }); }
    emit();
  }));
  audio.addEventListener('timeupdate', throttle(() => Bus.emit('media:time', { t: audio.currentTime, d: audio.duration, item: current }), 250));
  audio.volume = Store.get ? 0.8 : 0.8;

  const Media = {
    BANDS, PRESETS, audio,
    get analyser() { graph(); return analyser; },
    get ctx() { return ctx; },
    get current() { return current; },
    state() { return { item: current, playing: !audio.paused && !audio.ended, time: audio.currentTime, duration: audio.duration, buffering: audio.readyState < 3 && !audio.paused, volume: audio.volume, muted: audio.muted, sleepAt }; },
    async play(item) {
      graph(); if (ctx.state === 'suspended') await ctx.resume();
      if (item) {
        current = item; audio.src = item.src; audio.playbackRate = item.kind === 'radio' ? 1 : (Media.rate || 1);
        if (item.start) audio.currentTime = item.start;
        Bus.emit('media:item', item);
      }
      try { await audio.play(); } catch (e) { console.warn('play failed', e); UI.toast(`Cannot play: ${e.message || e}`, 'bad'); }
      emit();
    },
    toggle() { if (!current) return; audio.paused ? Media.play() : audio.pause(); },
    pause() { audio.pause(); },
    stop() { audio.pause(); audio.removeAttribute('src'); audio.load(); current = null; Bus.emit('media:item', null); emit(); },
    seek(t) { if (isFinite(audio.duration)) audio.currentTime = clamp(t, 0, audio.duration); },
    skip(d) { Media.seek(audio.currentTime + d); },
    setVolume(v) { audio.volume = clamp(v, 0, 1); Store.set('media.volume', audio.volume); emit(); },
    setMuted(m) { audio.muted = m; emit(); },
    setRate(r) { Media.rate = r; if (current && current.kind !== 'radio') audio.playbackRate = r; },
    setEq(gains) { Store.set('media.eq', gains); applyEq(gains); },
    setPreamp(db) { graph(); pre.gain.value = Math.pow(10, db / 20); },
    next() { Bus.emit('media:next', current); }, prev() { Bus.emit('media:prev', current); },
    sleep(minutes) {
      clearTimeout(sleepTimer); sleepAt = null;
      if (minutes > 0) { sleepAt = Date.now() + minutes * 60000; sleepTimer = setTimeout(() => { Media.fadeOut(8000); sleepAt = null; emit(); }, minutes * 60000); UI.toast(`Sleep timer: playback stops in ${minutes} min`, 'info'); }
      emit();
    },
    fadeOut(ms = 3000) { if (!gain) { audio.pause(); return; } const t = ctx.currentTime; gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + ms / 1000); setTimeout(() => { audio.pause(); gain.gain.value = 1; }, ms + 50); },
    // ------------------------------------------------------------- recording
    get recording() { return !!(recorder && recorder.state === 'recording'); },
    startRecording() {
      graph(); recChunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      recorder = new MediaRecorder(recDest.stream, { mimeType: mime, audioBitsPerSecond: 192000 });
      recorder.ondataavailable = (e) => e.data.size && recChunks.push(e.data);
      recorder.start(1000); Media.recStarted = Date.now(); emit();
    },
    stopRecording(name = 'recording') {
      return new Promise((res) => {
        if (!recorder) return res(null);
        recorder.onstop = async () => {
          const blob = new Blob(recChunks, { type: recorder.mimeType }); recorder = null; emit();
          const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
          try { const out = await api('saveDataUrlAs', `${name.replace(/[^\w\- ]+/g, '').trim() || 'recording'}-${fmt.iso()}.webm`, 'WebM audio (*.webm)', url); if (out && out.path) UI.toast(`Saved ${basename(out.path)} (${fmt.bytes(out.size)})`, 'ok'); }
          catch (e) { UI.toast('Could not save recording: ' + e.message, 'bad'); }
          res(blob);
        };
        recorder.stop();
      });
    },
  };

  // ------------------------------------------------------------------ visualizer
  Media.visualize = function (canvas, { mode = () => Store.get('media.visualizer'), color = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6366f1', active = () => true, source } = {}) {
    let raf = 0; const peaks = new Float32Array(128);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!active() || !canvas.isConnected || canvas.offsetParent === null) return;
      const an = source ? source() : (ctx ? analyser : null);
      const dpr = devicePixelRatio || 1; const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
      const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (!an) return;
      const m = mode(); const c = color();
      const freq = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(freq);
      const time = new Uint8Array(an.fftSize); an.getByteTimeDomainData(time);
      if (m === 'wave' || m === 'scope') {
        g.lineWidth = 2; g.strokeStyle = c; g.shadowColor = c; g.shadowBlur = 12; g.beginPath();
        for (let i = 0; i < time.length; i += 2) { const x = (i / time.length) * W; const y = (time[i] / 255) * H; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke(); g.shadowBlur = 0; return;
      }
      const N = m === 'radial' ? 96 : Math.min(96, Math.floor(W / 7));
      const vals = new Array(N);
      for (let i = 0; i < N; i++) { const lo = Math.floor(Math.pow(i / N, 2.2) * freq.length * 0.72), hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / N, 2.2) * freq.length * 0.72)); let s = 0; for (let k = lo; k < hi; k++) s += freq[k]; vals[i] = s / (hi - lo) / 255; peaks[i] = Math.max(vals[i], (peaks[i] || 0) - 0.012); }
      if (m === 'radial') {
        const cx = W / 2, cy = H / 2, r0 = Math.min(W, H) * 0.22; g.lineCap = 'round';
        for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 - Math.PI / 2; const len = 4 + vals[i] * Math.min(W, H) * 0.26; g.strokeStyle = `hsl(${(i / N) * 300 + 200} 85% ${55 + vals[i] * 20}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); g.stroke(); }
        const avg = vals.reduce((a, b) => a + b, 0) / N; g.beginPath(); g.arc(cx, cy, r0 * (0.85 + avg * 0.25), 0, Math.PI * 2); g.strokeStyle = c; g.lineWidth = 2; g.globalAlpha = .6; g.stroke(); g.globalAlpha = 1; return;
      }
      const bw = W / N; const mirror = m === 'mirror';
      const grad = g.createLinearGradient(0, H, 0, 0); grad.addColorStop(0, c); grad.addColorStop(1, '#ec4899');
      g.fillStyle = grad;
      for (let i = 0; i < N; i++) {
        const bh = Math.max(2, vals[i] * (mirror ? H / 2 : H) * 0.95); const x = i * bw + 1;
        if (mirror) { g.fillRect(x, H / 2 - bh, bw - 2, bh * 2); } else { g.fillRect(x, H - bh, bw - 2, bh); g.fillRect(x, H - peaks[i] * H * 0.95 - 3, bw - 2, 2); }
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  };

  Store.on('media.volume', (v) => { if (Math.abs(audio.volume - v) > 0.001) audio.volume = v; });
  bridgeReady.then(() => setTimeout(() => { audio.volume = Store.get('media.volume') ?? 0.8; }, 50));
  window.Media = Media;
})();
