/* Task Planner — Kanban, smart list, Eisenhower matrix, day timeline, insights; NL quick-add, subtasks, recurrence, focus sessions. */
(function () {
  'use strict';
  const COLS = [['Backlog', 'Backlog', 'inbox'], ['InProgress', 'In progress', 'activity'], ['Review', 'Review', 'eye'], ['Completed', 'Done', 'check-circle']];
  const PRI = { Critical: ['#ef4444', 0], High: ['#f97316', 1], Medium: ['#eab308', 2], Low: ['#64748b', 3] };
  const QUAD = [['Urgent_Important', 'Do first', 'Urgent & important', '#ef4444'], ['NotUrgent_Important', 'Schedule', 'Important, not urgent', '#3b82f6'], ['Urgent_NotImportant', 'Delegate', 'Urgent, not important', '#f59e0b'], ['Neither', 'Eliminate', 'Neither', '#64748b']];
  const S = { tasks: [], view: 'board', q: '', project: '', showDone: true, day: fmt.iso(), blocks: [] };
  let root;
  const parseSub = (t) => { try { const v = JSON.parse(t.subtasks || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const today = () => fmt.iso();
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return fmt.iso(d); };

  // --------------------------------------------------------------- natural language quick add
  function parseQuick(text) {
    let t = ' ' + text + ' '; const out = { status: 'Backlog', priority: 'Medium', eisenhower: 'NotUrgent_Important' };
    const take = (re, fn) => { const m = re.exec(t); if (m) { fn(m); t = t.replace(m[0], ' '); } };
    take(/\s!(critical|crit|urgent|p1)\b/i, () => (out.priority = 'Critical')); take(/\s!(high|p2)\b/i, () => (out.priority = 'High')); take(/\s!(med|medium|p3)\b/i, () => (out.priority = 'Medium')); take(/\s!(low|p4)\b/i, () => (out.priority = 'Low'));
    const tags = []; let m; while ((m = /\s#([\w-]+)/.exec(t))) { tags.push(m[1]); t = t.replace(m[0], ' '); } if (tags.length) out.tags = tags.join(',');
    take(/\s[+@]([\w-]+)/, (x) => (out.project = x[1]));
    take(/\s~(\d+)\s*(p|pomo|pomodoros?)?\b/i, (x) => (out.estimated_pomodoros = +x[1]));
    take(/\severy\s+(day|weekday|week|month)\b/i, (x) => (out.recurrence = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly' }[x[1].toLowerCase()]));
    take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, (x) => { let hh = +x[1] % 12; if (/pm/i.test(x[3])) hh += 12; out.due_time = `${String(hh).padStart(2, '0')}:${x[2] || '00'}`; });
    take(/\s(?:at\s+)([01]?\d|2[0-3]):([0-5]\d)\b/, (x) => (out.due_time = `${x[1].padStart(2, '0')}:${x[2]}`));
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    take(/\s(today|tonight)\b/i, () => (out.due_date = today())); take(/\s(tomorrow|tmrw|tmr)\b/i, () => (out.due_date = addDays(today(), 1)));
    take(/\snext week\b/i, () => (out.due_date = addDays(today(), 7))); take(/\sin\s+(\d+)\s+days?\b/i, (x) => (out.due_date = addDays(today(), +x[1])));
    take(/\s(?:on\s+|next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i, (x) => { const want = days.indexOf(x[1].toLowerCase().slice(0, 3)); const d = new Date(); let n = (want - d.getDay() + 7) % 7 || 7; out.due_date = addDays(today(), n); });
    take(/\s(\d{4}-\d{2}-\d{2})\b/, (x) => (out.due_date = x[1]));
    take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, (x) => { const y = x[3] ? (x[3].length === 2 ? '20' + x[3] : x[3]) : new Date().getFullYear(); out.due_date = `${y}-${String(x[2]).padStart(2, '0')}-${String(x[1]).padStart(2, '0')}`; });
    take(/\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/i, (x) => { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(x[1].toLowerCase().slice(0, 3)) / 3 + 1; let y = new Date().getFullYear(); const iso = `${y}-${String(mo).padStart(2, '0')}-${String(x[2]).padStart(2, '0')}`; out.due_date = iso < today() ? `${y + 1}${iso.slice(4)}` : iso; });
    out.title = t.replace(/\s+/g, ' ').trim() || 'Untitled task';
    if (out.priority === 'Critical' || (out.due_date && out.due_date <= addDays(today(), 1))) out.eisenhower = out.priority === 'Low' ? 'Urgent_NotImportant' : 'Urgent_Important';
    if (!out.due_date) out.due_date = '';
    return out;
  }

  // --------------------------------------------------------------- data
  async function load() { S.tasks = await api('listTasks', '', '').catch(() => []); render(); App.refreshBadges(); }
  async function save(t) { const r = await api('createTask', JSON.stringify(t)); const i = S.tasks.findIndex((x) => x.id === r.id); i >= 0 ? (S.tasks[i] = r) : S.tasks.unshift(r); return r; }
  async function setStatus(t, status) {
    const was = t.status; t.status = status; await api('updateTaskStatus', t.id, status);
    if (status === 'Completed' && was !== 'Completed') { t.completed_at = new Date().toISOString(); if (t.recurrence && t.recurrence !== 'none' && t.due_date) spawnNext(t); App.chime('soft', 0.25); }
    render();
  }
  async function spawnNext(t) {
    let d = new Date(t.due_date + 'T12:00'); const r = t.recurrence;
    if (r === 'daily') d.setDate(d.getDate() + 1); else if (r === 'weekly') d.setDate(d.getDate() + 7); else if (r === 'monthly') d.setMonth(d.getMonth() + 1); else if (r === 'weekdays') { do d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay())); }
    const { id, completed_at, created_at, ...rest } = t; const subs = parseSub(t).map((s) => ({ ...s, done: false }));
    await save({ ...rest, status: 'Backlog', due_date: fmt.iso(d), completed_pomodoros: 0, progress_percent: 0, subtasks: JSON.stringify(subs) });
    UI.toast(`Next “${t.title}” scheduled for ${fmt.date(d)}`, 'info'); render();
  }
  const filtered = () => { const q = S.q.toLowerCase(); return S.tasks.filter((t) => (!q || (t.title + ' ' + (t.description || '') + ' ' + (t.tags || '') + ' ' + (t.project || '')).toLowerCase().includes(q)) && (!S.project || t.project === S.project) && (S.showDone || t.status !== 'Completed')); };

  // --------------------------------------------------------------- card
  function card(t) {
    const subs = parseSub(t); const done = subs.filter((s) => s.done).length; const od = t.status !== 'Completed' && t.due_date && t.due_date < today();
    const dueLbl = t.due_date ? (t.due_date === today() ? 'Today' : t.due_date === addDays(today(), 1) ? 'Tomorrow' : fmt.date(t.due_date + 'T12:00', { month: 'short', day: 'numeric' })) + (t.due_time ? ' ' + t.due_time : '') : '';
    return `<div class="tk-card ${t.status === 'Completed' ? 'done' : ''}" draggable="true" data-id="${t.id}" style="--pc:${PRI[t.priority]?.[0] || '#64748b'}">
      <div class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" class="cb" data-check="${t.id}" ${t.status === 'Completed' ? 'checked' : ''} style="margin-top:2px"><div class="grow" style="min-width:0"><div class="tkc-title">${esc(t.title)}</div>
      ${t.description ? `<div class="faint clamp2" style="font-size:12px;margin-top:2px">${esc(stripHtml(Markdown.render(t.description)))}</div>` : ''}</div></div>
      <div class="row wrap" style="gap:5px;margin-top:8px">${dueLbl ? `<span class="badge ${od ? 'bad' : t.due_date === today() ? 'acc' : ''}">${icon('calendar', '', 11)}${esc(dueLbl)}</span>` : ''}${t.project ? `<span class="badge info">${esc(t.project)}</span>` : ''}${(t.tags || '').split(',').filter(Boolean).slice(0, 3).map((g) => `<span class="badge">#${esc(g.trim())}</span>`).join('')}
      ${subs.length ? `<span class="badge ${done === subs.length ? 'ok' : ''}">${icon('list-todo', '', 11)}${done}/${subs.length}</span>` : ''}${t.estimated_pomodoros > 1 || t.completed_pomodoros ? `<span class="badge">${icon('timer', '', 11)}${t.completed_pomodoros || 0}/${t.estimated_pomodoros}</span>` : ''}${t.recurrence && t.recurrence !== 'none' ? `<span class="badge">${icon('repeat', '', 11)}</span>` : ''}</div></div>`;
  }

  // --------------------------------------------------------------- views
  function board() {
    const ts = filtered(); const body = $('#pl-body', root);
    body.innerHTML = `<div class="kb">${COLS.map(([k, l, ic]) => { const list = ts.filter((t) => t.status === k).sort((a, b) => (PRI[a.priority]?.[1] ?? 9) - (PRI[b.priority]?.[1] ?? 9) || (a.due_date || '9').localeCompare(b.due_date || '9')); return `<div class="kb-col" data-col="${k}"><div class="kb-h"><span class="row" style="gap:7px">${icon(ic)}<b>${l}</b><span class="badge">${list.length}</span></span><button class="btn icon sm ghost" data-addcol="${k}">${icon('plus')}</button></div><div class="kb-list">${list.map(card).join('') || `<div class="kb-empty">Drop tasks here</div>`}</div></div>`; }).join('')}</div>`;
    dnd(body, '.kb-col', 'col', async (t, col) => { if (t.status !== col) { await setStatus(t, col); } });
  }
  function dnd(body, zoneSel, attrName, onDrop) {
    body.addEventListener('dragstart', (e) => { const c = e.target.closest('.tk-card'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('dragging'); } });
    body.addEventListener('dragend', (e) => e.target.closest('.tk-card')?.classList.remove('dragging'));
    body.querySelectorAll(zoneSel).forEach((z) => {
      z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('over'); });
      z.addEventListener('dragleave', () => z.classList.remove('over'));
      z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('over'); const t = S.tasks.find((x) => x.id === +e.dataTransfer.getData('text/plain')); if (t) onDrop(t, z.dataset[attrName]); });
    });
  }
  function list() {
    const ts = filtered(); const t0 = today(), t1 = addDays(t0, 1), w = addDays(t0, 7);
    const groups = [['Overdue', (t) => t.status !== 'Completed' && t.due_date && t.due_date < t0, 'bad'], ['Today', (t) => t.status !== 'Completed' && t.due_date === t0, 'acc'], ['Tomorrow', (t) => t.status !== 'Completed' && t.due_date === t1, ''], ['Next 7 days', (t) => t.status !== 'Completed' && t.due_date > t1 && t.due_date <= w, ''], ['Later', (t) => t.status !== 'Completed' && t.due_date > w, ''], ['No date', (t) => t.status !== 'Completed' && !t.due_date, ''], ['Completed', (t) => t.status === 'Completed', 'ok']];
    $('#pl-body', root).innerHTML = `<div class="page" style="padding-top:14px">${groups.map(([g, fn, cls]) => { const items = ts.filter(fn).sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '') || (PRI[a.priority]?.[1] ?? 9) - (PRI[b.priority]?.[1] ?? 9)); if (!items.length) return ''; return `<div class="row" style="gap:8px;margin:16px 0 8px"><span class="h3">${g}</span><span class="badge ${cls}">${items.length}</span></div><div class="card">${items.slice(0, g === 'Completed' ? 30 : 500).map((t) => `<div class="li" data-id="${t.id}" style="gap:12px"><input type="checkbox" class="cb" data-check="${t.id}" ${t.status === 'Completed' ? 'checked' : ''}><span style="width:4px;height:22px;border-radius:3px;background:${PRI[t.priority]?.[0]}"></span><div class="grow" style="min-width:0"><div class="truncate" style="${t.status === 'Completed' ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(t.title)}</div><div class="sub">${[t.project, COLS.find((c) => c[0] === t.status)?.[1], (t.tags || '').split(',').filter(Boolean).map((x) => '#' + x.trim()).join(' ')].filter(Boolean).map(esc).join(' · ')}</div></div><span class="faint" style="font-size:12px">${t.due_date ? fmt.date(t.due_date + 'T12:00') + (t.due_time ? ' ' + t.due_time : '') : ''}</span><span class="badge" style="color:${PRI[t.priority]?.[0]}">${esc(t.priority)}</span></div>`).join('')}</div>`; }).join('') || UI.empty('check-circle', 'No tasks', 'Add one with the quick-add bar above.')}</div>`;
  }
  function matrix() {
    const ts = filtered().filter((t) => t.status !== 'Completed');
    $('#pl-body', root).innerHTML = `<div class="mx">${QUAD.map(([k, l, sub, col]) => { const items = ts.filter((t) => (t.eisenhower || 'NotUrgent_Important') === k); return `<div class="mx-q" data-q="${k}" style="--qc:${col}"><div class="row between" style="margin-bottom:10px"><div><div class="h3" style="color:${col}">${l}</div><div class="faint" style="font-size:11.5px">${sub}</div></div><span class="badge">${items.length}</span></div><div class="kb-list">${items.map(card).join('') || '<div class="kb-empty">Drag tasks here</div>'}</div></div>`; }).join('')}</div>`;
    dnd($('#pl-body', root), '.mx-q', 'q', async (t, q) => { t.eisenhower = q; await save(t); render(); });
  }
  async function timeline() {
    S.blocks = await api('listScheduleBlocks', S.day).catch(() => []);
    const dayTasks = S.tasks.filter((t) => t.due_date === S.day && t.status !== 'Completed');
    const H0 = 6, H1 = 24, PX = 56; const now = new Date(); const isToday = S.day === today();
    $('#pl-body', root).innerHTML = `<div class="split" style="grid-template-columns:minmax(0,1fr) 300px"><div class="col" style="min-height:0"><div class="toolbar"><button class="btn icon sm" data-dd="-1">${icon('chevron-left')}</button><b>${fmt.date(S.day + 'T12:00', { weekday: 'long', month: 'long', day: 'numeric' })}</b><button class="btn icon sm" data-dd="1">${icon('chevron-right')}</button><button class="btn sm" data-dd="0">Today</button><span class="faint" style="font-size:12px">Drag on the timeline to block time · drag tasks from the right</span></div>
      <div class="scroll grow"><div class="tl" style="height:${(H1 - H0) * PX}px">${Array.from({ length: H1 - H0 }, (_, i) => `<div class="tl-h" style="top:${i * PX}px"><span>${String(H0 + i).padStart(2, '0')}:00</span></div>`).join('')}
      ${S.blocks.map((b) => { const [sh, sm] = b.start_time.split(':').map(Number), [eh, em] = b.end_time.split(':').map(Number); const top = ((sh + sm / 60) - H0) * PX, hh = Math.max(18, ((eh + em / 60) - (sh + sm / 60)) * PX); return `<div class="tl-b" style="top:${top}px;height:${hh}px;background:${b.color}22;border-left-color:${b.color}"><b>${esc(b.title)}</b><span>${b.start_time}–${b.end_time} · ${esc(b.category)}</span><button class="btn icon sm ghost" data-delb="${b.id}">${icon('x')}</button></div>`; }).join('')}
      ${isToday ? `<div class="tl-now" style="top:${((now.getHours() + now.getMinutes() / 60) - H0) * PX}px"></div>` : ''}<div class="tl-sel hidden"></div></div></div></div>
      <div class="panel-col" style="border-left:1px solid var(--border)"><div class="card-h"><div class="title">${icon('check-square')}Due this day</div></div><div class="scroll grow" style="padding:10px">${dayTasks.map((t) => `<div class="tk-card" draggable="true" data-id="${t.id}" style="--pc:${PRI[t.priority][0]}"><div class="tkc-title">${esc(t.title)}</div></div>`).join('') || '<div class="faint" style="padding:10px">Nothing due.</div>'}
      <div class="eyebrow" style="margin:14px 0 6px">Unscheduled & open</div>${S.tasks.filter((t) => t.status !== 'Completed' && !t.due_date).slice(0, 15).map((t) => `<div class="tk-card" draggable="true" data-id="${t.id}" style="--pc:${PRI[t.priority][0]}"><div class="tkc-title">${esc(t.title)}</div></div>`).join('')}</div></div></div>`;
    const tl = $('.tl', root); const sel = $('.tl-sel', root); let start = null;
    const yToTime = (y) => { const h = H0 + Math.round((y / PX) * 4) / 4; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`; };
    tl.addEventListener('mousedown', (e) => { if (e.target.closest('.tl-b')) return; const r = tl.getBoundingClientRect(); start = e.clientY - r.top; sel.classList.remove('hidden'); sel.style.top = start + 'px'; sel.style.height = '0px'; });
    tl.addEventListener('mousemove', (e) => { if (start == null) return; const r = tl.getBoundingClientRect(); const y = e.clientY - r.top; sel.style.top = Math.min(start, y) + 'px'; sel.style.height = Math.abs(y - start) + 'px'; sel.textContent = `${yToTime(Math.min(start, y))} – ${yToTime(Math.max(start, y))}`; });
    tl.addEventListener('mouseup', async (e) => { if (start == null) return; const r = tl.getBoundingClientRect(); const y = e.clientY - r.top; const a = yToTime(Math.min(start, y)), b = yToTime(Math.max(start, y) + (Math.abs(y - start) < 10 ? PX : 0)); start = null; sel.classList.add('hidden'); blockModal(a, b); });
    tl.addEventListener('dragover', (e) => e.preventDefault());
    tl.addEventListener('drop', async (e) => { e.preventDefault(); const t = S.tasks.find((x) => x.id === +e.dataTransfer.getData('text/plain')); if (!t) return; const r = tl.getBoundingClientRect(); const a = yToTime(e.clientY - r.top); const [h0, m0] = a.split(':').map(Number); const dur = Math.max(1, t.estimated_pomodoros || 1) * 30; const endM = h0 * 60 + m0 + dur; await api('addScheduleBlock', S.day, a, `${String(Math.floor(endM / 60)).padStart(2, '0')}:${String(endM % 60).padStart(2, '0')}`, t.title, 'Task', PRI[t.priority][0]); if (!t.due_date) { t.due_date = S.day; await save(t); } timeline(); });
    $('#pl-body', root).querySelectorAll('[data-dd]').forEach((b) => (b.onclick = () => { S.day = +b.dataset.dd === 0 ? today() : addDays(S.day, +b.dataset.dd); timeline(); }));
    $('#pl-body', root).querySelectorAll('[data-delb]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); await api('deleteScheduleBlock', +b.dataset.delb); timeline(); }));
  }
  async function blockModal(a, b) {
    const r = await UI.formModal({ title: 'Block time', icon: 'clock', fields: [{ key: 'title', label: 'Title', span: 2, autofocus: true }, { key: 'start', label: 'Start', type: 'time', value: a }, { key: 'end', label: 'End', type: 'time', value: b }, { key: 'category', label: 'Category', type: 'select', options: ['Focus', 'Meeting', 'Break', 'Admin', 'Learning', 'Personal', 'Exercise'] }, { key: 'color', label: 'Color', type: 'color', value: '#8b5cf6', span: 2 }] });
    if (!r || !r.title) return; await api('addScheduleBlock', S.day, r.start, r.end, r.title, r.category, r.color); timeline();
  }
  function insights() {
    const all = S.tasks; const done = all.filter((t) => t.status === 'Completed'); const open = all.length - done.length; const od = all.filter((t) => t.status !== 'Completed' && t.due_date && t.due_date < today()).length;
    const days = Array.from({ length: 21 }, (_, i) => addDays(today(), i - 20)); const perDay = days.map((d) => done.filter((t) => (t.completed_at || '').slice(0, 10) === d).length); const created = days.map((d) => all.filter((t) => (t.created_at || '').slice(0, 10) === d).length);
    const byPri = Object.keys(PRI).map((p) => ({ label: p, value: all.filter((t) => t.priority === p && t.status !== 'Completed').length, color: PRI[p][0] }));
    const projects = {}; all.forEach((t) => { const p = t.project || 'No project'; projects[p] = projects[p] || { open: 0, done: 0 }; t.status === 'Completed' ? projects[p].done++ : projects[p].open++; });
    const poms = all.reduce((a, t) => a + (t.completed_pomodoros || 0), 0); const streak = (() => { let n = 0; for (let i = days.length - 1; i >= 0; i--) { if (perDay[i] > 0) n++; else if (i < days.length - 1) break; } return n; })();
    $('#pl-body', root).innerHTML = `<div class="page"><div class="grid g4">${[['Open tasks', open, ''], ['Completed', done.length, 'ok'], ['Overdue', od, od ? 'bad' : ''], ['Focus sessions', poms, 'accent'], ['Completion rate', all.length ? Math.round(done.length / all.length * 100) + '%' : '—', ''], ['Done this week', perDay.slice(-7).reduce((a, b) => a + b, 0), ''], ['Daily streak', streak + ' d', streak ? 'warn' : ''], ['Projects', Object.keys(projects).length, '']].map(([l, v, c]) => `<div class="card pad stat"><div class="v ${c}">${v}</div><div class="l">${l}</div></div>`).join('')}</div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);margin-top:14px"><div class="card"><div class="card-h"><div class="title">${icon('bar-chart')}Throughput · last 21 days</div></div><div class="card-b" id="pl-chart"></div></div><div class="card"><div class="card-h"><div class="title">${icon('pie-chart')}Open by priority</div></div><div class="card-b row" style="gap:16px">${Charts.donut(byPri, { label: String(open), sub: 'open' })}<div class="col" style="gap:6px">${byPri.map((p) => `<span class="row" style="gap:6px;font-size:12px"><i style="width:9px;height:9px;border-radius:3px;background:${p.color}"></i>${p.label} <b>${p.value}</b></span>`).join('')}</div></div></div></div>
      <div class="card" style="margin-top:14px"><div class="card-h"><div class="title">${icon('briefcase')}Projects</div></div><div class="card-b">${Charts.bars(Object.entries(projects).map(([k, v]) => ({ label: k, value: v.open + v.done })).sort((a, b) => b.value - a.value).slice(0, 12), { fmtV: (v) => v + ' tasks', labelW: 150 })}</div></div></div>`;
    Charts.line($('#pl-chart', root), { labels: days, series: [{ name: 'Completed', values: perDay, color: '#22c55e', type: 'bar', opacity: .8 }, { name: 'Created', values: created, color: '#818cf8' }], height: 220, yFmt: (v) => Math.round(v), xFmt: (d) => fmt.date(d + 'T12:00', { month: 'short', day: 'numeric' }), xTicks: 7 });
  }
  function render() {
    if (!root) return;
    const projects = [...new Set(S.tasks.map((t) => t.project).filter(Boolean))].sort();
    const sel = $('#pl-proj', root); const cur = S.project; sel.innerHTML = `<option value="">All projects</option>${projects.map((p) => `<option ${p === cur ? 'selected' : ''}>${esc(p)}</option>`).join('')}`;
    const od = S.tasks.filter((t) => t.status !== 'Completed' && t.due_date && t.due_date < today()).length; const td = S.tasks.filter((t) => t.status !== 'Completed' && t.due_date === today()).length;
    $('#pl-sum', root).innerHTML = `${td} due today${od ? ` · <span class="bad">${od} overdue</span>` : ''} · ${S.tasks.filter((t) => t.status !== 'Completed').length} open`;
    ({ board, list, matrix, timeline, insights })[S.view]();
  }

  // --------------------------------------------------------------- editor drawer
  function editor(t) {
    t = t ? { ...t } : { title: '', status: 'Backlog', priority: 'Medium', eisenhower: 'NotUrgent_Important', due_date: '', estimated_pomodoros: 1, completed_pomodoros: 0, subtasks: '[]', recurrence: 'none' };
    let subs = parseSub(t);
    const back = h(`<div class="modal-back" style="place-items:stretch end;padding:0"><div class="drawer"><div class="modal-h"><div class="h2">${icon('check-square')}${t.id ? 'Edit task' : 'New task'}</div><div class="row">${t.id ? `<button class="btn icon sm ghost" data-a="focus" data-tip="Start focus session" data-tip-pos="bottom">${icon('timer')}</button><button class="btn icon sm ghost" data-a="dup" data-tip="Duplicate" data-tip-pos="bottom">${icon('copy')}</button><button class="btn icon sm ghost" data-a="del" data-tip="Delete" data-tip-pos="bottom">${icon('trash')}</button>` : ''}<button class="btn icon sm ghost" data-a="x">${icon('x')}</button></div></div>
      <div class="modal-b col" style="gap:14px"><input class="input" id="te-title" style="font-size:17px;font-weight:600;height:44px" placeholder="Task title" value="${attr(t.title)}">
      <div class="grid g2" style="gap:10px"><div class="field"><label>Status</label><select class="select" id="te-status">${COLS.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Priority</label><select class="select" id="te-pri">${Object.keys(PRI).map((p) => `<option ${t.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div class="field"><label>Due date</label><input type="date" class="input" id="te-due" value="${attr(t.due_date || '')}"></div><div class="field"><label>Time</label><input type="time" class="input" id="te-time" value="${attr(t.due_time || '')}"></div>
      <div class="field"><label>Project</label><input class="input" id="te-proj" list="te-projs" value="${attr(t.project || '')}"><datalist id="te-projs">${[...new Set(S.tasks.map((x) => x.project).filter(Boolean))].map((p) => `<option value="${attr(p)}">`).join('')}</datalist></div><div class="field"><label>Tags (comma separated)</label><input class="input" id="te-tags" value="${attr(t.tags || '')}"></div>
      <div class="field"><label>Eisenhower quadrant</label><select class="select" id="te-q">${QUAD.map(([k, l, s]) => `<option value="${k}" ${t.eisenhower === k ? 'selected' : ''}>${l} — ${s}</option>`).join('')}</select></div><div class="field"><label>Repeat</label><select class="select" id="te-rec">${[['none', 'Does not repeat'], ['daily', 'Daily'], ['weekdays', 'Every weekday'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([v, l]) => `<option value="${v}" ${(t.recurrence || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Focus sessions (estimate)</label><input type="number" min="1" max="40" class="input" id="te-est" value="${t.estimated_pomodoros || 1}"></div><div class="field"><label>Completed sessions</label><input type="number" min="0" max="99" class="input" id="te-done" value="${t.completed_pomodoros || 0}"></div></div>
      <div class="field"><label>Checklist <span class="faint" id="te-subp"></span></label><div id="te-subs" class="col" style="gap:4px"></div><div class="row" style="gap:6px;margin-top:4px"><input class="input sm grow" id="te-newsub" placeholder="Add a step and press Enter"></div></div>
      <div class="field"><label>Notes (Markdown)</label><textarea class="textarea mono" id="te-desc" rows="7" style="font-size:12.5px">${esc(t.description || '')}</textarea></div>
      ${t.id ? `<div class="faint" style="font-size:11.5px">Created ${fmt.dt((t.created_at || '').replace(' ', 'T'))}${t.completed_at ? ' · Completed ' + fmt.dt(String(t.completed_at).replace(' ', 'T')) : ''}</div>` : ''}</div>
      <div class="modal-f"><button class="btn" data-a="x">Cancel</button><button class="btn primary" data-a="save">${icon('save')}Save task</button></div></div></div>`);
    const drawSubs = () => { const done = subs.filter((s) => s.done).length; back.querySelector('#te-subp').textContent = subs.length ? `${done}/${subs.length}` : ''; back.querySelector('#te-subs').innerHTML = subs.map((s, i) => `<div class="row sub-i" draggable="true" data-id="${i}" style="gap:8px;padding:4px 6px;border-radius:8px;background:var(--surface-2)"><span class="faint" style="cursor:grab">${icon('menu', '', 13)}</span><input type="checkbox" class="cb" data-si="${i}" ${s.done ? 'checked' : ''}><input class="input sm grow" data-st="${i}" value="${attr(s.t)}" style="border-color:transparent;background:transparent;${s.done ? 'text-decoration:line-through;color:var(--muted)' : ''}"><button class="btn icon sm ghost" data-sd="${i}">${icon('x')}</button></div>`).join(''); };
    drawSubs(); UI.sortable(back.querySelector('#te-subs'), '.sub-i', (ids) => { subs = ids.map((i) => subs[+i]); drawSubs(); });
    back.querySelector('#te-subs').addEventListener('change', (e) => { if (e.target.dataset.si) { subs[+e.target.dataset.si].done = e.target.checked; drawSubs(); } });
    back.querySelector('#te-subs').addEventListener('input', (e) => { if (e.target.dataset.st) subs[+e.target.dataset.st].t = e.target.value; });
    back.querySelector('#te-subs').addEventListener('click', (e) => { const d = e.target.closest('[data-sd]'); if (d) { subs.splice(+d.dataset.sd, 1); drawSubs(); } });
    back.querySelector('#te-newsub').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) { subs.push({ t: e.target.value.trim(), done: false }); e.target.value = ''; drawSubs(); } });
    const close = () => { back.remove(); UI.overlay(-1); document.removeEventListener('keydown', key, true); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') doSave(); };
    const doSave = async () => {
      const v = (id) => back.querySelector(id).value; const title = v('#te-title').trim(); if (!title) { back.querySelector('#te-title').focus(); return; }
      const out = { ...t, title, status: v('#te-status'), priority: v('#te-pri'), due_date: v('#te-due'), due_time: v('#te-time'), project: v('#te-proj').trim(), tags: v('#te-tags').split(',').map((x) => x.trim()).filter(Boolean).join(','), eisenhower: v('#te-q'), recurrence: v('#te-rec'), estimated_pomodoros: +v('#te-est') || 1, completed_pomodoros: +v('#te-done') || 0, description: v('#te-desc'), subtasks: JSON.stringify(subs), progress_percent: subs.length ? Math.round(subs.filter((s) => s.done).length / subs.length * 100) : (v('#te-status') === 'Completed' ? 100 : 0) };
      const wasDone = t.status === 'Completed'; const r = await save(out); if (!wasDone && out.status === 'Completed' && out.recurrence !== 'none' && out.due_date) spawnNext(r);
      close(); render(); UI.toast(t.id ? 'Task updated' : 'Task created', 'ok');
    };
    back.addEventListener('click', async (e) => {
      if (e.target === back) return close();
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'x') close(); if (a === 'save') doSave();
      if (a === 'del' && await UI.confirm(`Delete “${t.title}”?`, { danger: true, ok: 'Delete' })) { await api('deleteTask', t.id); S.tasks = S.tasks.filter((x) => x.id !== t.id); close(); render(); }
      if (a === 'dup') { const { id, ...rest } = t; await save({ ...rest, title: t.title + ' (copy)', status: 'Backlog' }); close(); render(); }
      if (a === 'focus') { close(); focus(t); }
    });
    document.addEventListener('keydown', key, true);
    $('#overlay-root').appendChild(back); UI.overlay(1); setTimeout(() => back.querySelector('#te-title').focus(), 50);
  }

  // --------------------------------------------------------------- focus session
  function focus(t) {
    const mins = (Store.get('clock.pomodoro') || {}).work || 25; let left = mins * 60, running = true, last = Date.now();
    const m = UI.modal({ title: 'Focus session', icon: 'timer', body: `<div class="col" style="align-items:center;gap:10px;padding:10px 0"><div class="faint">${esc(t.title)}</div><div id="fc-t" class="mono" style="font-size:64px;font-weight:600;letter-spacing:-.02em">${fmt.dur(left)}</div><div class="progress" style="width:100%;height:8px"><i id="fc-p" style="width:0"></i></div><div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="fc-pause">${icon('pause')}Pause</button><button class="btn primary" id="fc-done">${icon('check')}Log session</button></div></div>`, onClose: () => clearInterval(iv) });
    const iv = setInterval(async () => { const now = Date.now(); if (running) left -= (now - last) / 1000; last = now; if (left <= 0) { clearInterval(iv); await log(); App.notify('Focus session complete', t.title, { type: 'ok', sound: true }); m.close(); return; } const el = m.el.querySelector('#fc-t'); if (el) { el.textContent = fmt.dur(left); m.el.querySelector('#fc-p').style.width = (100 - left / (mins * 60) * 100) + '%'; } }, 250);
    const log = async () => { t.completed_pomodoros = (t.completed_pomodoros || 0) + 1; if (t.status === 'Backlog') t.status = 'InProgress'; await save(t); render(); };
    m.el.querySelector('#fc-pause').onclick = (e) => { running = !running; e.currentTarget.innerHTML = running ? icon('pause') + 'Pause' : icon('play') + 'Resume'; };
    m.el.querySelector('#fc-done').onclick = async () => { await log(); UI.toast('Session logged', 'ok'); m.close(); };
  }

  window.PlannerKit = { parseQuick, editor: (t) => editor(t), reload: load };
  App.register({
    id: 'planner', title: 'Tasks & Planner', navTitle: 'Tasks', subtitle: 'Board · list · matrix · timeline · insights', icon: 'check-square', group: 'Productivity',
    badge: async () => { const ts = S.tasks.length ? S.tasks : await api('listTasks', '', '').catch(() => []); const n = ts.filter((t) => t.status !== 'Completed' && t.due_date && t.due_date <= today()).length; return n ? String(n) : ''; },
    commands: [{ label: 'New task', icon: 'plus', run: () => App.go('planner', { new: true }) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .kb{display:grid;grid-template-columns:repeat(4,minmax(240px,1fr));gap:12px;padding:16px;height:100%;min-height:0;overflow-x:auto}
        .kb-col{display:flex;flex-direction:column;min-height:0;background:var(--surface);border:1px solid var(--border);border-radius:16px}.kb-col.over,.mx-q.over{border-color:var(--accent);background:var(--accent-soft)}
        .kb-h{display:flex;align-items:center;justify-content:space-between;padding:11px 12px;border-bottom:1px solid var(--border)}.kb-list{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:60px}
        .kb-empty{border:1.5px dashed var(--border-strong);border-radius:12px;padding:16px;text-align:center;color:var(--faint);font-size:12px}
        .tk-card{position:relative;padding:11px 12px 11px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border);cursor:pointer;transition:border-color .15s,transform .1s}.tk-card::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:3px;background:var(--pc)}
        .tk-card:hover{border-color:var(--border-strong)}.tk-card.dragging{opacity:.4}.tk-card.done .tkc-title{text-decoration:line-through;color:var(--muted)}.tkc-title{font-weight:550;font-size:13px;line-height:1.35}
        .mx{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:12px;padding:16px;height:100%;min-height:0}.mx-q{display:flex;flex-direction:column;min-height:0;padding:14px;border-radius:16px;background:var(--surface);border:1px solid var(--border);border-top:3px solid var(--qc)}
        .tl{position:relative;margin:10px 16px 30px 64px;border-left:1px solid var(--border);user-select:none}.tl-h{position:absolute;left:0;right:0;border-top:1px solid var(--border)}.tl-h span{position:absolute;left:-56px;top:-8px;font:11px var(--font-mono);color:var(--faint)}
        .tl-b{position:absolute;left:8px;right:8px;border-left:3px solid;border-radius:8px;padding:5px 10px;display:flex;flex-direction:column;font-size:12px;overflow:hidden}.tl-b span{color:var(--muted);font-size:11px}.tl-b button{position:absolute;right:4px;top:4px}
        .tl-now{position:absolute;left:-6px;right:0;height:2px;background:var(--bad)}.tl-now::before{content:"";position:absolute;left:-4px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--bad)}
        .tl-sel{position:absolute;left:8px;right:8px;background:var(--accent-soft);border:1px dashed var(--accent);border-radius:8px;font-size:11.5px;padding:4px 8px;color:var(--accent-2)}
      </style>
      <div class="col" style="height:100%"><div class="toolbar" style="gap:10px"><div id="pl-views"></div><div class="input-icon" style="flex:1;max-width:520px">${icon('plus')}<input class="input" id="pl-quick" placeholder="Quick add — e.g. “Submit report fri 5pm !high #work +Q4 ~2”"></div>
        <div class="input-icon" style="width:200px">${icon('search')}<input class="input sm" id="pl-q" placeholder="Filter…"></div><select class="select sm" id="pl-proj" style="width:150px"></select><label class="row" style="gap:6px;font-size:12px"><input type="checkbox" class="cb" id="pl-done" checked>Completed</label><button class="btn primary sm" id="pl-new">${icon('plus')}New</button></div>
        <div class="row" style="padding:6px 16px;font-size:12px;border-bottom:1px solid var(--border)"><span class="muted" id="pl-sum"></span><span class="grow"></span><span class="faint" id="pl-preview" style="font-size:11.5px"></span></div>
        <div class="grow" id="pl-body" style="min-height:0;overflow:auto"></div></div>`;
      $('#pl-views', el).appendChild(UI.seg([['board', 'Board', 'kanban'], ['list', 'List', 'list'], ['matrix', 'Matrix', 'grid'], ['timeline', 'Day', 'clock'], ['insights', 'Insights', 'bar-chart']], S.view, (v) => { S.view = v; render(); }, 'sm'));
      const qa = $('#pl-quick', el);
      qa.addEventListener('input', () => { const v = qa.value.trim(); if (!v) { $('#pl-preview', el).textContent = ''; return; } const p = parseQuick(v); $('#pl-preview', el).textContent = `→ “${p.title}”${p.due_date ? ' · due ' + fmt.date(p.due_date + 'T12:00') : ''}${p.due_time ? ' ' + p.due_time : ''} · ${p.priority}${p.project ? ' · ' + p.project : ''}${p.tags ? ' · #' + p.tags.replace(/,/g, ' #') : ''}${p.recurrence ? ' · repeats ' + p.recurrence : ''}`; });
      qa.addEventListener('keydown', async (e) => { if (e.key === 'Enter' && qa.value.trim()) { await save(parseQuick(qa.value)); qa.value = ''; $('#pl-preview', el).textContent = ''; render(); UI.toast('Task added', 'ok'); } });
      $('#pl-q', el).oninput = debounce((e) => { S.q = e.target.value; render(); }, 150);
      $('#pl-proj', el).onchange = (e) => { S.project = e.target.value; render(); };
      $('#pl-done', el).onchange = (e) => { S.showDone = e.target.checked; render(); };
      $('#pl-new', el).onclick = () => editor();
      $('#pl-body', el).addEventListener('change', async (e) => { const c = e.target.closest('[data-check]'); if (!c) return; const t = S.tasks.find((x) => x.id === +c.dataset.check); if (t) await setStatus(t, c.checked ? 'Completed' : 'Backlog'); });
      $('#pl-body', el).addEventListener('click', (e) => { if (e.target.closest('[data-check],button,input')) return; const add = e.target.closest('[data-addcol]'); if (add) { editor({ title: '', status: add.dataset.addcol, priority: 'Medium', eisenhower: 'NotUrgent_Important', due_date: '', estimated_pomodoros: 1, subtasks: '[]' }); return; } const c = e.target.closest('.tk-card,.li[data-id]'); if (c) editor(S.tasks.find((x) => x.id === +c.dataset.id)); });
      el.addEventListener('keydown', (e) => { if (e.target.matches('input,textarea,select')) return; if (e.key === 'n') { e.preventDefault(); qa.focus(); } });
      await load();
    },
    show(p) { if (p && p.new) setTimeout(() => editor(), 50); else if (p && p.open) { const t = S.tasks.find((x) => x.id === +p.open); if (t) editor(t); } else if (root) load(); },
  });
})();
