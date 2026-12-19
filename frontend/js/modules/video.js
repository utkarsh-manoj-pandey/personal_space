/* Video Player — library, playlist, custom controls, thumbnails, subtitles, A-B loop, filters, boost, PiP, screenshots, bookmarks, resume. */
(function () {
  'use strict';
  const S = { items: [], cur: null, queue: [], marks: [], loopA: null, loopB: null, fit: 'contain', rot: 0, flip: false, f: { brightness: 100, contrast: 100, saturate: 100, hue: 0, grayscale: 0, sepia: 0 }, boost: 1, subs: [], subSize: 100, subOffset: 0, hideT: null, ac: null, gain: null };
  let root, v, prevV;
  const vf = () => $('#vp-v', root);

  async function loadLib() { S.items = (await Coll.list('video.items')).sort((a, b) => (b.last || 0) - (a.last || 0)); }
  async function scan(folders = Store.get('media.videoFolders')) {
    let n = 0; const known = new Set(S.items.map((x) => x.path));
    for (const f of folders) { const files = await api('listMediaFiles', f, 'video', true).catch(() => []); const fresh = files.filter((x) => !known.has(x.path)).map((x) => ({ id: 'v' + hash(x.path), path: x.path, name: x.name, size: x.size, folder: x.folder, added: Date.now(), pos: 0, dur: 0 })); if (fresh.length) { await Coll.putMany('video.items', fresh); S.items.push(...fresh); n += fresh.length; } }
    UI.toast(n ? `Added ${n} videos` : 'Library up to date', 'ok'); renderLib();
  }
  async function addFiles() { const ps = await api('openFilesDialog', 'Open videos', 'Video (*.mp4 *.webm *.mkv *.mov *.m4v *.ogv *.avi);;All files (*)'); if (!ps || !ps.length) return; const items = []; for (const p of ps) { let it = S.items.find((x) => x.path === p); if (!it) { it = { id: 'v' + hash(p), path: p, name: basename(p), added: Date.now(), pos: 0, dur: 0 }; await Coll.put('video.items', it); S.items.unshift(it); } items.push(it); } S.queue = items.map((x) => x.id); open(items[0]); renderLib(); }
  async function addFolder() { const f = await api('openFolderDialog', 'Add video folder'); if (!f) return; const fs = Store.get('media.videoFolders'); if (!fs.includes(f)) Store.set('media.videoFolders', [...fs, f]); scan([f]); }

  // ---------------------------------------------------------------- open & play
  async function open(it, opts = {}) {
    if (S.cur) savePos(); if (Media.state().playing) Media.pause();
    S.cur = it; S.loopA = S.loopB = null; S.subs = [];
    const el = vf(); [...el.querySelectorAll('track')].forEach((t) => t.remove());
    $('#vp-err', root).classList.add('hidden'); $('#vp-empty', root).classList.add('hidden'); $('#vp-stage', root).classList.remove('hidden');
    if (it.url) el.src = it.url; else el.src = fileUrl(it.path); prevV.src = el.src;
    $('#vp-title', root).textContent = it.name; it.last = Date.now(); Coll.put('video.items', it);
    S.marks = (await Coll.list('video.marks')).filter((m) => m.vid === it.id).sort((a, b) => a.t - b.t);
    el.onloadedmetadata = () => { if (it.pos > 5 && it.pos < el.duration - 10 && !opts.fromStart) { el.currentTime = it.pos; UI.toast(`Resumed at ${fmt.dur(it.pos)}`, 'info', { action: { label: 'Start over', fn: () => (el.currentTime = 0) } }); } it.dur = el.duration; it.res = `${el.videoWidth}×${el.videoHeight}`; Coll.put('video.items', it); renderInfo(); drawMarks(); };
    el.play().catch(() => { });
    if (it.path) { const sc = await api('findSidecars', it.path).catch(() => ({ subtitles: [] })); sc.subtitles.forEach((s) => addSubs(s.text, s.name)); }
    renderLib(); renderInfo(); applyVisual();
  }
  function savePos() { const el = vf(); if (!S.cur || !el.duration) return; S.cur.pos = el.currentTime >= el.duration - 5 ? 0 : el.currentTime; Coll.put('video.items', S.cur); }
  function next(d = 1) { const ids = S.queue.length ? S.queue : S.items.map((x) => x.id); const i = ids.indexOf(S.cur?.id); const n = S.items.find((x) => x.id === ids[i + d]); if (n) open(n); }

  // ---------------------------------------------------------------- subtitles
  function srtToVtt(t) { return 'WEBVTT\n\n' + t.replace(/\r/g, '').replace(/^\d+\s*$/gm, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').replace(/\n{3,}/g, '\n\n').trim(); }
  function shiftVtt(t, off) { if (!off) return t; const f = (s) => { const [h, m, rest] = s.split(':'); const sec = Math.max(0, +h * 3600 + +m * 60 + parseFloat(rest) + off); return `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec % 3600 / 60)).padStart(2, '0')}:${(sec % 60).toFixed(3).padStart(6, '0')}`; }; return t.replace(/(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})/g, (_, a, b) => `${f(a)} --> ${f(b)}`); }
  function addSubs(text, name) { const vtt = /^WEBVTT/.test(text.trim()) ? text : srtToVtt(text); S.subs.push({ name, vtt }); mountSubs(S.subs.length - 1); }
  function mountSubs(idx) { const el = vf(); [...el.querySelectorAll('track')].forEach((t) => t.remove()); if (idx < 0 || !S.subs[idx]) return; const s = S.subs[idx]; const tr = document.createElement('track'); tr.kind = 'subtitles'; tr.label = s.name; tr.default = true; tr.src = URL.createObjectURL(new Blob([shiftVtt(s.vtt, S.subOffset)], { type: 'text/vtt' })); el.appendChild(tr); setTimeout(() => { if (el.textTracks[0]) el.textTracks[0].mode = 'showing'; }, 50); S.subIdx = idx; }
  async function loadSubFile() { const ps = await api('openFilesDialog', 'Load subtitles', 'Subtitles (*.srt *.vtt)'); if (!ps || !ps[0]) return; const f = await api('readTextFile', ps[0]); addSubs(f.text, basename(ps[0])); UI.toast('Subtitles loaded', 'ok'); }

  // ---------------------------------------------------------------- visual & audio
  function applyVisual() {
    const el = vf(); const f = S.f; el.style.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturate}%) hue-rotate(${f.hue}deg) grayscale(${f.grayscale}%) sepia(${f.sepia}%)`;
    el.style.objectFit = S.fit === 'zoom' ? 'cover' : S.fit; el.style.transform = `rotate(${S.rot}deg) scaleX(${S.flip ? -1 : 1})${S.fit === 'zoom' ? ' scale(1.15)' : ''}`;
    document.documentElement.style.setProperty('--sub-size', S.subSize + '%');
  }
  function boost(v) { if (!S.ac) { S.ac = new AudioContext(); const src = S.ac.createMediaElementSource(vf()); S.gain = S.ac.createGain(); src.connect(S.gain).connect(S.ac.destination); } S.boost = v; S.gain.gain.value = v; if (S.ac.state === 'suspended') S.ac.resume(); }
  async function screenshot() { const el = vf(); if (!el.videoWidth) return; const c = document.createElement('canvas'); c.width = el.videoWidth; c.height = el.videoHeight; const g = c.getContext('2d'); g.filter = el.style.filter || 'none'; g.drawImage(el, 0, 0); try { const r = await api('saveDataUrlAs', `${(S.cur?.name || 'frame').replace(/\.[^.]+$/, '')}_${fmt.dur(el.currentTime).replace(/:/g, '-')}.png`, 'PNG image (*.png)', c.toDataURL('image/png')); if (r && r.path) UI.toast('Saved frame ' + basename(r.path), 'ok'); } catch (e) { UI.toast('Screenshot failed: ' + e.message, 'bad'); } }
  async function bookmark() { const el = vf(); if (!S.cur) return; const label = await UI.prompt('Bookmark label', `Bookmark at ${fmt.dur(el.currentTime)}`); if (label == null) return; const m = await Coll.put('video.marks', { vid: S.cur.id, t: el.currentTime, label }); S.marks.push(m); S.marks.sort((a, b) => a.t - b.t); drawMarks(); renderInfo(); }
  function drawMarks() { const el = vf(); const box = $('#vp-marks', root); if (!box) return; box.innerHTML = el.duration ? S.marks.map((m) => `<i style="left:${m.t / el.duration * 100}%" title="${attr(m.label)}"></i>`).join('') + (S.loopA != null ? `<b style="left:${S.loopA / el.duration * 100}%;width:${((S.loopB ?? el.currentTime) - S.loopA) / el.duration * 100}%"></b>` : '') : ''; }

  // ---------------------------------------------------------------- UI rendering
  function renderLib() {
    const q = ($('#vp-q', root)?.value || '').toLowerCase(); const list = S.items.filter((x) => !q || x.name.toLowerCase().includes(q));
    $('#vp-lib', root).innerHTML = list.length ? list.map((x) => `<div class="vp-it ${S.cur?.id === x.id ? 'on' : ''}" data-id="${x.id}"><div class="vp-th">${icon('film', '', 22)}${x.dur ? `<span>${fmt.dur(x.dur)}</span>` : ''}${x.pos && x.dur ? `<i style="width:${x.pos / x.dur * 100}%"></i>` : ''}</div><div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.75px;font-weight:540">${esc(x.name)}</div><div class="faint truncate" style="font-size:11px">${esc(x.folder || '')}${x.res ? ' · ' + x.res : ''}${x.size ? ' · ' + fmt.bytes(x.size) : ''}</div></div><button class="btn icon sm ghost" data-rm="${x.id}">${icon('x')}</button></div>`).join('') : `<div class="faint" style="padding:16px;font-size:12.5px">Add files or a folder to build your video library.</div>`;
  }
  function renderInfo() {
    const el = vf(); const it = S.cur; const box = $('#vp-info', root); if (!box) return;
    box.innerHTML = it ? `<div class="card-b"><div class="eyebrow" style="margin-bottom:8px">Now playing</div><div style="font-weight:600;word-break:break-word">${esc(it.name)}</div><div class="kv" style="margin-top:10px"><span>Resolution</span><span>${el.videoWidth ? el.videoWidth + '×' + el.videoHeight : '—'}</span><span>Duration</span><span>${fmt.dur(el.duration || 0)}</span><span>Size</span><span>${it.size ? fmt.bytes(it.size) : '—'}</span></div></div>
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="row between" style="margin-bottom:8px"><span class="eyebrow">Bookmarks</span><button class="btn sm" data-a="mark">${icon('bookmark')}Add (B)</button></div>${S.marks.map((m) => `<div class="row" style="gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:12.5px"><a href="#" class="mono" data-seek="${m.t}">${fmt.dur(m.t)}</a><span class="grow truncate">${esc(m.label)}</span><button class="btn icon sm ghost" data-delmark="${m.id}">${icon('x', '', 12)}</button></div>`).join('') || '<span class="faint" style="font-size:12px">No bookmarks yet.</span>'}${S.marks.length ? `<button class="btn sm" data-a="vtt" style="margin-top:8px">${icon('download')}Export chapters (.vtt)</button>` : ''}</div>
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:8px">Picture</div>${[['brightness', 'Brightness', 0, 200], ['contrast', 'Contrast', 0, 200], ['saturate', 'Saturation', 0, 300], ['hue', 'Hue', -180, 180], ['grayscale', 'Grayscale', 0, 100], ['sepia', 'Sepia', 0, 100]].map(([k, l, a, b]) => `<div class="row" style="gap:8px;font-size:12px;margin:5px 0"><span style="width:76px" class="text2">${l}</span><input type="range" min="${a}" max="${b}" value="${S.f[k]}" data-f="${k}" style="flex:1"><span class="mono faint" style="width:34px;text-align:right">${S.f[k]}</span></div>`).join('')}<button class="btn sm" data-a="resetf" style="margin-top:6px">Reset picture</button></div>
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:8px">Subtitles</div><div class="row" style="gap:6px"><select class="select sm grow" id="vp-sub"><option value="-1">Off</option>${S.subs.map((s, i) => `<option value="${i}" ${S.subIdx === i ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="btn sm" data-a="loadsub">${icon('upload')}</button></div>
        <div class="row" style="gap:8px;font-size:12px;margin-top:8px"><span class="text2" style="width:56px">Size</span><input type="range" min="60" max="220" value="${S.subSize}" id="vp-ss" style="flex:1"></div><div class="row" style="gap:8px;font-size:12px;margin-top:6px"><span class="text2" style="width:56px">Delay</span><button class="btn sm" data-off="-0.5">−0.5s</button><span class="mono" style="width:44px;text-align:center">${S.subOffset.toFixed(1)}s</span><button class="btn sm" data-off="0.5">+0.5s</button></div></div>
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:8px">Audio boost</div><div class="row" style="gap:8px"><input type="range" min="1" max="3" step="0.1" value="${S.boost}" id="vp-boost" style="flex:1"><span class="mono">${Math.round(S.boost * 100)}%</span></div></div>` : `<div class="card-b faint">Open a video to see details, bookmarks and adjustments.</div>`;
  }
  function controls() {
    const el = vf(); const s = $('#vp-seek', root); if (!s.dragging) { s.max = el.duration || 0; s.value = el.currentTime; }
    $('#vp-time', root).textContent = `${fmt.dur(el.currentTime)} / ${fmt.dur(el.duration)}`;
    $('#vp-play', root).innerHTML = icon(el.paused ? 'play' : 'pause', '', 20);
    $('#vp-mute', root).innerHTML = icon(el.muted || el.volume === 0 ? 'volume-x' : 'volume');
    const buf = el.buffered.length ? el.buffered.end(el.buffered.length - 1) / (el.duration || 1) * 100 : 0; $('#vp-buf', root).style.width = buf + '%';
    if (S.loopA != null && S.loopB != null && el.currentTime >= S.loopB) el.currentTime = S.loopA;
  }
  function showControls() { const st = $('#vp-stage', root); st.classList.add('ui'); clearTimeout(S.hideT); S.hideT = setTimeout(() => { if (!vf().paused) st.classList.remove('ui'); }, 2600); }

  App.register({
    id: 'video', title: 'Video Player', navTitle: 'Video', subtitle: 'Library · subtitles · bookmarks', icon: 'film', group: 'Media',
    commands: [{ label: 'Video: Open files…', icon: 'film', run: () => App.go('video').then(addFiles) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .vp-it{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--border);cursor:pointer}.vp-it:hover{background:var(--hover)}.vp-it.on{background:var(--accent-soft)}
        .vp-th{position:relative;width:74px;height:44px;border-radius:8px;background:var(--surface-3);display:grid;place-items:center;color:var(--faint);flex:none;overflow:hidden}.vp-th span{position:absolute;right:3px;bottom:3px;font:600 9.5px var(--font-mono);background:#000a;color:#fff;padding:0 3px;border-radius:3px}.vp-th i{position:absolute;left:0;bottom:0;height:3px;background:var(--bad)}
        #vp-stage{position:relative;flex:1;background:#000;min-height:0;overflow:hidden;cursor:none}#vp-stage.ui{cursor:default}#vp-v{width:100%;height:100%;transition:transform .2s}
        #vp-v::cue{font-size:var(--sub-size,100%);background:rgba(0,0,0,.6);font-family:var(--font-sans)}
        .vp-ctl{position:absolute;left:0;right:0;bottom:0;padding:30px 16px 12px;background:linear-gradient(#0000,#000c);opacity:0;transition:opacity .25s}#vp-stage.ui .vp-ctl,#vp-stage.ui .vp-top{opacity:1}
        .vp-top{position:absolute;left:0;right:0;top:0;padding:12px 16px 30px;background:linear-gradient(#000a,#0000);color:#fff;opacity:0;transition:opacity .25s;display:flex;align-items:center;gap:10px}
        .vp-bar{position:relative;height:18px;display:flex;align-items:center}.vp-bar input{width:100%;position:relative;z-index:2;background:transparent}.vp-track{position:absolute;left:0;right:0;height:4px;border-radius:4px;background:#ffffff33}#vp-buf{position:absolute;left:0;top:0;bottom:0;background:#ffffff40;border-radius:4px}
        #vp-marks i{position:absolute;top:-3px;width:3px;height:10px;background:#fbbf24;border-radius:2px;z-index:1}#vp-marks b{position:absolute;top:0;height:4px;background:#22c55e88}
        .vp-ctl .btn{color:#fff;background:transparent;border-color:transparent}.vp-ctl .btn:hover{background:#ffffff1f}.vp-ctl .btn.on{background:#ffffff2a}
        #vp-prev{position:absolute;bottom:64px;width:180px;border-radius:8px;overflow:hidden;border:2px solid #fff;display:none;z-index:5;background:#000}#vp-prev canvas{display:block;width:100%}#vp-prev span{position:absolute;bottom:2px;left:0;right:0;text-align:center;font:600 11px var(--font-mono);color:#fff;text-shadow:0 0 4px #000}
        .vp-osd{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);padding:14px 20px;border-radius:14px;background:#000a;color:#fff;font-size:20px;font-weight:600;opacity:0;transition:opacity .3s;pointer-events:none}</style>
        <div class="split" style="grid-template-columns:300px minmax(0,1fr) 290px"><div class="panel-col"><div class="toolbar" style="gap:6px"><button class="btn primary sm grow" data-a="open">${icon('folder-open')}Open files</button><button class="btn icon sm" data-a="folder" data-tip="Add folder">${icon('plus')}</button><button class="btn icon sm" data-a="url" data-tip="Open URL">${icon('link')}</button><button class="btn icon sm" data-a="rescan" data-tip="Rescan">${icon('refresh')}</button></div><div style="padding:8px 12px"><div class="input-icon">${icon('search')}<input class="input sm" id="vp-q" placeholder="Filter library…"></div></div><div class="scroll grow" id="vp-lib"></div></div>
        <div class="col" style="min-height:0;background:#000"><div id="vp-empty" class="grow" style="display:grid;place-items:center;background:var(--bg)">${UI.empty('film', 'No video loaded', 'Open local files (WebM, MP4, MKV, MOV…), drop a file here, or paste a URL.', `<button class="btn primary" data-a="open">${icon('folder-open')}Open video…</button>`)}</div>
          <div id="vp-stage" class="hidden ui"><video id="vp-v" playsinline></video><div class="vp-osd" id="vp-osd"></div><div class="vp-err hidden empty" id="vp-err" style="position:absolute;inset:0;background:#000d;color:#ddd"></div>
            <div class="vp-top"><b id="vp-title" class="truncate grow"></b><span class="mono" id="vp-loop" style="font-size:12px"></span></div>
            <div id="vp-prev"><canvas width="180" height="101"></canvas><span></span></div>
            <div class="vp-ctl"><div class="vp-bar"><div class="vp-track"><div id="vp-buf"></div><div id="vp-marks"></div></div><input type="range" id="vp-seek" min="0" max="0" step="0.01" value="0"></div>
              <div class="row" style="gap:4px;margin-top:6px"><button class="btn icon" id="vp-play"></button><button class="btn icon sm" data-a="back">${icon('rewind')}</button><button class="btn icon sm" data-a="fwd">${icon('fast-forward')}</button><button class="btn icon sm" data-a="prevv">${icon('skip-back')}</button><button class="btn icon sm" data-a="nextv">${icon('skip-forward')}</button>
                <button class="btn icon sm" id="vp-mute"></button><input type="range" id="vp-vol" min="0" max="1" step="0.01" value="1" style="width:80px"><span class="mono" id="vp-time" style="font-size:12px;color:#ddd;margin-left:8px"></span><div class="grow"></div>
                <select class="select sm" id="vp-rate" style="width:72px;background:#0008;color:#fff;border-color:#fff3">${[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3, 4].map((r) => `<option value="${r}" ${r === 1 ? 'selected' : ''}>${r}×</option>`).join('')}</select>
                <button class="btn sm" data-a="ab" data-tip="A-B loop">A-B</button><button class="btn icon sm" data-a="cc" data-tip="Subtitles">${icon('captions')}</button><button class="btn icon sm" data-a="shot" data-tip="Screenshot (S)">${icon('camera')}</button><button class="btn icon sm" data-a="mark" data-tip="Bookmark (B)">${icon('bookmark')}</button>
                <button class="btn icon sm" data-a="fit" data-tip="Aspect / fit">${icon('scan')}</button><button class="btn icon sm" data-a="rot" data-tip="Rotate">${icon('rotate-cw')}</button><button class="btn icon sm" data-a="pip" data-tip="Picture in picture">${icon('pip')}</button><button class="btn icon sm" data-a="full" data-tip="Fullscreen (F)">${icon('maximize')}</button></div></div></div></div>
        <div class="panel-col scroll" id="vp-info" style="border-left:1px solid var(--border)"></div></div>`;
      v = vf(); prevV = document.createElement('video'); prevV.muted = true; prevV.preload = 'auto';
      const osd = (t) => { const o = $('#vp-osd', el); o.textContent = t; o.style.opacity = 1; clearTimeout(osd.t); osd.t = setTimeout(() => (o.style.opacity = 0), 700); };
      ['timeupdate', 'play', 'pause', 'volumechange', 'progress', 'durationchange'].forEach((ev) => v.addEventListener(ev, controls));
      v.addEventListener('ended', () => { if (S.cur) { S.cur.pos = 0; Coll.put('video.items', S.cur); } next(1); });
      v.addEventListener('error', () => { const err = $('#vp-err', el); err.classList.remove('hidden'); err.innerHTML = `${icon('alert')}<b>This video can't be played by the built-in engine</b><div style="max-width:440px">The file probably uses a proprietary codec (H.264/H.265/AAC) that the open-source Chromium engine in Qt does not include. WebM (VP8/VP9/AV1) and Ogg play natively.</div><div class="row" style="gap:8px;margin-top:8px"><button class="btn" data-a="ext">${icon('external')}Open with system player</button></div>`; });
      setInterval(() => { if (App.current === 'video' && S.cur && !v.paused) savePos(); }, 5000);
      const seek = $('#vp-seek', el); const pv = $('#vp-prev', el);
      seek.addEventListener('pointerdown', () => (seek.dragging = true)); seek.addEventListener('input', () => { v.currentTime = +seek.value; }); seek.addEventListener('change', () => (seek.dragging = false));
      seek.addEventListener('mousemove', throttle((e) => { if (!v.duration) return; const r = seek.getBoundingClientRect(); const t = clamp((e.clientX - r.left) / r.width, 0, 1) * v.duration; pv.style.display = 'block'; pv.style.left = clamp(e.clientX - r.left - 90 + 16, 0, r.width - 170) + 'px'; pv.querySelector('span').textContent = fmt.dur(t); prevV.currentTime = t; }, 120));
      seek.addEventListener('mouseleave', () => (pv.style.display = 'none'));
      prevV.addEventListener('seeked', () => { try { pv.querySelector('canvas').getContext('2d').drawImage(prevV, 0, 0, 180, 101); } catch { } });
      $('#vp-vol', el).oninput = (e) => { v.volume = +e.target.value; v.muted = false; };
      $('#vp-rate', el).onchange = (e) => { v.playbackRate = +e.target.value; osd(e.target.value + '×'); };
      $('#vp-play', el).onclick = () => (v.paused ? v.play() : v.pause());
      $('#vp-mute', el).onclick = () => (v.muted = !v.muted);
      $('#vp-stage', el).addEventListener('mousemove', showControls);
      $('#vp-stage', el).addEventListener('click', (e) => { if (e.target === v) v.paused ? v.play() : v.pause(); });
      $('#vp-stage', el).addEventListener('dblclick', (e) => { if (e.target === v) $('#vp-stage', el).requestFullscreen?.(); });
      $('#vp-q', el).oninput = debounce(renderLib, 120);
      el.addEventListener('input', (e) => { const f = e.target.dataset.f; if (f) { S.f[f] = +e.target.value; e.target.nextElementSibling.textContent = e.target.value; applyVisual(); } if (e.target.id === 'vp-ss') { S.subSize = +e.target.value; applyVisual(); } if (e.target.id === 'vp-boost') { boost(+e.target.value); e.target.nextElementSibling.textContent = Math.round(S.boost * 100) + '%'; } });
      el.addEventListener('change', (e) => { if (e.target.id === 'vp-sub') mountSubs(+e.target.value); });
      el.addEventListener('click', async (e) => {
        const it = e.target.closest('.vp-it'); const rm = e.target.closest('[data-rm]');
        if (rm) { e.stopPropagation(); await Coll.del('video.items', rm.dataset.rm); S.items = S.items.filter((x) => x.id !== rm.dataset.rm); renderLib(); return; }
        if (it) return open(S.items.find((x) => x.id === it.dataset.id));
        const sk = e.target.closest('[data-seek]'); if (sk) { e.preventDefault(); v.currentTime = +sk.dataset.seek; return; }
        const dm = e.target.closest('[data-delmark]'); if (dm) { await Coll.del('video.marks', dm.dataset.delmark); S.marks = S.marks.filter((m) => m.id !== dm.dataset.delmark); drawMarks(); renderInfo(); return; }
        const of = e.target.closest('[data-off]'); if (of) { S.subOffset += +of.dataset.off; if (S.subIdx != null) mountSubs(S.subIdx); renderInfo(); return; }
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        if (a === 'open') addFiles(); if (a === 'folder') addFolder(); if (a === 'rescan') scan();
        if (a === 'url') { const u = await UI.prompt('Video URL (direct .webm/.mp4 link or YouTube URL)'); if (!u) return; const y = YT.parseUrl(u); if (y?.type === 'video') { UI.modal({ size: 'xl', body: `<div style="position:relative;height:100%;min-height:70vh"><iframe src="${YT.embed(y.id, { mute: false })}" style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` }); return; } open({ id: 'u' + hash(u), name: u.split('/').pop() || u, url: u }); }
        if (a === 'back') v.currentTime -= 10; if (a === 'fwd') v.currentTime += 10; if (a === 'prevv') next(-1); if (a === 'nextv') next(1);
        if (a === 'shot') screenshot(); if (a === 'mark') bookmark(); if (a === 'cc') { if (!S.subs.length) loadSubFile(); else { const t = v.textTracks[0]; if (t) { t.mode = t.mode === 'showing' ? 'hidden' : 'showing'; osd(t.mode === 'showing' ? 'Subtitles on' : 'Subtitles off'); } } }
        if (a === 'loadsub') loadSubFile();
        if (a === 'ab') { if (S.loopA == null) { S.loopA = v.currentTime; osd('Loop A ' + fmt.dur(S.loopA)); } else if (S.loopB == null) { S.loopB = v.currentTime; osd('Loop A–B on'); } else { S.loopA = S.loopB = null; osd('Loop off'); } e.target.closest('[data-a]').classList.toggle('on', S.loopA != null); $('#vp-loop', el).textContent = S.loopA != null ? `A ${fmt.dur(S.loopA)}${S.loopB != null ? ' → B ' + fmt.dur(S.loopB) : ''}` : ''; drawMarks(); }
        if (a === 'fit') { S.fit = { contain: 'cover', cover: 'fill', fill: 'zoom', zoom: 'contain' }[S.fit]; osd({ contain: 'Fit', cover: 'Fill (crop)', fill: 'Stretch', zoom: 'Zoom' }[S.fit]); applyVisual(); }
        if (a === 'rot') { S.rot = (S.rot + 90) % 360; applyVisual(); }
        if (a === 'pip') { try { document.pictureInPictureElement ? await document.exitPictureInPicture() : await v.requestPictureInPicture(); } catch (er) { UI.toast('Picture-in-picture unavailable: ' + er.message, 'warn'); } }
        if (a === 'full') { document.fullscreenElement ? document.exitFullscreen() : $('#vp-stage', el).requestFullscreen?.(); }
        if (a === 'resetf') { S.f = { brightness: 100, contrast: 100, saturate: 100, hue: 0, grayscale: 0, sepia: 0 }; S.rot = 0; S.flip = false; applyVisual(); renderInfo(); }
        if (a === 'vtt') { const vtt = 'WEBVTT\n\n' + S.marks.map((m, i) => { const end = S.marks[i + 1]?.t ?? v.duration; const f = (s) => new Date(s * 1000).toISOString().slice(11, 23); return `${i + 1}\n${f(m.t)} --> ${f(end)}\n${m.label}`; }).join('\n\n'); api('saveTextAs', (S.cur.name || 'video').replace(/\.[^.]+$/, '') + '.chapters.vtt', 'WebVTT (*.vtt)', vtt); }
        if (a === 'ext' && S.cur?.path) api('openFileExternally', S.cur.path);
      });
      document.addEventListener('keydown', (e) => {
        if (App.current !== 'video' || !S.cur || e.target.matches('input:not([type=range]),textarea,select')) return; const k = e.key;
        const map = { ' ': () => (v.paused ? v.play() : v.pause()), k: () => (v.paused ? v.play() : v.pause()), ArrowLeft: () => { v.currentTime -= e.shiftKey ? 30 : 5; osd('−' + (e.shiftKey ? 30 : 5) + 's'); }, ArrowRight: () => { v.currentTime += e.shiftKey ? 30 : 5; osd('+' + (e.shiftKey ? 30 : 5) + 's'); }, j: () => (v.currentTime -= 10), l: () => (v.currentTime += 10), ArrowUp: () => { v.volume = clamp(v.volume + 0.05, 0, 1); osd(Math.round(v.volume * 100) + '%'); }, ArrowDown: () => { v.volume = clamp(v.volume - 0.05, 0, 1); osd(Math.round(v.volume * 100) + '%'); }, m: () => (v.muted = !v.muted), f: () => (document.fullscreenElement ? document.exitFullscreen() : $('#vp-stage', el).requestFullscreen?.()), ',': () => { v.pause(); v.currentTime -= 1 / 30; osd('◀ frame'); }, '.': () => { v.pause(); v.currentTime += 1 / 30; osd('frame ▶'); }, '[': () => { v.playbackRate = Math.max(0.25, v.playbackRate - 0.25); osd(v.playbackRate + '×'); }, ']': () => { v.playbackRate = Math.min(4, v.playbackRate + 0.25); osd(v.playbackRate + '×'); }, s: () => screenshot(), b: () => bookmark(), c: () => el.querySelector('[data-a=cc]').click(), n: () => next(1), p: () => next(-1) };
        if (map[k]) { e.preventDefault(); map[k](); showControls(); } else if (/^[0-9]$/.test(k) && v.duration) { v.currentTime = v.duration * +k / 10; }
      });
      el.addEventListener('dragover', (e) => e.preventDefault());
      el.addEventListener('drop', async (e) => { e.preventDefault(); const uris = (e.dataTransfer.getData('text/uri-list') || '').split(/\r?\n/).filter((u) => u.startsWith('file://')).map((u) => decodeURIComponent(u.slice(7))); for (const p of uris) { if (/\.(srt|vtt)$/i.test(p)) { const f = await api('readTextFile', p); addSubs(f.text, basename(p)); continue; } let it = S.items.find((x) => x.path === p); if (!it) { it = { id: 'v' + hash(p), path: p, name: basename(p), added: Date.now(), pos: 0 }; await Coll.put('video.items', it); S.items.unshift(it); } open(it); } renderLib(); });
      await loadLib(); renderLib(); renderInfo(); $('#vp-empty', el).classList.remove('hidden');
    },
    show(p) { if (p && p.open) { let it = S.items.find((x) => x.path === p.open); if (!it) { it = { id: 'v' + hash(p.open), path: p.open, name: basename(p.open), added: Date.now(), pos: 0 }; Coll.put('video.items', it); S.items.unshift(it); } open(it); } },
    hide() { if (v && !v.paused) v.pause(); savePos(); },
  });
})();
