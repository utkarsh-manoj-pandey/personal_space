/* Aether application shell: module registry, router, navigation, command palette, notifications, theming. */
(function () {
  'use strict';
  const GROUPS = ['Core', 'Productivity', 'Media', 'Tools', 'System'];
  const App = {
    modules: {}, order: [], current: null, mounted: new Set(), notifications: [], unread: 0,

    register(mod) { App.modules[mod.id] = mod; App.order.push(mod.id); },

    async go(id, params) {
      const mod = App.modules[id]; if (!mod) return;
      if (App.current === id && !params) return;
      const prev = App.modules[App.current];
      if (prev) { try { prev.hide && prev.hide(); } catch (e) { console.error(e); } document.getElementById('view-' + prev.id)?.classList.remove('active'); }
      App.current = id;
      let view = document.getElementById('view-' + id);
      if (!view) { view = h(`<section class="view" id="view-${id}"></section>`); document.getElementById('main').appendChild(view); }
      view.classList.add('active');
      $$('#nav .nav-item').forEach((n) => n.classList.toggle('active', n.dataset.id === id));
      App.setCrumbs(mod.title, mod.subtitle || '');
      App._mounting = App._mounting || {};
      if (!App.mounted.has(id)) {
        App.mounted.add(id);
        App._mounting[id] = (async () => { try { await mod.mount(view); } catch (e) { console.error(`mount ${id}`, e); view.innerHTML = UI.empty('alert', `Module failed to load`, esc(e.message)); } })();
      }
      await App._mounting[id];
      if (App.current !== id) return;
      try { mod.show && mod.show(params); } catch (e) { console.error(e); }
      if (Store.get('ui.restoreLast')) Store.set('ui.lastModule', id);
      Bus.emit('route', id);
    },

    setCrumbs(t, s) { $('#crumbs').innerHTML = `<span class="t">${esc(t)}</span>${s ? `<span class="s">${esc(s)}</span>` : ''}`; },

    // ---------------------------------------------------------------- navigation
    navIds() {
      const saved = Store.get('ui.navOrder'); const hidden = new Set(Store.get('ui.navHidden') || []);
      let ids = App.order.slice();
      if (Array.isArray(saved)) ids = saved.filter((i) => App.modules[i]).concat(ids.filter((i) => !saved.includes(i)));
      return ids.filter((i) => !hidden.has(i) || i === 'settings');
    },
    renderNav() {
      const ids = App.navIds(); const nav = $('#nav'); nav.innerHTML = '';
      const byGroup = {}; ids.forEach((i) => { const g = App.modules[i].group || 'Core'; (byGroup[g] = byGroup[g] || []).push(i); });
      GROUPS.forEach((g) => {
        if (!byGroup[g]) return;
        const grp = h(`<div class="nav-group"><div class="eyebrow"><span>${g}</span></div></div>`);
        byGroup[g].forEach((i) => {
          const m = App.modules[i];
          const it = h(`<div class="nav-item ${App.current === i ? 'active' : ''}" data-id="${i}" data-tip-pos="right">${icon(m.icon)}<span>${esc(m.navTitle || m.title)}</span><b class="nav-badge hidden"></b></div>`);
          if ($('#app').classList.contains('collapsed')) it.dataset.tip = m.title;
          it.onclick = () => App.go(i);
          grp.appendChild(it);
        });
        nav.appendChild(grp);
      });
      App.refreshBadges();
    },
    setBadge(id, text, cls = '') { const b = $(`#nav .nav-item[data-id="${id}"] .nav-badge`); if (!b) return; b.textContent = text || ''; b.className = `nav-badge ${cls} ${text ? '' : 'hidden'}`; },
    refreshBadges() { Object.values(App.modules).forEach((m) => { if (m.badge) { try { const r = m.badge(); if (r && r.then) r.then((v) => App.setBadge(m.id, v)); else App.setBadge(m.id, r); } catch { } } }); },

    // ---------------------------------------------------------------- theme
    applyTheme() {
      const d = document.documentElement;
      d.dataset.theme = Store.get('ui.theme'); d.dataset.density = Store.get('ui.density'); d.dataset.motion = Store.get('ui.motion');
      d.style.setProperty('--accent', Store.get('ui.accent'));
      d.style.setProperty('--fs', Store.get('ui.fontSize') + 'px');
      $('#app').classList.toggle('collapsed', !!Store.get('ui.sidebarCollapsed'));
      api('setUiZoom', Number(Store.get('ui.zoom')) || 1).catch(() => { });
      Bus.emit('theme');
    },

    // ---------------------------------------------------------------- location
    _locP: null,
    async location(force = false) {
      const lat = Store.get('loc.lat'), lon = Store.get('loc.lon');
      if (lat != null && lon != null && !force) return { name: Store.get('loc.name'), lat, lon, country: Store.get('loc.country') };
      if (App._locP && !force) return App._locP;
      App._locP = (async () => {
        const tries = [
          async () => { const j = await Net.json('https://ipwho.is/', { ttl: 3600 * 6, timeout: 8000 }); if (!j.success) throw 0; return { name: j.city, lat: j.latitude, lon: j.longitude, country: j.country_code, tz: j.timezone?.id }; },
          async () => { const j = await Net.json('https://get.geojs.io/v1/ip/geo.json', { ttl: 3600 * 6, timeout: 8000 }); return { name: j.city, lat: +j.latitude, lon: +j.longitude, country: j.country_code, tz: j.timezone }; },
        ];
        for (const t of tries) { try { const r = await t(); if (r && r.lat != null) { Store.set('loc.name', r.name || 'Current location'); Store.set('loc.lat', r.lat); Store.set('loc.lon', r.lon); if (r.country) { Store.set('loc.country', r.country); if (!Store.data['cal.holidayCountry']) Store.set('cal.holidayCountry', r.country); } return r; } } catch { } }
        return { name: 'Greenwich', lat: 51.4779, lon: -0.0015, country: 'GB' };
      })();
      return App._locP;
    },

    // ---------------------------------------------------------------- notifications
    notify(title, body = '', { type = 'info', desktop = true, sound = false, action } = {}) {
      UI.toast(body, type, { title, timeout: 7000, action });
      if (desktop && Store.get('notify.desktop') && (document.hidden || !document.hasFocus())) api('notify', title, body).catch(() => { });
      if (sound && Store.get('notify.sound')) App.chime();
    },
    chime(kind = 'chime', vol = 0.5) {
      try {
        const ac = App._ac || (App._ac = new AudioContext()); const t = ac.currentTime;
        const seqs = { chime: [[880, 0], [1318.5, .14], [1760, .28]], beep: [[1000, 0], [1000, .25], [1000, .5]], soft: [[523.25, 0], [659.25, .2], [783.99, .4]], radar: [[1400, 0], [1400, .12], [1400, .24], [1400, .6], [1400, .72], [1400, .84]], bell: [[659.25, 0], [987.77, 0], [1318.5, 0]] };
        (seqs[kind] || seqs.chime).forEach(([f, dt]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = kind === 'beep' || kind === 'radar' ? 'square' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(vol * (kind === 'radar' ? .25 : .4), t + dt + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + (kind === 'bell' ? 2.2 : .5)); o.connect(g).connect(ac.destination); o.start(t + dt); o.stop(t + dt + 2.4); });
      } catch { }
    },
    openNotifications(anchor) {
      App.unread = 0; $('#bell-dot').classList.add('hidden');
      const items = App.notifications.slice(-30).reverse();
      const el = UI.menuAt(anchor, []); el.style.width = '360px'; el.style.maxHeight = '60vh'; el.style.overflow = 'auto';
      el.innerHTML = `<div class="row between" style="padding:8px 10px"><b>Notifications</b><button class="btn sm ghost" id="nclr">Clear</button></div>` + (items.length ? items.map((n) => `<div class="mi" style="height:auto;padding:8px 10px;align-items:flex-start">${icon({ ok: 'check-circle', bad: 'x-circle', warn: 'alert' }[n.type] || 'info')}<div class="grow"><div style="color:var(--text)">${esc(n.title || n.msg)}</div>${n.title ? `<div class="faint" style="font-size:12px">${esc(n.msg)}</div>` : ''}<div class="faint" style="font-size:11px">${fmt.ago(n.t)}</div></div></div>`).join('') : `<div class="empty" style="padding:24px">${icon('bell')}<span>No notifications yet</span></div>`);
      el.querySelector('#nclr').onclick = () => { App.notifications = []; UI.closeMenu(); };
    },

    // ---------------------------------------------------------------- command palette
    palette() {
      const back = h(`<div class="modal-back" style="place-items:start center"><div class="palette"><div class="pin">${icon('search')}<input placeholder="Search modules, actions, notes, tasks, contacts, events…" autofocus><span class="kbd">ESC</span></div><div class="pres"></div></div></div>`);
      const input = back.querySelector('input'), res = back.querySelector('.pres');
      let items = [], sel = 0, seq = 0;
      const close = () => { back.remove(); UI.overlay(-1); document.removeEventListener('keydown', key, true); };
      UI.overlay(1);
      const baseItems = () => {
        const out = [];
        App.navIds().forEach((i) => { const m = App.modules[i]; out.push({ group: 'Modules', label: m.title, sub: m.subtitle, icon: m.icon, run: () => App.go(i) }); });
        Object.values(App.modules).forEach((m) => (m.commands || []).forEach((c) => out.push({ group: 'Actions', label: c.label, sub: m.title, icon: c.icon || m.icon, run: c.run })));
        out.push({ group: 'Actions', label: 'Toggle sidebar', icon: 'sidebar', sub: 'Ctrl+B', run: () => App.toggleSidebar() });
        out.push({ group: 'Actions', label: 'Toggle light / dark theme', icon: 'contrast', run: () => { Store.set('ui.theme', Store.get('ui.theme') === 'light' ? 'dark' : 'light'); App.applyTheme(); } });
        out.push({ group: 'Actions', label: 'Toggle fullscreen', icon: 'maximize', sub: 'F11', run: () => api('toggleFullscreen') });
        out.push({ group: 'Actions', label: Store.get('net.offline') ? 'Go online' : 'Go offline (no network requests)', icon: 'wifi-off', run: () => { Store.set('net.offline', !Store.get('net.offline')); App.updateNet(); } });
        out.push({ group: 'Actions', label: 'Keyboard shortcuts', icon: 'keyboard', sub: '?', run: () => App.shortcuts() });
        return out;
      };
      const render = () => {
        let g = ''; res.innerHTML = items.length ? items.map((it, i) => { const head = it.group !== g ? `<div class="pg eyebrow">${esc((g = it.group))}</div>` : ''; return head + `<div class="pi ${i === sel ? 'on' : ''}" data-i="${i}"><span class="ico">${icon(it.icon || 'arrow-right')}</span><span class="truncate">${esc(it.label)}</span><span class="sub truncate">${esc(it.sub || '')}</span></div>`; }).join('') : `<div class="empty" style="padding:30px">${icon('search')}<span>No results</span></div>`;
        res.querySelector('.pi.on')?.scrollIntoView({ block: 'nearest' });
      };
      const search = debounce(async (q) => {
        const my = ++seq; const ql = q.toLowerCase().trim();
        let base = baseItems();
        if (ql) base = base.filter((x) => (x.label + ' ' + (x.sub || '')).toLowerCase().includes(ql));
        items = base.slice(0, 30); sel = 0; render();
        if (ql.length < 2) return;
        const extra = [];
        // calculator inline
        try { if (/^[\d\s().+\-*/^%a-z,]+$/i.test(q) && /[\d)]/.test(q) && /[+\-*/^%(]/.test(q) && window.MathEngine) { const v = MathEngine.evaluate(q); if (isFinite(v)) extra.push({ group: 'Calculator', label: `= ${MathEngine.format(v)}`, sub: 'Copy result', icon: 'calculator', run: () => { copyText(String(v)); UI.toast('Copied ' + v, 'ok'); } }); } } catch { }
        try {
          const r = await api('searchWorkstationContent', q, 12);
          const list = Array.isArray(r) ? r : (r && r.results) || [];
          list.forEach((x) => { const map = { note: ['notes', 'file-text'], task: ['planner', 'check-square'], contact: ['contacts', 'user'], event: ['calendar', 'calendar'] }; const t = (x.type || x.module || '').toLowerCase(); const [mod, ic] = map[t] || map[Object.keys(map).find((k) => t.includes(k))] || ['home', 'search']; extra.push({ group: 'Workspace', label: x.title || x.name || x.snippet || 'Result', sub: x.type || x.module, icon: ic, run: () => App.go(mod, { open: x.id }) }); });
        } catch { }
        if (my !== seq) return;
        items = [...extra, ...items].slice(0, 40); render();
      }, 120);
      const key = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
        else if (e.key === 'Enter') { e.preventDefault(); const it = items[sel]; if (it) { close(); it.run(); } }
      };
      document.addEventListener('keydown', key, true);
      input.addEventListener('input', () => search(input.value));
      res.addEventListener('click', (e) => { const p = e.target.closest('.pi'); if (p) { const it = items[+p.dataset.i]; close(); it.run(); } });
      back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
      $('#overlay-root').appendChild(back); input.focus(); search('');
    },

    shortcuts() {
      const rows = [['Ctrl + K', 'Command palette / search'], ['Ctrl + B', 'Collapse sidebar'], ['Alt + 1…9', 'Jump to module'], ['Ctrl + ,', 'Settings'], ['F11', 'Fullscreen'], ['Ctrl + = / − / 0', 'Zoom interface'], ['Ctrl + Shift + R', 'Reload interface'], ['Space', 'Play / pause media (Music, Video)'], ['?', 'This help']];
      UI.modal({ title: 'Keyboard shortcuts', icon: 'keyboard', body: `<table class="table">${rows.map(([k, d]) => `<tr><td style="width:180px"><span class="kbd">${esc(k)}</span></td><td>${esc(d)}</td></tr>`).join('')}</table>` });
    },

    toggleSidebar() { Store.set('ui.sidebarCollapsed', !Store.get('ui.sidebarCollapsed')); App.applyTheme(); App.renderNav(); setTimeout(() => window.dispatchEvent(new Event('resize')), 250); },
    updateNet() { const off = !Net.online(); $('#net-ind').innerHTML = off ? `${icon('wifi-off')}` : `${icon('wifi')}`; $('#net-ind').dataset.tip = off ? 'Offline — using cached data' : 'Online'; $('#net-ind').style.color = off ? 'var(--warn)' : 'var(--muted)'; },

    // ---------------------------------------------------------------- boot
    async boot() {
      await Store.load();
      App.applyTheme();
      App.renderNav();
      // clock
      const tick = () => { const d = new Date(); $('#clock .t').textContent = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: Store.get('ui.showSeconds') ? '2-digit' : undefined, hour12: !Store.get('ui.clock24') }); $('#clock .d').textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
      tick(); setInterval(tick, 1000);
      // system meters
      const sys = async () => { try { const t = await api('getSystemTelemetry'); App.telemetry = t; $('#sf-cpu').textContent = Math.round(t.cpu_percent ?? t.cpu?.percent ?? 0) + '%'; $('#sf-cpu-bar').style.width = (t.cpu_percent ?? 0) + '%'; $('#sf-ram').textContent = Math.round(t.ram_percent ?? 0) + '%'; $('#sf-ram-bar').style.width = (t.ram_percent ?? 0) + '%'; Bus.emit('telemetry', t); } catch { } };
      sys(); setInterval(sys, 5000);
      // global listeners
      Bus.on('notification', (n) => { App.notifications.push(n); if (App.notifications.length > 80) App.notifications.shift(); App.unread++; $('#bell-dot').classList.remove('hidden'); });
      Store.on('*', (k) => { if (k.startsWith('ui.')) { if (['ui.navOrder', 'ui.navHidden'].includes(k)) App.renderNav(); } });
      window.addEventListener('online', App.updateNet); window.addEventListener('offline', App.updateNet); App.updateNet();
      document.addEventListener('keydown', (e) => {
        const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); App.palette(); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !typing) { e.preventDefault(); App.toggleSidebar(); }
        else if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); App.go('settings'); }
        else if (e.altKey && /^[1-9]$/.test(e.key)) { const id = App.navIds()[+e.key - 1]; if (id) { e.preventDefault(); App.go(id); } }
        else if (e.key === '?' && !typing) App.shortcuts();
      });
      $('#search-trigger').onclick = () => App.palette();
      $('#bell').onclick = (e) => App.openNotifications(e.currentTarget);
      $('#collapse').onclick = () => App.toggleSidebar();
      $('#net-ind').onclick = () => { Store.set('net.offline', !Store.get('net.offline')); App.updateNet(); UI.toast(Store.get('net.offline') ? 'Offline mode: no network requests will be made' : 'Back online', 'info'); };
      // mini player
      const mp = $('#miniplayer');
      const paint = () => { const s = Media.state(); mp.classList.toggle('on', !!s.item); if (!s.item) return; mp.querySelector('.art').style.backgroundImage = s.item.art ? `url("${s.item.art}")` : ''; mp.querySelector('b').textContent = s.item.title || 'Untitled'; mp.querySelector('span').textContent = s.item.artist || (s.item.kind === 'radio' ? 'Live radio' : ''); mp.querySelector('[data-a=toggle]').innerHTML = icon(s.playing ? 'pause' : 'play'); };
      Bus.on('media:state', paint); Bus.on('media:item', paint);
      mp.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'toggle') Media.toggle(); else if (a === 'next') Media.next(); else if (a === 'stop') Media.stop(); else App.go(Media.current?.kind === 'radio' ? 'radio' : 'music'); });
      // background services
      for (const id of App.order) { const m = App.modules[id]; if (m.boot) { try { await m.boot(); } catch (e) { console.error('boot', id, e); } } }
      App.location().then((l) => Bus.emit('location', l));
      const start = Store.get('ui.restoreLast') ? Store.get('ui.lastModule') : Store.get('ui.startModule');
      await App.go(App.modules[start] ? start : 'home');
      setInterval(() => App.refreshBadges(), 60000);
      document.getElementById('boot-splash')?.remove();
    },
  };
  window.App = App;
})();
