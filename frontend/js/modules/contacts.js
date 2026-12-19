/* Contacts — A–Z directory, groups, favourites, profile with quick actions, interaction timeline, birthdays, duplicates, vCard import/export. */
(function () {
  'use strict';
  const CATS = ['Personal', 'Family', 'Professional', 'VIP', 'Emergency'];
  const CAT_C = { Personal: '#10b981', Family: '#f97316', Professional: '#3b82f6', VIP: '#a855f7', Emergency: '#ef4444' };
  const LOG = { Call: 'phone', Meeting: 'users', Email: 'mail', Note: 'edit', Message: 'mail' };
  const S = { list: [], cur: null, cat: '', q: '', fav: false };
  let root;
  const name = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.organization || 'Unnamed';
  const avatar = (c, size = 34) => `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${size * 0.38}px;background:${colorFor(name(c))}">${esc(initials(name(c)))}</span>`;
  function bdayInfo(b) { if (!b) return null; const d = new Date(b + 'T12:00'); if (isNaN(d)) return null; const now = new Date(); const next = new Date(now.getFullYear(), d.getMonth(), d.getDate()); if (next < new Date(now.toDateString())) next.setFullYear(now.getFullYear() + 1); const days = Math.round((next - new Date(now.toDateString())) / 86400000); return { next, days, age: d.getFullYear() > 1900 ? next.getFullYear() - d.getFullYear() : null }; }

  async function load() { S.list = await api('listContacts', '', '').catch(() => []); renderList(); if (S.cur) { const c = S.list.find((x) => x.id === S.cur.id); c ? openContact(c.id) : overview(); } else overview(); }
  function renderList() {
    const q = S.q.toLowerCase();
    const list = S.list.filter((c) => (!S.cat || c.relationship_category === S.cat) && (!S.fav || c.is_favorite) && (!q || [name(c), c.organization, c.email_primary, c.phone_primary, c.job_title, c.tags, c.notes].join(' ').toLowerCase().includes(q))).sort((a, b) => name(a).localeCompare(name(b)));
    const groups = {}; list.forEach((c) => { const k = /[a-z]/i.test(name(c)[0]) ? name(c)[0].toUpperCase() : '#'; (groups[k] = groups[k] || []).push(c); });
    $('#ct-count', root).textContent = fmt.plural(list.length, 'contact');
    $('#ct-list', root).innerHTML = list.length ? Object.keys(groups).sort().map((k) => `<div class="ct-g" id="ct-g-${k}">${k}</div>${groups[k].map((c) => `<div class="li ${S.cur && S.cur.id === c.id ? 'on' : ''}" data-id="${c.id}">${avatar(c)}<div class="grow" style="min-width:0"><div class="row" style="gap:6px"><b class="truncate" style="font-weight:560">${esc(name(c))}</b>${c.is_favorite ? icon('star', 'warn', 12) : ''}</div><div class="sub truncate">${esc([c.job_title, c.organization].filter(Boolean).join(' · ') || c.email_primary || c.phone_primary || '')}</div></div><span style="width:7px;height:7px;border-radius:50%;background:${CAT_C[c.relationship_category] || '#64748b'}" title="${attr(c.relationship_category)}"></span></div>`).join('')}`).join('') : UI.empty('users', 'No contacts', S.q ? 'Try another search.' : 'Add your first contact or import a vCard file.');
    $('#ct-az', root).innerHTML = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('').map((l) => `<span class="${groups[l] ? '' : 'faint'}" data-az="${l}">${l}</span>`).join('');
  }
  function overview() {
    S.cur = null; renderList();
    const bd = S.list.map((c) => ({ c, b: bdayInfo(c.birthday) })).filter((x) => x.b).sort((a, b) => a.b.days - b.b.days).slice(0, 8);
    const counts = CATS.map((k) => ({ label: k, value: S.list.filter((c) => c.relationship_category === k).length, color: CAT_C[k] }));
    const recent = S.list.slice().sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 6);
    $('#ct-main', root).innerHTML = `<div class="page"><div class="page-h"><div><div class="h1">People</div><div class="muted">${S.list.length} contacts · ${S.list.filter((c) => c.is_favorite).length} favourites</div></div><button class="btn primary" data-act="new">${icon('plus')}New contact</button></div>
      <div class="grid g3"><div class="card"><div class="card-h"><div class="title">${icon('cake')}Upcoming birthdays</div></div><div class="list">${bd.map(({ c, b }) => `<div class="li" data-id="${c.id}">${avatar(c, 30)}<div class="grow"><div>${esc(name(c))}</div><div class="sub">${fmt.date(b.next, { month: 'long', day: 'numeric' })}${b.age ? ` · turns ${b.age}` : ''}</div></div><span class="badge ${b.days <= 7 ? 'warn' : ''}">${b.days === 0 ? 'Today 🎉' : b.days === 1 ? 'Tomorrow' : `in ${b.days} d`}</span></div>`).join('') || '<div class="card-b faint">Add birthdays to contacts to see them here.</div>'}</div></div>
      <div class="card"><div class="card-h"><div class="title">${icon('pie-chart')}Groups</div></div><div class="card-b row" style="gap:16px">${Charts.donut(counts, { label: String(S.list.length), sub: 'contacts' })}<div class="col" style="gap:6px">${counts.map((p) => `<span class="row" style="gap:6px;font-size:12.5px;cursor:pointer" data-cat="${p.label}"><i style="width:9px;height:9px;border-radius:3px;background:${p.color}"></i>${p.label} <b>${p.value}</b></span>`).join('')}</div></div></div>
      <div class="card"><div class="card-h"><div class="title">${icon('history')}Recently updated</div></div><div class="list">${recent.map((c) => `<div class="li" data-id="${c.id}">${avatar(c, 30)}<div class="grow"><div>${esc(name(c))}</div><div class="sub">${esc(c.organization || c.relationship_category)}</div></div></div>`).join('')}</div></div></div></div>`;
  }
  async function openContact(id) {
    const c = await api('getContact', id); if (!c) return overview(); S.cur = c; renderList();
    const b = bdayInfo(c.birthday); const social = (c.social || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const field = (ic, l, v, act = '') => v ? `<div class="ct-f">${icon(ic, 'faint')}<div class="grow" style="min-width:0"><div class="faint" style="font-size:11px">${l}</div><div class="truncate" style="font-weight:520">${esc(v)}</div></div>${act}</div>` : '';
    const copyBtn = (v) => `<button class="btn icon sm ghost" data-copy="${attr(v)}" data-tip="Copy">${icon('copy')}</button>`;
    $('#ct-main', root).innerHTML = `<div class="page" style="max-width:980px"><div class="row" style="gap:20px;align-items:center;margin-bottom:20px">${avatar(c, 84)}<div class="grow"><div class="row" style="gap:10px"><div class="h1" style="font-size:28px">${esc(name(c))}</div><button class="btn icon sm ghost" data-act="fav" style="color:${c.is_favorite ? 'var(--warn)' : 'var(--muted)'}">${icon('star')}</button></div><div class="text2">${esc([c.job_title, c.organization].filter(Boolean).join(' at '))}</div><div class="row wrap" style="gap:6px;margin-top:8px"><span class="badge" style="background:${CAT_C[c.relationship_category]}22;color:${CAT_C[c.relationship_category]}">${esc(c.relationship_category)}</span>${(c.tags || '').split(',').filter(Boolean).map((t) => `<span class="badge acc">#${esc(t.trim())}</span>`).join('')}</div></div>
      <div class="row" style="gap:6px">${c.email_primary ? `<button class="btn" data-mail="${attr(c.email_primary)}">${icon('mail')}Email</button>` : ''}${c.phone_primary ? `<button class="btn" data-tel="${attr(c.phone_primary)}">${icon('phone')}Call</button>` : ''}<button class="btn" data-act="edit">${icon('edit')}Edit</button><button class="btn icon" data-act="more">${icon('more-h')}</button></div></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px"><div class="col" style="gap:14px"><div class="card"><div class="card-h"><div class="title">${icon('user')}Details</div></div><div class="card-b col" style="gap:4px">
        ${field('mail', 'Email', c.email_primary, copyBtn(c.email_primary))}${field('mail', 'Email (other)', c.email_secondary, copyBtn(c.email_secondary))}${field('phone', 'Phone', c.phone_primary, copyBtn(c.phone_primary))}${field('phone', 'Phone (other)', c.phone_secondary, copyBtn(c.phone_secondary))}
        ${field('map-pin', 'Address', c.address, `<button class="btn icon sm ghost" data-map="${attr(c.address)}" data-tip="Show on map">${icon('map')}</button>`)}${field('link', 'Website', c.website, `<button class="btn icon sm ghost" data-web="${attr(c.website)}">${icon('external')}</button>`)}
        ${b ? field('cake', 'Birthday', `${fmt.date(c.birthday + 'T12:00', { year: c.birthday.startsWith('1900') ? undefined : 'numeric', month: 'long', day: 'numeric' })}${b.age ? ` · turns ${b.age}` : ''} · ${b.days === 0 ? 'today!' : 'in ' + b.days + ' days'}`) : ''}${social.map((s) => field('share', 'Social', s)).join('')}
        ${!c.email_primary && !c.phone_primary && !c.address ? '<div class="faint">No contact details yet.</div>' : ''}</div></div>
        ${c.notes ? `<div class="card"><div class="card-h"><div class="title">${icon('file-text')}Notes</div></div><div class="card-b md" style="font-size:13px">${Markdown.render(c.notes)}</div></div>` : ''}</div>
        <div class="card"><div class="card-h"><div class="title">${icon('history')}Interactions</div><span class="faint" style="font-size:11.5px">${(c.logs || []).length} logged</span></div><div class="card-b"><div class="row" style="gap:6px;margin-bottom:12px"><select class="select sm" id="lg-t" style="width:110px">${Object.keys(LOG).map((k) => `<option>${k}</option>`).join('')}</select><input class="input sm grow" id="lg-s" placeholder="What happened? (Enter to log)"></div>
        <div class="tline">${(c.logs || []).map((l) => `<div class="tl-i"><span class="tl-d">${icon(LOG[l.log_type] || 'edit', '', 12)}</span><div><div style="font-size:13px">${esc(l.summary)}</div><div class="faint" style="font-size:11px">${esc(l.log_type)} · ${fmt.dt(String(l.logged_at).replace(' ', 'T') + 'Z')}</div></div></div>`).join('') || '<div class="faint" style="font-size:12.5px">No interactions logged yet. Keep track of calls, meetings and follow-ups here.</div>'}</div></div></div></div></div>`;
    $('#lg-s', root).onkeydown = async (e) => { if (e.key === 'Enter' && e.target.value.trim()) { await api('addContactLog', c.id, $('#lg-t', root).value, e.target.value.trim()); openContact(c.id); } };
  }
  async function edit(c) {
    c = c || { relationship_category: S.cat || 'Personal' };
    const r = await UI.formModal({ title: c.id ? 'Edit contact' : 'New contact', icon: 'user', size: 'wide', fields: [
      { key: 'first_name', label: 'First name', autofocus: true }, { key: 'last_name', label: 'Last name' }, { key: 'organization', label: 'Organization' }, { key: 'job_title', label: 'Job title' },
      { key: 'email_primary', label: 'Email', type: 'email' }, { key: 'email_secondary', label: 'Email (other)', type: 'email' }, { key: 'phone_primary', label: 'Phone', type: 'tel' }, { key: 'phone_secondary', label: 'Phone (other)', type: 'tel' },
      { key: 'address', label: 'Address', span: 2 }, { key: 'website', label: 'Website' }, { key: 'birthday', label: 'Birthday', type: 'date' },
      { key: 'relationship_category', label: 'Group', type: 'select', options: CATS }, { key: 'tags', label: 'Tags (comma separated)' }, { key: 'social', label: 'Social handles (comma separated)', span: 2 },
      { key: 'notes', label: 'Notes (Markdown)', type: 'textarea', span: 2, rows: 4 }, { key: 'is_favorite', label: 'Favourite', type: 'switch', hint: 'Show in favourites' }], values: c });
    if (!r) return; if (!r.first_name && !r.last_name && !r.organization) { UI.toast('A name or organization is required', 'warn'); return; }
    if (!r.first_name) r.first_name = r.organization || r.last_name;
    const out = c.id ? await api('updateContact', c.id, JSON.stringify(r)) : await api('createContact', JSON.stringify(r));
    await load(); openContact(out.id); UI.toast(c.id ? 'Contact updated' : 'Contact created', 'ok');
  }
  // --------------------------------------------------------------- vCard
  function parseVcf(text) {
    const cards = text.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1);
    return cards.map((b) => {
      const lines = b.split(/\r?\n/); const get = (k) => lines.filter((l) => new RegExp(`^(item\\d+\\.)?${k}[;:]`, 'i').test(l)).map((l) => l.slice(l.indexOf(':') + 1).replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, '\n').trim());
      const n = (get('N')[0] || '').split(';'); const fn = get('FN')[0] || ''; const emails = get('EMAIL'), tels = get('TEL'); const adr = (get('ADR')[0] || '').split(';').filter(Boolean).join(', ');
      const bday = get('BDAY')[0] || ''; const bd = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(bday) || /^--(\d{2})-?(\d{2})/.exec(bday);
      return { first_name: n[1] || fn.split(' ')[0] || '', last_name: n[0] || fn.split(' ').slice(1).join(' '), organization: (get('ORG')[0] || '').split(';')[0], job_title: get('TITLE')[0] || '', email_primary: emails[0] || '', email_secondary: emails[1] || '', phone_primary: tels[0] || '', phone_secondary: tels[1] || '', address: adr, website: get('URL')[0] || '', notes: get('NOTE')[0] || '', birthday: bd ? (bd.length === 4 ? `${bd[1]}-${bd[2]}-${bd[3]}` : `1900-${bd[1]}-${bd[2]}`) : '', relationship_category: 'Personal' };
    }).filter((c) => c.first_name || c.last_name || c.organization);
  }
  async function importVcf() {
    const paths = await api('openFilesDialog', 'Import contacts', 'vCard (*.vcf *.vcard)'); if (!paths || !paths.length) return; let n = 0, dup = 0;
    for (const p of paths) { const f = await api('readTextFile', p); for (const c of parseVcf(f.text)) { if (S.list.some((x) => name(x).toLowerCase() === name(c).toLowerCase() && (x.email_primary || '') === c.email_primary)) { dup++; continue; } await api('createContact', JSON.stringify(c)); n++; } }
    UI.toast(`Imported ${n} contacts${dup ? `, skipped ${dup} duplicates` : ''}`, 'ok'); load();
  }
  async function exportAll() { let out = ''; for (const c of S.list) out += (await api('exportContactVCard', c.id)) + '\r\n'; const r = await api('saveTextAs', 'contacts.vcf', 'vCard (*.vcf)', out); if (r && r.path) UI.toast(`Exported ${S.list.length} contacts`, 'ok'); }
  async function duplicates() {
    const d = await api('findDuplicateContacts').catch(() => []);
    UI.modal({ title: 'Possible duplicates', icon: 'users', size: 'wide', body: Array.isArray(d) && d.length ? `<div class="list card">${d.map((x) => `<div class="li">${icon('users', 'warn')}<div class="grow"><div>${esc(x.contact_a?.name || x.name_a || JSON.stringify(x.contact_a || '')).slice(0, 80)} ⟷ ${esc(x.contact_b?.name || x.name_b || JSON.stringify(x.contact_b || '')).slice(0, 80)}</div><div class="sub">${esc(x.reason || '')} ${x.similarity != null ? '· similarity ' + Math.round(x.similarity * 100) + '%' : ''}</div></div></div>`).join('')}</div>` : '<p class="muted">No likely duplicates found.</p>' });
  }

  App.register({
    id: 'contacts', title: 'Contacts', subtitle: 'People · interactions · birthdays', icon: 'users', group: 'Productivity',
    commands: [{ label: 'New contact', icon: 'user', run: () => App.go('contacts', { new: true }) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.ct-g{position:sticky;top:0;z-index:1;padding:4px 16px;font:600 11px var(--font-sans);color:var(--muted);background:var(--surface-2);border-bottom:1px solid var(--border)}
        .ct-az{display:flex;flex-direction:column;justify-content:center;gap:1px;padding:0 4px;font-size:10px;font-weight:600;text-align:center}.ct-az span{cursor:pointer;color:var(--accent-2)}.ct-az span.faint{cursor:default;color:var(--faint)}
        .ct-f{display:flex;align-items:center;gap:12px;padding:8px 4px;border-bottom:1px solid var(--border)}.ct-f:last-child{border:0}
        .tline{position:relative;padding-left:22px}.tline::before{content:"";position:absolute;left:9px;top:4px;bottom:4px;width:2px;background:var(--border)}.tl-i{position:relative;display:flex;gap:10px;margin-bottom:14px}.tl-d{position:absolute;left:-22px;top:0;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--surface-3);color:var(--accent-2);border:2px solid var(--surface)}</style>
        <div class="split" style="grid-template-columns:340px minmax(0,1fr)"><div class="panel-col"><div class="toolbar" style="flex-direction:column;align-items:stretch;gap:8px"><div class="row" style="gap:6px"><div class="input-icon grow">${icon('search')}<input class="input sm" id="ct-q" placeholder="Search name, company, email, phone…"></div><button class="btn primary sm" data-act="new">${icon('plus')}</button><button class="btn icon sm" id="ct-more">${icon('more-h')}</button></div>
          <div class="row wrap" style="gap:5px" id="ct-cats"><span class="chip on" data-cat="">All</span><span class="chip" data-fav>${icon('star', '', 12)}Favourites</span>${CATS.map((k) => `<span class="chip" data-cat="${k}"><i class="dot" style="background:${CAT_C[k]}"></i>${k}</span>`).join('')}</div><span class="faint" id="ct-count" style="font-size:11.5px"></span></div>
          <div class="row grow" style="min-height:0;align-items:stretch"><div class="scroll grow" id="ct-list"></div><div class="ct-az" id="ct-az"></div></div></div><div class="scroll" id="ct-main"></div></div>`;
      $('#ct-q', el).oninput = debounce((e) => { S.q = e.target.value; renderList(); }, 120);
      $('#ct-cats', el).onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; if ('fav' in c.dataset) { S.fav = !S.fav; c.classList.toggle('on', S.fav); } else { S.cat = c.dataset.cat; $$('#ct-cats [data-cat]', el).forEach((x) => x.classList.toggle('on', x === c)); } renderList(); };
      $('#ct-az', el).onclick = (e) => { const s = e.target.closest('[data-az]'); if (s) $('#ct-g-' + CSS.escape(s.dataset.az), el)?.scrollIntoView({ block: 'start' }); };
      $('#ct-more', el).onclick = (e) => UI.menuAt(e.currentTarget, [{ label: 'Import vCard (.vcf)…', icon: 'upload', fn: importVcf }, { label: 'Export all as vCard…', icon: 'download', fn: exportAll }, { label: 'Find duplicates', icon: 'users', fn: duplicates }]);
      el.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-act],[data-id],[data-copy],[data-mail],[data-tel],[data-map],[data-web],[data-cat]'); if (!t) return;
        if (t.closest('#ct-cats')) return;
        if (t.dataset.copy) { copyText(t.dataset.copy); UI.toast('Copied', 'ok'); return; }
        if (t.dataset.mail) { api('openExternalUrl', 'mailto:' + t.dataset.mail); return; }
        if (t.dataset.tel) { api('openExternalUrl', 'tel:' + t.dataset.tel.replace(/\s/g, '')); return; }
        if (t.dataset.map) { try { const r = await Net.json(`https://photon.komoot.io/api/?q=${encodeURIComponent(t.dataset.map)}&limit=1`); const f = r.features[0]; if (f) App.go('maps', { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: name(S.cur), sub: t.dataset.map }); else UI.toast('Address not found on map', 'warn'); } catch (er) { UI.toast(er.message, 'bad'); } return; }
        if (t.dataset.web) { App.go('browser', { url: /^https?:/.test(t.dataset.web) ? t.dataset.web : 'https://' + t.dataset.web }); return; }
        if (t.dataset.cat !== undefined && t.closest('#ct-main')) { S.cat = t.dataset.cat; renderList(); return; }
        const a = t.dataset.act;
        if (a === 'new') return edit();
        if (a === 'edit') return edit(S.cur);
        if (a === 'fav') { await api('updateContact', S.cur.id, JSON.stringify({ is_favorite: !S.cur.is_favorite })); await load(); return; }
        if (a === 'more') return UI.menuAt(t, [{ label: 'Export vCard…', icon: 'download', fn: async () => { const v = await api('exportContactVCard', S.cur.id); api('saveTextAs', name(S.cur).replace(/\s+/g, '_') + '.vcf', 'vCard (*.vcf)', v); } }, { label: 'Copy details', icon: 'copy', fn: () => { copyText([name(S.cur), S.cur.job_title, S.cur.organization, S.cur.email_primary, S.cur.phone_primary, S.cur.address].filter(Boolean).join('\n')); UI.toast('Copied', 'ok'); } }, { label: 'Add birthday to calendar', icon: 'cake', fn: async () => { if (!S.cur.birthday) return UI.toast('No birthday set', 'warn'); const b = bdayInfo(S.cur.birthday); await api('createCalendarEvent', JSON.stringify({ title: `🎂 ${name(S.cur)}'s birthday`, start_time: `${fmt.iso(b.next)} 00:00:00`, end_time: `${fmt.iso(new Date(+b.next + 86400000))} 00:00:00`, all_day: 1, recurrence: 'yearly', category: 'Social', remind_minutes_before: 1440 })); UI.toast('Yearly birthday event added', 'ok'); } }, '-', { label: 'Delete contact', icon: 'trash', danger: true, fn: async () => { if (await UI.confirm(`Delete ${name(S.cur)}?`, { danger: true, ok: 'Delete' })) { await api('deleteContact', S.cur.id); S.cur = null; load(); } } }]);
        if (t.dataset.id) openContact(+t.dataset.id);
      });
      await load();
    },
    show(p) { if (p && p.new) edit(); else if (p && p.open) openContact(+p.open); },
  });
})();
