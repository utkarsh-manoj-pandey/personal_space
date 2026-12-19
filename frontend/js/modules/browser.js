/* Privacy Browser — UI for the native, off-the-record Chromium engine (backend/privacy_browser.py). */
(function () {
  'use strict';
  const S = { st: null, side: null, find: false, bookmarks: [], ready: false };
  let root, view;

  function geom() {
    if (!view || !S.ready) return;
    const r = view.getBoundingClientRect();
    const visible = App.current === 'browser' && UI.overlays === 0 && r.width > 10 && r.height > 10 && !document.hidden;
    api('pbSetGeometry', r.left, r.top, r.width, r.height, visible).catch(() => { });
  }
  const syncGeom = () => requestAnimationFrame(geom);

  function render() {
    const st = S.st; if (!st || !root) return;
    $('#pb-tabs', root).innerHTML = st.tabs.map((t) => `<div class="pb-tab ${t.id === st.active ? 'on' : ''}" data-tab="${t.id}" draggable="true" title="${attr(t.title)}">${t.loading ? '<span class="spinner" style="width:13px;height:13px"></span>' : t.icon ? `<img src="${t.icon}" width="14" height="14">` : icon('globe', '', 14)}<span class="truncate">${esc(t.title || 'New Tab')}</span>${t.audible ? icon('volume', 'accent', 12) : ''}<button class="pb-x" data-close="${t.id}">${icon('x', '', 12)}</button></div>`).join('') + `<button class="btn icon sm ghost" data-a="newtab" data-tip="New tab (Ctrl+T)" data-tip-pos="bottom">${icon('plus')}</button>`;
    const act = st.tabs.find((t) => t.id === st.active) || {};
    $('[data-a=back]', root).disabled = !st.canBack; $('[data-a=forward]', root).disabled = !st.canForward;
    $('[data-a=reload]', root).innerHTML = icon(act.loading ? 'x' : 'refresh');
    const url = $('#pb-url', root); if (document.activeElement !== url) url.value = st.url || '';
    const sec = !st.url ? 'search' : st.url.startsWith('https://') ? 'lock' : 'unlock';
    $('#pb-sec', root).innerHTML = icon(sec, sec === 'unlock' ? 'warn' : sec === 'lock' ? 'ok' : 'faint', 15);
    $('#pb-prog', root).style.width = act.loading ? Math.max(8, act.progress) + '%' : '0'; $('#pb-prog', root).style.opacity = act.loading ? 1 : 0;
    const sh = $('#pb-shield', root); sh.querySelector('b').textContent = st.siteBlocked || ''; sh.classList.toggle('off', !st.options.block_trackers || st.siteAllowed);
    $('#pb-zoom', root).textContent = Math.round((st.options.zoom || 1) * 100) + '%';
    $('#pb-star', root).style.color = S.bookmarks.some((b) => b.url === st.url) ? 'var(--warn)' : '';
    $('[data-a=mute]', root).innerHTML = icon(st.muted ? 'volume-x' : 'volume');
    $('#pb-status', root).innerHTML = `${icon('shield-check', 'ok', 13)} ${fmt.num(st.blockedTotal)} trackers blocked · ${st.upgrades} HTTPS upgrades · ${st.options.javascript ? 'JS on' : 'JS off'} · ${esc(st.options.user_agent)} · off-the-record`;
    if (S.side) side(S.side, true);
    App.setBadge('browser', st.blockedTotal ? fmt.compact(st.blockedTotal) : '');
  }
  async function side(kind, soft) {
    S.side = kind; const p = $('#pb-side', root); p.classList.toggle('hidden', !kind); syncGeom(); if (!kind) return;
    const st = S.st || {}; const head = (t, ic) => `<div class="card-h"><div class="title">${icon(ic)}${t}</div><button class="btn icon sm ghost" data-side="">${icon('x')}</button></div>`;
    if (kind === 'shield') {
      const log = soft && S.log ? S.log : (S.log = await api('pbShieldLog').catch(() => ({ recent: [], top: [] })));
      p.innerHTML = head('Privacy shield', 'shield') + `<div class="scroll grow"><div class="card-b"><div class="row" style="gap:12px"><div class="shield-big ${st.siteAllowed ? 'off' : ''}">${icon('shield-check', '', 28)}</div><div><div class="h2">${fmt.num(st.siteBlocked || 0)}</div><div class="faint" style="font-size:12px">blocked on ${esc(st.host || 'this page')}</div></div></div>
        <button class="btn sm ${st.siteAllowed ? 'primary' : ''}" data-a="allowsite" style="margin-top:12px;width:100%">${st.siteAllowed ? 'Re-enable protection on this site' : 'Allow trackers on this site'}</button></div>
        <div class="card-b" style="border-top:1px solid var(--border)">${[['block_trackers', 'Block trackers & ads', `${fmt.num(st.blocklistSize)} domains`], ['https_only', 'HTTPS-Only mode', 'Upgrade insecure connections'], ['block_third_party_cookies', 'Block third-party cookies', 'Stops cross-site tracking'], ['send_gpc', 'Global Privacy Control', 'Sends Sec-GPC & DNT'], ['fingerprint_shield', 'Fingerprint shield', 'Spoof hardware & add canvas noise'], ['webrtc_public_only', 'WebRTC leak protection', 'Hide local IP addresses'], ['javascript', 'JavaScript', 'Disable for maximum safety'], ['images', 'Load images', ''], ['webgl', 'WebGL', 'Off reduces fingerprinting'], ['block_popups', 'Block pop-ups', '']].map(([k, l, d]) => `<label class="row" style="gap:10px;padding:6px 0"><div class="grow"><div style="font-size:12.75px">${l}</div>${d ? `<div class="faint" style="font-size:11px">${d}</div>` : ''}</div><span class="switch"><input type="checkbox" data-opt="${k}" ${st.options?.[k] ? 'checked' : ''}><i></i></span></label>`).join('')}
          <div class="field" style="margin-top:8px"><label>User-Agent profile</label><select class="select sm" data-opt-sel="user_agent">${(st.userAgents || []).map((u) => `<option ${st.options.user_agent === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
          <div class="field" style="margin-top:8px"><label>Search engine</label><select class="select sm" data-opt-sel="search_engine">${(st.engines || []).map((u) => `<option ${st.options.search_engine === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></div></div>
        <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:6px">Most blocked</div>${(log.top || []).slice(0, 10).map((x) => `<div class="row between" style="font-size:12px;padding:3px 0"><span class="truncate mono">${esc(x.rule)}</span><b class="mono">${x.count}</b></div>`).join('') || '<span class="faint" style="font-size:12px">Nothing blocked yet.</span>'}
          <div class="eyebrow" style="margin:12px 0 6px">Live log</div>${(log.recent || []).slice(0, 25).map((x) => `<div style="font-size:11.5px;padding:2px 0" class="truncate"><span class="faint mono">${esc(x.t)}</span> <span class="bad">✕</span> ${esc(x.host)} <span class="faint">on ${esc(x.site)}</span></div>`).join('')}</div>
        <div class="card-b" style="border-top:1px solid var(--border)"><div class="eyebrow" style="margin-bottom:6px">Custom blocklist</div><div class="row" style="gap:6px"><input class="input sm grow" id="pb-bl" placeholder="domain.com"><button class="btn sm" data-a="bladd">${icon('plus')}</button></div><div id="pb-bls" style="margin-top:8px"></div></div></div>`;
      api('pbBlocklist').then((rows) => { const el = $('#pb-bls', root); if (el) el.innerHTML = (rows || []).map((r) => `<div class="row between" style="font-size:12px;padding:2px 0"><span class="mono truncate">${esc(r.domain)}</span><button class="btn icon sm ghost" data-blrm="${attr(r.domain)}">${icon('x', '', 12)}</button></div>`).join(''); });
    }
    if (kind === 'bookmarks') { S.bookmarks = await api('listBrowserBookmarks').catch(() => []); const cats = [...new Set(S.bookmarks.map((b) => b.category || 'General'))]; p.innerHTML = head('Bookmarks', 'bookmark') + `<div class="scroll grow">${cats.map((c) => `<div class="eyebrow" style="padding:12px 14px 4px">${esc(c)}</div>${S.bookmarks.filter((b) => (b.category || 'General') === c).map((b) => `<div class="li" data-go="${attr(b.url)}" style="padding:7px 14px"><img src="https://icons.duckduckgo.com/ip3/${attr(new URL(b.url).hostname)}.ico" width="16" height="16" onerror="this.style.visibility='hidden'"><div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.75px">${esc(b.title)}</div><div class="sub truncate">${esc(b.url)}</div></div><button class="btn icon sm ghost" data-bmdel="${b.id}">${icon('x', '', 12)}</button></div>`).join('')}`).join('') || '<div class="card-b faint">No bookmarks</div>'}</div><div style="padding:10px;border-top:1px solid var(--border)"><button class="btn sm" data-a="bmexport" style="width:100%">${icon('download')}Export bookmarks (HTML)</button></div>`; }
    if (kind === 'history') { const hs = await api('pbHistory').catch(() => []); p.innerHTML = head('Session history', 'history') + `<div class="faint" style="font-size:11.5px;padding:8px 14px">Kept in memory only — erased when you burn data or quit.</div><div class="scroll grow">${hs.map((x) => `<div class="li" data-go="${attr(x.url)}" style="padding:7px 14px"><span class="faint mono" style="font-size:11px">${esc(x.t)}</span><div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.5px">${esc(x.title || x.url)}</div><div class="sub truncate">${esc(x.url)}</div></div></div>`).join('') || '<div class="card-b faint">Nothing yet</div>'}</div>`; }
    if (kind === 'downloads') { p.innerHTML = head('Downloads', 'download') + `<div class="scroll grow">${(st.downloads || []).map((d) => `<div class="li" style="padding:9px 14px;flex-direction:column;align-items:stretch"><div class="row between"><b class="truncate" style="font-size:12.5px">${esc(d.name)}</b>${d.done ? `<button class="btn icon sm ghost" data-reveal="${attr(d.path)}">${icon('folder')}</button>` : ''}</div><div class="progress" style="margin-top:6px"><i style="width:${d.total > 0 ? d.received / d.total * 100 : d.done ? 100 : 10}%"></i></div><div class="faint" style="font-size:11px;margin-top:4px">${fmt.bytes(d.received)}${d.total > 0 ? ' / ' + fmt.bytes(d.total) : ''}${d.done ? ' · done' : ''}</div></div>`).join('') || '<div class="card-b faint">No downloads in this session. Files are saved to ~/Downloads.</div>'}</div>`; }
  }
  function reader(json) {
    let d; try { d = JSON.parse(json); } catch { return UI.toast('Reader view unavailable for this page', 'warn'); }
    if (!d || !d.html || d.words < 60) return UI.toast('No readable article found on this page', 'warn');
    UI.modal({ size: 'xl', body: `<article style="max-width:740px;margin:0 auto;padding:10px 0 40px"><div class="row between"><span class="badge acc">${esc(d.site)}</span><div class="row" style="gap:6px"><span class="faint" style="font-size:12px">${Math.max(1, Math.round(d.words / 230))} min read</span><button class="btn icon sm ghost" data-close>${icon('x')}</button></div></div><h1 style="font-size:32px;line-height:1.2;letter-spacing:-.02em">${esc(d.title)}</h1>${d.byline ? `<div class="faint">${esc(d.byline)}</div>` : ''}${d.hero ? `<img src="${attr(d.hero)}" style="width:100%;border-radius:14px;margin:18px 0">` : ''}<div class="md reader" style="font-size:17px;line-height:1.8">${d.html}</div></article>` })
      .el.querySelectorAll('.reader script, .reader style').forEach((n) => n.remove());
  }
  async function burn() { if (await UI.confirm('Close all tabs and permanently destroy cookies, cache, history and site data for this session?', { title: 'Burn browsing data', ok: 'Burn everything', danger: true })) api('pbClearData', true); }

  App.register({
    id: 'browser', title: 'Privacy Browser', navTitle: 'Browser', subtitle: 'Off-the-record · tracker blocking · HTTPS-only', icon: 'shield', group: 'Tools',
    commands: [{ label: 'Browser: New private tab', icon: 'shield', run: () => App.go('browser', { url: '' }) }, { label: 'Browser: Burn browsing data', icon: 'flame', run: () => burn() }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.pb-tabs{display:flex;align-items:flex-end;gap:2px;padding:8px 10px 0;background:var(--surface);border-bottom:1px solid var(--border);overflow-x:auto;min-height:44px}.pb-tab{display:flex;align-items:center;gap:7px;width:200px;min-width:110px;padding:7px 8px 8px 11px;border-radius:10px 10px 0 0;font-size:12.5px;color:var(--muted);cursor:pointer;border:1px solid transparent;border-bottom:0}.pb-tab:hover{background:var(--hover)}.pb-tab.on{background:var(--bg);color:var(--text);border-color:var(--border)}.pb-tab img{border-radius:3px}
        .pb-x{margin-left:auto;border:0;background:none;color:var(--faint);border-radius:5px;padding:2px;cursor:pointer;display:grid}.pb-x:hover{background:var(--active);color:var(--text)}
        .pb-bar{display:flex;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid var(--border);position:relative}.pb-omni{flex:1;display:flex;align-items:center;gap:8px;height:36px;padding:0 6px 0 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border)}.pb-omni:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}.pb-omni input{flex:1;border:0;background:none;outline:0;font-size:13.5px}
        #pb-prog{position:absolute;left:0;bottom:-1px;height:2px;background:var(--accent);transition:width .2s,opacity .4s}#pb-shield{position:relative;color:var(--ok)}#pb-shield.off{color:var(--muted)}#pb-shield b{position:absolute;top:-4px;right:-6px;min-width:16px;height:16px;border-radius:8px;background:var(--ok);color:#000;font:700 9.5px/16px var(--font-sans);padding:0 3px}#pb-shield b:empty{display:none}
        .shield-big{width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:color-mix(in oklab,var(--ok) 18%,transparent);color:var(--ok)}.shield-big.off{background:var(--surface-3);color:var(--muted)}
        .pb-find{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--border);background:var(--surface)}#pb-view{background:#0b0c10}</style>
        <div class="col" style="height:100%"><div class="pb-tabs" id="pb-tabs"></div>
        <div class="pb-bar"><button class="btn icon sm ghost" data-a="back">${icon('arrow-left')}</button><button class="btn icon sm ghost" data-a="forward">${icon('arrow-right')}</button><button class="btn icon sm ghost" data-a="reload">${icon('refresh')}</button><button class="btn icon sm ghost" data-a="home">${icon('home')}</button>
          <div class="pb-omni"><span id="pb-sec"></span><input id="pb-url" placeholder="Search privately or enter address" spellcheck="false"><button class="btn icon sm ghost" id="pb-star" data-a="star" data-tip="Bookmark" data-tip-pos="bottom">${icon('star')}</button></div>
          <button class="btn icon sm ghost" id="pb-shield" data-side="shield" data-tip="Privacy shield" data-tip-pos="bottom">${icon('shield-check')}<b></b></button><button class="btn icon sm ghost" data-a="reader" data-tip="Reader view" data-tip-pos="bottom">${icon('book-open')}</button>
          <div class="row" style="gap:0"><button class="btn icon sm ghost" data-a="zo">${icon('minus')}</button><span id="pb-zoom" class="mono faint" style="font-size:11px;width:38px;text-align:center;cursor:pointer" data-a="z0"></span><button class="btn icon sm ghost" data-a="zi">${icon('plus')}</button></div>
          <button class="btn icon sm ghost" data-a="mute">${icon('volume')}</button><button class="btn icon sm ghost" data-side="bookmarks" data-tip="Bookmarks" data-tip-pos="bottom">${icon('bookmark')}</button><button class="btn icon sm ghost" data-a="menu">${icon('more-v')}</button><div id="pb-prog"></div></div>
        <div class="pb-find hidden" id="pb-find">${icon('search', 'faint')}<input class="input sm" id="pb-fq" placeholder="Find in page" style="width:260px"><span class="faint mono" id="pb-fr" style="font-size:11.5px"></span><button class="btn icon sm ghost" data-a="fprev">${icon('chevron-up')}</button><button class="btn icon sm ghost" data-a="fnext">${icon('chevron-down')}</button><button class="btn icon sm ghost" data-a="fclose">${icon('x')}</button></div>
        <div class="row grow" style="min-height:0;align-items:stretch"><div id="pb-view" class="grow"></div><div class="panel-col hidden" id="pb-side" style="width:330px;border-left:1px solid var(--border)"></div></div>
        <div class="row" id="pb-status" style="padding:4px 12px;font-size:11px;color:var(--muted);border-top:1px solid var(--border);gap:6px"></div></div>`;
      view = $('#pb-view', el);
      if (!hasBackend()) { view.innerHTML = UI.empty('shield', 'Native browser engine unavailable', 'Run Aether through app.py to use the privacy browser.'); return; }
      const b = await bridgeReady;
      b.browserEvent.connect((json) => { const ev = JSON.parse(json); if (ev.type === 'state') { S.st = ev.state; render(); } if (ev.type === 'toast') { const stEl = $('#pb-status', root); if (App.current === 'browser' && stEl) { stEl.innerHTML = `${icon('info', 'accent', 13)} ${esc(ev.message)}`; clearTimeout(S.flashT); S.flashT = setTimeout(render, 5000); } else UI.toast(ev.message, 'info'); } if (ev.type === 'reader') reader(ev.data); if (ev.type === 'find') $('#pb-fr', root).textContent = ev.total ? `${ev.active}/${ev.total}` : 'No matches'; });
      b.appEvent.connect(() => syncGeom());
      Bus.on('overlay', syncGeom); Bus.on('route', syncGeom); window.addEventListener('resize', syncGeom); new ResizeObserver(syncGeom).observe(view);
      document.addEventListener('visibilitychange', syncGeom);
      S.bookmarks = await api('listBrowserBookmarks').catch(() => []);
      S.st = await api('pbGetState'); S.ready = true; render(); syncGeom();
      const url = $('#pb-url', el);
      url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { api('pbNavigate', url.value.trim()); url.blur(); } if (e.key === 'Escape') { url.value = S.st?.url || ''; url.blur(); } });
      url.addEventListener('focus', () => setTimeout(() => url.select(), 0));
      const tabs = $('#pb-tabs', el);
      tabs.addEventListener('dragstart', (e) => { const t = e.target.closest('[data-tab]'); if (t) e.dataTransfer.setData('text/plain', t.dataset.tab); });
      tabs.addEventListener('dragover', (e) => e.preventDefault());
      tabs.addEventListener('drop', (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); const over = e.target.closest('[data-tab]'); if (id && over) api('pbMoveTab', id, [...tabs.querySelectorAll('[data-tab]')].indexOf(over)); });
      tabs.addEventListener('auxclick', (e) => { const t = e.target.closest('[data-tab]'); if (t && e.button === 1) api('pbCloseTab', t.dataset.tab); });
      el.addEventListener('click', async (e) => {
        const cl = e.target.closest('[data-close]'); if (cl) { e.stopPropagation(); api('pbCloseTab', cl.dataset.close); return; }
        const tb = e.target.closest('[data-tab]'); if (tb) { api('pbActivate', tb.dataset.tab); return; }
        const sd = e.target.closest('[data-side]'); if (sd) { side(S.side === sd.dataset.side ? null : sd.dataset.side || null); return; }
        const go = e.target.closest('[data-go]'); if (go) { api('pbNavigate', go.dataset.go); return; }
        const bd = e.target.closest('[data-bmdel]'); if (bd) { e.stopPropagation(); await api('deleteBrowserBookmark', +bd.dataset.bmdel); side('bookmarks'); return; }
        const br = e.target.closest('[data-blrm]'); if (br) { await api('pbRemoveBlocked', br.dataset.blrm); side('shield'); return; }
        const rv = e.target.closest('[data-reveal]'); if (rv) { api('revealInFolder', rv.dataset.reveal); return; }
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const st = S.st;
        const simple = { back: 'back', forward: 'forward', home: 'home', mute: 'mute', reader: 'reader', allowsite: 'allowsite' };
        if (simple[a]) return api('pbAction', simple[a], '');
        if (a === 'reload') return api('pbAction', st.tabs.find((t) => t.id === st.active)?.loading ? 'stop' : 'reload', '');
        if (a === 'newtab') return api('pbNewTab', '');
        if (a === 'zi' || a === 'zo' || a === 'z0') return api('pbAction', 'zoom', String(a === 'z0' ? 1 : Math.round(((st.options.zoom || 1) + (a === 'zi' ? 0.1 : -0.1)) * 10) / 10));
        if (a === 'star') { if (!st.url) return; const ex = S.bookmarks.find((x) => x.url === st.url); if (ex) { await api('deleteBrowserBookmark', ex.id); UI.toast('Bookmark removed', 'info'); } else { const act = st.tabs.find((t) => t.id === st.active); await api('addBrowserBookmark', act?.title || st.url, st.url, 'Saved', ''); UI.toast('Bookmarked', 'ok'); } S.bookmarks = await api('listBrowserBookmarks'); render(); return; }
        if (a === 'fnext' || a === 'fprev') return api('pbAction', a === 'fnext' ? 'find' : 'findprev', $('#pb-fq', root).value);
        if (a === 'fclose') { api('pbAction', 'find', ''); $('#pb-find', root).classList.add('hidden'); syncGeom(); return; }
        if (a === 'bladd') { const d = $('#pb-bl', root).value.trim(); if (d) { await api('pbAddBlocked', d); side('shield'); } return; }
        if (a === 'bmexport') { const html = await api('exportBookmarksHtml'); api('saveTextAs', 'bookmarks.html', 'HTML (*.html)', typeof html === 'string' ? html : html.html || ''); return; }
        if (a === 'menu') { const r = e.target.closest('[data-a]').getBoundingClientRect(); UI.menu(r.right - 240, r.bottom + 4, [
          { label: 'New tab', icon: 'plus', kbd: 'Ctrl+T', fn: () => api('pbNewTab', '') }, { label: 'Find in page', icon: 'search', kbd: 'Ctrl+F', fn: () => { $('#pb-find', root).classList.remove('hidden'); syncGeom(); $('#pb-fq', root).focus(); } },
          { label: 'Reader view', icon: 'book-open', fn: () => api('pbAction', 'reader', '') }, { label: 'Save page as PDF', icon: 'printer', fn: () => api('pbAction', 'pdf', '') }, { label: 'Screenshot page', icon: 'camera', fn: () => api('pbAction', 'screenshot', '') }, { label: 'View page source', icon: 'code', fn: () => api('pbAction', 'viewsource', '') }, { label: 'Hard reload (bypass cache)', icon: 'refresh', fn: () => api('pbAction', 'hardreload', '') },
          { label: 'Open in system browser', icon: 'external', fn: () => S.st.url && api('openExternalUrl', S.st.url) }, { label: 'Copy page URL', icon: 'copy', fn: () => { copyText(S.st.url || ''); UI.toast('Copied', 'ok'); } }, '-',
          { label: 'History', icon: 'history', fn: () => side('history') }, { label: 'Downloads', icon: 'download', fn: () => side('downloads') }, { label: 'Privacy shield', icon: 'shield', fn: () => side('shield') }, '-',
          { label: 'Clear cache & cookies', icon: 'trash', fn: () => api('pbClearData', false) }, { label: 'Burn everything', icon: 'flame', danger: true, fn: burn }]); }
      });
      el.addEventListener('change', async (e) => { const o = e.target.dataset.opt; if (o) { await api('pbSetOptions', JSON.stringify({ [o]: e.target.checked })); if (['javascript', 'images', 'webgl', 'fingerprint_shield'].includes(o)) UI.toast('Applies to newly loaded pages', 'info', { action: { label: 'Reload', fn: () => api('pbAction', 'reload', '') } }); } const os = e.target.dataset.optSel; if (os) await api('pbSetOptions', JSON.stringify({ [os]: e.target.value })); });
      $('#pb-fq', el).addEventListener('input', debounce((e) => api('pbAction', 'find', e.target.value), 200));
      $('#pb-fq', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') api('pbAction', e.shiftKey ? 'findprev' : 'find', e.target.value); if (e.key === 'Escape') el.querySelector('[data-a=fclose]').click(); });
      document.addEventListener('keydown', (e) => { if (App.current !== 'browser') return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 't') { e.preventDefault(); api('pbNewTab', ''); } if ((e.ctrlKey || e.metaKey) && k === 'l') { e.preventDefault(); url.focus(); } if ((e.ctrlKey || e.metaKey) && k === 'w' && S.st?.active) { e.preventDefault(); api('pbCloseTab', S.st.active); } if ((e.ctrlKey || e.metaKey) && k === 'f') { e.preventDefault(); el.querySelector('[data-a=menu]'); $('#pb-find', root).classList.remove('hidden'); syncGeom(); $('#pb-fq', root).focus(); } });
    },
    show(p) { syncGeom(); setTimeout(syncGeom, 80); if (p && p.url !== undefined && S.ready) api('pbNewTab', p.url || ''); },
    hide() { if (S.ready) api('pbSetGeometry', 0, 0, 0, 0, false); },
  });
})();
