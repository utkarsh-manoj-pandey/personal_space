/* Calendar — month / week / day / agenda / year; recurrence, drag create/move/resize, holidays, task overlay, reminders, ICS import/export. */
(function () {
  'use strict';
  const CATS = { General: '#6366f1', Work: '#3b82f6', Meeting: '#8b5cf6', Personal: '#10b981', Health: '#ef4444', Travel: '#f59e0b', Learning: '#06b6d4', Social: '#ec4899', Finance: '#84cc16', Family: '#f97316' };
  const S = { events: [], view: Store.get('cal.defaultView') || 'month', cur: new Date(), holidays: [], tasks: [], cats: new Set(), q: '' };
  let root;
  const pad = (n) => String(n).padStart(2, '0');
  const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  const parse = (s) => new Date(String(s).replace(' ', 'T'));
  const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const weekStart = (d) => { const ws = Store.get('cal.weekStart'); const x = sod(d); x.setDate(x.getDate() - ((x.getDay() - ws + 7) % 7)); return x; };

  // --------------------------------------------------------------- recurrence expansion
  function expand(events, from, to) {
    const out = [];
    events.forEach((e) => {
      const s = parse(e.start_time), en = parse(e.end_time); const dur = Math.max(0, en - s); const rec = (e.recurrence || 'none').toLowerCase();
      if (rec === 'none') { if (en >= from && s <= to) out.push({ ...e, start: s, end: en }); return; }
      let cur = new Date(s); let n = 0;
      while (cur <= to && n < 2000) {
        const ok = rec !== 'weekdays' || ![0, 6].includes(cur.getDay());
        if (ok && new Date(+cur + dur) >= from) out.push({ ...e, start: new Date(cur), end: new Date(+cur + dur), recurring: true });
        n++;
        if (rec === 'daily' || rec === 'weekdays') cur.setDate(cur.getDate() + 1); else if (rec === 'weekly') cur.setDate(cur.getDate() + 7); else if (rec === 'monthly') cur.setMonth(cur.getMonth() + 1); else if (rec === 'yearly') cur.setFullYear(cur.getFullYear() + 1); else break;
      }
    });
    return out.sort((a, b) => a.start - b.start);
  }
  const visible = (from, to) => expand(S.events.filter((e) => (!S.cats.size || S.cats.has(e.category)) && (!S.q || (e.title + ' ' + (e.location || '') + ' ' + (e.description || '')).toLowerCase().includes(S.q))), from, to);
  const colorOf = (e) => e.color || CATS[e.category] || '#6366f1';

  async function load() {
    S.events = await api('listCalendarEvents', '', '').catch(() => []);
    S.tasks = (await api('listTasks', '', '').catch(() => [])).filter((t) => t.due_date && t.status !== 'Completed');
    const cc = Store.get('cal.holidayCountry') || Store.get('loc.country'); const y = S.cur.getFullYear();
    S.holidays = Store.get('cal.holidays') && cc ? [...await Feeds.holidays(cc, y - 1), ...await Feeds.holidays(cc, y), ...await Feeds.holidays(cc, y + 1)] : [];
    render();
  }
  const holidaysOn = (d) => S.holidays.filter((h) => h.date === fmt.iso(d));
  const tasksOn = (d) => S.tasks.filter((t) => t.due_date === fmt.iso(d));

  // --------------------------------------------------------------- views
  function title() {
    const d = S.cur;
    if (S.view === 'month') return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (S.view === 'year') return String(d.getFullYear());
    if (S.view === 'day') return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    if (S.view === 'week') { const a = weekStart(d), b = addD(a, 6); return `${a.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${b.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`; }
    return 'Upcoming';
  }
  function month() {
    const first = new Date(S.cur.getFullYear(), S.cur.getMonth(), 1); const start = weekStart(first); const end = addD(start, 42);
    const evs = visible(start, end); const today = new Date();
    const dows = Array.from({ length: 7 }, (_, i) => addD(start, i).toLocaleDateString(undefined, { weekday: 'short' }));
    $('#cal-body', root).innerHTML = `<div class="mo"><div class="mo-h">${dows.map((d) => `<div>${d}</div>`).join('')}</div><div class="mo-g">${Array.from({ length: 42 }, (_, i) => { const d = addD(start, i); const de = evs.filter((e) => sod(e.start) <= d && e.end > d || sameDay(e.start, d)); const hol = holidaysOn(d); const tk = tasksOn(d); const out = d.getMonth() !== S.cur.getMonth();
      return `<div class="mo-c ${out ? 'out' : ''} ${sameDay(d, today) ? 'today' : ''} ${[0, 6].includes(d.getDay()) ? 'we' : ''}" data-date="${fmt.iso(d)}"><div class="row between"><span class="mo-n">${d.getDate()}</span>${tk.length ? `<span class="badge" style="height:16px;font-size:10px" data-tip="${tk.length} task(s) due">${icon('check-square', '', 10)}${tk.length}</span>` : ''}</div>
        ${hol.map((h) => `<div class="mo-hol truncate" title="${attr(h.name)}">${esc(h.name)}</div>`).join('')}
        ${de.slice(0, 3).map((e) => `<div class="mo-e ${e.all_day ? 'ad' : ''}" draggable="true" data-eid="${e.id}" data-st="${+e.start}" style="--ec:${colorOf(e)}">${e.all_day ? '' : `<span class="mono">${fmt.time(e.start, { hour: '2-digit', minute: '2-digit', hour12: !Store.get('ui.clock24') })}</span>`} ${esc(e.title)}</div>`).join('')}${de.length > 3 ? `<div class="mo-more" data-more="${fmt.iso(d)}">+${de.length - 3} more</div>` : ''}</div>`; }).join('')}</div></div>`;
    const g = $('.mo-g', root);
    g.addEventListener('dragstart', (e) => { const ev = e.target.closest('[data-eid]'); if (ev) e.dataTransfer.setData('text/plain', ev.dataset.eid); });
    g.addEventListener('dragover', (e) => { e.preventDefault(); e.target.closest('.mo-c')?.classList.add('over'); });
    g.addEventListener('dragleave', (e) => e.target.closest('.mo-c')?.classList.remove('over'));
    g.addEventListener('drop', async (e) => { e.preventDefault(); const c = e.target.closest('.mo-c'); c?.classList.remove('over'); const ev = S.events.find((x) => x.id === +e.dataTransfer.getData('text/plain')); if (!ev || !c) return; const s = parse(ev.start_time), en = parse(ev.end_time); const nd = new Date(c.dataset.date + 'T00:00'); nd.setHours(s.getHours(), s.getMinutes()); await update(ev, { start_time: toStr(nd), end_time: toStr(new Date(+nd + (en - s))) }); });
    g.addEventListener('dblclick', (e) => { const c = e.target.closest('.mo-c'); if (c && !e.target.closest('[data-eid]')) { const d = new Date(c.dataset.date + 'T09:00'); editEvent(null, d, new Date(+d + 3600000)); } });
  }
  function grid(days) {
    const H = 48, from = sod(days[0]), to = addD(sod(days[days.length - 1]), 1); const evs = visible(from, to); const now = new Date(); const ws = Store.get('cal.workStart'), we = Store.get('cal.workEnd');
    const cols = days.map((d) => { const de = evs.filter((e) => !e.all_day && e.start < addD(d, 1) && e.end > d); // overlap layout
      const lanes = []; de.forEach((e) => { let l = lanes.findIndex((end) => end <= e.start); if (l < 0) { l = lanes.length; lanes.push(e.end); } else lanes[l] = e.end; e._lane = l; }); de.forEach((e) => (e._lanes = lanes.length)); return de; });
    $('#cal-body', root).innerHTML = `<div class="wk"><div class="wk-h" style="grid-template-columns:60px repeat(${days.length},1fr)"><div></div>${days.map((d) => `<div class="wk-dh ${sameDay(d, now) ? 'today' : ''}" data-date="${fmt.iso(d)}"><span>${d.toLocaleDateString(undefined, { weekday: 'short' })}</span><b>${d.getDate()}</b></div>`).join('')}</div>
      <div class="wk-ad" style="grid-template-columns:60px repeat(${days.length},1fr)"><div class="faint" style="font-size:10.5px;padding:4px">all-day</div>${days.map((d) => `<div class="wk-adc" data-date="${fmt.iso(d)}">${holidaysOn(d).map((h) => `<div class="mo-hol truncate">${esc(h.name)}</div>`).join('')}${evs.filter((e) => e.all_day && sod(e.start) <= d && e.end > d).map((e) => `<div class="mo-e ad" data-eid="${e.id}" data-st="${+e.start}" style="--ec:${colorOf(e)}">${esc(e.title)}</div>`).join('')}${tasksOn(d).map((t) => `<div class="mo-e task" data-task="${t.id}">${icon('check-square', '', 10)} ${esc(t.title)}</div>`).join('')}</div>`).join('')}</div>
      <div class="wk-s scroll"><div class="wk-g" style="grid-template-columns:60px repeat(${days.length},1fr);height:${24 * H}px">
        <div class="wk-t">${Array.from({ length: 24 }, (_, i) => `<span style="top:${i * H - 6}px">${i ? pad(i) + ':00' : ''}</span>`).join('')}</div>
        ${days.map((d, di) => `<div class="wk-col" data-date="${fmt.iso(d)}"><div class="wk-off" style="top:0;height:${ws * H}px"></div><div class="wk-off" style="top:${we * H}px;bottom:0"></div>${Array.from({ length: 24 }, (_, i) => `<div class="wk-line" style="top:${i * H}px"></div>`).join('')}
          ${cols[di].map((e) => { const s = e.start < d ? d : e.start, en = e.end > addD(d, 1) ? addD(d, 1) : e.end; const top = (s - d) / 3600000 * H, hh = Math.max(18, (en - s) / 3600000 * H); const w = 100 / e._lanes; return `<div class="wk-e" data-eid="${e.id}" data-st="${+e.start}" style="top:${top}px;height:${hh}px;left:calc(${e._lane * w}% + 2px);width:calc(${w}% - 4px);--ec:${colorOf(e)}"><b class="truncate">${esc(e.title)}</b><span>${fmt.time(e.start)} – ${fmt.time(e.end)}${e.location ? ' · ' + esc(e.location) : ''}</span>${e.recurring ? '' : '<i class="wk-rs"></i>'}</div>`; }).join('')}
          ${sameDay(d, now) ? `<div class="tl-now" style="top:${(now.getHours() + now.getMinutes() / 60) * H}px"></div>` : ''}<div class="wk-sel hidden"></div></div>`).join('')}</div></div></div>`;
    const sc = $('.wk-s', root); sc.scrollTop = Math.max(0, (Math.min(now.getHours(), ws) - 1) * H);
    // drag interactions: create / move / resize
    let drag = null;
    const yToDate = (col, y) => { const d = new Date(col.dataset.date + 'T00:00'); const mins = Math.round(clamp(y, 0, 24 * H) / H * 4) * 15; d.setMinutes(mins); return d; };
    sc.addEventListener('mousedown', (e) => {
      const col = e.target.closest('.wk-col'); if (!col || e.button !== 0) return; const r = col.getBoundingClientRect(); const y = e.clientY - r.top;
      const ev = e.target.closest('.wk-e');
      if (ev) { const base = S.events.find((x) => x.id === +ev.dataset.eid); if (!base) return; drag = { mode: e.target.classList.contains('wk-rs') ? 'resize' : 'move', el: ev, base, y0: e.clientY, top0: ev.offsetTop, h0: ev.offsetHeight, moved: false }; e.preventDefault(); return; }
      drag = { mode: 'create', col, y0: y, sel: col.querySelector('.wk-sel') }; drag.sel.classList.remove('hidden'); drag.sel.style.top = y + 'px'; drag.sel.style.height = '0';
    });
    sc.addEventListener('mousemove', (e) => {
      if (!drag) return;
      if (drag.mode === 'create') { const r = drag.col.getBoundingClientRect(); const y = e.clientY - r.top; drag.sel.style.top = Math.min(drag.y0, y) + 'px'; drag.sel.style.height = Math.abs(y - drag.y0) + 'px'; drag.sel.textContent = `${fmt.time(yToDate(drag.col, Math.min(drag.y0, y)))} – ${fmt.time(yToDate(drag.col, Math.max(drag.y0, y)))}`; return; }
      const dy = e.clientY - drag.y0; if (Math.abs(dy) > 3) drag.moved = true; const snap = Math.round(dy / (H / 4)) * (H / 4);
      if (drag.mode === 'move') { drag.el.style.top = drag.top0 + snap + 'px'; const col = document.elementFromPoint(e.clientX, e.clientY)?.closest('.wk-col'); if (col && col !== drag.el.parentElement) col.appendChild(drag.el); }
      else drag.el.style.height = Math.max(H / 4, drag.h0 + snap) + 'px';
    });
    const up = async (e) => {
      if (!drag) return; const d = drag; drag = null;
      if (d.mode === 'create') { d.sel.classList.add('hidden'); const r = d.col.getBoundingClientRect(); const y = e.clientY - r.top; let a = yToDate(d.col, Math.min(d.y0, y)), b = yToDate(d.col, Math.max(d.y0, y)); if (b - a < 15 * 60000) b = new Date(+a + 3600000); editEvent(null, a, b); return; }
      if (!d.moved) { const st = new Date(+d.el.dataset.st); editEvent(d.base, st); return; }
      const col = d.el.parentElement; const s0 = parse(d.base.start_time), e0 = parse(d.base.end_time);
      if (d.mode === 'move') { const ns = yToDate(col, d.el.offsetTop); await update(d.base, { start_time: toStr(ns), end_time: toStr(new Date(+ns + (e0 - s0))) }); }
      else { const ne = yToDate(col, d.el.offsetTop + d.el.offsetHeight); await update(d.base, { end_time: toStr(new Date(Math.max(+s0 + 15 * 60000, +new Date(s0.toDateString()) + (ne - new Date(col.dataset.date + 'T00:00'))))) }); }
    };
    document.addEventListener('mouseup', up, { once: false }); S._up && document.removeEventListener('mouseup', S._up); S._up = up;
  }
  function agenda() {
    const from = sod(new Date()), to = addD(from, 90); const evs = visible(from, to); const days = {};
    evs.forEach((e) => { const k = fmt.iso(e.start); (days[k] = days[k] || []).push(e); });
    S.holidays.filter((h) => h.date >= fmt.iso(from) && h.date <= fmt.iso(to)).forEach((h) => (days[h.date] = days[h.date] || []));
    S.tasks.filter((t) => t.due_date >= fmt.iso(from) && t.due_date <= fmt.iso(to)).forEach((t) => (days[t.due_date] = days[t.due_date] || []));
    const keys = Object.keys(days).sort();
    $('#cal-body', root).innerHTML = `<div class="page" style="max-width:900px">${keys.length ? keys.map((k) => { const d = new Date(k + 'T12:00'); return `<div class="ag-d"><div class="ag-dl"><b>${d.getDate()}</b><span>${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short' })}</span></div><div class="grow col" style="gap:6px">${holidaysOn(d).map((h) => `<div class="ag-e" style="--ec:#f59e0b">${icon('flag', '', 13)} <b>${esc(h.name)}</b><span class="faint">Public holiday</span></div>`).join('')}${days[k].map((e) => `<div class="ag-e" data-eid="${e.id}" data-st="${+e.start}" style="--ec:${colorOf(e)}"><span class="mono faint" style="width:110px">${e.all_day ? 'All day' : fmt.time(e.start) + ' – ' + fmt.time(e.end)}</span><b>${esc(e.title)}</b>${e.location ? `<span class="faint">${icon('map-pin', '', 12)} ${esc(e.location)}</span>` : ''}${e.recurring ? `<span class="faint">${icon('repeat', '', 12)}</span>` : ''}<span class="badge" style="margin-left:auto">${esc(e.category)}</span></div>`).join('')}${tasksOn(d).map((t) => `<div class="ag-e" data-task="${t.id}" style="--ec:#64748b">${icon('check-square', '', 13)} <span>${esc(t.title)}</span><span class="badge" style="margin-left:auto">${esc(t.priority)}</span></div>`).join('')}</div></div>`; }).join('') : UI.empty('calendar', 'Nothing in the next 90 days')}</div>`;
  }
  function year() {
    const y = S.cur.getFullYear(); const evs = visible(new Date(y, 0, 1), new Date(y + 1, 0, 1)); const cnt = {}; evs.forEach((e) => { const k = fmt.iso(e.start); cnt[k] = (cnt[k] || 0) + 1; }); const today = fmt.iso();
    $('#cal-body', root).innerHTML = `<div class="page"><div class="yr">${Array.from({ length: 12 }, (_, m) => { const f = new Date(y, m, 1); const st = weekStart(f); return `<div class="card pad"><div class="h3" style="margin-bottom:8px;cursor:pointer" data-month="${m}">${f.toLocaleDateString(undefined, { month: 'long' })}</div><div class="yr-g">${Array.from({ length: 42 }, (_, i) => { const d = addD(st, i); const k = fmt.iso(d); const n = cnt[k] || 0; const hol = holidaysOn(d).length; return d.getMonth() !== m ? '<span></span>' : `<span class="${k === today ? 'today' : ''}" data-date="${k}" title="${n} event(s)${hol ? ' · holiday' : ''}" style="${n ? `background:color-mix(in oklab,var(--accent) ${Math.min(80, 20 + n * 20)}%,transparent);color:#fff` : ''}${hol ? ';box-shadow:inset 0 -2px 0 #f59e0b' : ''}">${d.getDate()}</span>`; }).join('')}</div></div>`; }).join('')}</div></div>`;
  }
  function render() {
    $('#cal-title', root).textContent = title(); S.viewSeg?.set(S.view);
    ({ month, week: () => grid(Array.from({ length: 7 }, (_, i) => addD(weekStart(S.cur), i))), day: () => grid([sod(S.cur)]), agenda, year })[S.view]();
    side();
  }
  function side() {
    const c = S.cur; const first = new Date(c.getFullYear(), c.getMonth(), 1); const st = weekStart(first); const today = new Date();
    const evDays = new Set(visible(st, addD(st, 42)).map((e) => fmt.iso(e.start)));
    $('#cal-mini', root).innerHTML = `<div class="row between" style="margin-bottom:6px"><b style="font-size:13px">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><div class="row gap-xs"><button class="btn icon sm ghost" data-mm="-1">${icon('chevron-left')}</button><button class="btn icon sm ghost" data-mm="1">${icon('chevron-right')}</button></div></div><div class="mini">${Array.from({ length: 7 }, (_, i) => `<b>${addD(st, i).toLocaleDateString(undefined, { weekday: 'narrow' })}</b>`).join('')}${Array.from({ length: 42 }, (_, i) => { const d = addD(st, i); return `<span class="${d.getMonth() !== c.getMonth() ? 'out' : ''} ${sameDay(d, today) ? 'today' : ''} ${sameDay(d, c) ? 'sel' : ''} ${evDays.has(fmt.iso(d)) ? 'dot' : ''}" data-date="${fmt.iso(d)}">${d.getDate()}</span>`; }).join('')}</div>`;
    const up = visible(new Date(), addD(new Date(), 30)).slice(0, 6);
    $('#cal-up', root).innerHTML = up.map((e) => `<div class="li" data-eid="${e.id}" data-st="${+e.start}" style="padding:7px 12px"><i style="width:3px;align-self:stretch;border-radius:3px;background:${colorOf(e)}"></i><div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.5px">${esc(e.title)}</div><div class="sub">${fmt.date(e.start)} · ${e.all_day ? 'all day' : fmt.time(e.start)}</div></div></div>`).join('') || '<div class="faint" style="padding:8px 12px;font-size:12px">No upcoming events</div>';
    const counts = {}; S.events.forEach((e) => (counts[e.category] = (counts[e.category] || 0) + 1));
    $('#cal-cats', root).innerHTML = Object.keys({ ...CATS, ...counts }).map((k) => `<label class="row" style="gap:8px;padding:4px 12px;font-size:12.5px;cursor:pointer"><input type="checkbox" class="cb" data-cat="${attr(k)}" ${!S.cats.size || S.cats.has(k) ? 'checked' : ''} style="accent-color:${CATS[k] || '#6366f1'}"><span class="grow">${esc(k)}</span><span class="faint mono" style="font-size:11px">${counts[k] || ''}</span></label>`).join('');
  }

  // --------------------------------------------------------------- edit
  async function update(e, patch) { await api('updateCalendarEvent', e.id, JSON.stringify(patch)); Object.assign(e, patch); render(); UI.toast('Event updated', 'ok', { timeout: 1600 }); }
  function editEvent(e, start, end) {
    const isNew = !e; const s = e ? parse(e.start_time) : start || new Date(); const en = e ? parse(e.end_time) : end || new Date(+s + 3600000);
    const dt = (d) => `${fmt.iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const body = h(`<div class="grid g2" style="gap:12px 14px">
      <div class="field" style="grid-column:1/-1"><input class="input" id="ev-t" style="font-size:16px;font-weight:600;height:42px" placeholder="Event title" value="${attr(e?.title || '')}"></div>
      <div class="field"><label>Starts</label><input type="datetime-local" class="input" id="ev-s" value="${dt(s)}"></div><div class="field"><label>Ends</label><input type="datetime-local" class="input" id="ev-e" value="${dt(en)}"></div>
      <label class="row" style="gap:8px;font-size:12.5px"><input type="checkbox" class="cb" id="ev-ad" ${e?.all_day ? 'checked' : ''}>All-day event</label><div></div>
      <div class="field"><label>Category</label><select class="select" id="ev-c">${Object.keys(CATS).map((k) => `<option ${(e?.category || 'General') === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div><div class="field"><label>Colour</label><input type="color" class="swatch" id="ev-col" value="${attr(colorOf(e || { category: 'General' }))}" style="width:100%"></div>
      <div class="field"><label>Repeat</label><select class="select" id="ev-r">${[['none', 'Does not repeat'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']].map(([v, l]) => `<option value="${v}" ${(e?.recurrence || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Reminder</label><select class="select" id="ev-rm">${[[0, 'At start'], [5, '5 min before'], [10, '10 min before'], [15, '15 min before'], [30, '30 min before'], [60, '1 hour before'], [1440, '1 day before'], [-1, 'No reminder']].map(([v, l]) => `<option value="${v}" ${(e?.remind_minutes_before ?? 15) == v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:1/-1"><label>Location</label><input class="input" id="ev-l" value="${attr(e?.location || '')}" placeholder="Address, room or link"></div>
      <div class="field" style="grid-column:1/-1"><label>Notes</label><textarea class="textarea" id="ev-d" rows="4">${esc(e?.description || '')}</textarea></div>
      <div class="field"><label>Priority</label><select class="select" id="ev-p">${['Low', 'Medium', 'High', 'Critical'].map((p) => `<option ${(e?.priority || 'Medium') === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div class="field" id="ev-free"></div></div>`);
    body.querySelector('#ev-c').onchange = (x) => (body.querySelector('#ev-col').value = CATS[x.target.value]);
    const collect = () => { const v = (id) => body.querySelector(id).value; const ad = body.querySelector('#ev-ad').checked; let st = new Date(v('#ev-s')), et = new Date(v('#ev-e')); if (ad) { st = sod(st); et = addD(sod(et), et > st && sod(et) > st ? 0 : 1); } if (et <= st) et = new Date(+st + 1800000); return { title: v('#ev-t').trim() || 'Untitled event', start_time: toStr(st), end_time: toStr(et), all_day: ad ? 1 : 0, category: v('#ev-c'), color: v('#ev-col'), recurrence: v('#ev-r'), remind_minutes_before: +v('#ev-rm'), location: v('#ev-l'), description: v('#ev-d'), priority: v('#ev-p') }; };
    api('findCalendarFreeSlots', fmt.iso(s), 60).then((slots) => { const el = body.querySelector('#ev-free'); if (el && Array.isArray(slots) && slots.length) el.innerHTML = `<label>Free slots that day</label><div class="row wrap gap-xs">${slots.slice(0, 4).map((x) => `<span class="chip" style="height:22px;font-size:11px">${esc((x.start || x.start_time || '').slice(-8, -3) || x.label || '')}–${esc((x.end || x.end_time || '').slice(-8, -3) || '')}</span>`).join('')}</div>`; }).catch(() => { });
    UI.modal({ title: isNew ? 'New event' : 'Edit event', icon: 'calendar', size: 'wide', body, actions: [
      ...(isNew ? [] : [{ label: 'Delete', kind: 'danger', icon: 'trash', onClick: async () => { if (!(await UI.confirm(`Delete “${e.title}”${e.recurrence !== 'none' ? ' and all its repeats' : ''}?`, { danger: true, ok: 'Delete' }))) return false; await api('deleteCalendarEvent', e.id); S.events = S.events.filter((x) => x.id !== e.id); render(); } }, { label: 'Duplicate', icon: 'copy', onClick: async () => { await api('createCalendarEvent', JSON.stringify({ ...collect(), title: collect().title + ' (copy)' })); load(); } }]),
      { label: 'Cancel' }, { label: isNew ? 'Create' : 'Save', kind: 'primary', onClick: async () => { const d = collect(); if (isNew) await api('createCalendarEvent', JSON.stringify(d)); else await api('updateCalendarEvent', e.id, JSON.stringify(d)); await load(); UI.toast(isNew ? 'Event created' : 'Event saved', 'ok'); } }] });
  }

  // --------------------------------------------------------------- ICS
  async function importIcs() {
    const paths = await api('openFilesDialog', 'Import calendar', 'iCalendar (*.ics)'); if (!paths || !paths.length) return; let n = 0;
    for (const p of paths) {
      const f = await api('readTextFile', p); const txt = f.text.replace(/\r?\n[ \t]/g, '');
      const blocks = txt.split('BEGIN:VEVENT').slice(1);
      for (const b of blocks) {
        const get = (k) => { const m = new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, 'm').exec(b); return m ? m[1].trim().replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';') : ''; };
        const dtp = (v) => { if (!v) return null; const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(v); if (!m) return null; return m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))) : new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); };
        const st = dtp(get('DTSTART')); if (!st) continue; let en = dtp(get('DTEND')) || new Date(+st + 3600000); const ad = /DTSTART;VALUE=DATE:/.test(b) || /^DTSTART[^:]*:\d{8}$/m.test(b);
        const rr = /FREQ=(\w+)/.exec(get('RRULE') || '')?.[1]?.toLowerCase(); const rec = { daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' }[rr] || 'none';
        await api('createCalendarEvent', JSON.stringify({ title: get('SUMMARY') || 'Imported event', description: get('DESCRIPTION'), location: get('LOCATION'), start_time: toStr(st), end_time: toStr(en), all_day: ad ? 1 : 0, recurrence: rec, category: 'General' })); n++;
      }
    }
    UI.toast(`Imported ${n} events`, 'ok'); load();
  }
  async function exportIcs() { const ics = await api('exportCalendarIcs'); const r = await api('saveTextAs', 'aether-calendar.ics', 'iCalendar (*.ics)', typeof ics === 'string' ? ics : ics.ics || ''); if (r && r.path) UI.toast('Exported ' + basename(r.path), 'ok'); }

  // --------------------------------------------------------------- reminders (background)
  const fired = new Set();
  async function reminderTick() {
    if (!S.events.length) S.events = await api('listCalendarEvents', '', '').catch(() => []);
    const now = Date.now(); expand(S.events, new Date(now - 60000), new Date(now + 86400000 + 60000)).forEach((e) => {
      const m = e.remind_minutes_before ?? 15; if (m < 0) return; const at = +e.start - m * 60000; const key = e.id + ':' + +e.start;
      if (now >= at && now < +e.start + 60000 && !fired.has(key)) { fired.add(key); App.notify(`${e.title}`, `${m ? `Starts in ${m} min` : 'Starting now'} · ${fmt.time(e.start)}${e.location ? ' · ' + e.location : ''}`, { type: 'info', sound: true, action: { label: 'Open', fn: () => App.go('calendar') } }); }
    });
  }

  window.CalendarKit = { expand, editEvent: (e, s, en) => editEvent(e, s, en) };
  App.register({
    id: 'calendar', title: 'Calendar', subtitle: 'Events · holidays · reminders', icon: 'calendar', group: 'Productivity',
    badge: () => { const n = expand(S.events, sod(new Date()), addD(sod(new Date()), 1)).filter((e) => e.end > new Date()).length; return n ? String(n) : ''; },
    commands: [{ label: 'New calendar event', icon: 'plus', run: () => App.go('calendar', { new: true }) }, { label: 'Calendar: Import .ics', icon: 'upload', run: () => importIcs() }],
    boot() { setTimeout(reminderTick, 4000); setInterval(reminderTick, 30000); },
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .mo{display:flex;flex-direction:column;height:100%;padding:0 16px 16px}.mo-h{display:grid;grid-template-columns:repeat(7,1fr);padding:8px 0;font-size:11px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}.mo-h div{padding-left:8px}
        .mo-g{flex:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr));border:1px solid var(--border);border-radius:14px;overflow:hidden;background:var(--surface)}
        .mo-c{border-right:1px solid var(--border);border-bottom:1px solid var(--border);padding:5px 6px;display:flex;flex-direction:column;gap:3px;min-height:0;overflow:hidden;cursor:default}.mo-c:nth-child(7n){border-right:0}.mo-c.we{background:color-mix(in oklab,var(--surface) 70%,var(--bg))}.mo-c.out{opacity:.45}.mo-c.over{background:var(--accent-soft)}
        .mo-n{font-size:12.5px;font-weight:600;width:24px;height:24px;display:grid;place-items:center;border-radius:50%}.mo-c.today .mo-n{background:var(--accent);color:#fff}
        .mo-e{font-size:11.5px;padding:2px 6px;border-radius:6px;background:color-mix(in oklab,var(--ec) 18%,transparent);border-left:3px solid var(--ec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}.mo-e.ad{background:var(--ec);color:#fff;border-left:0}.mo-e.task{--ec:#64748b;background:var(--surface-3);border-left-color:#64748b}
        .mo-hol{font-size:10.5px;color:#fbbf24;padding:0 4px}.mo-more{font-size:11px;color:var(--muted);padding-left:6px;cursor:pointer}
        .wk{display:flex;flex-direction:column;height:100%;min-height:0;padding:0 16px 16px}.wk-h,.wk-ad,.wk-g{display:grid}.wk-dh{padding:8px;text-align:center;display:flex;flex-direction:column;cursor:pointer}.wk-dh span{font-size:11px;color:var(--muted);text-transform:uppercase}.wk-dh b{font-size:20px;font-weight:600}.wk-dh.today b{color:var(--accent-2)}
        .wk-ad{border-top:1px solid var(--border);border-bottom:1px solid var(--border)}.wk-adc{border-left:1px solid var(--border);padding:3px;display:flex;flex-direction:column;gap:2px;min-height:26px}
        .wk-s{flex:1;min-height:0;border:1px solid var(--border);border-top:0;border-radius:0 0 14px 14px;background:var(--surface)}.wk-g{position:relative}.wk-t{position:relative}.wk-t span{position:absolute;right:8px;font:10.5px var(--font-mono);color:var(--faint)}
        .wk-col{position:relative;border-left:1px solid var(--border);user-select:none}.wk-line{position:absolute;left:0;right:0;border-top:1px solid var(--border)}.wk-off{position:absolute;left:0;right:0;background:color-mix(in oklab,var(--bg) 45%,transparent)}
        .wk-e{position:absolute;border-radius:8px;padding:4px 7px;background:color-mix(in oklab,var(--ec) 24%,var(--surface));border-left:3px solid var(--ec);font-size:11.5px;display:flex;flex-direction:column;overflow:hidden;cursor:pointer;z-index:2}.wk-e span{color:var(--text-2);font-size:10.5px}
        .wk-rs{position:absolute;left:0;right:0;bottom:0;height:6px;cursor:ns-resize}.wk-sel{position:absolute;left:3px;right:3px;background:var(--accent-soft);border:1px dashed var(--accent);border-radius:8px;font-size:11px;padding:3px 6px;color:var(--accent-2);z-index:3}
        .tl-now{position:absolute;left:0;right:0;height:2px;background:var(--bad);z-index:4}.tl-now::before{content:"";position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--bad)}
        .ag-d{display:flex;gap:16px;padding:12px 0;border-bottom:1px solid var(--border)}.ag-dl{width:70px;display:flex;flex-direction:column}.ag-dl b{font-size:24px;font-weight:650;line-height:1}.ag-dl span{font-size:11.5px;color:var(--muted)}
        .ag-e{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;background:var(--surface);border:1px solid var(--border);border-left:3px solid var(--ec);font-size:13px;cursor:pointer}
        .yr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.yr-g{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}.yr-g span{font-size:11px;text-align:center;padding:4px 0;border-radius:6px;cursor:pointer}.yr-g span:hover{background:var(--hover)}.yr-g .today{outline:1.5px solid var(--accent)}
        .mini{display:grid;grid-template-columns:repeat(7,1fr);gap:1px;text-align:center;font-size:11.5px}.mini b{font-size:10px;color:var(--faint);padding:2px 0}.mini span{padding:4px 0;border-radius:6px;cursor:pointer;position:relative}.mini span:hover{background:var(--hover)}.mini .out{color:var(--faint)}.mini .today{color:var(--accent-2);font-weight:700}.mini .sel{background:var(--accent);color:#fff}.mini .dot::after{content:"";position:absolute;left:50%;bottom:1px;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:var(--accent-2)}
      </style>
      <div class="split" style="grid-template-columns:270px minmax(0,1fr)"><div class="panel-col"><div style="padding:14px"><button class="btn primary" id="cal-new" style="width:100%">${icon('plus')}New event</button></div><div style="padding:0 14px 12px;border-bottom:1px solid var(--border)" id="cal-mini"></div>
        <div class="scroll grow"><div class="eyebrow" style="padding:12px 12px 4px">Upcoming</div><div id="cal-up"></div><div class="eyebrow" style="padding:14px 12px 4px">Categories</div><div id="cal-cats"></div>
        <div style="padding:12px"><label class="row" style="gap:8px;font-size:12.5px"><input type="checkbox" class="cb" id="cal-hol" ${Store.get('cal.holidays') ? 'checked' : ''}>Public holidays</label><select class="select sm" id="cal-hc" style="width:100%;margin-top:6px"></select></div></div></div>
        <div class="col" style="min-height:0"><div class="toolbar"><button class="btn sm" id="cal-today">Today</button><button class="btn icon sm" data-nav="-1">${icon('chevron-left')}</button><button class="btn icon sm" data-nav="1">${icon('chevron-right')}</button><div class="h2" id="cal-title" style="min-width:220px"></div><div class="grow"></div>
          <div class="input-icon" style="width:200px">${icon('search')}<input class="input sm" id="cal-q" placeholder="Search events…"></div><div id="cal-views"></div><button class="btn icon sm" id="cal-more">${icon('more-h')}</button></div>
          <div class="grow" id="cal-body" style="min-height:0;overflow:auto;padding-top:8px"></div></div></div>`;
      S.viewSeg = UI.seg([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['agenda', 'Agenda']], S.view, (v) => { S.view = v; Store.set('cal.defaultView', v); render(); }, 'sm');
      $('#cal-views', el).appendChild(S.viewSeg);
      const step = (n) => { const d = new Date(S.cur); if (S.view === 'month') d.setMonth(d.getMonth() + n); else if (S.view === 'year') d.setFullYear(d.getFullYear() + n); else if (S.view === 'week') d.setDate(d.getDate() + 7 * n); else d.setDate(d.getDate() + n); const yChanged = d.getFullYear() !== S.cur.getFullYear(); S.cur = d; yChanged ? load() : render(); };
      el.querySelectorAll('[data-nav]').forEach((b) => (b.onclick = () => step(+b.dataset.nav)));
      $('#cal-today', el).onclick = () => { S.cur = new Date(); render(); };
      $('#cal-new', el).onclick = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); editEvent(null, d, new Date(+d + 3600000)); };
      $('#cal-q', el).oninput = debounce((e) => { S.q = e.target.value.toLowerCase(); render(); }, 200);
      $('#cal-more', el).onclick = (e) => UI.menuAt(e.currentTarget, [{ label: 'Import .ics…', icon: 'upload', fn: importIcs }, { label: 'Export .ics…', icon: 'download', fn: exportIcs }, '-', { label: 'Check conflicts', icon: 'alert', fn: async () => { const c = await api('detectCalendarConflicts'); UI.modal({ title: 'Schedule conflicts', icon: 'alert', body: Array.isArray(c) && c.length ? `<div class="list card">${c.map((x) => `<div class="li">${icon('alert', 'warn')}<div>${esc(x.event_a?.title || x.a || '')} ⟷ ${esc(x.event_b?.title || x.b || '')}<div class="sub">${esc(x.overlap_minutes != null ? x.overlap_minutes + ' min overlap' : '')}</div></div></div>`).join('')}</div>` : '<p class="muted">No overlapping events. 🎉</p>' }); } }]);
      const hc = $('#cal-hc', el); const cur = Store.get('cal.holidayCountry') || Store.get('loc.country') || 'IN';
      hc.innerHTML = GeoKit.WORLD.features.filter((f) => f.properties.a2).sort((a, b) => a.properties.n.localeCompare(b.properties.n)).map((f) => `<option value="${f.properties.a2}" ${f.properties.a2 === cur ? 'selected' : ''}>${esc(f.properties.n)}</option>`).join('');
      hc.onchange = () => { Store.set('cal.holidayCountry', hc.value); load(); };
      $('#cal-hol', el).onchange = (e) => { Store.set('cal.holidays', e.target.checked); load(); };
      el.addEventListener('click', (e) => {
        const mm = e.target.closest('[data-mm]'); if (mm) { const d = new Date(S.cur); d.setMonth(d.getMonth() + +mm.dataset.mm); S.cur = d; render(); return; }
        const ev = e.target.closest('[data-eid]'); if (ev && !e.target.closest('.wk-s')) { const base = S.events.find((x) => x.id === +ev.dataset.eid); if (base) editEvent(base, new Date(+ev.dataset.st)); return; }
        const tk = e.target.closest('[data-task]'); if (tk) { App.go('planner', { open: +tk.dataset.task }); return; }
        const more = e.target.closest('[data-more]'); if (more) { S.cur = new Date(more.dataset.more + 'T12:00'); S.view = 'day'; render(); return; }
        const mo = e.target.closest('[data-month]'); if (mo) { S.cur = new Date(S.cur.getFullYear(), +mo.dataset.month, 1); S.view = 'month'; render(); return; }
        const dd = e.target.closest('.mini [data-date], .yr-g [data-date], .wk-dh[data-date]'); if (dd) { S.cur = new Date(dd.dataset.date + 'T12:00'); if (!dd.closest('.mini')) S.view = 'day'; render(); return; }
        const mc = e.target.closest('.mo-n'); if (mc) { S.cur = new Date(mc.closest('.mo-c').dataset.date + 'T12:00'); S.view = 'day'; render(); }
      });
      el.addEventListener('change', (e) => { const c = e.target.closest('[data-cat]'); if (!c) return; const all = [...el.querySelectorAll('[data-cat]')]; const on = all.filter((x) => x.checked).map((x) => x.dataset.cat); S.cats = on.length === all.length ? new Set() : new Set(on); render(); });
      await load();
    },
    show(p) { if (root && !p) load(); if (p && p.new) { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); setTimeout(() => editEvent(null, d, new Date(+d + 3600000)), 60); } if (p && p.open) { const e = S.events.find((x) => x.id === +p.open); if (e) editEvent(e); } },
  });
})();
