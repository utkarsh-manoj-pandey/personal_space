/* Image Catalog — folder library with cached thumbnails, favourites/tags, lightbox (zoom/pan/slideshow), EXIF & GPS, histogram & palette, non-destructive editor with export. */
(function () {
  'use strict';
  const S = { items: [], view: [], q: '', filter: 'all', sort: 'date', size: 200, idx: -1, slide: null };
  const APP_DATA = decodeURI(location.pathname).replace(/\/frontend\/index\.html$/, '/data');
  let root, io;

  async function load() { S.items = await Coll.list('images.items'); render(); }
  async function scan(folders = Store.get('media.imageFolders'), quiet) {
    const all = [APP_DATA + '/images', ...folders]; const known = new Set(S.items.map((x) => x.path)); let n = 0;
    for (const f of all) { const files = await api('listMediaFiles', f, 'image', true).catch(() => []); const fresh = files.filter((x) => !known.has(x.path)).map((x) => ({ id: 'i' + hash(x.path), path: x.path, name: x.name, size: x.size, folder: x.folder, modified: x.modified, added: Date.now(), fav: false, tags: '' })); if (fresh.length) { await Coll.putMany('images.items', fresh); S.items.push(...fresh); n += fresh.length; } }
    if (!quiet || n) UI.toast(n ? `Added ${n} images` : 'Library up to date', 'ok'); render();
  }
  async function addFolder() { const f = await api('openFolderDialog', 'Add image folder'); if (!f) return; const fs = Store.get('media.imageFolders'); if (!fs.includes(f)) Store.set('media.imageFolders', [...fs, f]); scan([f]); }
  function filtered() {
    const q = S.q.toLowerCase(); let l = S.items.filter((x) => (S.filter === 'all' || (S.filter === 'fav' && x.fav) || (S.filter.startsWith('f:') && x.folder === S.filter.slice(2)) || (S.filter.startsWith('t:') && (x.tags || '').split(',').includes(S.filter.slice(2)))) && (!q || (x.name + ' ' + x.tags + ' ' + x.folder).toLowerCase().includes(q)));
    const k = { date: (a, b) => String(b.modified).localeCompare(String(a.modified)), name: (a, b) => a.name.localeCompare(b.name), size: (a, b) => (b.size || 0) - (a.size || 0) }[S.sort]; return l.sort(k);
  }
  function render() {
    S.view = filtered(); const folders = {}; const tags = {}; S.items.forEach((x) => { folders[x.folder] = (folders[x.folder] || 0) + 1; (x.tags || '').split(',').filter(Boolean).forEach((t) => (tags[t] = (tags[t] || 0) + 1)); });
    $('#im-side', root).innerHTML = [['all', 'All photos', 'image', S.items.length], ['fav', 'Favourites', 'heart', S.items.filter((x) => x.fav).length]].map(([k, l, ic, n]) => `<div class="li ${S.filter === k ? 'on' : ''}" data-f="${k}" style="padding:7px 14px;border:0">${icon(ic)}<span class="grow">${l}</span><span class="faint mono" style="font-size:11px">${n}</span></div>`).join('')
      + `<div class="eyebrow" style="padding:14px 14px 4px">Folders</div>` + Object.entries(folders).sort().map(([f, n]) => `<div class="li ${S.filter === 'f:' + f ? 'on' : ''}" data-f="f:${attr(f)}" style="padding:7px 14px;border:0">${icon('folder')}<span class="grow truncate">${esc(f)}</span><span class="faint mono" style="font-size:11px">${n}</span></div>`).join('')
      + (Object.keys(tags).length ? `<div class="eyebrow" style="padding:14px 14px 6px">Tags</div><div class="row wrap" style="gap:5px;padding:0 14px">${Object.entries(tags).map(([t, n]) => `<span class="chip ${S.filter === 't:' + t ? 'on' : ''}" data-f="t:${attr(t)}" style="height:22px;font-size:11px">#${esc(t)} ${n}</span>`).join('')}</div>` : '');
    $('#im-count', root).textContent = `${fmt.plural(S.view.length, 'image')} · ${fmt.bytes(S.view.reduce((a, x) => a + (x.size || 0), 0))}`;
    const g = $('#im-grid', root); g.style.setProperty('--sz', S.size + 'px');
    g.innerHTML = S.view.length ? S.view.map((x, i) => `<div class="im-t" data-i="${i}"><div class="im-img" data-path="${attr(x.path)}"></div><div class="im-cap"><span class="truncate">${esc(x.name)}</span>${x.fav ? icon('heart', '', 12) : ''}</div></div>`).join('') : UI.empty('image', S.items.length ? 'No matching images' : 'No images yet', 'Add a folder — thumbnails are generated locally and cached.', `<button class="btn primary" data-a="folder">${icon('folder-open')}Add folder</button>`);
    io?.disconnect(); io = new IntersectionObserver((ents) => ents.forEach(async (en) => { if (!en.isIntersecting) return; const d = en.target; io.unobserve(d); const p = d.dataset.path; const th = await api('imageThumbnail', p, Math.min(600, S.size * 2)).catch(() => p); d.style.backgroundImage = `url("${fileUrl(th)}")`; d.classList.add('ld'); }), { root: g, rootMargin: '300px' });
    g.querySelectorAll('.im-img').forEach((d) => io.observe(d));
  }

  // ---------------------------------------------------------------- lightbox
  function lightbox(i) {
    S.idx = i; const back = h(`<div class="lb"><div class="lb-top"><b id="lb-n" class="truncate"></b><span class="faint" id="lb-c"></span><div class="grow"></div>${[['zoom-out', 'zo'], ['zoom-in', 'zi'], ['maximize', 'fit'], ['rotate-cw', 'rot'], ['heart', 'fav'], ['play', 'slide'], ['sliders', 'edit'], ['info', 'info'], ['folder', 'reveal'], ['x', 'close']].map(([ic, a]) => `<button class="btn icon ghost" data-lb="${a}">${icon(ic)}</button>`).join('')}</div>
      <div class="lb-main"><button class="lb-nav l" data-lb="prev">${icon('chevron-left', '', 28)}</button><div class="lb-stage" id="lb-stage"><img id="lb-img" draggable="false"></div><button class="lb-nav r" data-lb="next">${icon('chevron-right', '', 28)}</button><div class="lb-info scroll hidden" id="lb-info"></div></div><div class="lb-strip" id="lb-strip"></div></div>`);
    $('#overlay-root').appendChild(back); UI.overlay(1); UI._lbOpen = (UI._lbOpen || 0) + 1;
    let z = 1, px = 0, py = 0, rot = 0, drag = null;
    const img = back.querySelector('#lb-img'); const stage = back.querySelector('#lb-stage');
    const tf = () => (img.style.transform = `translate(${px}px,${py}px) scale(${z}) rotate(${rot}deg)`);
    const show = () => { const x = S.view[S.idx]; if (!x) return; z = 1; px = py = 0; rot = 0; tf(); img.src = fileUrl(x.path); back.querySelector('#lb-n').textContent = x.name; back.querySelector('#lb-c').textContent = `${S.idx + 1} / ${S.view.length}`; back.querySelector('[data-lb=fav]').style.color = x.fav ? 'var(--pink)' : ''; strip(); if (!back.querySelector('#lb-info').classList.contains('hidden')) info(x); };
    const strip = () => { const s = back.querySelector('#lb-strip'); const from = Math.max(0, S.idx - 12), to = Math.min(S.view.length, S.idx + 13); s.innerHTML = S.view.slice(from, to).map((x, k) => `<div class="lb-s ${from + k === S.idx ? 'on' : ''}" data-j="${from + k}"></div>`).join(''); s.querySelectorAll('.lb-s').forEach(async (d) => { const th = await api('imageThumbnail', S.view[+d.dataset.j].path, 160).catch(() => S.view[+d.dataset.j].path); d.style.backgroundImage = `url("${fileUrl(th)}")`; }); };
    const info = async (x) => {
      const box = back.querySelector('#lb-info'); box.innerHTML = UI.skel(6, 18); const d = await api('imageInfo', x.path).catch(() => ({})); const e = d.exif || {};
      const rows = [['Dimensions', d.width ? `${d.width} × ${d.height} (${(d.width * d.height / 1e6).toFixed(1)} MP)` : ''], ['Format', [d.format, d.mode].filter(Boolean).join(' · ')], ['Size', fmt.bytes(d.size)], ['Taken', e.DateTimeOriginal || e.DateTime || ''], ['Camera', [e.Make, e.Model].filter(Boolean).join(' ')], ['Lens', e.LensModel || ''], ['Exposure', e.ExposureTime ? (+e.ExposureTime < 1 ? '1/' + Math.round(1 / +e.ExposureTime) : e.ExposureTime) + ' s' : ''], ['Aperture', e.FNumber ? 'f/' + (+e.FNumber).toFixed(1) : ''], ['ISO', e.ISOSpeedRatings || e.PhotographicSensitivity || ''], ['Focal length', e.FocalLength ? Math.round(+e.FocalLength) + ' mm' : ''], ['Software', e.Software || '']].filter(([, v]) => v);
      box.innerHTML = `<div class="eyebrow" style="margin-bottom:8px">Details</div><div class="kv">${rows.map(([k, v]) => `<span>${k}</span><span>${esc(v)}</span>`).join('')}</div>${d.gps ? `<button class="btn sm" id="lb-gps" style="margin-top:10px">${icon('map-pin')}${d.gps.lat.toFixed(4)}, ${d.gps.lon.toFixed(4)} — show on map</button>` : ''}
        <div class="eyebrow" style="margin:16px 0 6px">Histogram</div><canvas id="lb-h" width="260" height="90" style="width:100%;border-radius:8px;background:var(--surface-2)"></canvas><div class="eyebrow" style="margin:14px 0 6px">Palette</div><div class="row" id="lb-pal" style="gap:6px"></div>
        <div class="eyebrow" style="margin:16px 0 6px">Tags</div><input class="input sm" id="lb-tags" value="${attr(x.tags || '')}" placeholder="comma separated" style="width:100%"><div class="faint mono" style="font-size:10.5px;margin-top:12px;word-break:break-all">${esc(x.path)}</div>`;
      if (d.gps) box.querySelector('#lb-gps').onclick = () => { close(); App.go('maps', { lat: d.gps.lat, lon: d.gps.lon, name: x.name }); };
      box.querySelector('#lb-tags').onchange = (ev) => { x.tags = ev.target.value.split(',').map((t) => t.trim()).filter(Boolean).join(','); Coll.put('images.items', x); render(); };
      analyse(img, box.querySelector('#lb-h'), box.querySelector('#lb-pal'));
    };
    const close = () => { clearInterval(S.slide); S.slide = null; back.remove(); UI.overlay(-1); document.removeEventListener('keydown', key, true); };
    const go = (d) => { S.idx = (S.idx + d + S.view.length) % S.view.length; show(); };
    const key = (e) => { const m = { Escape: close, ArrowLeft: () => go(-1), ArrowRight: () => go(1), '+': () => { z *= 1.25; tf(); }, '=': () => { z *= 1.25; tf(); }, '-': () => { z /= 1.25; tf(); }, '0': () => { z = 1; px = py = 0; tf(); }, r: () => { rot += 90; tf(); }, i: () => back.querySelector('[data-lb=info]').click(), ' ': () => back.querySelector('[data-lb=slide]').click() }; if (m[e.key]) { e.preventDefault(); e.stopPropagation(); m[e.key](); } };
    document.addEventListener('keydown', key, true);
    stage.addEventListener('wheel', (e) => { e.preventDefault(); const f = e.deltaY < 0 ? 1.15 : 1 / 1.15; const r = stage.getBoundingClientRect(); const cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2; px = cx - (cx - px) * f; py = cy - (cy - py) * f; z = clamp(z * f, 0.1, 20); tf(); }, { passive: false });
    stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX - px, y: e.clientY - py }; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => { if (drag) { px = e.clientX - drag.x; py = e.clientY - drag.y; tf(); } });
    stage.addEventListener('pointerup', () => (drag = null));
    stage.addEventListener('dblclick', () => { z = z === 1 ? 2.5 : 1; if (z === 1) px = py = 0; tf(); });
    back.addEventListener('click', async (e) => {
      const j = e.target.closest('[data-j]'); if (j) { S.idx = +j.dataset.j; show(); return; }
      const a = e.target.closest('[data-lb]')?.dataset.lb; if (!a) return; const x = S.view[S.idx];
      if (a === 'close') close(); if (a === 'prev') go(-1); if (a === 'next') go(1); if (a === 'zi') { z *= 1.25; tf(); } if (a === 'zo') { z /= 1.25; tf(); } if (a === 'fit') { z = 1; px = py = 0; tf(); } if (a === 'rot') { rot += 90; tf(); }
      if (a === 'fav') { x.fav = !x.fav; Coll.put('images.items', x); show(); render(); }
      if (a === 'slide') { if (S.slide) { clearInterval(S.slide); S.slide = null; e.target.closest('button').innerHTML = icon('play'); } else { S.slide = setInterval(() => go(1), 4000); e.target.closest('button').innerHTML = icon('pause'); } }
      if (a === 'info') { const b = back.querySelector('#lb-info'); b.classList.toggle('hidden'); if (!b.classList.contains('hidden')) info(x); }
      if (a === 'reveal') api('revealInFolder', x.path);
      if (a === 'edit') { close(); editor(x); }
    });
    show();
  }
  function analyse(img, hc, pal) {
    const run = () => { try { const c = document.createElement('canvas'); const w = 200, h = Math.round(200 * img.naturalHeight / img.naturalWidth) || 200; c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
      const hr = new Array(256).fill(0), hg = new Array(256).fill(0), hb = new Array(256).fill(0); const buckets = {};
      for (let i = 0; i < d.length; i += 4) { hr[d[i]]++; hg[d[i + 1]]++; hb[d[i + 2]]++; const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5); const b = buckets[k] || (buckets[k] = [0, 0, 0, 0]); b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; }
      const x = hc.getContext('2d'); x.clearRect(0, 0, 260, 90); const mx = Math.max(...hr, ...hg, ...hb); x.globalCompositeOperation = 'lighter'; [[hr, 'rgba(239,68,68,.7)'], [hg, 'rgba(34,197,94,.7)'], [hb, 'rgba(59,130,246,.7)']].forEach(([a, col]) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, 90); a.forEach((v, i) => x.lineTo(i / 255 * 260, 90 - v / mx * 86)); x.lineTo(260, 90); x.fill(); }); x.globalCompositeOperation = 'source-over';
      const top = Object.values(buckets).sort((a, b) => b[3] - a[3]).slice(0, 6).map((b) => `rgb(${Math.round(b[0] / b[3])},${Math.round(b[1] / b[3])},${Math.round(b[2] / b[3])})`);
      pal.innerHTML = top.map((c2) => { const hex = '#' + c2.match(/\d+/g).map((n) => (+n).toString(16).padStart(2, '0')).join(''); return `<button class="btn icon" title="${hex}" data-copy="${hex}" style="background:${c2};border-color:transparent;width:36px;height:36px" onclick="copyText('${hex}');UI.toast('Copied ${hex}','ok')"></button>`; }).join('');
    } catch (e) { pal.textContent = 'Analysis unavailable'; } };
    img.complete ? run() : (img.onload = run);
  }

  // ---------------------------------------------------------------- editor
  function editor(x) {
    const st = { b: 100, c: 100, s: 100, h: 0, blur: 0, sharp: 0, gray: 0, sepia: 0, inv: 0, vig: 0, rot: 0, fx: 1, fy: 1, crop: null, aspect: 'free', fmt: 'image/jpeg', q: 0.92, scale: 100 };
    const body = h(`<div class="ed"><div class="ed-stage" id="ed-stage"><canvas id="ed-c"></canvas><div class="ed-crop hidden" id="ed-crop"></div></div><div class="ed-side scroll">
      <div class="eyebrow">Transform</div><div class="row wrap" style="gap:6px;margin:8px 0 14px">${[['rotate-ccw', 'rl'], ['rotate-cw', 'rr'], ['flip-h', 'fh'], ['flip-v', 'fv']].map(([ic, a]) => `<button class="btn icon sm" data-e="${a}">${icon(ic)}</button>`).join('')}<button class="btn sm" data-e="crop">${icon('crop')}Crop</button><select class="select sm" id="ed-asp" style="width:96px">${['free', '1:1', '4:3', '3:2', '16:9', '9:16'].map((a) => `<option>${a}</option>`).join('')}</select></div>
      <div class="eyebrow">Adjust</div>${[['b', 'Brightness', 0, 200], ['c', 'Contrast', 0, 200], ['s', 'Saturation', 0, 300], ['h', 'Hue', -180, 180], ['blur', 'Blur', 0, 20], ['sharp', 'Sharpen', 0, 100], ['vig', 'Vignette', 0, 100], ['gray', 'Grayscale', 0, 100], ['sepia', 'Sepia', 0, 100], ['inv', 'Invert', 0, 100]].map(([k, l, a, b]) => `<div class="row" style="gap:8px;font-size:12px;margin:7px 0"><span class="text2" style="width:76px">${l}</span><input type="range" min="${a}" max="${b}" value="${st[k]}" data-k="${k}" style="flex:1"><span class="mono faint" style="width:32px;text-align:right" id="ed-v-${k}">${st[k]}</span></div>`).join('')}
      <div class="row wrap" style="gap:6px;margin:10px 0 16px">${[['Auto', { b: 106, c: 112, s: 112 }], ['Vivid', { s: 150, c: 115 }], ['Mono', { gray: 100, c: 120 }], ['Warm', { sepia: 25, s: 120 }], ['Cool', { h: -12, s: 105 }], ['Fade', { c: 82, b: 108, s: 80 }]].map(([n]) => `<button class="chip" data-preset="${n}">${n}</button>`).join('')}</div>
      <div class="eyebrow">Export</div><div class="row" style="gap:6px;margin-top:8px"><select class="select sm" id="ed-fmt"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select><input type="range" id="ed-q" min="0.5" max="1" step="0.01" value="0.92" style="flex:1" title="Quality"></div><div class="row" style="gap:6px;margin-top:8px;font-size:12px"><span class="text2">Scale</span><input type="number" class="input sm" id="ed-sc" value="100" min="5" max="400" style="width:70px">%<span class="faint" id="ed-dim"></span></div></div></div>`);
    const PRE = { Auto: { b: 106, c: 112, s: 112 }, Vivid: { s: 150, c: 115 }, Mono: { gray: 100, c: 120 }, Warm: { sepia: 25, s: 120 }, Cool: { h: -12, s: 105 }, Fade: { c: 82, b: 108, s: 80 } };
    const src = new Image(); src.src = fileUrl(x.path); const cv = body.querySelector('#ed-c');
    const filterStr = () => `brightness(${st.b}%) contrast(${st.c}%) saturate(${st.s}%) hue-rotate(${st.h}deg) blur(${st.blur * (cv.width / 1200)}px) grayscale(${st.gray}%) sepia(${st.sepia}%) invert(${st.inv}%)`;
    const draw = (target = cv, scale = 1, full = false) => {
      const w0 = src.naturalWidth, h0 = src.naturalHeight; const cr = st.crop || { x: 0, y: 0, w: w0, h: h0 }; const swap = st.rot % 180 !== 0; const ow = (swap ? cr.h : cr.w) * scale, oh = (swap ? cr.w : cr.h) * scale;
      const lim = full ? 1 : Math.min(1, 1400 / Math.max(ow, oh)); target.width = Math.round(ow * lim); target.height = Math.round(oh * lim); const g = target.getContext('2d');
      g.save(); g.filter = filterStr(); g.translate(target.width / 2, target.height / 2); g.rotate(st.rot * Math.PI / 180); g.scale(st.fx, st.fy); const dw = cr.w * scale * lim, dh = cr.h * scale * lim; g.drawImage(src, cr.x, cr.y, cr.w, cr.h, -dw / 2, -dh / 2, dw, dh); g.restore();
      if (st.sharp > 0) { const a = st.sharp / 100; const id = g.getImageData(0, 0, target.width, target.height); const d = id.data, o = new Uint8ClampedArray(d), W = target.width; for (let y = 1; y < target.height - 1; y++) for (let x2 = 1; x2 < W - 1; x2++) { const i = (y * W + x2) * 4; for (let c = 0; c < 3; c++) d[i + c] = o[i + c] * (1 + 4 * a) - a * (o[i - 4 + c] + o[i + 4 + c] + o[i - W * 4 + c] + o[i + W * 4 + c]); } g.putImageData(id, 0, 0); }
      if (st.vig > 0) { const rg = g.createRadialGradient(target.width / 2, target.height / 2, Math.min(target.width, target.height) * 0.35, target.width / 2, target.height / 2, Math.max(target.width, target.height) * 0.75); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, `rgba(0,0,0,${st.vig / 100 * 0.85})`); g.fillStyle = rg; g.fillRect(0, 0, target.width, target.height); }
      body.querySelector('#ed-dim').textContent = `${Math.round(ow * st.scale / 100 / scale)} × ${Math.round(oh * st.scale / 100 / scale)} px`;
    };
    src.onload = () => draw();
    body.addEventListener('input', (e) => { const k = e.target.dataset.k; if (k) { st[k] = +e.target.value; body.querySelector('#ed-v-' + k).textContent = st[k]; draw(); } if (e.target.id === 'ed-sc') { st.scale = +e.target.value || 100; draw(); } });
    body.querySelector('#ed-asp').onchange = (e) => (st.aspect = e.target.value);
    // crop interaction
    const cropBox = body.querySelector('#ed-crop'); let cdrag = null;
    const startCrop = () => { cropBox.classList.remove('hidden'); const r = cv.getBoundingClientRect(), sr = body.querySelector('#ed-stage').getBoundingClientRect(); Object.assign(cropBox.style, { left: r.left - sr.left + r.width * 0.1 + 'px', top: r.top - sr.top + r.height * 0.1 + 'px', width: r.width * 0.8 + 'px', height: r.height * 0.8 + 'px' }); cropBox.innerHTML = `<div class="row" style="position:absolute;right:6px;bottom:-40px;gap:6px"><button class="btn sm" data-e="cropno">Cancel</button><button class="btn sm primary" data-e="cropok">Apply crop</button></div><i class="hd"></i>`; };
    cropBox.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; cdrag = { x: e.clientX, y: e.clientY, l: cropBox.offsetLeft, t: cropBox.offsetTop, w: cropBox.offsetWidth, h: cropBox.offsetHeight, resize: e.target.classList.contains('hd') }; cropBox.setPointerCapture(e.pointerId); });
    cropBox.addEventListener('pointermove', (e) => { if (!cdrag) return; const dx = e.clientX - cdrag.x, dy = e.clientY - cdrag.y; if (cdrag.resize) { let w = Math.max(30, cdrag.w + dx), hh = Math.max(30, cdrag.h + dy); if (st.aspect !== 'free') { const [a, b] = st.aspect.split(':').map(Number); hh = w * b / a; } cropBox.style.width = w + 'px'; cropBox.style.height = hh + 'px'; } else { cropBox.style.left = cdrag.l + dx + 'px'; cropBox.style.top = cdrag.t + dy + 'px'; } });
    cropBox.addEventListener('pointerup', () => (cdrag = null));
    body.addEventListener('click', (e) => {
      const p = e.target.closest('[data-preset]'); if (p) { Object.assign(st, { b: 100, c: 100, s: 100, h: 0, gray: 0, sepia: 0 }, PRE[p.dataset.preset]); body.querySelectorAll('[data-k]').forEach((r) => { r.value = st[r.dataset.k]; body.querySelector('#ed-v-' + r.dataset.k).textContent = st[r.dataset.k]; }); draw(); return; }
      const a = e.target.closest('[data-e]')?.dataset.e; if (!a) return;
      if (a === 'rl') st.rot = (st.rot + 270) % 360; if (a === 'rr') st.rot = (st.rot + 90) % 360; if (a === 'fh') st.fx *= -1; if (a === 'fv') st.fy *= -1;
      if (a === 'crop') { if (st.rot || st.fx < 0 || st.fy < 0) { UI.toast('Crop before rotating/flipping (reset transforms first)', 'warn'); return; } startCrop(); return; }
      if (a === 'cropno') { cropBox.classList.add('hidden'); return; }
      if (a === 'cropok') { const r = cv.getBoundingClientRect(), b = cropBox.getBoundingClientRect(); const cur = st.crop || { x: 0, y: 0, w: src.naturalWidth, h: src.naturalHeight }; const sx = cur.w / r.width, sy = cur.h / r.height; st.crop = { x: cur.x + Math.max(0, (b.left - r.left) * sx), y: cur.y + Math.max(0, (b.top - r.top) * sy), w: Math.min(cur.w, b.width * sx), h: Math.min(cur.h, b.height * sy) }; cropBox.classList.add('hidden'); }
      draw();
    });
    UI.modal({ title: `Edit — ${x.name}`, icon: 'sliders', size: 'xl', body, actions: [{ label: 'Reset', onClick: () => { Object.assign(st, { b: 100, c: 100, s: 100, h: 0, blur: 0, sharp: 0, gray: 0, sepia: 0, inv: 0, vig: 0, rot: 0, fx: 1, fy: 1, crop: null }); body.querySelectorAll('[data-k]').forEach((r) => { r.value = st[r.dataset.k]; body.querySelector('#ed-v-' + r.dataset.k).textContent = st[r.dataset.k]; }); draw(); return false; } }, { label: 'Cancel' },
      { label: 'Save as…', kind: 'primary', icon: 'save', onClick: async () => { const out = document.createElement('canvas'); draw(out, st.scale / 100, true); const f = body.querySelector('#ed-fmt').value; const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[f]; const url = out.toDataURL(f, +body.querySelector('#ed-q').value); const r = await api('saveDataUrlAs', x.name.replace(/\.[^.]+$/, '') + '-edited.' + ext, `${ext.toUpperCase()} image (*.${ext})`, url); if (r && r.path) { UI.toast(`Saved ${basename(r.path)} (${fmt.bytes(r.size)})`, 'ok'); const it = { id: 'i' + hash(r.path), path: r.path, name: basename(r.path), size: r.size, folder: basename(r.path.replace(/\/[^/]+$/, '')), modified: new Date().toISOString(), added: Date.now(), tags: x.tags || '' }; await Coll.put('images.items', it); S.items.push(it); render(); } else return false; } }] });
  }

  App.register({
    id: 'images', title: 'Image Catalog', navTitle: 'Images', subtitle: 'Library · lightbox · EXIF · editor', icon: 'image', group: 'Media',
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.im-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--sz),1fr));gap:10px;padding:16px;align-content:start}.im-t{position:relative;border-radius:12px;overflow:hidden;cursor:pointer;background:var(--surface-2);aspect-ratio:1}.im-t:hover .im-img{transform:scale(1.04)}
        .im-img{position:absolute;inset:0;background:var(--surface-2) center/cover;transition:transform .35s var(--ease),opacity .3s;opacity:0}.im-img.ld{opacity:1}.im-cap{position:absolute;left:0;right:0;bottom:0;display:flex;gap:6px;align-items:center;padding:16px 10px 7px;font-size:11.5px;color:#fff;background:linear-gradient(#0000,#000b);opacity:0;transition:.2s}.im-t:hover .im-cap{opacity:1}.im-cap .i{color:var(--pink)}
        .lb{position:fixed;inset:0;background:rgba(5,6,10,.96);pointer-events:auto;display:flex;flex-direction:column;z-index:150;animation:fadeIn .2s}.lb-top{display:flex;align-items:center;gap:8px;padding:10px 16px;color:#fff}.lb-top .btn{color:#ddd}
        .lb-main{flex:1;position:relative;min-height:0;display:flex}.lb-stage{flex:1;overflow:hidden;display:grid;place-items:center;cursor:grab}.lb-stage img{max-width:92%;max-height:92%;transition:transform .12s;user-select:none}
        .lb-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:48px;height:48px;border-radius:50%;border:0;background:#ffffff14;color:#fff;cursor:pointer;display:grid;place-items:center}.lb-nav.l{left:16px}.lb-nav.r{right:16px}.lb-info{width:300px;padding:16px;background:var(--surface);border-left:1px solid var(--border)}
        .lb-strip{display:flex;gap:6px;justify-content:center;padding:10px;overflow:hidden}.lb-s{width:64px;height:46px;border-radius:7px;background:#222 center/cover;cursor:pointer;opacity:.55;flex:none}.lb-s.on{opacity:1;outline:2px solid var(--accent)}
        .ed{display:grid;grid-template-columns:1fr 300px;gap:16px;height:100%;min-height:0}.ed-stage{position:relative;display:grid;place-items:center;background:repeating-conic-gradient(var(--surface-2) 0 25%,var(--surface) 0 50%) 50%/20px 20px;border-radius:12px;overflow:hidden;min-height:0}.ed-stage canvas{max-width:100%;max-height:100%;box-shadow:var(--shadow-lg)}
        .ed-crop{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.55);cursor:move}.ed-crop .hd{position:absolute;right:-7px;bottom:-7px;width:14px;height:14px;border-radius:50%;background:#fff;cursor:nwse-resize}.ed-side{padding-right:4px}</style>
        <div class="split" style="grid-template-columns:230px minmax(0,1fr)"><div class="panel-col"><div style="padding:12px" class="row"><button class="btn primary sm grow" data-a="folder">${icon('folder-open')}Add folder</button><button class="btn icon sm" data-a="rescan">${icon('refresh')}</button></div><div class="scroll grow" id="im-side"></div></div>
        <div class="col" style="min-height:0"><div class="toolbar"><div class="input-icon" style="width:260px">${icon('search')}<input class="input sm" id="im-q" placeholder="Search by name, folder, tag…"></div><span class="faint" id="im-count" style="font-size:12px"></span><div class="grow"></div><select class="select sm" id="im-sort" style="width:120px"><option value="date">Newest</option><option value="name">Name</option><option value="size">Size</option></select>${icon('image', 'faint')}<input type="range" id="im-size" min="110" max="360" value="${S.size}" style="width:110px"><button class="btn sm" data-a="slideshow">${icon('play')}Slideshow</button></div><div class="scroll grow im-grid" id="im-grid"></div></div></div>`;
      el.addEventListener('click', (e) => {
        const f = e.target.closest('[data-f]'); if (f) { S.filter = f.dataset.f; render(); return; }
        const t = e.target.closest('.im-t'); if (t) { lightbox(+t.dataset.i); return; }
        const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'folder') addFolder(); if (a === 'rescan') scan(Store.get('media.imageFolders')); if (a === 'slideshow' && S.view.length) { lightbox(0); setTimeout(() => $('#overlay-root [data-lb=slide]')?.click(), 100); }
      });
      el.addEventListener('contextmenu', (e) => { const t = e.target.closest('.im-t'); if (!t) return; e.preventDefault(); const x = S.view[+t.dataset.i]; UI.menu(e.clientX, e.clientY, [{ label: 'Open', icon: 'eye', fn: () => lightbox(+t.dataset.i) }, { label: 'Edit…', icon: 'sliders', fn: () => editor(x) }, { label: x.fav ? 'Remove favourite' : 'Add favourite', icon: 'heart', fn: () => { x.fav = !x.fav; Coll.put('images.items', x); render(); } }, { label: 'Copy path', icon: 'copy', fn: () => copyText(x.path) }, { label: 'Show in folder', icon: 'folder', fn: () => api('revealInFolder', x.path) }, '-', { label: 'Remove from catalog', icon: 'trash', danger: true, fn: async () => { await Coll.del('images.items', x.id); S.items = S.items.filter((y) => y.id !== x.id); render(); } }]); });
      $('#im-q', el).oninput = debounce((e) => { S.q = e.target.value; render(); }, 150);
      $('#im-sort', el).onchange = (e) => { S.sort = e.target.value; render(); };
      $('#im-size', el).oninput = debounce((e) => { S.size = +e.target.value; render(); }, 80);
      await load(); if (!Store.get('images.scanned') || !S.items.length) { Store.set('images.scanned', true); scan(Store.get('media.imageFolders'), true); }
    },
    show(p) { if (p && p.open) { const i = S.view.findIndex((x) => x.path === p.open); if (i >= 0) lightbox(i); else { const it = { id: 'i' + hash(p.open), path: p.open, name: basename(p.open), folder: basename(p.open.replace(/\/[^/]+$/, '')), added: Date.now(), tags: '' }; Coll.put('images.items', it); S.items.push(it); render(); setTimeout(() => lightbox(S.view.findIndex((x) => x.path === p.open)), 100); } } },
  });
})();
