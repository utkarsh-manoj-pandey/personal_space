/* Home — configurable live dashboard. */
(function () {
  'use strict';
  const WIDGETS = {
    hero: { name: 'Greeting & weather', span: 12 }, agenda: { name: 'Agenda', span: 4 }, tasks: { name: 'Tasks', span: 4 }, weather: { name: 'Weather', span: 4 },
    news: { name: 'Headlines', span: 6 }, markets: { name: 'Markets', span: 6 }, world: { name: 'World pulse', span: 4 }, system: { name: 'System health', span: 4 },
    notes: { name: 'Pinned notes', span: 4 }, onthisday: { name: 'On this day', span: 6 }, quick: { name: 'Launcher', span: 6 },
  };
  let root, grid, timers = [];

  const card = (id, title, ic, action = '', body = '') => `<div class="card home-w" data-w="${id}" style="grid-column:span ${WIDGETS[id].span}"><div class="card-h"><div class="title">${icon(ic)}${esc(title)}</div>${action}</div><div class="w-body">${body || UI.skel(3, 34)}</div></div>`;
  const link = (mod, label) => `<button class="btn sm ghost" data-go="${mod}">${esc(label)} ${icon('arrow-right')}</button>`;

  function greeting() { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night'; }

  async function hero(el) {
    const name = Store.get('user.name');
    const d = new Date();
    el.innerHTML = `<div class="hero-in"><div class="grow"><div class="eyebrow" style="color:var(--accent-2)">${esc(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div>
      <div class="hero-t">${greeting()}${name ? ', ' + esc(name) : ''}.</div><div class="text2" id="hero-sum">Loading your day…</div>
      <div class="row wrap" style="margin-top:16px;gap:8px">
        <button class="btn primary" data-act="quicktask">${icon('plus')}New task</button><button class="btn" data-act="quicknote">${icon('edit')}Quick note</button>
        <button class="btn" data-act="quickevent">${icon('calendar')}New event</button><button class="btn ghost" data-act="palette">${icon('command')}Command palette</button></div></div>
      <div class="hero-wx" id="hero-wx"></div></div>`;
    try {
      const loc = await App.location();
      const w = await Feeds.weather(loc.lat, loc.lon, { days: 3 });
      const c = w.current; const wm = Feeds.wmo(c.weather_code, c.is_day);
      el.querySelector('#hero-wx').innerHTML = `<div class="row" style="gap:14px">${icon(wm.icon, '', 54)}<div><div style="font-size:44px;font-weight:300;line-height:1">${fmt.temp(c.temperature_2m)}</div><div class="text2">${esc(wm.text)}</div></div></div>
        <div class="faint" style="margin-top:8px">${esc(loc.name || '')} · H ${fmt.temp(w.daily.temperature_2m_max[1])} L ${fmt.temp(w.daily.temperature_2m_min[1])} · Feels ${fmt.temp(c.apparent_temperature)}</div>`;
      el.querySelector('#hero-wx').onclick = () => App.go('weather');
      return { wx: `${wm.text.toLowerCase()} and ${fmt.temp(c.temperature_2m)} in ${loc.name || 'your area'}` };
    } catch { el.querySelector('#hero-wx').innerHTML = ''; return {}; }
  }

  async function agenda(el) {
    const [events, hol] = await Promise.all([api('listCalendarEvents', '', '').catch(() => []), Store.get('cal.holidays') ? Feeds.holidays(Store.get('cal.holidayCountry') || Store.get('loc.country')).catch(() => []) : []]);
    const now = new Date(); const horizon = Date.now() + 14 * 86400000;
    const ev = (window.CalendarKit ? CalendarKit.expand(events, new Date(now.toDateString()), new Date(horizon)) : events.map((e) => ({ ...e, start: new Date(e.start_time.replace(' ', 'T')), end: new Date(e.end_time.replace(' ', 'T')) })))
      .filter((e) => e.end >= now && e.start <= horizon).sort((a, b) => a.start - b.start).slice(0, 7);
    const hs = hol.filter((h) => new Date(h.date) >= new Date(now.toDateString()) && new Date(h.date) <= horizon).slice(0, 3);
    if (!ev.length && !hs.length) { el.innerHTML = UI.empty('calendar', 'Nothing scheduled', 'Your next two weeks are clear.'); return 0; }
    el.innerHTML = `<div class="list">${ev.map((e) => { const today = e.start.toDateString() === now.toDateString(); return `<div class="li" data-go="calendar"><div style="width:4px;align-self:stretch;border-radius:4px;background:${e.color || 'var(--accent)'}"></div><div class="grow"><div class="truncate" style="font-weight:550">${esc(e.title)}</div><div class="sub">${today ? '<span class="accent">Today</span>' : fmt.date(e.start)} · ${e.all_day ? 'All day' : fmt.time(e.start) + ' – ' + fmt.time(e.end)}${e.location ? ' · ' + esc(e.location) : ''}</div></div><span class="faint" style="font-size:11.5px">${fmt.until(e.start)}</span></div>`; }).join('')}
      ${hs.map((h) => `<div class="li"><div style="width:4px;align-self:stretch;border-radius:4px;background:var(--warn)"></div><div class="grow"><div class="truncate">${esc(h.name)}</div><div class="sub">${fmt.date(h.date)} · Public holiday</div></div>${icon('flag', 'warn')}</div>`).join('')}</div>`;
    return ev.filter((e) => e.start.toDateString() === now.toDateString()).length;
  }

  async function tasks(el) {
    const all = await api('listTasks', '', '').catch(() => []);
    const today = fmt.iso();
    const open = all.filter((t) => t.status !== 'Completed');
    const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    const list = open.sort((a, b) => ((a.due_date || '9') > (b.due_date || '9') ? 1 : -1) || rank[a.priority] - rank[b.priority]).slice(0, 7);
    const overdue = open.filter((t) => t.due_date && t.due_date < today).length;
    const done = all.filter((t) => t.status === 'Completed' && (t.completed_at || '').startsWith(today)).length;
    el.innerHTML = `<div class="row" style="padding:10px var(--pad);gap:8px;border-bottom:1px solid var(--border)"><input class="input sm grow" id="home-qt" placeholder="Add a task… (e.g. Call bank tomorrow !high)"><button class="btn sm primary" id="home-qt-b">${icon('plus')}</button></div>
      ${list.length ? `<div class="list">${list.map((t) => `<label class="li" style="cursor:default"><input type="checkbox" class="cb" data-done="${t.id}"><div class="grow"><div class="truncate">${esc(t.title)}</div><div class="sub">${t.due_date ? (t.due_date < today ? '<span class="bad">Overdue · </span>' : t.due_date === today ? '<span class="accent">Today · </span>' : '') + fmt.date(t.due_date) : 'No due date'}${t.project ? ' · ' + esc(t.project) : ''}</div></div><span class="badge ${t.priority === 'Critical' || t.priority === 'High' ? 'bad' : t.priority === 'Medium' ? 'warn' : ''}">${esc(t.priority)}</span></label>`).join('')}</div>` : UI.empty('check-circle', 'All clear', 'No open tasks.')}`;
    const add = async () => { const v = el.querySelector('#home-qt').value.trim(); if (!v) return; const t = window.PlannerKit ? PlannerKit.parseQuick(v) : { title: v }; await api('createTask', JSON.stringify(t)); UI.toast('Task added', 'ok'); tasks(el); };
    el.querySelector('#home-qt-b').onclick = add; el.querySelector('#home-qt').onkeydown = (e) => e.key === 'Enter' && add();
    el.querySelectorAll('[data-done]').forEach((c) => (c.onchange = async () => { await api('updateTaskStatus', +c.dataset.done, 'Completed'); c.closest('.li').style.opacity = .4; UI.toast('Task completed', 'ok'); setTimeout(() => tasks(el), 500); }));
    return { open: open.length, overdue, done };
  }

  async function weather(el) {
    const loc = await App.location();
    const w = await Feeds.weather(loc.lat, loc.lon, { days: 7 });
    const nowIdx = w.hourly.time.findIndex((t) => new Date(t) >= new Date(Date.now() - 3600000));
    const hrs = w.hourly.temperature_2m.slice(nowIdx, nowIdx + 24);
    const pp = w.hourly.precipitation_probability.slice(nowIdx, nowIdx + 24);
    el.innerHTML = `<div class="card-b"><div class="row between"><div><div class="faint" style="font-size:12px">Next 24 hours · ${esc(loc.name || '')}</div><div class="text2" style="font-size:12px">Rain chance peaks at ${Math.max(...pp)}%</div></div></div>
      <div style="margin:8px 0 4px">${Charts.spark(hrs, { w: 360, h: 54, color: 'var(--warn)' })}</div>
      <div class="row between" style="gap:4px">${w.daily.time.slice(1, 7).map((t, i) => { const k = i + 1; const wm = Feeds.wmo(w.daily.weather_code[k]); return `<div class="col" style="align-items:center;gap:3px;font-size:11.5px"><span class="faint">${fmt.date(t, { weekday: 'short' })}</span>${icon(wm.icon, '', 18)}<span><b>${fmt.temp(w.daily.temperature_2m_max[k])}</b> <span class="faint">${fmt.temp(w.daily.temperature_2m_min[k])}</span></span></div>`; }).join('')}</div></div>`;
    el.querySelector('svg').style.width = '100%';
  }

  async function news(el) {
    const ed = (window.NewsKit && NewsKit.edition()) || { hl: 'en-US', gl: 'US' };
    const f = await Net.googleNews('', { hl: ed.hl, gl: ed.gl, ttl: 900 });
    el.innerHTML = `<div class="list">${f.items.slice(0, 7).map((a) => `<a class="li" href="#" data-url="${attr(a.link)}" data-title="${attr(a.title)}"><div class="grow"><div class="clamp2" style="font-weight:520;color:var(--text)">${esc(a.title)}</div><div class="sub">${esc(a.source)} · ${a.date ? fmt.ago(a.date) : ''}</div></div></a>`).join('')}</div>`;
    el.querySelectorAll('[data-url]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); if (window.NewsKit) NewsKit.read({ link: a.dataset.url, title: a.dataset.title }); else api('openExternalUrl', a.dataset.url); }));
  }

  async function markets(el) {
    const syms = ['^GSPC', '^IXIC', '^NSEI', '^FTSE', '^N225', 'GC=F', 'CL=F', 'USDINR=X'];
    const [m, c] = await Promise.all([Feeds.markets(syms), Feeds.crypto().catch(() => [])]);
    const rows = [...m.filter((x) => !x.error), ...c.slice(0, 2).map((x) => ({ name: x.name, sym: x.sym, price: x.price, pct: x.pct, series: x.series, currency: 'USD' }))];
    el.innerHTML = `<table class="table"><tbody>${rows.map((r) => `<tr><td><div style="font-weight:560">${esc(r.name)}</div><div class="faint mono" style="font-size:10.5px">${esc(r.sym)}</div></td><td style="width:110px">${Charts.spark(r.series || [], { w: 100, h: 26, color: r.pct >= 0 ? 'var(--ok)' : 'var(--bad)', fill: false })}</td><td class="tnum mono" style="text-align:right">${fmt.num(r.price, r.price < 10 ? 4 : 2)}</td><td class="tnum mono ${r.pct >= 0 ? 'delta-up' : 'delta-down'}" style="text-align:right;width:76px">${fmt.pct(r.pct, 2, true)}</td></tr>`).join('')}</tbody></table>`;
  }

  async function world(el) {
    const [q, iss, sp, gd] = await Promise.allSettled([Feeds.quakes('day', 2.5), Feeds.iss(), Feeds.space(), Feeds.gdacs()]);
    const quakes = q.value || []; const big = quakes.slice().sort((a, b) => b.mag - a.mag)[0];
    const red = (gd.value || []).filter((e) => e.level !== 'Green' && (e.current || new Date(e.to) > Date.now() - 3 * 86400000));
    const s = sp.value || {};
    el.innerHTML = `<div class="list">
      <div class="li" data-go="world">${icon('activity', 'warn')}<div class="grow"><div>${quakes.length} earthquakes ≥ M2.5 (24h)</div><div class="sub truncate">${big ? `Largest M${big.mag.toFixed(1)} · ${esc(big.place)} · ${fmt.ago(big.time)}` : '—'}</div></div></div>
      <div class="li" data-go="world">${icon('alert', 'bad')}<div class="grow"><div>${red.length} active orange/red disaster alerts</div><div class="sub truncate">${red[0] ? esc(red[0].typeName + ' · ' + (red[0].country || red[0].name)) : 'No major alerts'}</div></div></div>
      <div class="li" data-go="world">${icon('satellite', 'info')}<div class="grow"><div>ISS over ${iss.value ? esc((GeoKit.countryAt(iss.value.lat, iss.value.lon)?.n) || 'ocean') : '—'}</div><div class="sub mono">${iss.value ? fmt.coord(iss.value.lat, iss.value.lon, 2) + ' · ' + fmt.num(iss.value.alt, 0) + ' km' : ''}</div></div></div>
      <div class="li" data-go="world">${icon('sun', 'warn')}<div class="grow"><div>Space weather: Kp ${s.kp != null ? s.kp.toFixed(1) : '—'} · ${s.flareClass || '—'} flux</div><div class="sub">Solar wind ${s.windSpeed ? Math.round(s.windSpeed) + ' km/s' : '—'} · G${s.scales?.G ?? 0} S${s.scales?.S ?? 0} R${s.scales?.R ?? 0}</div></div></div></div>`;
  }

  function system(el) {
    const paint = (t) => {
      if (!t || !el.isConnected) return;
      el.innerHTML = `<div class="card-b"><div class="row between" style="gap:6px">
        ${[['CPU', t.cpu_percent, 'var(--accent)'], ['Memory', t.ram_percent, 'var(--teal)'], ['Disk', t.disk_percent, 'var(--warn)']].map(([l, v, c]) => `<div class="col" style="align-items:center">${Charts.gauge(v || 0, { size: 96, color: c, label: Math.round(v || 0) + '%', sub: l })}</div>`).join('')}</div>
        <div class="kv" style="margin-top:6px"><span>Health</span><span style="color:${t.health_color}">${esc(t.health_status)} (${t.health_score})</span><span>Memory</span><span>${t.ram_used_gb} / ${t.ram_total_gb} GB</span><span>Cores · Freq</span><span>${t.cpu_cores} · ${fmt.num(t.cpu_freq_mhz)} MHz</span><span>Network</span><span>↓ ${fmt.num(t.net_recv_mb)} MB · ↑ ${fmt.num(t.net_sent_mb)} MB</span></div></div>`;
    };
    paint(App.telemetry); const off = Bus.on('telemetry', paint); timers.push(off);
  }

  async function notes(el) {
    const all = await api('listNotes', '', '').catch(() => []);
    const pins = all.filter((n) => n.is_pinned).concat(all.filter((n) => !n.is_pinned)).slice(0, 4);
    el.innerHTML = pins.length ? `<div class="list">${pins.map((n) => `<div class="li" data-go="notes" data-open="${n.id}"><div class="grow"><div class="row" style="gap:6px">${n.is_pinned ? icon('pin', 'accent', 13) : ''}<b class="truncate" style="font-weight:560">${esc(n.title)}</b></div><div class="sub clamp2">${esc(stripHtml(Markdown.render(n.content || '')).slice(0, 160))}</div></div></div>`).join('')}</div>` : UI.empty('file-text', 'No notes yet');
    el.querySelectorAll('[data-open]').forEach((x) => (x.onclick = (e) => { e.stopPropagation(); App.go('notes', { open: +x.dataset.open }); }));
  }

  async function onthisday(el) {
    const items = await Feeds.onThisDay();
    el.innerHTML = `<div class="list">${items.slice(0, 5).map((e) => `<a class="li" href="#" data-url="${attr(e.url || '')}">${e.thumb ? `<img src="${attr(e.thumb)}" style="width:44px;height:44px;border-radius:8px;object-fit:cover;flex:none">` : ''}<div class="grow"><div class="clamp2" style="color:var(--text)">${esc(e.text)}</div><div class="sub">${e.year} · ${new Date().getFullYear() - e.year} years ago</div></div></a>`).join('')}</div>`;
    el.querySelectorAll('[data-url]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); if (a.dataset.url) App.go('browser', { url: a.dataset.url }); }));
  }

  function quick(el) {
    const ids = App.navIds().filter((i) => i !== 'home');
    el.innerHTML = `<div class="card-b grid" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px">${ids.map((i) => { const m = App.modules[i]; return `<button class="launch" data-go="${i}"><span class="ico">${icon(m.icon, '', 20)}</span><span class="truncate">${esc(m.navTitle || m.title)}</span></button>`; }).join('')}</div>`;
  }

  const RENDER = { hero, agenda, tasks, weather, news, markets, world, system, notes, onthisday, quick };
  const META = {
    agenda: ['Agenda', 'calendar', link('calendar', 'Calendar')], tasks: ['Tasks', 'check-square', link('planner', 'Planner')], weather: ['Weather', 'cloud-sun', link('weather', 'Forecast')],
    news: ['Top headlines', 'newspaper', link('news', 'News')], markets: ['Markets', 'trending-up', link('world', 'Monitor')], world: ['World pulse', 'globe', link('world', 'World Monitor')],
    system: ['System health', 'cpu', ''], notes: ['Notes', 'file-text', link('notes', 'All notes')], onthisday: ['On this day', 'history', ''], quick: ['Launcher', 'grid', ''],
  };

  async function renderAll() {
    timers.forEach((t) => (typeof t === 'function' ? t() : clearInterval(t))); timers = [];
    const ws = (Store.get('home.widgets') || []).filter((w) => WIDGETS[w]);
    grid.innerHTML = ws.map((w) => (w === 'hero' ? `<div class="card home-hero" data-w="hero" style="grid-column:span 12"></div>` : card(w, ...META[w]))).join('');
    const summary = {};
    await Promise.all(ws.map(async (w) => {
      const host = w === 'hero' ? grid.querySelector('[data-w=hero]') : grid.querySelector(`[data-w=${w}] .w-body`);
      try { const r = await RENDER[w](host); summary[w] = r; } catch (e) { console.warn('widget', w, e); if (host) host.innerHTML = `<div class="empty" style="padding:24px">${icon('wifi-off')}<span>Unavailable${Net.online() ? '' : ' offline'}</span><span class="faint" style="font-size:11.5px">${esc(e.message || '')}</span></div>`; }
    }));
    const s = $('#hero-sum', root);
    if (s) {
      const t = summary.tasks || {}; const parts = [];
      if (summary.hero?.wx) parts.push(`It's ${summary.hero.wx}.`);
      if (summary.agenda != null) parts.push(summary.agenda ? `You have ${fmt.plural(summary.agenda, 'event')} today` : 'No events today');
      if (t.open != null) parts.push(`${fmt.plural(t.open, 'open task')}${t.overdue ? ` (${t.overdue} overdue)` : ''}`);
      if (t.done) parts.push(`${t.done} done today — nice`);
      s.textContent = parts.join(' · ') || 'Have a great day.';
    }
  }

  function customize() {
    const cur = Store.get('home.widgets');
    const order = [...cur, ...Object.keys(WIDGETS).filter((k) => !cur.includes(k))];
    const body = h(`<div><p class="muted" style="margin-top:0">Choose widgets and drag to reorder.</p><div class="list card" id="wl">${order.map((k) => `<div class="li" draggable="true" data-id="${k}" style="cursor:grab">${icon('menu', 'faint')}<span class="grow">${esc(WIDGETS[k].name)}</span><label class="switch"><input type="checkbox" ${cur.includes(k) ? 'checked' : ''}><i></i></label></div>`).join('')}</div></div>`);
    UI.sortable(body.querySelector('#wl'), '.li');
    UI.modal({ title: 'Customize dashboard', icon: 'grid', body, actions: [{ label: 'Reset', onClick: () => { Store.reset('home.widgets'); renderAll(); } }, { label: 'Done', kind: 'primary', onClick: () => { Store.set('home.widgets', [...body.querySelectorAll('.li')].filter((l) => l.querySelector('input').checked).map((l) => l.dataset.id)); renderAll(); } }] });
  }

  App.register({
    id: 'home', title: 'Home', subtitle: 'Your day at a glance', icon: 'home', group: 'Core',
    mount(el) {
      root = el;
      el.innerHTML = `<style>
        .home-hero{padding:26px 28px;background:linear-gradient(120deg,color-mix(in oklab,var(--accent) 18%,var(--surface)) 0%,var(--surface) 55%);overflow:hidden;position:relative}
        .home-hero::after{content:"";position:absolute;right:-120px;top:-120px;width:380px;height:380px;border-radius:50%;background:radial-gradient(circle,color-mix(in oklab,var(--accent) 22%,transparent),transparent 70%);pointer-events:none}
        .hero-in{display:flex;gap:24px;align-items:center;position:relative;z-index:1}.hero-t{font-size:30px;font-weight:680;letter-spacing:-.025em;margin:4px 0 6px}
        .hero-wx{cursor:pointer;padding:16px 20px;border-radius:16px;background:color-mix(in oklab,var(--bg) 40%,transparent);border:1px solid var(--border);min-width:250px}
        .launch{display:flex;flex-direction:column;align-items:center;gap:7px;padding:12px 6px;border-radius:12px;border:1px solid var(--border);background:var(--surface-2);cursor:pointer;color:var(--text-2);font-size:12px}
        .launch:hover{border-color:var(--accent-line);color:var(--text);background:var(--accent-soft)}.launch .ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;background:var(--surface-3);color:var(--accent-2)}
        .home-w .w-body{min-height:120px}
        @media (max-width:1400px){.home-w[data-w]{grid-column:span 6!important}.home-w[data-w=quick],.home-w[data-w=news],.home-w[data-w=markets]{grid-column:span 12!important}}
      </style>
      <div class="page"><div class="page-h"><div><div class="h1">Dashboard</div><div class="muted">Live data from public, key-less sources · cached for offline use</div></div>
      <div class="row"><button class="btn" id="home-refresh">${icon('refresh')}Refresh</button><button class="btn" id="home-custom">${icon('sliders')}Customize</button></div></div>
      <div class="grid" id="home-grid" style="grid-template-columns:repeat(12,minmax(0,1fr))"></div></div>`;
      grid = $('#home-grid', el);
      el.addEventListener('click', (e) => {
        const g = e.target.closest('[data-go]'); if (g && !e.target.closest('[data-open]')) { App.go(g.dataset.go); return; }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'palette') App.palette();
        if (a === 'quicktask') App.go('planner', { new: true });
        if (a === 'quicknote') App.go('notes', { new: true });
        if (a === 'quickevent') App.go('calendar', { new: true });
      });
      $('#home-refresh', el).onclick = renderAll;
      $('#home-custom', el).onclick = customize;
      renderAll();
      setInterval(() => { if (App.current === 'home') renderAll(); }, 10 * 60000);
    },
    show() { if (grid && grid.childElementCount) { const s = $('#hero-sum', root); if (s && Date.now() - (this._t || 0) > 120000) { this._t = Date.now(); renderAll(); } } },
  });
})();
