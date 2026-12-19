/* News — briefing, curated feeds, search, live TV wall (YouTube), city live cams, reading list, reader view. */
(function () {
  'use strict';
  // --------------------------------------------------------------- catalogs (YouTube channel IDs verified)
  const CHANNELS = [
    ['UCNye-wNBqNL5ZzHSJj3l8Bg', 'Al Jazeera English', 'QA', 'Middle East', 'English', 1], ['UCknLrEdhRCp1aegoMqRaCZg', 'DW News', 'DE', 'Europe', 'English', 1], ['UCQfwfsi5VrQ8yKZ-UWmAEFg', 'France 24 English', 'FR', 'Europe', 'English', 1],
    ['UCoMdktPbSTixAyNGwb-UYkQ', 'Sky News', 'GB', 'Europe', 'English', 1], ['UCSrZ3UV4jOidv8ppoVuvW9Q', 'Euronews English', 'EU', 'Europe', 'English'], ['UC0vn8ISa4LKMunLbzaXLnOQ', 'GB News', 'GB', 'Europe', 'English'],
    ['UChqUTb7kYRX8-EiaN3XFrSQ', 'Reuters', 'GB', 'Global', 'English'], ['UC52X5wxOL_s5yw0dQk7NtgA', 'Associated Press', 'US', 'Global', 'English'],
    ['UCeY0bbntWzzVIaj2z3QigXg', 'NBC News NOW', 'US', 'North America', 'English', 1], ['UC8p1vwvWtl6T73JiExfWs1g', 'CBS News', 'US', 'North America', 'English'], ['UCJg9wBPyKMNA5sRDnvzmkdg', 'LiveNOW from FOX', 'US', 'North America', 'English'],
    ['UCCjG8NtOig0USdrT5D1FpxQ', 'NewsNation', 'US', 'North America', 'English'], ['UCIALMKvObZNtJ6AmdCLP7Lg', 'Bloomberg Television', 'US', 'North America', 'English', 1], ['UCvJJ_dzjViJCoLf5uKUTwoA', 'CNBC', 'US', 'North America', 'English'],
    ['UCEAZeUIeJs0IjQiqTCdVSIg', 'Yahoo Finance', 'US', 'North America', 'English'], ['UCuFFtHWoLl5fauMMD5Ww2jA', 'CBC News', 'CA', 'North America', 'English'], ['UChLtXXpo4Ge1ReTEboVvTDg', 'Global News', 'CA', 'North America', 'English'],
    ['UCLA_DiR1FfKNvjuUpBHmylQ', 'NASA', 'US', 'Global', 'English', 1],
    ['UC7fWeaHhqgM4Ry-RMpM2YYw', 'TRT World', 'TR', 'Middle East', 'English'], ['UCvHDpsWKADrDia0c99X37vg', 'i24NEWS English', 'IL', 'Middle East', 'English'],
    ['UCfiwzLy-8yKzIbsmZTzxDgw', 'Al Jazeera Arabic', 'QA', 'Middle East', 'Arabic'], ['UCahpxixMCwoANAftn6IxkTg', 'Al Arabiya', 'AE', 'Middle East', 'Arabic'], ['UCIJXOvggjKtCagMfxvcCzAA', 'Sky News Arabia', 'AE', 'Middle East', 'Arabic'],
    ['UCdTyuXgmJkG_O8_75eqej-w', 'France 24 Arabic', 'FR', 'Middle East', 'Arabic'], ['UC30ditU5JI16o5NbFsHde_Q', 'DW Arabic', 'DE', 'Middle East', 'Arabic'],
    ['UC_gUM8rL-Lrg6O3adPW9K1g', 'WION', 'IN', 'South Asia', 'English', 1], ['UCZFMm1mMw0F81Z37aaEzTUA', 'NDTV 24x7', 'IN', 'South Asia', 'English'], ['UCYPvAwZP8pZhSMW8qs7cVCw', 'India Today', 'IN', 'South Asia', 'English'],
    ['UC6RJ7-PaXg6TIH2BzZfTV7w', 'Times Now', 'IN', 'South Asia', 'English'], ['UCmRbHAgG2k2vDUvb3xsEunQ', 'CNBC-TV18', 'IN', 'South Asia', 'English'], ['UCKwucPzHZ7zCUIf7If-Wo1g', 'DD News', 'IN', 'South Asia', 'Hindi'],
    ['UCt4t-jeY85JegMlZ-E5UWtA', 'Aaj Tak', 'IN', 'South Asia', 'Hindi'], ['UCRWFSbif-RFENbBrSiez1DA', 'ABP News', 'IN', 'South Asia', 'Hindi'],
    ['UCSPEjw8F2nQDtmUKPFNF7_A', 'NHK World-Japan', 'JP', 'East Asia', 'English', 1], ['UC83jt4dlz1Gjl58fzQrrKZg', 'CNA', 'SG', 'East Asia', 'English', 1], ['UCgrNz-aDmcr2uuto8_DL2jg', 'CGTN', 'CN', 'East Asia', 'English'],
    ['UCGCZAYq5Xxojl_tSXcVJhiQ', 'ANN News', 'JP', 'East Asia', 'Japanese'], ['UC6AG81pAkf6Lbi_1VC5NmPA', 'TBS NEWS DIG', 'JP', 'East Asia', 'Japanese'], ['UCcQTRi69dsVYHN3exePtZ1A', 'KBS News', 'KR', 'East Asia', 'Korean'],
    ['UChlgI3UHCOnwUGzWzbJ3H5w', 'YTN', 'KR', 'East Asia', 'Korean'], ['UC5nwNW4KdC0SzrhF9BXEYOQ', 'TVBS News', 'TW', 'East Asia', 'Chinese'], ['UCE2606prvXQc_noEqKxVJXA', 'ABS-CBN News', 'PH', 'East Asia', 'Filipino'],
    ['UCVgO39Bk5sMo66-6o6Spn6Q', 'ABC News Australia', 'AU', 'Oceania', 'English', 1], ['UCIYLOcEUX6TbBo7HQVF2PKA', '9 News Australia', 'AU', 'Oceania', 'English'],
    ['UC1_E8NeF5QHY2dtdLRBCCLA', 'Africanews', 'CG', 'Africa', 'English', 1], ['UC8yH-uI81UUtEMDsowQyx1g', 'SABC News', 'ZA', 'Africa', 'English'], ['UCEXGDNclvmg6RW0vipJYsTQ', 'Channels TV', 'NG', 'Africa', 'English'],
    ['UCKVsdeoHExltrWMuK0hOWmg', 'KTN News Kenya', 'KE', 'Africa', 'English'], ['UChBQgieUidXV1CmDxSdRm3g', 'Citizen TV Kenya', 'KE', 'Africa', 'English'],
    ['UCCCPCZNChQdGa9EkATeye4g', 'France 24 Français', 'FR', 'Europe', 'French'], ['UCMIgOXM2JEQ2Pv2d0_PVfcg', 'DW Deutsch', 'DE', 'Europe', 'German'], ['UCZMsvbAhhRblVGXmEXW8TSA', 'WELT Nachrichten', 'DE', 'Europe', 'German'],
    ['UC5NOEUbkLheQcaaRldYW5GA', 'tagesschau', 'DE', 'Europe', 'German'],
    ['UCUdOoVWuWmgo1wByzcsyKDQ', 'France 24 Español', 'FR', 'Latin America', 'Spanish'], ['UCT4Jg8h03dD0iN3Pb5L0PMA', 'DW Español', 'DE', 'Latin America', 'Spanish'], ['UCFxHplbcoJK9m70c4VyTIxg', 'Milenio', 'MX', 'Latin America', 'Spanish'],
    ['UCvdwhh_fDyWccR42-rReZLw', 'CNN Brasil', 'BR', 'Latin America', 'Portuguese'],
  ].map(([id, name, cc, region, lang, featured]) => ({ id, name, cc, region, lang, featured: !!featured, type: 'channel' }));

  const CAMS = [
    ['New York · Times Square', 'US', 'North America', 'Times Square live cam EarthCam'], ['Tokyo · Shibuya Crossing', 'JP', 'Asia', 'Shibuya scramble crossing live camera'], ['London · Abbey Road', 'GB', 'Europe', 'Abbey Road crossing live cam'],
    ['Venice · Grand Canal', 'IT', 'Europe', 'Venice live cam Grand Canal'], ['Paris · Eiffel Tower', 'FR', 'Europe', 'Paris Eiffel Tower live cam'], ['Dubai · Downtown', 'AE', 'Middle East', 'Dubai live cam Burj Khalifa'],
    ['Jerusalem · Western Wall', 'IL', 'Middle East', 'Western Wall live camera Kotel'], ['Mecca · Masjid al-Haram', 'SA', 'Middle East', 'Makkah live Masjid al Haram'], ['Amsterdam · Canals', 'NL', 'Europe', 'Amsterdam live cam'],
    ['Prague · Old Town Square', 'CZ', 'Europe', 'Prague Old Town Square live cam'], ['Rome · Trevi Fountain', 'IT', 'Europe', 'Trevi Fountain live cam'], ['Barcelona', 'ES', 'Europe', 'Barcelona live cam'],
    ['Istanbul · Bosphorus', 'TR', 'Europe', 'Istanbul Bosphorus live cam'], ['Rio de Janeiro · Copacabana', 'BR', 'Latin America', 'Copacabana live cam'], ['Sydney · Harbour', 'AU', 'Oceania', 'Sydney Harbour live cam'],
    ['Seoul', 'KR', 'Asia', 'Seoul live cam'], ['Singapore · Marina Bay', 'SG', 'Asia', 'Singapore Marina Bay live cam'], ['Hong Kong · Victoria Harbour', 'HK', 'Asia', 'Hong Kong Victoria Harbour live'],
    ['Mumbai', 'IN', 'Asia', 'Mumbai live cam'], ['Varanasi · Ganga Ghats', 'IN', 'Asia', 'Varanasi ghat live camera'], ['Las Vegas · The Strip', 'US', 'North America', 'Las Vegas strip live cam'],
    ['Miami Beach', 'US', 'North America', 'Miami Beach live cam'], ['Jackson Hole · Town Square', 'US', 'North America', 'Jackson Hole town square live'], ['Banff · Canadian Rockies', 'CA', 'North America', 'Banff live cam'],
    ['Iceland · Volcano & Aurora', 'IS', 'Europe', 'Iceland live cam'], ['Kyiv', 'UA', 'Europe', 'Kyiv live camera'], ['Cape Town', 'ZA', 'Africa', 'Cape Town live cam'], ['Kenya · Wildlife waterhole', 'KE', 'Africa', 'Africa wildlife live cam waterhole'],
    ['Earth from the ISS', '', 'Space', 'ISS live earth view'],
  ].map(([name, cc, region, q]) => ({ id: 'cam-' + hash(name), name, cc, region, q, type: 'cam' }));

  const SOURCES = [
    ['World', 'BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'], ['World', 'Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'], ['World', 'NYT World', 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml'],
    ['World', 'NPR World', 'https://feeds.npr.org/1004/rss.xml'], ['World', 'France 24', 'https://www.france24.com/en/rss'], ['World', 'Sky News World', 'https://feeds.skynews.com/feeds/rss/world.xml'],
    ['World', 'UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'], ['World', 'ABC News (AU)', 'https://www.abc.net.au/news/feed/51120/rss.xml'], ['World', 'The Economist', 'https://www.economist.com/the-world-this-week/rss.xml'],
    ['India', 'The Hindu', 'https://www.thehindu.com/news/national/feeder/default.rss'], ['India', 'Times of India', 'https://timesofindia.indiatimes.com/rssfeedstopstories.cms'], ['India', 'Indian Express', 'https://indianexpress.com/section/india/feed/'],
    ['India', 'Hindustan Times', 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml'], ['India', 'Mint', 'https://www.livemint.com/rss/news'],
    ['Business', 'CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html'], ['Business', 'Financial Times', 'https://www.ft.com/world?format=rss'], ['Business', 'NYT Business', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml'],
    ['Business', 'BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'], ['Business', 'Economic Times', 'https://economictimes.indiatimes.com/rssfeedstopstories.cms'],
    ['Technology', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index'], ['Technology', 'The Verge', 'https://www.theverge.com/rss/index.xml'], ['Technology', 'TechCrunch', 'https://techcrunch.com/feed/'],
    ['Technology', 'Hacker News', 'https://hnrss.org/frontpage'], ['Technology', 'BBC Technology', 'https://feeds.bbci.co.uk/news/technology/rss.xml'], ['Technology', 'Wired', 'https://www.wired.com/feed/rss'],
    ['Science', 'NASA', 'https://www.nasa.gov/feed/'], ['Science', 'ScienceDaily', 'https://www.sciencedaily.com/rss/top/science.xml'], ['Science', 'BBC Science', 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml'],
    ['Science', 'Nature', 'https://www.nature.com/nature.rss'], ['Science', 'Phys.org', 'https://phys.org/rss-feed/'],
    ['Security', 'Krebs on Security', 'https://krebsonsecurity.com/feed/'], ['Security', 'The Hacker News', 'https://feeds.feedburner.com/TheHackersNews'], ['Security', 'BleepingComputer', 'https://www.bleepingcomputer.com/feed/'],
    ['Security', 'Schneier on Security', 'https://www.schneier.com/feed/atom/'],
    ['Health', 'WHO', 'https://www.who.int/rss-feeds/news-english.xml'], ['Health', 'BBC Health', 'https://feeds.bbci.co.uk/news/health/rss.xml'], ['Health', 'NPR Health', 'https://feeds.npr.org/1128/rss.xml'],
    ['Sports', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml'], ['Sports', 'ESPN', 'https://www.espn.com/espn/rss/news'], ['Sports', 'ESPNcricinfo', 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml'],
    ['Culture', 'NPR Arts', 'https://feeds.npr.org/1008/rss.xml'], ['Culture', 'BBC Entertainment', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml'],
  ].map(([cat, name, url]) => ({ id: 's-' + hash(url), cat, name, url, builtin: true }));
  const TOPICS = [['WORLD', 'World', 'globe'], ['NATION', 'National', 'flag'], ['BUSINESS', 'Business', 'trending-up'], ['TECHNOLOGY', 'Technology', 'cpu'], ['SCIENCE', 'Science', 'atom'], ['HEALTH', 'Health', 'pill'], ['SPORTS', 'Sports', 'ball'], ['ENTERTAINMENT', 'Entertainment', 'clapper']];
  const EDITIONS = { IN: ['en-IN', 'IN', 'India (English)'], US: ['en-US', 'US', 'United States'], GB: ['en-GB', 'GB', 'United Kingdom'], CA: ['en-CA', 'CA', 'Canada'], AU: ['en-AU', 'AU', 'Australia'], SG: ['en-SG', 'SG', 'Singapore'], ZA: ['en-ZA', 'ZA', 'South Africa'], NG: ['en-NG', 'NG', 'Nigeria'], 'IN-hi': ['hi', 'IN', 'भारत (हिन्दी)'], FR: ['fr', 'FR', 'France'], DE: ['de', 'DE', 'Deutschland'], ES: ['es', 'ES', 'España'], MX: ['es-419', 'MX', 'México'], BR: ['pt-BR', 'BR', 'Brasil'], JP: ['ja', 'JP', '日本'], KR: ['ko', 'KR', '대한민국'], CN: ['zh-CN', 'CN', '中国'], AE: ['ar', 'AE', 'الإمارات'], RU: ['ru', 'RU', 'Россия'], IT: ['it', 'IT', 'Italia'] };
  const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been has have had it its this that these those after over into about amid says said will would could new more than up out not no but his her their they you we he she who what when how why live video watch news latest today 2026 2025 report reports vs'.split(' '));

  const S = { tab: 'briefing', cat: 'All', items: [], sources: [], saved: [], readSet: new Set(), tvLayout: 4, tvFilter: { region: '', lang: '', q: '' }, tvSel: [], camSel: [], unmuted: null, view: 'cards' };
  let root;
  const edition = () => { const e = EDITIONS[Store.get('news.edition')] || EDITIONS.IN; return { hl: e[0], gl: e[1], name: e[2] }; };

  // ----------------------------------------------------------------- clustering
  const tokens = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  function cluster(items) {
    const groups = [];
    items.forEach((it) => {
      const tk = new Set(tokens(it.title)); if (tk.size < 2) { groups.push({ items: [it], tk }); return; }
      let best = null, bs = 0;
      for (const g of groups) { let inter = 0; tk.forEach((w) => g.tk.has(w) && inter++); const s = inter / Math.min(tk.size, g.tk.size); if (s > bs) { bs = s; best = g; } }
      if (best && bs >= 0.5) { best.items.push(it); tk.forEach((w) => best.tk.add(w)); } else groups.push({ items: [it], tk });
    });
    return groups.map((g) => ({ ...g, sources: new Set(g.items.map((i) => i.source)).size, lead: g.items.find((i) => i.image) || g.items[0], latest: Math.max(...g.items.map((i) => +new Date(i.date || 0))) })).sort((a, b) => b.sources - a.sources || b.latest - a.latest);
  }
  function trending(items) {
    const cnt = {}; items.filter((i) => i.date && Date.now() - new Date(i.date) < 86400000).forEach((i) => { const seen = new Set(); tokens(i.title).forEach((w) => { if (!seen.has(w) && !/^\d+$/.test(w)) { seen.add(w); cnt[w] = (cnt[w] || 0) + 1; } }); });
    return Object.entries(cnt).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 30);
  }

  // ----------------------------------------------------------------- reader
  async function resolveGoogle(link) {
    if (!/news\.google\.com\/(rss\/)?articles\//.test(link)) return link;
    const id = link.split('/articles/')[1].split('?')[0];
    const key = 'gnr:' + id; const c = await Cache.get(key); if (c) return c.v;
    const html = await Net.text(`https://news.google.com/articles/${id}`, { timeout: 12000 });
    const sg = /data-n-a-sg="([^"]+)"/.exec(html), ts = /data-n-a-ts="([^"]+)"/.exec(html);
    if (!sg || !ts) return link;
    const req = [[['Fbv4je', JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, +ts[1], sg[1]])]]];
    const r = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: 'f.req=' + encodeURIComponent(JSON.stringify(req)) });
    const t = await r.text(); const m = /\\"garturlres\\",\\"(.*?)\\"/.exec(t);
    const url = m ? m[1].replace(/\\\\u003d/g, '=').replace(/\\\\u0026/g, '&') : link;
    Cache.set(key, url); return url;
  }
  function extract(html, baseUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (p) => doc.querySelector(`meta[property="${p}"],meta[name="${p}"]`)?.content || '';
    doc.querySelectorAll('script,style,noscript,iframe,form,nav,aside,footer,header,button,svg,figure figcaption:empty,[aria-hidden=true],.ad,.ads,.advert,.advertisement,.share,.social,.newsletter,.related,.promo,.paywall,.subscribe').forEach((n) => n.remove());
    const cands = [...doc.querySelectorAll('article,[itemprop=articleBody],main,[role=main],.article-body,.article__body,.story-body,.entry-content,.post-content,#content,.content')];
    const score = (el) => [...el.querySelectorAll('p')].reduce((s, p) => s + Math.min(p.textContent.trim().length, 700), 0);
    let best = cands.sort((a, b) => score(b) - score(a))[0];
    if (!best || score(best) < 500) { const par = new Map(); doc.querySelectorAll('p').forEach((p) => { const k = p.parentElement; par.set(k, (par.get(k) || 0) + p.textContent.length); }); best = [...par.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || doc.body; }
    const out = [];
    best.querySelectorAll('h2,h3,p,blockquote,li,img,figure img').forEach((n) => {
      if (n.tagName === 'IMG') { const s = n.getAttribute('src') || n.dataset.src || ''; if (s && !/^data:|pixel|logo|icon|avatar/i.test(s)) try { out.push(`<img src="${attr(new URL(s, baseUrl).href)}" loading="lazy">`); } catch { } return; }
      const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t.length < (n.tagName === 'P' ? 40 : 12)) return;
      if (n.tagName === 'LI' && n.closest('nav,ul.menu')) return;
      out.push(`<${n.tagName.toLowerCase()}>${esc(t)}</${n.tagName.toLowerCase()}>`);
    });
    const text = out.join('\n');
    return { title: meta('og:title') || doc.title, site: meta('og:site_name'), image: meta('og:image'), author: meta('author'), published: meta('article:published_time'), desc: meta('og:description') || meta('description'), html: text, words: stripHtml(text).split(/\s+/).length };
  }
  async function read(a) {
    const m = UI.modal({ size: 'xl', body: `<div style="max-width:760px;margin:0 auto;padding:10px 0 40px"><div class="row between" style="margin-bottom:14px"><span class="badge acc">${esc(a.source || 'Article')}</span><div class="row"><button class="btn sm" data-a="save">${icon('bookmark')}Save</button><button class="btn sm" data-a="copy">${icon('link')}Copy link</button><button class="btn sm" data-a="browser">${icon('shield')}Open in privacy browser</button><button class="btn sm" data-a="ext">${icon('external')}System browser</button><button class="btn icon sm ghost" data-close>${icon('x')}</button></div></div>
      <h1 style="font-size:30px;line-height:1.2;letter-spacing:-.02em;margin:0 0 10px">${esc(a.title)}</h1><div class="faint" id="rd-meta">${a.date ? fmt.dt(a.date) : ''}</div><div id="rd-body" style="margin-top:20px">${a.summary ? `<p class="text2" style="font-size:16px">${esc(a.summary)}</p>` : ''}<div class="row" style="gap:10px;color:var(--muted)"><span class="spinner"></span>Fetching full article…</div></div></div>` });
    let url = a.link;
    m.el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-a]')?.dataset.a; if (!act) return;
      if (act === 'save') { await Coll.put('news.saved', { id: 'a-' + hash(a.link), title: a.title, link: url, source: a.source, date: a.date, image: a.image, summary: a.summary, savedAt: Date.now() }); UI.toast('Saved to reading list', 'ok'); loadSaved(); }
      if (act === 'copy') { copyText(url); UI.toast('Link copied', 'ok'); }
      if (act === 'browser') { m.close(); App.go('browser', { url }); }
      if (act === 'ext') api('openExternalUrl', url);
    });
    markRead(a.link);
    try {
      url = await resolveGoogle(a.link);
      const html = await Net.text(url, { ttl: 3600, timeout: 15000 });
      const r = extract(html, url);
      const body = m.el.querySelector('#rd-body'); if (!body) return;
      m.el.querySelector('#rd-meta').innerHTML = [r.site || new URL(url).hostname, r.author, (r.published || a.date) ? fmt.dt(r.published || a.date) : '', r.words > 60 ? `${Math.max(1, Math.round(r.words / 230))} min read` : ''].filter(Boolean).map(esc).join(' · ');
      body.innerHTML = (r.image ? `<img src="${attr(r.image)}" style="width:100%;max-height:420px;object-fit:cover;border-radius:14px;margin-bottom:18px">` : '') + (r.words > 80 ? `<div class="md" style="font-size:16px;line-height:1.75">${r.html}</div>` : `<p class="text2" style="font-size:16px">${esc(r.desc || a.summary || '')}</p><div class="card pad" style="margin-top:16px">${icon('lock')} The publisher did not provide readable text (paywall or script-rendered page). Use <b>Open in privacy browser</b> to read the original.</div>`);
    } catch (e) {
      const body = m.el.querySelector('#rd-body'); if (body) body.innerHTML = `${a.summary ? `<p class="text2" style="font-size:16px">${esc(a.summary)}</p>` : ''}<div class="card pad" style="margin-top:16px">${icon('alert')} Could not fetch the article (${esc(e.message)}). Use <b>Open in privacy browser</b>.</div>`;
    }
  }
  async function markRead(link) { S.readSet.add(hash(link)); Store.set('news.read', [...S.readSet].slice(-3000)); $$(`[data-link-h="${hash(link)}"]`, root).forEach((x) => x.classList.add('read')); }

  // ----------------------------------------------------------------- live video resolving
  async function resolve(item) {
    if (item.videoId) return { videoId: item.videoId, live: true };
    if (item.type === 'cam') {
      const queries = [item.q, `${item.name.replace(/·/g, ' ')} live cam`, `${item.name.split('·')[0].trim()} live webcam`];
      for (const q of queries) { const r = await YT.search(q, { live: true }).catch(() => []); if (r.length) return { videoId: r[0].id, title: r[0].title, channel: r[0].channel, alternates: r.slice(1, 6) }; }
      const any = (await YT.search(item.q + ' live', { live: false }).catch(() => [])).find((x) => x.live || /\blive\b/i.test(x.title));
      if (any) return { videoId: any.id, title: any.title, channel: any.channel };
      throw new Error('No live stream found right now');
    }
    return YT.channelLive(item.id);
  }

  // ----------------------------------------------------------------- UI
  function layout(el) {
    el.innerHTML = `<style>
      .nw{display:flex;flex-direction:column;height:100%;min-height:0}.nw-body{flex:1;min-height:0;overflow:auto}
      .story{display:grid;grid-template-columns:1fr 260px;gap:18px;padding:18px;border-radius:16px;background:var(--surface);border:1px solid var(--border);cursor:pointer}.story:hover{border-color:var(--border-strong)}
      .story img{width:100%;height:160px;object-fit:cover;border-radius:12px;background:var(--surface-3)}
      .acard{display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:var(--surface);border:1px solid var(--border);cursor:pointer;transition:.15s;min-width:0}.acard:hover{border-color:var(--border-strong);transform:translateY(-1px)}
      .acard .im{height:150px;background:var(--surface-3) center/cover}.acard .bd{padding:12px 14px;display:flex;flex-direction:column;gap:6px;flex:1}
      .acard.read,.arow.read{opacity:.55}.arow{display:flex;gap:12px;padding:11px 16px;border-bottom:1px solid var(--border);cursor:pointer}.arow:hover{background:var(--hover)}
      .arow .th{width:96px;height:64px;border-radius:9px;background:var(--surface-3) center/cover;flex:none}
      .tv-grid{display:grid;gap:8px;padding:12px}.tv-tile{position:relative;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden;border:1px solid var(--border)}.tv-tile iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
      .tv-tile .bar{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:6px;padding:6px 8px;background:linear-gradient(#000c,#0000);font-size:12px;color:#fff;opacity:0;transition:.2s;z-index:2}.tv-tile:hover .bar{opacity:1}
      .tv-tile.focus{outline:2px solid var(--accent)}.ch-list .li{padding:7px 12px}.ch-list .li .flag{width:20px;height:14px}
      .tcloud{display:flex;flex-wrap:wrap;gap:6px}.tcloud span{cursor:pointer}
    </style>
    <div class="nw"><div class="toolbar" style="gap:10px"><div id="nw-tabs"></div><div class="grow"></div>
      <select class="select sm" id="nw-ed" style="width:170px" data-tip="Edition" data-tip-pos="bottom">${Object.entries(EDITIONS).map(([k, v]) => `<option value="${k}">${esc(v[2])}</option>`).join('')}</select>
      <div class="input-icon" style="width:260px">${icon('search')}<input class="input sm" id="nw-q" placeholder="Search all news…"></div>
      <button class="btn icon sm" id="nw-refresh" data-tip="Refresh" data-tip-pos="bottom">${icon('refresh')}</button></div>
      <div class="nw-body" id="nw-body"></div></div>`;
  }
  const TABS = [['briefing', 'Briefing', 'sparkles'], ['feeds', 'Sources', 'rss'], ['search', 'Search', 'search'], ['tv', 'Live TV', 'tv'], ['cams', 'City Cams', 'webcam'], ['saved', 'Reading list', 'bookmark']];
  function renderTabs() { const t = $('#nw-tabs', root); t.innerHTML = ''; t.appendChild(UI.seg(TABS.map(([k, l, ic]) => [k, l, ic]), S.tab, (v) => switchTab(v))); }
  function switchTab(t, p = {}) { stopVideos(); S.tab = t; renderTabs(); ({ briefing, feeds: feedsView, search: () => searchView(p.query || $('#nw-q', root).value), tv: () => tvView(p), cams: camsView, saved: savedView })[t](); }
  function stopVideos() { $$('#nw-body iframe', root).forEach((f) => f.remove()); const b = $('#nw-body', root); if (b) b.oninput = b.onchange = null; }

  const art = (a, mode = 'card') => {
    const read = S.readSet.has(hash(a.link)) ? 'read' : '';
    if (mode === 'row') return `<div class="arow ${read}" data-link-h="${hash(a.link)}" data-art>${a.image && Store.get('news.showImages') ? `<div class="th" style="background-image:url('${attr(a.image)}')"></div>` : ''}<div class="grow" style="min-width:0"><div style="font-weight:560;line-height:1.35">${esc(a.title)}</div><div class="faint clamp2" style="font-size:12.5px;margin-top:3px">${esc(a.summary || '')}</div><div class="faint" style="font-size:11.5px;margin-top:4px"><b class="accent">${esc(a.source)}</b> · ${a.date ? fmt.ago(a.date) : ''}</div></div></div>`;
    return `<div class="acard ${read}" data-link-h="${hash(a.link)}" data-art>${a.image && Store.get('news.showImages') ? `<div class="im" style="background-image:url('${attr(a.image)}')"></div>` : ''}<div class="bd"><div class="row" style="gap:6px;font-size:11.5px"><b class="accent">${esc(a.source)}</b><span class="faint">${a.date ? fmt.ago(a.date) : ''}</span></div><div style="font-weight:600;line-height:1.35" class="clamp3">${esc(a.title)}</div><div class="faint clamp3" style="font-size:12.5px">${esc(a.summary || '')}</div></div></div>`;
  };
  function bindArticles(container, list) { container.onclick = (e) => { const el = e.target.closest('[data-art]'); if (!el) return; const idx = [...container.querySelectorAll('[data-art]')].indexOf(el); const a = list[idx]; if (a) read(a); }; }

  // ---------------- briefing
  async function briefing() {
    const body = $('#nw-body', root); const ed = edition();
    body.innerHTML = `<div class="page" style="padding-top:18px"><div class="page-h"><div><div class="h1">Today's briefing</div><div class="muted">${esc(ed.name)} edition · top stories clustered across outlets · ${fmt.date(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</div></div></div><div id="br-top">${UI.skel(3, 120)}</div><div id="br-trend" style="margin:18px 0"></div><div id="br-sec" class="grid g2"></div></div>`;
    try {
      const [top, ...secs] = await Promise.all([Net.googleNews('', { hl: ed.hl, gl: ed.gl }), ...TOPICS.map(([t]) => Net.googleTopic(t, { hl: ed.hl, gl: ed.gl }).catch(() => ({ items: [] })))]);
      const outlets = SOURCES.filter((x) => ['World', 'India', 'Business', 'Technology'].includes(x.cat)).slice(0, 18);
      const rss = await Promise.allSettled(outlets.map((o) => Net.rss(o.url, { ttl: 900, name: o.name })));
      const fresh = (i) => i.date && Date.now() - new Date(i.date) < 36 * 3600000;
      const outletItems = rss.flatMap((r, i) => (r.status === 'fulfilled' ? r.value.items.slice(0, 25).map((it) => ({ ...it, source: outlets[i].name })) : [])).filter(fresh);
      const pool = [top.items, ...secs.map((x) => x.items)].flat();
      const cl = cluster([...top.items.filter(fresh), ...outletItems]).filter((g) => g.items.length).sort((a, b) => b.sources - a.sources || b.latest - a.latest).slice(0, 8);
      $('#br-top', root).innerHTML = `<div class="col" style="gap:12px">${cl.map((g, i) => `<div class="story" data-cl="${i}"><div style="min-width:0"><div class="row" style="gap:8px;margin-bottom:6px">${i === 0 ? '<span class="badge bad">Top story</span>' : ''}${g.sources > 1 ? `<span class="badge acc">${g.items.length} reports · ${g.sources} outlets</span>` : `<span class="badge">${esc(g.lead.source)}</span>`}<span class="faint" style="font-size:11.5px">${fmt.ago(g.latest)}</span></div>
        <div style="font-size:${i === 0 ? 21 : 17}px;font-weight:650;line-height:1.3;letter-spacing:-.01em">${esc(g.lead.title)}</div>${g.lead.summary ? `<div class="text2 clamp2" style="font-size:13px;margin-top:6px">${esc(g.lead.summary)}</div>` : ''}
        <div class="col" style="gap:4px;margin-top:10px">${g.items.filter((x) => x !== g.lead).slice(0, 3).map((x) => `<div class="faint truncate" style="font-size:12.5px">› <span class="text2">${esc(x.title)}</span> — ${esc(x.source)}</div>`).join('')}</div></div>
        ${g.items.find((x) => x.image) ? `<img src="${attr(g.items.find((x) => x.image).image)}" loading="lazy">` : `<div class="empty" style="background:var(--surface-2);border-radius:12px">${icon('newspaper')}<span>${esc(g.lead.source)}</span></div>`}</div>`).join('')}</div>`;
      $('#br-top', root).onclick = (e) => { const s = e.target.closest('[data-cl]'); if (s) { const g = cl[+s.dataset.cl]; storyModal(g); } };
      const tr = trending([...pool, ...outletItems]);
      $('#br-trend', root).innerHTML = tr.length ? `<div class="card pad"><div class="eyebrow" style="margin-bottom:8px">Trending terms · last 24h</div><div class="tcloud">${tr.map(([w, n]) => `<span class="chip" data-term="${attr(w)}" style="font-size:${11 + Math.min(6, n / 2)}px">${esc(w)} <b class="faint">${n}</b></span>`).join('')}</div></div>` : '';
      $('#br-trend', root).onclick = (e) => { const t = e.target.closest('[data-term]'); if (t) { $('#nw-q', root).value = t.dataset.term; switchTab('search', { query: t.dataset.term }); } };
      $('#br-sec', root).innerHTML = TOPICS.map(([t, l, ic], i) => `<div class="card"><div class="card-h"><div class="title">${icon(ic)}${esc(l)}</div></div><div class="list" data-sec="${i}">${secs[i].items.slice(0, 5).map((a) => `<div class="li" data-art><div class="grow"><div style="font-weight:520">${esc(a.title)}</div><div class="sub">${esc(a.source)} · ${a.date ? fmt.ago(a.date) : ''}</div></div></div>`).join('') || '<div class="card-b faint">Unavailable</div>'}</div></div>`).join('');
      $$('#br-sec [data-sec]', root).forEach((l) => bindArticles(l, secs[+l.dataset.sec].items.slice(0, 5)));
    } catch (e) { $('#br-top', root).innerHTML = UI.empty('wifi-off', 'Briefing unavailable', esc(e.message)); }
  }
  function storyModal(g) {
    const m = UI.modal({ title: 'Full coverage', icon: 'layers', size: 'wide', body: `<div style="font-size:18px;font-weight:650;margin-bottom:12px">${esc(g.lead.title)}</div><div class="list card">${g.items.map((a) => `<div class="li" data-art><div class="grow"><div style="font-weight:520">${esc(a.title)}</div><div class="sub">${esc(a.source)} · ${a.date ? fmt.ago(a.date) : ''}</div></div>${icon('chevron-right', 'faint')}</div>`).join('')}</div>` });
    bindArticles(m.body.querySelector('.list'), g.items);
  }

  // ---------------- feeds
  async function loadSources() { const custom = await Coll.list('news.feeds'); S.sources = [...SOURCES, ...custom.map((c) => ({ ...c, builtin: false }))]; }
  async function feedsView() {
    const body = $('#nw-body', root); const dis = new Set(Store.get('news.disabledSources'));
    const cats = ['All', ...new Set(S.sources.map((s) => s.cat))];
    body.innerHTML = `<div class="split" style="grid-template-columns:250px 1fr"><div class="panel-col"><div class="card-h"><div class="title">${icon('rss')}Sources</div><div class="row"><button class="btn icon sm ghost" id="src-add" data-tip="Add feed">${icon('plus')}</button><button class="btn icon sm ghost" id="src-more">${icon('more-h')}</button></div></div><div class="scroll grow" id="src-list"></div></div>
      <div class="col" style="min-height:0"><div class="toolbar"><div class="row wrap" id="cat-chips" style="gap:6px">${cats.map((c) => `<span class="chip ${S.cat === c ? 'on' : ''}" data-cat="${attr(c)}">${esc(c)}</span>`).join('')}</div><div class="grow"></div><span class="faint" id="fd-count" style="font-size:12px"></span>${UI.seg([['cards', '', 'grid'], ['rows', '', 'list']], S.view, () => { }).outerHTML}</div><div class="scroll grow" id="fd-list" style="padding:16px">${UI.skel(6, 90)}</div></div></div>`;
    const sl = $('#src-list', root);
    sl.innerHTML = cats.slice(1).map((c) => `<div class="eyebrow" style="padding:12px 14px 4px">${esc(c)}</div>` + S.sources.filter((s) => s.cat === c).map((s) => `<label class="li" style="padding:6px 14px;border:0"><input type="checkbox" class="cb" data-src="${s.id}" ${dis.has(s.id) ? '' : 'checked'}><span class="grow truncate" style="font-size:12.5px">${esc(s.name)}</span>${s.builtin ? '' : `<button class="btn icon sm ghost" data-del="${s.id}">${icon('trash')}</button>`}</label>`).join('')).join('');
    sl.onchange = (e) => { const id = e.target.dataset.src; if (!id) return; const d = new Set(Store.get('news.disabledSources')); e.target.checked ? d.delete(id) : d.add(id); Store.set('news.disabledSources', [...d]); loadFeedItems(); };
    sl.onclick = async (e) => { const d = e.target.closest('[data-del]'); if (d) { e.preventDefault(); await Coll.del('news.feeds', d.dataset.del); await loadSources(); feedsView(); } };
    $('#cat-chips', root).onclick = (e) => { const c = e.target.closest('[data-cat]'); if (c) { S.cat = c.dataset.cat; $$('#cat-chips .chip', root).forEach((x) => x.classList.toggle('on', x === c)); renderFeedItems(); } };
    body.querySelector('.toolbar .seg').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.view = b.dataset.v; body.querySelectorAll('.toolbar .seg button').forEach((x) => x.classList.toggle('on', x === b)); renderFeedItems(); } };
    $('#src-add', root).onclick = addFeed;
    $('#src-more', root).onclick = (e) => UI.menuAt(e.currentTarget, [{ label: 'Import OPML…', icon: 'upload', fn: importOpml }, { label: 'Export OPML…', icon: 'download', fn: exportOpml }, '-', { label: 'Enable all sources', icon: 'check', fn: () => { Store.set('news.disabledSources', []); feedsView(); } }]);
    loadFeedItems();
  }
  async function loadFeedItems(force) {
    const dis = new Set(Store.get('news.disabledSources')); const active = S.sources.filter((s) => !dis.has(s.id));
    const res = await Promise.allSettled(active.map((s) => Net.rss(s.url, { ttl: force ? 0 : Store.get('news.refreshMin') * 60, name: s.name })));
    const items = []; res.forEach((r, i) => { if (r.status === 'fulfilled') r.value.items.slice(0, 30).forEach((it) => items.push({ ...it, source: active[i].name, cat: active[i].cat })); });
    const seen = new Set(); S.items = items.filter((x) => !seen.has(x.link) && seen.add(x.link)).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    S.failed = res.filter((r) => r.status === 'rejected').length;
    renderFeedItems();
  }
  function renderFeedItems() {
    const list = $('#fd-list', root); if (!list) return;
    const items = S.items.filter((i) => S.cat === 'All' || i.cat === S.cat).slice(0, 300);
    $('#fd-count', root).textContent = `${items.length} articles${S.failed ? ` · ${S.failed} sources unreachable` : ''}`;
    list.innerHTML = items.length ? (S.view === 'cards' ? `<div class="grid auto-fill" style="--min:280px">${items.map((a) => art(a)).join('')}</div>` : `<div class="card">${items.map((a) => art(a, 'row')).join('')}</div>`) : UI.empty('rss', 'No articles', 'Enable some sources on the left.');
    bindArticles(list, items);
  }
  async function addFeed() {
    const r = await UI.formModal({ title: 'Add RSS / Atom feed', icon: 'rss', fields: [{ key: 'url', label: 'Feed URL', placeholder: 'https://example.com/feed.xml', span: 2, autofocus: true }, { key: 'name', label: 'Name (optional)' }, { key: 'cat', label: 'Category', type: 'select', options: [...new Set(SOURCES.map((s) => s.cat)), 'Custom'] }] });
    if (!r || !r.url) return;
    try { const f = await Net.rss(r.url, { ttl: 0 }); if (!f.items.length) throw new Error('No items found'); await Coll.put('news.feeds', { id: 's-' + hash(r.url), url: r.url, name: r.name || f.title, cat: r.cat }); UI.toast(`Added ${r.name || f.title} (${f.items.length} items)`, 'ok'); await loadSources(); feedsView(); }
    catch (e) { UI.toast('Could not read feed: ' + e.message, 'bad'); }
  }
  async function importOpml() {
    const paths = await api('openFilesDialog', 'Import OPML', 'OPML (*.opml *.xml)'); if (!paths || !paths[0]) return;
    const f = await api('readTextFile', paths[0]); const doc = new DOMParser().parseFromString(f.text, 'text/xml');
    const outs = [...doc.querySelectorAll('outline[xmlUrl]')].map((o) => ({ id: 's-' + hash(o.getAttribute('xmlUrl')), url: o.getAttribute('xmlUrl'), name: o.getAttribute('title') || o.getAttribute('text') || o.getAttribute('xmlUrl'), cat: o.parentElement?.getAttribute('text') || 'Custom' }));
    await Coll.putMany('news.feeds', outs); UI.toast(`Imported ${outs.length} feeds`, 'ok'); await loadSources(); feedsView();
  }
  async function exportOpml() {
    const x = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>Aether feeds</title></head><body>\n${[...new Set(S.sources.map((s) => s.cat))].map((c) => `<outline text="${attr(c)}">\n${S.sources.filter((s) => s.cat === c).map((s) => `  <outline type="rss" text="${attr(s.name)}" title="${attr(s.name)}" xmlUrl="${attr(s.url)}"/>`).join('\n')}\n</outline>`).join('\n')}\n</body></opml>`;
    const r = await api('saveTextAs', 'aether-feeds.opml', 'OPML (*.opml)', x); if (r && r.path) UI.toast('Exported ' + basename(r.path), 'ok');
  }

  // ---------------- search
  async function searchView(q) {
    const body = $('#nw-body', root); q = (q || '').trim(); S.when = S.when || '1d';
    body.innerHTML = `<div class="page" style="padding-top:16px"><div class="row" style="gap:10px;margin-bottom:14px"><div class="h2">${q ? `Results for “${esc(q)}”` : 'Search news worldwide'}</div><div class="grow"></div><div id="sr-when"></div></div><div id="sr-list">${q ? UI.skel(6, 70) : UI.empty('search', 'Type a query above', 'Searches thousands of outlets through Google News. Try a company, person, place or topic.')}</div></div>`;
    $('#sr-when', root).appendChild(UI.seg([['1h', 'Past hour'], ['1d', '24 hours'], ['7d', 'Week'], ['30d', 'Month'], ['all', 'Any time']], S.when, (v) => { S.when = v; searchView(q); }, 'sm'));
    if (!q) return;
    try { const ed = edition(); const f = await Net.googleNews(q + (S.when !== 'all' ? ` when:${S.when}` : ''), { hl: ed.hl, gl: ed.gl, ttl: 300 }); const items = f.items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)); const g = cluster(items);
      $('#sr-list', root).innerHTML = `<div class="faint" style="margin-bottom:10px">${items.length} articles · ${g.length} distinct stories</div><div class="card">${items.map((a) => art(a, 'row')).join('')}</div>`; bindArticles($('#sr-list .card', root), items);
    } catch (e) { $('#sr-list', root).innerHTML = UI.empty('wifi-off', 'Search failed', esc(e.message)); }
  }

  // ---------------- live TV wall
  async function allChannels() { const custom = await Coll.list('news.channels'); return [...CHANNELS, ...custom]; }
  async function tvView(p = {}) {
    const body = $('#nw-body', root); const chans = await allChannels();
    if (p.country) { S.tvFilter.q = ''; S.tvFilter.region = ''; S.tvSel = chans.filter((c) => c.cc === p.country).slice(0, 4).map((c) => c.id); }
    if (!S.tvSel.length) S.tvSel = (Store.get('news.tvSel') || chans.filter((c) => c.featured).slice(0, 4).map((c) => c.id));
    const regions = [...new Set(chans.map((c) => c.region))], langs = [...new Set(chans.map((c) => c.lang))];
    body.innerHTML = `<div class="split" style="grid-template-columns:290px 1fr"><div class="panel-col"><div class="toolbar" style="flex-direction:column;align-items:stretch"><div class="input-icon">${icon('search')}<input class="input sm" id="tv-q" placeholder="Filter ${chans.length} channels…" value="${attr(S.tvFilter.q)}"></div>
      <div class="row" style="gap:6px"><select class="select sm grow" id="tv-reg"><option value="">All regions</option>${regions.map((r) => `<option ${S.tvFilter.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select><select class="select sm grow" id="tv-lang"><option value="">All languages</option>${langs.map((r) => `<option ${S.tvFilter.lang === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div></div>
      <div class="scroll grow ch-list" id="tv-list"></div><div style="padding:10px;border-top:1px solid var(--border)"><button class="btn sm" id="tv-add" style="width:100%">${icon('plus')}Add YouTube channel or stream</button></div></div>
      <div class="col" style="min-height:0"><div class="toolbar"><b>Live TV wall</b><span class="faint" style="font-size:12px">Click a channel to add / remove it · only one tile plays audio</span><div class="grow"></div><div id="tv-layout"></div><button class="btn sm" id="tv-clear">${icon('x')}Clear</button></div><div class="scroll grow" id="tv-wall"></div></div></div>`;
    $('#tv-layout', root).appendChild(UI.seg([[1, '1'], [2, '2'], [4, '2×2'], [6, '3×2'], [9, '3×3']], S.tvLayout, (v) => { S.tvLayout = +v; S.tvSel = S.tvSel.slice(0, S.tvLayout); drawWall(chans); drawList(chans); }, 'sm'));
    const drawList = (all) => { const f = S.tvFilter; const q = f.q.toLowerCase(); const list = all.filter((c) => (!f.region || c.region === f.region) && (!f.lang || c.lang === f.lang) && (!q || (c.name + c.cc + c.lang + c.region).toLowerCase().includes(q)));
      $('#tv-list', root).innerHTML = list.map((c) => `<div class="li ${S.tvSel.includes(c.id) ? 'on' : ''}" data-ch="${c.id}">${c.cc && c.cc.length === 2 && c.cc !== 'EU' ? UI.flag(c.cc) : `<span style="width:20px">${icon('globe')}</span>`}<div class="grow" style="min-width:0"><div class="truncate" style="font-size:12.75px;font-weight:540">${esc(c.name)}</div><div class="faint" style="font-size:11px">${esc(c.lang)} · ${esc(c.region)}</div></div>${S.tvSel.includes(c.id) ? icon('check', 'accent') : ''}${c.custom ? `<button class="btn icon sm ghost" data-delch="${c.id}">${icon('trash')}</button>` : ''}</div>`).join(''); };
    body.oninput = body.onchange = (e) => { if (e.target.id === 'tv-q') S.tvFilter.q = e.target.value; else if (e.target.id === 'tv-reg') S.tvFilter.region = e.target.value; else if (e.target.id === 'tv-lang') S.tvFilter.lang = e.target.value; else return; drawList(chans); };
    $('#tv-list', root).onclick = async (e) => { const d = e.target.closest('[data-delch]'); if (d) { e.stopPropagation(); await Coll.del('news.channels', d.dataset.delch); tvView(); return; } const li = e.target.closest('[data-ch]'); if (!li) return; const id = li.dataset.ch; if (S.tvSel.includes(id)) S.tvSel = S.tvSel.filter((x) => x !== id); else { S.tvSel.push(id); if (S.tvSel.length > S.tvLayout) { S.tvLayout = S.tvSel.length <= 2 ? 2 : S.tvSel.length <= 4 ? 4 : S.tvSel.length <= 6 ? 6 : 9; S.tvSel = S.tvSel.slice(-S.tvLayout); $('#tv-layout .seg', root)?.set(S.tvLayout); } } Store.set('news.tvSel', S.tvSel); drawList(chans); drawWall(chans); };
    $('#tv-clear', root).onclick = () => { S.tvSel = []; Store.set('news.tvSel', []); drawList(chans); drawWall(chans); };
    $('#tv-add', root).onclick = () => addStream('news.channels', 'channel');
    drawList(chans); drawWall(chans);
  }
  function wallCols(n) { return n <= 1 ? 1 : n <= 4 ? 2 : 3; }
  async function drawWall(all, wallSel = '#tv-wall', sel = S.tvSel) {
    const wall = $(wallSel, root); if (!wall) return;
    if (!sel.length) { wall.innerHTML = UI.empty('tv', 'No channels selected', 'Pick channels from the list — they play live, side by side.'); return; }
    const cols = wallCols(sel.length);
    wall.innerHTML = `<div class="tv-grid" style="grid-template-columns:repeat(${cols},1fr)">${sel.map((id) => { const c = all.find((x) => x.id === id) || { id, name: id }; return `<div class="tv-tile" data-tile="${attr(id)}"><div class="bar">${c.cc && c.cc.length === 2 ? UI.flag(c.cc, 20) : ''}<b class="grow truncate">${esc(c.name)}</b><button class="btn icon sm ghost" style="color:#fff" data-unmute="${attr(id)}" data-tip="Listen">${icon('volume')}</button><button class="btn icon sm ghost" style="color:#fff" data-full="${attr(id)}">${icon('maximize')}</button><button class="btn icon sm ghost" style="color:#fff" data-rm="${attr(id)}">${icon('x')}</button></div><div class="empty" style="position:absolute;inset:0;color:#aaa"><span class="spinner"></span><span style="font-size:12px">Finding live stream…</span></div></div>`; }).join('')}</div>`;
    sel.forEach(async (id, i) => {
      const c = all.find((x) => x.id === id); const tile = wall.querySelector(`[data-tile="${CSS.escape(id)}"]`); if (!c || !tile) return;
      try { const r = await resolve(c); if (!tile.isConnected) return; const vid = r.videoId; if (!vid || (c.type === 'channel' && !r.live && !c.videoId)) { tile.querySelector('.empty').innerHTML = `${icon('tv')}<span style="font-size:12px">${esc(c.name)} is off-air right now</span>${vid ? `<button class="btn sm" data-latest="${vid}">Play latest</button>` : ''}`; const b = tile.querySelector('[data-latest]'); if (b) b.onclick = () => (tile.querySelector('.empty').outerHTML = `<iframe src="${YT.embed(vid, { mute: false })}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`); return; }
        tile.dataset.vid = vid; tile.querySelector('.empty').outerHTML = `<iframe src="${YT.embed(vid, { mute: !(sel.length === 1 || S.unmuted === id) })}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${attr(r.title || c.name)}"></iframe>`;
        if (r.title) tile.querySelector('.bar b').textContent = `${c.name} — ${r.title}`;
      } catch (e) { if (tile.isConnected) tile.querySelector('.empty').innerHTML = `${icon('wifi-off')}<span style="font-size:12px">${esc(e.message)}</span>`; }
    });
    wall.onclick = (e) => {
      const u = e.target.closest('[data-unmute]'); const f = e.target.closest('[data-full]'); const r = e.target.closest('[data-rm]');
      if (u) { S.unmuted = u.dataset.unmute; wall.querySelectorAll('.tv-tile').forEach((t) => { const ifr = t.querySelector('iframe'); if (ifr && t.dataset.vid) ifr.src = YT.embed(t.dataset.vid, { mute: t.dataset.tile !== S.unmuted }); t.classList.toggle('focus', t.dataset.tile === S.unmuted); }); }
      if (f) { const t = f.closest('.tv-tile'); if (t.dataset.vid) UI.modal({ size: 'xl', body: `<div style="position:relative;height:100%;min-height:70vh"><iframe src="${YT.embed(t.dataset.vid, { mute: false })}" style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` }); }
      if (r) { const id = r.dataset.rm; if (S.tab === 'tv') { S.tvSel = S.tvSel.filter((x) => x !== id); Store.set('news.tvSel', S.tvSel); tvView(); } else { S.camSel = S.camSel.filter((x) => x !== id); camsView(); } }
    };
  }
  async function addStream(coll, type) {
    const r = await UI.formModal({ title: type === 'cam' ? 'Add live cam' : 'Add live channel', icon: 'tv', fields: [{ key: 'src', label: type === 'cam' ? 'YouTube search query, video URL or video ID' : 'YouTube channel URL / ID (UC…) or a video URL', span: 2, autofocus: true }, { key: 'name', label: 'Display name' }, { key: 'cc', label: 'Country code (e.g. IN)' }, { key: 'region', label: 'Region', value: 'Custom' }, { key: 'lang', label: 'Language', value: 'English' }] });
    if (!r || !r.src) return;
    const p = YT.parseUrl(r.src); const id = 'c-' + hash(r.src);
    const item = p?.type === 'channel' ? { id: p.id, name: r.name || p.id, type: 'channel' } : p?.type === 'video' ? { id, videoId: p.id, name: r.name || 'Stream', type: 'video' } : { id, q: r.src, name: r.name || r.src, type: 'cam' };
    Object.assign(item, { cc: (r.cc || '').toUpperCase(), region: r.region || 'Custom', lang: r.lang || '', custom: true });
    await Coll.put(coll, item); UI.toast('Added ' + item.name, 'ok'); type === 'cam' ? camsView() : tvView();
  }

  // ---------------- city cams
  async function camsView() {
    const body = $('#nw-body', root); const custom = await Coll.list('news.cams'); const all = [...CAMS, ...custom];
    if (!S.camSel.length) S.camSel = all.slice(0, 4).map((c) => c.id);
    body.innerHTML = `<div class="split" style="grid-template-columns:290px 1fr"><div class="panel-col"><div class="card-h"><div class="title">${icon('webcam')}Cities</div><button class="btn icon sm ghost" id="cam-add">${icon('plus')}</button></div><div class="scroll grow ch-list" id="cam-list">${[...new Set(all.map((c) => c.region))].map((r) => `<div class="eyebrow" style="padding:10px 12px 4px">${esc(r)}</div>${all.filter((c) => c.region === r).map((c) => `<div class="li ${S.camSel.includes(c.id) ? 'on' : ''}" data-cam="${c.id}">${c.cc ? UI.flag(c.cc) : `<span style="width:20px">${icon('rocket')}</span>`}<span class="grow truncate" style="font-size:12.75px">${esc(c.name)}</span>${S.camSel.includes(c.id) ? icon('check', 'accent') : ''}${c.custom ? `<button class="btn icon sm ghost" data-delcam="${c.id}">${icon('trash')}</button>` : ''}</div>`).join('')}`).join('')}</div></div>
      <div class="col" style="min-height:0"><div class="toolbar"><b>City live cams</b><span class="faint" style="font-size:12px">Streams are discovered live on YouTube each time — they stay current even when broadcasters change.</span></div><div class="scroll grow" id="cam-wall"></div></div></div>`;
    $('#cam-list', root).onclick = async (e) => { const d = e.target.closest('[data-delcam]'); if (d) { e.stopPropagation(); await Coll.del('news.cams', d.dataset.delcam); S.camSel = S.camSel.filter((x) => x !== d.dataset.delcam); camsView(); return; } const li = e.target.closest('[data-cam]'); if (!li) return; const id = li.dataset.cam; S.camSel = S.camSel.includes(id) ? S.camSel.filter((x) => x !== id) : [...S.camSel, id].slice(-9); camsView(); };
    $('#cam-add', root).onclick = () => addStream('news.cams', 'cam');
    drawWall(all, '#cam-wall', S.camSel);
  }

  // ---------------- saved
  async function loadSaved() { S.saved = (await Coll.list('news.saved')).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)); App.setBadge('news', S.saved.length ? String(S.saved.length) : ''); }
  async function savedView() {
    await loadSaved(); const body = $('#nw-body', root);
    body.innerHTML = `<div class="page" style="padding-top:16px"><div class="page-h"><div><div class="h1">Reading list</div><div class="muted">${S.saved.length} saved articles · stored locally</div></div></div>${S.saved.length ? `<div class="card" id="sv-list">${S.saved.map((a) => `<div class="arow" data-art>${a.image ? `<div class="th" style="background-image:url('${attr(a.image)}')"></div>` : ''}<div class="grow"><div style="font-weight:560">${esc(a.title)}</div><div class="faint" style="font-size:11.5px;margin-top:4px">${esc(a.source || '')} · saved ${fmt.ago(a.savedAt)}</div></div><button class="btn icon sm ghost" data-unsave="${a.id}">${icon('trash')}</button></div>`).join('')}</div>` : UI.empty('bookmark', 'Nothing saved yet', 'Open any article and press Save.')}</div>`;
    const l = $('#sv-list', root); if (l) { l.addEventListener('click', async (e) => { const u = e.target.closest('[data-unsave]'); if (u) { e.stopPropagation(); await Coll.del('news.saved', u.dataset.unsave); savedView(); } }, true); bindArticles(l, S.saved); }
  }

  window.NewsKit = { CHANNELS, CAMS, resolve, read, edition, cluster };
  App.register({
    id: 'news', title: 'News', subtitle: 'Briefing · sources · live TV · city cams', icon: 'newspaper', group: 'Core',
    commands: [{ label: 'News: Live TV wall', icon: 'tv', run: () => App.go('news', { tab: 'tv' }) }, { label: 'News: City live cams', icon: 'webcam', run: () => App.go('news', { tab: 'cams' }) }, { label: 'News: Reading list', icon: 'bookmark', run: () => App.go('news', { tab: 'saved' }) }],
    async boot() { S.readSet = new Set(Store.get('news.read') || []); loadSaved().catch(() => { }); },
    async mount(el) {
      root = el; layout(el); await loadSources();
      $('#nw-ed', el).value = Store.get('news.edition');
      $('#nw-ed', el).onchange = (e) => { Store.set('news.edition', e.target.value); switchTab(S.tab); };
      $('#nw-q', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') switchTab('search', { query: e.target.value }); });
      $('#nw-refresh', el).onclick = () => { if (S.tab === 'feeds') loadFeedItems(true); else switchTab(S.tab); };
      S.tab = Store.get('news.defaultTab') || 'briefing';
      setInterval(() => { if (App.current === 'news' && S.tab === 'feeds') loadFeedItems(); }, Math.max(5, Store.get('news.refreshMin')) * 60000);
    },
    show(p) {
      if (p && p.tab) switchTab(p.tab, p);
      else if (p && p.query) { $('#nw-q', root).value = p.query; switchTab('search', p); }
      else if (!$('#nw-body', root).childElementCount || ['tv', 'cams'].includes(S.tab)) switchTab(S.tab);
    },
    hide() { stopVideos(); },
  });
})();
