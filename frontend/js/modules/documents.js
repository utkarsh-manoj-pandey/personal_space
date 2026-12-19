/* Document Viewer — PDF (native), Markdown, code, CSV/TSV tables, JSON tree, DOCX, HTML, images, media; tabs, recents, search, annotations. */
(function () {
  'use strict';
  const S = { tabs: [], active: null, recents: [] };
  const KIND_IC = { pdf: 'file-text', markdown: 'file-text', code: 'code', table: 'table', json: 'code', docx: 'file-text', html: 'globe', image: 'image', audio: 'music', video: 'film', binary: 'file' };
  let root;

  async function openPath(path) {
    const ex = S.tabs.find((t) => t.path === path); if (ex) return activate(ex.id);
    try {
      const d = await api('loadDocument', path);
      const tab = { id: uid(), path: d.path, doc: d, mode: 'view', wrap: true, q: '', sort: null };
      S.tabs.push(tab); activate(tab.id);
      await Coll.put('docs.recent', { id: 'r-' + hash(d.path), path: d.path, name: d.name, kind: d.kind, size: d.size, opened: Date.now() }); loadRecents();
    } catch (e) { UI.toast(`Cannot open ${basename(path)}: ${e.message}`, 'bad'); }
  }
  async function pick() { const ps = await api('openFilesDialog', 'Open documents', 'Documents (*.pdf *.md *.markdown *.txt *.csv *.tsv *.json *.docx *.html *.htm *.py *.js *.ts *.java *.c *.cpp *.h *.go *.rs *.rb *.php *.sh *.sql *.css *.xml *.yaml *.yml *.toml *.ini *.log *.png *.jpg *.jpeg *.gif *.webp *.svg *.mp3 *.mp4 *.webm);;All files (*)'); for (const p of ps || []) await openPath(p); }
  function activate(id) { S.active = id; renderTabs(); renderDoc(); }
  function close(id) { const i = S.tabs.findIndex((t) => t.id === id); if (i < 0) return; S.tabs.splice(i, 1); if (S.active === id) S.active = S.tabs[Math.max(0, i - 1)]?.id || null; renderTabs(); renderDoc(); }
  async function loadRecents() { S.recents = (await Coll.list('docs.recent')).sort((a, b) => b.opened - a.opened).slice(0, 40); renderSide(); }
  function renderSide() {
    $('#dv-recent', root).innerHTML = S.recents.length ? S.recents.map((r) => `<div class="li" data-path="${attr(r.path)}" style="padding:8px 14px">${icon(KIND_IC[r.kind] || 'file', 'faint')}<div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.75px">${esc(r.name)}</div><div class="sub truncate">${esc(r.kind)} · ${fmt.bytes(r.size)} · ${fmt.ago(r.opened)}</div></div><button class="btn icon sm ghost" data-forget="${r.id}">${icon('x')}</button></div>`).join('') : '<div class="faint" style="padding:12px 14px;font-size:12px">Files you open appear here.</div>';
  }
  function renderTabs() {
    $('#dv-tabs', root).innerHTML = S.tabs.map((t) => `<div class="dv-tab ${t.id === S.active ? 'on' : ''}" data-tab="${t.id}">${icon(KIND_IC[t.doc.kind] || 'file', '', 13)}<span class="truncate">${esc(t.doc.name)}</span><button class="btn icon sm ghost" data-close="${t.id}">${icon('x', '', 12)}</button></div>`).join('');
  }
  const cur = () => S.tabs.find((t) => t.id === S.active);

  function renderDoc() {
    const t = cur(); const host = $('#dv-doc', root); const info = $('#dv-info', root);
    if (!t) { host.innerHTML = `<div class="dropzone" id="dv-drop" style="margin:40px;padding:60px 20px">${UI.empty('folder-open', 'Open a document', 'PDF, Word (.docx), Markdown, CSV/TSV, JSON, HTML, images, audio/video and 60+ source-code formats.<br>Drag files here or use the button.', `<button class="btn primary" data-act="open">${icon('folder-open')}Open files…</button>`)}</div>`; info.innerHTML = ''; return; }
    const d = t.doc; const bar = (extra = '') => `<div class="toolbar"><b class="truncate" style="max-width:40%">${esc(d.name)}</b><span class="badge">${esc(d.kind.toUpperCase())}</span><span class="faint" style="font-size:12px">${fmt.bytes(d.size)}</span><div class="grow"></div>${extra}<button class="btn icon sm" data-act="ext" data-tip="Open with system app" data-tip-pos="bottom">${icon('external')}</button><button class="btn icon sm" data-act="reveal" data-tip="Show in folder" data-tip-pos="bottom">${icon('folder')}</button></div>`;
    if (d.kind === 'pdf') {
      host.innerHTML = bar(`<button class="btn sm ${t.mode === 'text' ? 'on' : ''}" data-act="pdftext">${icon('type')}Text</button>`) + (t.mode === 'text' ? `<div class="scroll grow" id="dv-pdftext" style="padding:20px 30px">${UI.skel(8, 14)}</div>` : `<iframe class="grow" style="border:0;width:100%;background:#525659" src="${attr(fileUrl(d.path))}${t.page ? '#page=' + t.page : ''}"></iframe>`);
      if (t.mode === 'text') pdfText(t);
    } else if (d.kind === 'markdown') {
      host.innerHTML = bar(UI.seg([['view', 'Rendered'], ['src', 'Source']], t.mode === 'src' ? 'src' : 'view', () => { }).outerHTML) + `<div class="scroll grow" style="padding:28px 40px"><div style="max-width:820px;margin:0 auto">${t.mode === 'src' ? `<pre class="code-v">${Markdown.highlight(d.text, 'md')}</pre>` : `<div class="md">${Markdown.render(d.text, { base: 'file://' + d.path })}</div>`}</div></div>`;
      host.querySelector('.toolbar .seg').onclick = (e) => { const b = e.target.closest('button'); if (b) { t.mode = b.dataset.v; renderDoc(); } };
    } else if (d.kind === 'code' || d.kind === 'binary') {
      if (d.kind === 'binary') { host.innerHTML = bar() + UI.empty('file', 'Binary file', 'This file has no text representation. Use “Open with system app”.'); }
      else { const lang = d.ext.replace('.', ''); const lines = d.text.split('\n'); const hl = Markdown.highlightLines(d.text, lang);
        host.innerHTML = bar(`<div class="input-icon" style="width:200px">${icon('search')}<input class="input sm" id="dv-find" placeholder="Find…" value="${attr(t.q)}"></div><span class="faint mono" id="dv-hits" style="font-size:11px"></span><button class="btn sm ${t.wrap ? 'on' : ''}" data-act="wrap">Wrap</button><button class="btn icon sm" data-act="copy">${icon('copy')}</button>`) + `<div class="scroll grow"><table class="code-t ${t.wrap ? 'wrap' : ''}">${hl.map((l, i) => `<tr><td class="ln">${i + 1}</td><td class="lc">${l || ' '}</td></tr>`).join('')}</table></div>`;
        if (d.truncated) host.insertAdjacentHTML('beforeend', '<div class="faint" style="padding:6px 14px;font-size:11.5px">File truncated for display (very large).</div>');
        const fi = $('#dv-find', root); fi.oninput = debounce(() => { t.q = fi.value; find(t, lines); }, 150); if (t.q) find(t, lines); }
    } else if (d.kind === 'table') { tableView(t, host, bar); }
    else if (d.kind === 'json') {
      let obj = null, err = ''; try { obj = JSON.parse(d.text); } catch (e) { err = e.message; }
      host.innerHTML = bar(UI.seg([['view', 'Tree'], ['src', 'Raw']], t.mode === 'src' ? 'src' : 'view', () => { }).outerHTML + `<button class="btn sm" data-act="expand">Expand all</button>`) + `<div class="scroll grow" style="padding:16px 22px">${err ? `<div class="card pad bad">Invalid JSON: ${esc(err)}</div><pre class="code-v">${esc(d.text)}</pre>` : t.mode === 'src' ? `<pre class="code-v">${Markdown.highlight(JSON.stringify(obj, null, 2), 'json')}</pre>` : `<div class="jt">${jsonTree(obj, '', 0)}</div>`}</div>`;
      host.querySelector('.toolbar .seg').onclick = (e) => { const b = e.target.closest('button'); if (b) { t.mode = b.dataset.v; renderDoc(); } };
    } else if (d.kind === 'docx') { host.innerHTML = bar() + `<div class="scroll grow" style="padding:30px;background:var(--surface-2)"><div class="docx-page md">${d.html || '<p class="faint">Empty document</p>'}</div></div>`; }
    else if (d.kind === 'html') {
      host.innerHTML = bar(UI.seg([['view', 'Preview (sandboxed)'], ['src', 'Source']], t.mode === 'src' ? 'src' : 'view', () => { }).outerHTML) + (t.mode === 'src' ? `<div class="scroll grow"><pre class="code-v" style="margin:16px">${Markdown.highlight(d.text, 'html')}</pre></div>` : `<iframe class="grow" sandbox="" style="border:0;width:100%;background:#fff"></iframe>`);
      if (t.mode !== 'src') host.querySelector('iframe').srcdoc = d.text;
      host.querySelector('.toolbar .seg').onclick = (e) => { const b = e.target.closest('button'); if (b) { t.mode = b.dataset.v; renderDoc(); } };
    } else if (d.kind === 'image') { host.innerHTML = bar(`<button class="btn sm" data-act="toimages">${icon('image')}Open in Image Catalog</button>`) + `<div class="grow" style="display:grid;place-items:center;overflow:auto;background:repeating-conic-gradient(var(--surface-2) 0 25%,var(--surface) 0 50%) 50%/20px 20px"><img src="${attr(fileUrl(d.path))}" style="max-width:96%;max-height:96%;box-shadow:var(--shadow-lg)"></div>`; }
    else if (d.kind === 'audio') { host.innerHTML = bar() + `<div class="grow" style="display:grid;place-items:center"><audio controls src="${attr(fileUrl(d.path))}" style="width:60%"></audio></div>`; }
    else if (d.kind === 'video') { host.innerHTML = bar(`<button class="btn sm" data-act="tovideo">${icon('film')}Open in Video Player</button>`) + `<div class="grow" style="display:grid;place-items:center;background:#000"><video controls src="${attr(fileUrl(d.path))}" style="max-width:100%;max-height:100%"></video></div>`; }
    renderInfo(t);
  }
  function find(t, lines) {
    const rows = $$('.code-t tr', root); rows.forEach((r) => r.classList.remove('hit')); if (!t.q) { $('#dv-hits', root).textContent = ''; return; }
    const q = t.q.toLowerCase(); let n = 0, first = null; lines.forEach((l, i) => { if (l.toLowerCase().includes(q)) { rows[i].classList.add('hit'); n++; first = first ?? rows[i]; } });
    $('#dv-hits', root).textContent = `${n} lines`; first?.scrollIntoView({ block: 'center' });
  }
  async function pdfText(t) {
    if (!t.pages) t.pages = await api('pdfText', t.path).catch((e) => [`[${e.message}]`]);
    const el = $('#dv-pdftext', root); if (!el) return;
    el.innerHTML = `<div class="input-icon" style="max-width:320px;margin-bottom:14px">${icon('search')}<input class="input sm" id="pt-q" placeholder="Search text…"></div><div id="pt-b">${t.pages.map((p, i) => `<div class="card pad" style="margin-bottom:12px"><div class="eyebrow" style="margin-bottom:6px">Page ${i + 1}</div><div style="white-space:pre-wrap;font-size:13px;line-height:1.6">${esc(p)}</div></div>`).join('')}</div>`;
    $('#pt-q', el).oninput = debounce((e) => { const q = e.target.value.trim(); $('#pt-b', el).innerHTML = t.pages.map((p, i) => { if (q && !p.toLowerCase().includes(q.toLowerCase())) return ''; const txt = esc(p); return `<div class="card pad" style="margin-bottom:12px"><div class="eyebrow" style="margin-bottom:6px">Page ${i + 1}</div><div style="white-space:pre-wrap;font-size:13px;line-height:1.6">${q ? txt.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`) : txt}</div></div>`; }).join('') || UI.empty('search', 'No matches'); }, 200);
  }
  // --------------------------------------------------------------- CSV
  function parseCsv(text, delim) { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === delim) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows.filter((r) => r.length > 1 || r[0] !== ''); }
  function tableView(t, host, bar) {
    if (!t.rows) { let delim = t.doc.delimiter; const first = t.doc.text.split('\n')[0]; if (delim === ',' && (first.split(';').length > first.split(',').length)) delim = ';'; t.rows = parseCsv(t.doc.text, delim); }
    const [head, ...data] = t.rows; const q = (t.q || '').toLowerCase();
    let rows = data.filter((r) => !q || r.join(' ').toLowerCase().includes(q));
    if (t.sort) { const { col, dir } = t.sort; const num = rows.every((r) => r[col] === '' || !isNaN(+r[col])); rows = rows.slice().sort((a, b) => (num ? (+a[col] || 0) - (+b[col] || 0) : String(a[col]).localeCompare(String(b[col]))) * dir); }
    const stats = head.map((_, c) => { const vals = data.map((r) => r[c]).filter((v) => v !== '' && v != null); const nums = vals.map(Number).filter((n) => !isNaN(n)); if (nums.length >= vals.length * 0.9 && nums.length) { const s = nums.reduce((a, b) => a + b, 0); return `min ${fmt.num(Math.min(...nums), 2)} · max ${fmt.num(Math.max(...nums), 2)} · avg ${fmt.num(s / nums.length, 2)}`; } return `${new Set(vals).size} unique`; });
    host.innerHTML = bar(`<div class="input-icon" style="width:220px">${icon('filter')}<input class="input sm" id="tb-q" placeholder="Filter rows…" value="${attr(t.q || '')}"></div><span class="faint" style="font-size:12px">${fmt.num(rows.length)} / ${fmt.num(data.length)} rows · ${head.length} cols</span>`) + `<div class="scroll grow"><table class="table"><thead><tr><th style="width:40px">#</th>${head.map((h, i) => `<th class="sortable" data-col="${i}" title="${attr(stats[i])}">${esc(h)} ${t.sort?.col === i ? (t.sort.dir > 0 ? '▲' : '▼') : ''}<div class="faint" style="font-weight:400;text-transform:none;letter-spacing:0;font-size:10.5px">${esc(stats[i])}</div></th>`).join('')}</tr></thead><tbody>${rows.slice(0, 5000).map((r, i) => `<tr><td class="faint mono" style="font-size:11px">${i + 1}</td>${head.map((_, c) => `<td class="${!isNaN(+r[c]) && r[c] !== '' ? 'mono tnum' : ''}" style="${!isNaN(+r[c]) && r[c] !== '' ? 'text-align:right' : ''}">${esc(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length > 5000 ? '<div class="faint" style="padding:10px">Showing first 5,000 rows</div>' : ''}</div>`;
    $('#tb-q', root).oninput = debounce((e) => { t.q = e.target.value; renderDoc(); setTimeout(() => { const i = $('#tb-q', root); i.focus(); i.selectionStart = i.value.length; }, 0); }, 250);
    host.querySelectorAll('th[data-col]').forEach((th) => (th.onclick = () => { const c = +th.dataset.col; t.sort = t.sort?.col === c ? { col: c, dir: -t.sort.dir } : { col: c, dir: 1 }; renderDoc(); }));
  }
  function jsonTree(v, key, depth) {
    const k = key !== '' ? `<span class="jk">${esc(key)}</span>: ` : '';
    if (v === null) return `<div>${k}<span class="tk-k">null</span></div>`;
    if (typeof v !== 'object') return `<div>${k}<span class="${typeof v === 'string' ? 'tk-s' : typeof v === 'number' ? 'tk-n' : 'tk-k'}">${esc(typeof v === 'string' ? JSON.stringify(v) : String(v))}</span></div>`;
    const arr = Array.isArray(v); const entries = arr ? v.map((x, i) => [i, x]) : Object.entries(v);
    return `<details ${depth < 2 ? 'open' : ''}><summary>${k}<span class="faint">${arr ? `Array(${v.length})` : `{${entries.length}}`}</span></summary><div style="padding-left:18px;border-left:1px solid var(--border);margin-left:4px">${entries.slice(0, 2000).map(([kk, vv]) => jsonTree(vv, kk, depth + 1)).join('')}</div></details>`;
  }
  // --------------------------------------------------------------- info & annotations
  async function renderInfo(t) {
    const d = t.doc; const info = $('#dv-info', root); const notes = (await Coll.list('docs.notes')).filter((n) => n.path === d.path).sort((a, b) => b.t - a.t);
    const pi = d.info || {}; const outline = pi.outline || [];
    const text = d.text || ''; const wc = text ? (text.match(/\S+/g) || []).length : d.words || 0;
    info.innerHTML = `<div class="card-b"><div class="eyebrow" style="margin-bottom:8px">File</div><div class="kv"><span>Name</span><span class="truncate">${esc(d.name)}</span><span>Type</span><span>${esc(d.ext || d.kind)}</span><span>Size</span><span>${fmt.bytes(d.size)}</span><span>Modified</span><span>${fmt.dt(d.modified)}</span>${pi.pages ? `<span>Pages</span><span>${pi.pages}</span>` : ''}${pi.title ? `<span>Title</span><span class="truncate">${esc(pi.title)}</span>` : ''}${pi.author ? `<span>Author</span><span class="truncate">${esc(pi.author)}</span>` : ''}${wc ? `<span>Words</span><span>${fmt.num(wc)}</span>` : ''}${text ? `<span>Lines</span><span>${fmt.num(text.split('\n').length)}</span>` : ''}${d.properties?.creator ? `<span>Author</span><span>${esc(d.properties.creator)}</span>` : ''}</div>
      <div class="faint mono" style="font-size:10.5px;margin-top:8px;word-break:break-all">${esc(d.path)}</div></div>
      ${outline.length ? `<div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:6px">Outline</div>${outline.map((o) => `<a href="#" data-page="${o.page}" class="truncate" style="display:block;padding:3px 0 3px ${o.depth * 12}px;font-size:12px;color:var(--text-2)">${esc(o.title)} <span class="faint">p.${o.page}</span></a>`).join('')}</div>` : ''}
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:8px">Annotations</div><div class="row" style="gap:6px">${d.kind === 'pdf' ? `<input class="input sm" id="an-p" type="number" min="1" placeholder="p." style="width:56px">` : ''}<input class="input sm grow" id="an-t" placeholder="Add a note… (Enter)"></div>
      <div class="col" style="gap:6px;margin-top:10px">${notes.map((n) => `<div class="card inset" style="padding:8px 10px;font-size:12.5px"><div class="row between"><span class="faint" style="font-size:11px">${n.page ? 'Page ' + n.page + ' · ' : ''}${fmt.ago(n.t)}</span><button class="btn icon sm ghost" data-delnote="${n.id}">${icon('x', '', 12)}</button></div><div style="white-space:pre-wrap">${esc(n.text)}</div>${n.page && d.kind === 'pdf' ? `<a href="#" data-page="${n.page}" style="font-size:11.5px">Go to page →</a>` : ''}</div>`).join('') || '<span class="faint" style="font-size:12px">No notes for this file.</span>'}</div></div>`;
    $('#an-t', info).onkeydown = async (e) => { if (e.key === 'Enter' && e.target.value.trim()) { await Coll.put('docs.notes', { path: d.path, text: e.target.value.trim(), page: +($('#an-p', info)?.value || 0) || null, t: Date.now() }); renderInfo(t); } };
  }

  App.register({
    id: 'documents', title: 'Document Viewer', navTitle: 'Documents', subtitle: 'PDF · Office · Markdown · code · data', icon: 'folder-open', group: 'Productivity',
    commands: [{ label: 'Open document…', icon: 'folder-open', run: () => App.go('documents', { pick: true }) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.dv-tabs{display:flex;gap:2px;padding:6px 8px 0;border-bottom:1px solid var(--border);overflow-x:auto;min-height:40px;flex:none}.dv-tab{display:flex;align-items:center;gap:6px;max-width:220px;padding:6px 6px 6px 12px;border-radius:9px 9px 0 0;font-size:12.5px;color:var(--muted);cursor:pointer;border:1px solid transparent;border-bottom:0}.dv-tab.on{background:var(--surface);color:var(--text);border-color:var(--border)}
        .code-t{border-collapse:collapse;font:12.5px/1.6 var(--font-mono);width:100%}.code-t td{padding:0 12px;vertical-align:top;white-space:pre}.code-t.wrap td.lc{white-space:pre-wrap;word-break:break-word}.code-t .ln{width:1%;text-align:right;color:var(--faint);user-select:none;border-right:1px solid var(--border);background:var(--surface-2)}.code-t tr.hit td{background:color-mix(in oklab,var(--warn) 16%,transparent)}
        .code-v{font:12.5px/1.6 var(--font-mono);background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:16px;overflow:auto;white-space:pre-wrap}
        .jt{font:12.5px/1.7 var(--font-mono)}.jt summary{cursor:pointer}.jk{color:var(--accent-2)}.docx-page{max-width:820px;margin:0 auto;background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:60px 70px;box-shadow:var(--shadow-lg)}</style>
        <div class="split" style="grid-template-columns:260px minmax(0,1fr) 280px"><div class="panel-col"><div style="padding:12px"><button class="btn primary" data-act="open" style="width:100%">${icon('folder-open')}Open files…</button></div><div class="eyebrow" style="padding:6px 14px">Recent</div><div class="scroll grow" id="dv-recent"></div></div>
        <div class="col" style="min-height:0;min-width:0"><div class="dv-tabs" id="dv-tabs"></div><div class="col grow" id="dv-doc" style="min-height:0"></div></div><div class="panel-col scroll" id="dv-info" style="border-left:1px solid var(--border)"></div></div>`;
      el.addEventListener('click', async (e) => {
        const tab = e.target.closest('[data-tab]'); const cl = e.target.closest('[data-close]'); if (cl) { e.stopPropagation(); close(cl.dataset.close); return; } if (tab) return activate(tab.dataset.tab);
        const fg = e.target.closest('[data-forget]'); if (fg) { e.stopPropagation(); await Coll.del('docs.recent', fg.dataset.forget); loadRecents(); return; }
        const rp = e.target.closest('[data-path]'); if (rp) return openPath(rp.dataset.path);
        const pg = e.target.closest('[data-page]'); if (pg) { e.preventDefault(); const t = cur(); t.page = +pg.dataset.page; t.mode = 'view'; renderDoc(); return; }
        const dn = e.target.closest('[data-delnote]'); if (dn) { await Coll.del('docs.notes', dn.dataset.delnote); renderInfo(cur()); return; }
        const a = e.target.closest('[data-act]')?.dataset.act; const t = cur();
        if (a === 'open') pick();
        if (a === 'ext') api('openFileExternally', t.path);
        if (a === 'reveal') api('revealInFolder', t.path);
        if (a === 'wrap') { t.wrap = !t.wrap; renderDoc(); }
        if (a === 'copy') { copyText(t.doc.text); UI.toast('Copied to clipboard', 'ok'); }
        if (a === 'pdftext') { t.mode = t.mode === 'text' ? 'view' : 'text'; renderDoc(); }
        if (a === 'expand') $$('.jt details', root).forEach((d) => (d.open = true));
        if (a === 'toimages') App.go('images', { open: t.path });
        if (a === 'tovideo') App.go('video', { open: t.path });
      });
      el.addEventListener('dragover', (e) => { e.preventDefault(); $('#dv-drop', el)?.classList.add('over'); });
      el.addEventListener('dragleave', () => $('#dv-drop', el)?.classList.remove('over'));
      el.addEventListener('drop', async (e) => { e.preventDefault(); $('#dv-drop', el)?.classList.remove('over'); const uris = (e.dataTransfer.getData('text/uri-list') || '').split(/\r?\n/).filter((u) => u.startsWith('file://')); for (const u of uris) await openPath(decodeURIComponent(u.replace('file://', ''))); if (!uris.length) UI.toast('Drop files from your file manager to open them', 'info'); });
      await loadRecents(); renderTabs(); renderDoc();
    },
    show(p) { if (p && p.pick) pick(); if (p && p.open) openPath(p.open); },
  });
})();
