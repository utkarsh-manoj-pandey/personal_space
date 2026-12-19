/* Notes — notebooks, tags, pin/archive, markdown editor with live preview, wiki-links & backlinks, outline, templates, autosave, export. */
(function () {
  'use strict';
  const S = { notes: [], cur: null, filter: { kind: 'all', val: '' }, q: '', sort: 'updated', mode: Store.get('notes.mode') || 'split', dirty: false, focus: false };
  const TEMPLATES = {
    Blank: () => '',
    'Daily journal': () => `# ${fmt.date(new Date(), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}\n\n## Top 3 priorities\n- [ ] \n- [ ] \n- [ ] \n\n## Notes\n\n\n## Gratitude\n- \n\n## Tomorrow\n- `,
    'Meeting notes': () => `# Meeting — \n**Date:** ${fmt.date(new Date(), { year: 'numeric', month: 'short', day: 'numeric' })}  \n**Attendees:** \n\n## Agenda\n1. \n\n## Discussion\n\n\n## Decisions\n- \n\n## Action items\n- [ ] Owner — task — due`,
    'Project plan': () => `# Project: \n\n> [!NOTE]\n> One-line goal of the project.\n\n## Scope\n- In: \n- Out: \n\n## Milestones\n| Milestone | Owner | Due | Status |\n|---|---|---|---|\n| Kickoff |  |  | ⬜ |\n\n## Risks\n- \n\n## Links\n- [[ ]]`,
    'To-do list': () => `# To-do\n\n- [ ] \n- [ ] \n- [ ] `,
    'Reading notes': () => `# Book / Article title\n**Author:**  \n**Link:**  \n\n## Key ideas\n1. \n\n## Quotes\n> \n\n## My take\n`,
  };
  let root, ta, saveT;

  const words = (t) => (t.match(/\S+/g) || []).length;
  const tagsOf = (n) => (n.tags || '').split(',').map((x) => x.trim()).filter(Boolean);
  async function load() { S.notes = await api('listAllNotes').catch(() => []); renderSide(); renderList(); }
  function filtered() {
    const q = S.q.toLowerCase(); const f = S.filter;
    let list = S.notes.filter((n) => (f.kind === 'archive' ? n.is_archived : !n.is_archived) && (f.kind !== 'pinned' || n.is_pinned) && (f.kind !== 'nb' || (n.notebook || 'Inbox') === f.val) && (f.kind !== 'tag' || tagsOf(n).includes(f.val)) && (!q || (n.title + '\n' + n.content + '\n' + n.tags).toLowerCase().includes(q)));
    const key = { updated: (n) => -new Date(String(n.updated_at).replace(' ', 'T')), created: (n) => -new Date(String(n.created_at).replace(' ', 'T')), title: (n) => n.title.toLowerCase() }[S.sort];
    return list.sort((a, b) => (b.is_pinned - a.is_pinned) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  }
  function renderSide() {
    const live = S.notes.filter((n) => !n.is_archived); const nbs = {}; const tags = {};
    live.forEach((n) => { const nb = n.notebook || 'Inbox'; nbs[nb] = (nbs[nb] || 0) + 1; tagsOf(n).forEach((t) => (tags[t] = (tags[t] || 0) + 1)); });
    const it = (kind, val, ic, label, n) => `<div class="li nb ${S.filter.kind === kind && S.filter.val === val ? 'on' : ''}" data-k="${kind}" data-v="${attr(val)}" style="padding:7px 14px;border:0">${icon(ic)}<span class="grow truncate">${esc(label)}</span><span class="faint mono" style="font-size:11px">${n ?? ''}</span></div>`;
    $('#nt-side', root).innerHTML = it('all', '', 'file-text', 'All notes', live.length) + it('pinned', '', 'pin', 'Pinned', live.filter((n) => n.is_pinned).length) + it('archive', '', 'archive', 'Archive', S.notes.length - live.length)
      + `<div class="row between" style="padding:14px 14px 4px"><span class="eyebrow">Notebooks</span><button class="btn icon sm ghost" id="nb-add">${icon('plus')}</button></div>` + Object.entries(nbs).sort().map(([k, n]) => it('nb', k, 'notebook', k, n)).join('')
      + (Object.keys(tags).length ? `<div class="eyebrow" style="padding:14px 14px 6px">Tags</div><div class="row wrap" style="gap:5px;padding:0 14px 14px">${Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="chip ${S.filter.kind === 'tag' && S.filter.val === t ? 'on' : ''}" data-k="tag" data-v="${attr(t)}" style="height:22px;font-size:11px">#${esc(t)} <span class="faint">${n}</span></span>`).join('')}</div>` : '');
  }
  function renderList() {
    const list = filtered();
    $('#nt-count', root).textContent = fmt.plural(list.length, 'note');
    $('#nt-list', root).innerHTML = list.length ? list.map((n) => { const prev = stripHtml(Markdown.render(n.content || '')).slice(0, 140); return `<div class="nt-i ${S.cur && S.cur.id === n.id ? 'on' : ''}" data-id="${n.id}" style="${n.color ? `--nc:${n.color}` : ''}"><div class="row" style="gap:6px">${n.is_pinned ? icon('pin', 'accent', 12) : ''}<b class="truncate grow">${esc(n.title || 'Untitled')}</b><span class="faint" style="font-size:11px;white-space:nowrap">${fmt.ago(String(n.updated_at).replace(' ', 'T') + 'Z')}</span></div><div class="faint clamp2" style="font-size:12px;margin-top:3px">${esc(prev) || '<i>Empty note</i>'}</div><div class="row wrap" style="gap:4px;margin-top:6px"><span class="badge">${esc(n.notebook || 'Inbox')}</span>${tagsOf(n).slice(0, 3).map((t) => `<span class="badge acc">#${esc(t)}</span>`).join('')}</div></div>`; }).join('') : UI.empty('file-text', S.q ? 'No matches' : 'No notes here', '', `<button class="btn primary sm" id="nt-empty-new">${icon('plus')}New note</button>`);
  }

  // --------------------------------------------------------------- editor
  function open(n) {
    if (S.dirty) flush();
    S.cur = n ? { ...n } : null; renderList();
    const ed = $('#nt-editor', root);
    if (!n) { ed.innerHTML = UI.empty('edit', 'Select or create a note', 'Markdown supported · <span class="kbd">Ctrl</span>+<span class="kbd">N</span> new note'); return; }
    const nbs = [...new Set(S.notes.map((x) => x.notebook || 'Inbox').concat(['Inbox']))].sort();
    ed.innerHTML = `<div class="toolbar" style="gap:6px"><select class="select sm" id="ne-nb" style="width:140px">${nbs.map((b) => `<option ${(n.notebook || 'Inbox') === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
        <div class="input-icon" style="width:220px">${icon('hash')}<input class="input sm" id="ne-tags" placeholder="tags, comma separated" value="${attr(n.tags || '')}"></div><div class="grow"></div>
        <span class="faint" id="ne-status" style="font-size:11.5px"></span><div id="ne-mode"></div>
        <button class="btn icon sm ${n.is_pinned ? 'on' : ''}" id="ne-pin" data-tip="Pin" data-tip-pos="bottom">${icon('pin')}</button><button class="btn icon sm" id="ne-focus" data-tip="Focus mode" data-tip-pos="bottom">${icon('focus')}</button><button class="btn icon sm" id="ne-more">${icon('more-h')}</button></div>
      <div class="row" style="padding:6px 14px;gap:2px;border-bottom:1px solid var(--border);flex-wrap:wrap" id="ne-fmt">${[['bold', 'b', 'Bold (Ctrl+B)'], ['italic', 'i', 'Italic (Ctrl+I)'], ['strike', 's', 'Strikethrough'], ['heading', 'h', 'Heading'], ['list', 'ul', 'Bullet list'], ['list-ordered', 'ol', 'Numbered list'], ['list-todo', 'todo', 'Checklist'], ['quote', 'q', 'Quote'], ['code', 'code', 'Code'], ['link', 'link', 'Link (Ctrl+K)'], ['table', 'table', 'Table'], ['minus', 'hr', 'Divider'], ['image', 'img', 'Image'], ['calendar', 'date', 'Insert date']].map(([ic, a, t]) => `<button class="btn icon sm ghost" data-f="${a}" data-tip="${t}" data-tip-pos="bottom">${icon(ic)}</button>`).join('')}</div>
      <div class="ne-body ${S.mode}"><div class="ne-src"><input class="ne-title" id="ne-title" placeholder="Title" value="${attr(n.title || '')}"><textarea id="ne-ta" spellcheck="true" placeholder="Start writing… Markdown, - [ ] tasks, [[Wiki links]], | tables |">${esc(n.content || '')}</textarea></div><div class="ne-prev scroll"><div class="md" id="ne-md"></div><div id="ne-back"></div></div><div class="ne-toc scroll" id="ne-toc"></div></div>
      <div class="row" style="padding:5px 14px;border-top:1px solid var(--border);font-size:11.5px;gap:14px" id="ne-stats"></div>`;
    ta = $('#ne-ta', ed);
    $('#ne-mode', ed).appendChild(UI.seg([['edit', '', 'edit'], ['split', '', 'split'], ['preview', '', 'eye']], S.mode, (v) => { S.mode = v; Store.set('notes.mode', v); ed.querySelector('.ne-body').className = 'ne-body ' + v; preview(); }, 'sm'));
    const mark = () => { S.dirty = true; $('#ne-status', ed).textContent = 'Editing…'; clearTimeout(saveT); saveT = setTimeout(flush, 800); };
    ta.addEventListener('input', () => { mark(); preview(); });
    $('#ne-title', ed).addEventListener('input', mark); $('#ne-tags', ed).addEventListener('change', mark); $('#ne-nb', ed).addEventListener('change', mark);
    ta.addEventListener('keydown', keys);
    ta.addEventListener('scroll', () => { if (S.mode !== 'split') return; const p = ed.querySelector('.ne-prev'); p.scrollTop = (ta.scrollTop / Math.max(1, ta.scrollHeight - ta.clientHeight)) * (p.scrollHeight - p.clientHeight); });
    $('#ne-fmt', ed).onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) format(b.dataset.f); };
    $('#ne-pin', ed).onclick = async (e) => { S.cur.is_pinned = S.cur.is_pinned ? 0 : 1; e.currentTarget.classList.toggle('on', !!S.cur.is_pinned); await flush(true); };
    $('#ne-focus', ed).onclick = () => { S.focus = !S.focus; root.querySelector('.nt').classList.toggle('focus', S.focus); };
    $('#ne-more', ed).onclick = (e) => UI.menuAt(e.currentTarget, [
      { label: 'Export Markdown…', icon: 'download', fn: () => api('saveTextAs', (S.cur.title || 'note').replace(/[\\/:*?"<>|]+/g, '') + '.md', 'Markdown (*.md)', `# ${S.cur.title}\n\n${ta.value}`) },
      { label: 'Export HTML…', icon: 'download', fn: () => api('saveTextAs', (S.cur.title || 'note').replace(/[\\/:*?"<>|]+/g, '') + '.html', 'HTML (*.html)', `<!doctype html><meta charset="utf-8"><title>${esc(S.cur.title)}</title><style>body{font:16px/1.7 system-ui;max-width:760px;margin:40px auto;padding:0 20px}pre{background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto}code{background:#f4f4f5;padding:2px 4px;border-radius:4px}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px 10px}blockquote{border-left:3px solid #6366f1;margin:0;padding:4px 14px;color:#555}</style><h1>${esc(S.cur.title)}</h1>${Markdown.render(ta.value)}`) },
      { label: 'Copy as Markdown', icon: 'copy', fn: () => { copyText(ta.value); UI.toast('Copied', 'ok'); } },
      { label: 'Duplicate', icon: 'copy', fn: async () => { const r = await api('saveNoteFull', JSON.stringify({ ...S.cur, id: 0, title: S.cur.title + ' (copy)', content: ta.value })); await load(); open(r); } },
      { label: 'Convert checklist to tasks', icon: 'check-square', fn: async () => { const items = [...ta.value.matchAll(/^\s*[-*+]\s+\[ \]\s+(.+)$/gm)].map((m) => m[1].trim()).filter(Boolean); for (const t of items) await api('createTask', JSON.stringify({ ...PlannerKit.parseQuick(t), tags: 'from-notes', project: S.cur.notebook || '' })); UI.toast(`Created ${items.length} tasks in Planner`, 'ok'); } },
      '-', { label: S.cur.is_archived ? 'Unarchive' : 'Archive', icon: 'archive', fn: async () => { S.cur.is_archived = S.cur.is_archived ? 0 : 1; await flush(true); open(null); } },
      { label: 'Delete permanently', icon: 'trash', danger: true, fn: async () => { if (await UI.confirm(`Delete “${S.cur.title}” permanently?`, { danger: true, ok: 'Delete' })) { await api('deleteNote', S.cur.id); S.dirty = false; S.cur = null; await load(); open(null); } } },
    ]);
    preview(); stats();
  }
  function preview() {
    if (!S.cur || !ta) return; const prev = $('#ne-md', root); if (!prev) return;
    const { html, toc } = Markdown.renderFull(ta.value, { interactive: true }); prev.innerHTML = html;
    $('#ne-toc', root).innerHTML = toc.length ? `<div class="eyebrow" style="margin-bottom:8px">Outline</div>${toc.map((t) => `<a href="#" data-h="${t.id}" style="display:block;padding:3px 0 3px ${(t.level - 1) * 10}px;font-size:12px;color:var(--text-2)" class="truncate">${esc(t.text)}</a>`).join('')}` : '';
    const title = ($('#ne-title', root)?.value || '').trim(); const back = title ? S.notes.filter((n) => n.id !== S.cur.id && (n.content || '').includes(`[[${title}`)) : [];
    $('#ne-back', root).innerHTML = back.length ? `<div class="card pad" style="margin-top:28px"><div class="eyebrow" style="margin-bottom:8px">${icon('link', '', 12)} Linked from ${back.length} note${back.length > 1 ? 's' : ''}</div>${back.map((n) => `<a href="#" class="wikilink" data-wikilink="${attr(n.title)}" style="display:block;margin:4px 0">${esc(n.title)}</a>`).join('')}</div>` : '';
    stats();
  }
  function stats() { const t = ta?.value || ''; const w = words(t); const tasks = (t.match(/^\s*[-*+]\s+\[[ xX]\]/gm) || []).length; const done = (t.match(/^\s*[-*+]\s+\[[xX]\]/gm) || []).length; const el = $('#ne-stats', root); if (el) el.innerHTML = `<span class="faint">${fmt.num(w)} words</span><span class="faint">${fmt.num(t.length)} chars</span><span class="faint">${Math.max(1, Math.round(w / 230))} min read</span>${tasks ? `<span class="faint">${done}/${tasks} tasks</span>` : ''}<span class="grow"></span><span class="faint">Edited ${S.cur?.updated_at ? fmt.ago(String(S.cur.updated_at).replace(' ', 'T') + 'Z') : '—'}</span>`; }
  async function flush(force) {
    if (!S.cur || (!S.dirty && !force)) return; clearTimeout(saveT);
    const data = { ...S.cur, title: ($('#ne-title', root)?.value || '').trim() || 'Untitled', content: ta?.value ?? S.cur.content, tags: ($('#ne-tags', root)?.value || '').split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean).join(','), notebook: $('#ne-nb', root)?.value || S.cur.notebook || 'Inbox' };
    try { const r = await api('saveNoteFull', JSON.stringify(data)); S.cur = { ...S.cur, ...r }; S.dirty = false; const i = S.notes.findIndex((n) => n.id === r.id); i >= 0 ? (S.notes[i] = r) : S.notes.unshift(r); const st = $('#ne-status', root); if (st) st.textContent = 'Saved ' + fmt.time(new Date()); renderList(); renderSide(); stats(); }
    catch (e) { UI.toast('Save failed: ' + e.message, 'bad'); }
  }
  function wrapSel(before, after = before, placeholder = 'text') {
    const s = ta.selectionStart, e = ta.selectionEnd; const sel = ta.value.slice(s, e) || placeholder;
    ta.setRangeText(before + sel + after, s, e, 'select'); ta.selectionStart = s + before.length; ta.selectionEnd = s + before.length + sel.length; ta.focus(); ta.dispatchEvent(new Event('input'));
  }
  function linePrefix(prefix) {
    const s = ta.selectionStart, e = ta.selectionEnd; const start = ta.value.lastIndexOf('\n', s - 1) + 1; const block = ta.value.slice(start, e);
    const out = block.split('\n').map((l, i) => (typeof prefix === 'function' ? prefix(i) : prefix) + l.replace(/^(\s*)([-*+]\s+(\[[ xX]\]\s+)?|\d+\.\s+|>\s+|#{1,6}\s+)/, '$1')).join('\n');
    ta.setRangeText(out, start, e, 'end'); ta.focus(); ta.dispatchEvent(new Event('input'));
  }
  function format(f) {
    const ins = (t) => { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); ta.dispatchEvent(new Event('input')); };
    ({ b: () => wrapSel('**'), i: () => wrapSel('_'), s: () => wrapSel('~~'), code: () => (ta.value.slice(ta.selectionStart, ta.selectionEnd).includes('\n') ? wrapSel('```\n', '\n```', 'code') : wrapSel('`')), h: () => linePrefix('## '), ul: () => linePrefix('- '), ol: () => linePrefix((i) => `${i + 1}. `), todo: () => linePrefix('- [ ] '), q: () => linePrefix('> '), link: () => wrapSel('[', '](https://)', 'link text'), img: () => ins('![alt text](https://)'), hr: () => ins('\n\n---\n\n'), table: () => ins('\n| Column A | Column B | Column C |\n|---|---|---|\n|  |  |  |\n'), date: () => ins(fmt.date(new Date(), { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })) })[f]();
  }
  function keys(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); format('b'); }
    else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); format('i'); }
    else if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); format('link'); }
    else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); flush(true); }
    else if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; const ls = ta.value.lastIndexOf('\n', s - 1) + 1; if (e.shiftKey) { if (ta.value.slice(ls, ls + 2) === '  ') { ta.setRangeText('', ls, ls + 2, 'preserve'); ta.selectionStart = ta.selectionEnd = s - 2; } } else ta.setRangeText('  ', ls, ls, 'preserve'), (ta.selectionStart = ta.selectionEnd = s + 2); ta.dispatchEvent(new Event('input')); }
    else if (e.key === 'Enter' && !e.shiftKey) { // continue lists
      const s = ta.selectionStart; const ls = ta.value.lastIndexOf('\n', s - 1) + 1; const line = ta.value.slice(ls, s); const m = /^(\s*)([-*+]\s+\[[ xX]\]\s+|[-*+]\s+|(\d+)\.\s+|>\s+)/.exec(line);
      if (m) { e.preventDefault(); if (line.trim() === m[2].trim()) { ta.setRangeText('', ls, s, 'end'); } else { let next = m[2]; if (m[3]) next = `${+m[3] + 1}. `; if (/\[[xX]\]/.test(next)) next = next.replace(/\[[xX]\]/, '[ ]'); ta.setRangeText('\n' + m[1] + next, s, s, 'end'); } ta.dispatchEvent(new Event('input')); }
    }
  }
  async function newNote(tpl = 'Blank', title = '') {
    const nb = S.filter.kind === 'nb' ? S.filter.val : 'Inbox'; const tag = S.filter.kind === 'tag' ? S.filter.val : '';
    const r = await api('saveNoteFull', JSON.stringify({ id: 0, title: title || (tpl === 'Blank' ? 'Untitled' : tpl === 'Daily journal' ? fmt.date(new Date(), { year: 'numeric', month: 'short', day: 'numeric' }) : tpl), content: TEMPLATES[tpl](), notebook: nb, tags: tag }));
    S.notes.unshift(r); renderSide(); open(r); setTimeout(() => { const t = $('#ne-title', root); t?.focus(); t?.select(); }, 30);
  }

  App.register({
    id: 'notes', title: 'Notes & Markdown', navTitle: 'Notes', subtitle: 'Notebooks · tags · wiki-links', icon: 'file-text', group: 'Productivity',
    commands: [{ label: 'New note', icon: 'edit', run: () => App.go('notes', { new: true }) }, { label: 'New daily journal entry', icon: 'calendar', run: () => App.go('notes', { template: 'Daily journal' }) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .nt{display:grid;grid-template-columns:220px 300px minmax(0,1fr);height:100%;min-height:0}.nt.focus{grid-template-columns:0 0 minmax(0,1fr)}.nt.focus>.panel-col:not(:last-child){overflow:hidden;border:0}
        .nt-i{padding:11px 14px;border-bottom:1px solid var(--border);cursor:pointer;border-left:3px solid var(--nc,transparent)}.nt-i:hover{background:var(--hover)}.nt-i.on{background:var(--accent-soft)}
        .nb .i{color:var(--muted)}.ne-body{flex:1;display:grid;min-height:0}.ne-body.split{grid-template-columns:1fr 1fr}.ne-body.edit{grid-template-columns:1fr 0 0}.ne-body.preview{grid-template-columns:0 1fr 200px}
        .ne-body.edit .ne-prev,.ne-body.edit .ne-toc,.ne-body.split .ne-toc,.ne-body.preview .ne-src{display:none}
        .ne-src{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--border)}.ne-title{border:0;outline:0;background:none;font-size:24px;font-weight:700;letter-spacing:-.02em;padding:18px 26px 6px}
        #ne-ta{flex:1;border:0;outline:0;resize:none;background:none;padding:8px 26px 40px;font:13.5px/1.75 var(--font-mono);color:var(--text);tab-size:2}
        .ne-prev{padding:22px 30px 60px;min-height:0}.ne-toc{padding:20px 14px;border-left:1px solid var(--border)}
        .callout{border-left-color:var(--info)!important}.callout b{display:block;font-size:11px;letter-spacing:.06em;margin-bottom:4px}
      </style>
      <div class="nt"><div class="panel-col"><div style="padding:12px"><button class="btn primary" id="nt-new" style="width:100%">${icon('plus')}New note</button></div><div class="scroll grow" id="nt-side"></div></div>
        <div class="panel-col"><div class="toolbar" style="flex-direction:column;align-items:stretch;gap:8px"><div class="input-icon">${icon('search')}<input class="input sm" id="nt-q" placeholder="Search notes…"></div><div class="row between"><span class="faint" id="nt-count" style="font-size:11.5px"></span><select class="select sm" id="nt-sort" style="width:130px"><option value="updated">Last edited</option><option value="created">Created</option><option value="title">Title</option></select></div></div><div class="scroll grow" id="nt-list"></div></div>
        <div class="panel-col" id="nt-editor" style="min-width:0"></div></div>`;
      $('#nt-new', el).onclick = (e) => UI.menuAt(e.currentTarget, Object.keys(TEMPLATES).map((t) => ({ label: t, icon: t === 'Blank' ? 'file' : 'file-text', fn: () => newNote(t) })));
      $('#nt-q', el).oninput = debounce((e) => { S.q = e.target.value; renderList(); }, 120);
      $('#nt-sort', el).onchange = (e) => { S.sort = e.target.value; renderList(); };
      $('#nt-side', el).onclick = async (e) => {
        if (e.target.closest('#nb-add')) { const n = await UI.prompt('New notebook name'); if (n) { S.filter = { kind: 'nb', val: n.trim() }; newNote('Blank'); } return; }
        const it = e.target.closest('[data-k]'); if (it) { S.filter = { kind: it.dataset.k, val: it.dataset.v || '' }; renderSide(); renderList(); }
      };
      $('#nt-side', el).oncontextmenu = (e) => { const it = e.target.closest('[data-k="nb"]'); if (!it) return; e.preventDefault(); const nb = it.dataset.v; UI.menu(e.clientX, e.clientY, [{ label: 'Rename notebook', icon: 'edit', fn: async () => { const n = await UI.prompt('Rename notebook', nb); if (!n || n === nb) return; for (const x of S.notes.filter((y) => (y.notebook || 'Inbox') === nb)) await api('saveNoteFull', JSON.stringify({ ...x, notebook: n })); await load(); } }]); };
      $('#nt-list', el).onclick = (e) => { if (e.target.closest('#nt-empty-new')) return newNote(); const it = e.target.closest('[data-id]'); if (it) open(S.notes.find((n) => n.id === +it.dataset.id)); };
      el.addEventListener('click', async (e) => {
        const wl = e.target.closest('[data-wikilink]'); if (wl) { e.preventDefault(); const t = wl.dataset.wikilink.trim(); const n = S.notes.find((x) => x.title.toLowerCase() === t.toLowerCase()); if (n) open(n); else if (await UI.confirm(`Create a new note “${t}”?`, { title: 'Note not found', ok: 'Create' })) newNote('Blank', t); return; }
        const hd = e.target.closest('[data-h]'); if (hd) { e.preventDefault(); $('#ne-md', root).querySelector('#' + CSS.escape(hd.dataset.h))?.scrollIntoView({ behavior: 'smooth' }); return; }
        const a = e.target.closest('.md a[href^="http"]'); if (a) { e.preventDefault(); App.go('browser', { url: a.href }); }
      });
      el.addEventListener('change', (e) => { const cb = e.target.closest('#ne-md input[data-task]'); if (cb && ta) { ta.value = Markdown.toggleTask(ta.value, +cb.dataset.task); ta.dispatchEvent(new Event('input')); } });
      document.addEventListener('keydown', (e) => { if (App.current !== 'notes') return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); } });
      window.addEventListener('beforeunload', () => flush());
      await load(); open(filtered()[0] || null);
    },
    show(p) { if (p && p.new) newNote(); else if (p && p.template) newNote(p.template); else if (p && p.open) { const n = S.notes.find((x) => x.id === +p.open); if (n) open(n); } },
    hide() { flush(); },
  });
})();
