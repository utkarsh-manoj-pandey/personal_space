/* Markdown (GFM subset) renderer + lightweight syntax highlighter. Output is escaped; raw HTML is not passed through. */
(function () {
  'use strict';
  const KW = {
    js: 'async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield null undefined true false',
    py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False self',
    c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false nullptr class public private protected virtual template typename namespace using new delete this override',
    go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false',
    rs: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
    sh: 'if then else elif fi for while do done case esac function in return export local echo exit set unset source alias',
    sql: 'select from where and or not insert into values update set delete create table index view drop alter add join left right inner outer on group by order having limit offset as distinct union all null is like in between case when then else end primary key foreign references',
    java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws transient try void volatile while true false null',
  };
  const ALIAS = { javascript: 'js', ts: 'js', typescript: 'js', jsx: 'js', tsx: 'js', mjs: 'js', json: 'js', python: 'py', cpp: 'c', 'c++': 'c', h: 'c', hpp: 'c', cs: 'c', csharp: 'c', rust: 'rs', bash: 'sh', zsh: 'sh', shell: 'sh', kotlin: 'java', kt: 'java', scala: 'java', swift: 'java', dart: 'java', php: 'js', rb: 'py', ruby: 'py', lua: 'py' };
  const sets = {}; for (const k in KW) sets[k] = new Set(KW[k].split(' '));

  function highlight(code, lang) {
    lang = String(lang || '').toLowerCase(); lang = ALIAS[lang] || lang;
    const kws = sets[lang] || (['css', 'scss', 'html', 'xml', 'md', 'markdown', 'yaml', 'yml', 'toml', 'ini'].includes(lang) ? null : sets.js);
    const e = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    if (['html', 'xml', 'svg', 'vue'].includes(lang)) {
      return e(code).replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="tk-c">$1</span>')
        .replace(/(&lt;\/?)([\w:-]+)/g, '$1<span class="tk-k">$2</span>')
        .replace(/([\w:-]+)=(&quot;|"[^"]*")/g, '<span class="tk-f">$1</span>=$2')
        .replace(/("[^"\n]*")/g, '<span class="tk-s">$1</span>');
    }
    if (['css', 'scss', 'less'].includes(lang)) {
      return e(code).replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tk-c">$1</span>')
        .replace(/([\w-]+)(\s*:)(?![^{]*\{)/g, '<span class="tk-f">$1</span>$2')
        .replace(/(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|em|rem|%|s|ms|vh|vw|deg)?\b)/g, '<span class="tk-n">$1</span>');
    }
    if (['yaml', 'yml', 'toml', 'ini'].includes(lang)) {
      return code.split('\n').map((l) => { const m = /^(\s*)([#;].*)$/.exec(l); if (m) return m[1] + `<span class="tk-c">${e(m[2])}</span>`; const k = /^(\s*-?\s*)([\w.\-\[\]"]+)(\s*[:=])(.*)$/.exec(l); if (k) return e(k[1]) + `<span class="tk-f">${e(k[2])}</span>${e(k[3])}<span class="tk-s">${e(k[4])}</span>`; return e(l); }).join('\n');
    }
    const comment = lang === 'py' || lang === 'sh' ? '#' : lang === 'sql' ? '--' : '//';
    const re = new RegExp(String.raw`(\/\*[\s\S]*?\*\/|${comment === '//' ? '\\/\\/[^\\n]*' : comment === '#' ? '#[^\\n]*' : '--[^\\n]*'})|("""[\s\S]*?"""|'''[\s\S]*?'''|` + '`(?:\\\\.|[^`\\\\])*`' + String.raw`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b0x[\da-fA-F]+\b|\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_$][\w$]*)(\s*\()?|([{}()\[\];,.:=+\-*/%<>!&|^~?@]+)`, 'g');
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += e(code.slice(last, m.index)); last = re.lastIndex;
      if (m[1]) out += `<span class="tk-c">${e(m[1])}</span>`;
      else if (m[2]) out += `<span class="tk-s">${e(m[2])}</span>`;
      else if (m[3]) out += `<span class="tk-n">${e(m[3])}</span>`;
      else if (m[4]) {
        const w = m[4];
        const isKw = kws && (kws.has(w) || (lang === 'sql' && kws.has(w.toLowerCase())));
        if (isKw) out += `<span class="tk-k">${e(w)}</span>`;
        else if (m[5]) out += `<span class="tk-f">${e(w)}</span>`;
        else if (/^[A-Z][a-zA-Z0-9]*$/.test(w)) out += `<span class="tk-t">${e(w)}</span>`;
        else out += e(w);
        if (m[5]) out += e(m[5]);
      } else if (m[6]) out += `<span class="tk-p">${e(m[6])}</span>`;
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return out + e(code.slice(last));
  }

  const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function inline(s, opt) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = escH(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, src) => `<img src="${safeUrl(src, opt)}" alt="${alt}">`)
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, label) => `<a class="wikilink" data-wikilink="${t}">${label || t}</a>`)
      .replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, t, u) => `<a href="${safeUrl(u, opt)}" target="_blank" rel="noopener">${t}</a>`)
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a || b}</strong>`)
      .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>').replace(/==([^=]+)==/g, '<mark>$1</mark>')
      .replace(/(^|\s)#([A-Za-z][\w-]{1,30})\b/g, '$1<span class="badge acc">#$2</span>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escH(codes[+i])}</code>`);
  }
  function safeUrl(u, opt = {}) {
    u = u.replace(/&amp;/g, '&');
    if (/^(javascript|vbscript|data:text)/i.test(u)) return '#';
    if (opt.base && !/^[a-z]+:/i.test(u) && !u.startsWith('#')) u = opt.base.replace(/\/[^/]*$/, '/') + u;
    return escH(u);
  }
  function slug(s) { return s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-'); }

  function render(md, opt = {}) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    let html = '', i = 0, taskIdx = 0;
    const toc = [];
    const listStack = [];
    const closeLists = (depth = 0) => { while (listStack.length > depth) html += `</${listStack.pop().type}>`; };
    // YAML front matter
    if (lines[0] === '---') { const end = lines.indexOf('---', 1); if (end > 0) { html += `<pre class="frontmatter"><code>${escH(lines.slice(1, end).join('\n'))}</code></pre>`; i = end + 1; } }
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if ((m = /^(\s*)(```+|~~~+)\s*([\w+#.-]*)/.exec(line))) {
        closeLists(); const fence = m[2]; const lang = m[3]; const buf = []; i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) buf.push(lines[i++]);
        i++;
        html += `<pre><code class="lang-${escH(lang)}">${highlight(buf.join('\n'), lang)}</code></pre>`; continue;
      }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line))) { closeLists(); const lv = m[1].length; const inner = inline(m[2], opt); const id = slug(m[2]); toc.push({ level: lv, text: m[2].replace(/[*_`]/g, ''), id }); html += `<h${lv} id="${id}">${inner}</h${lv}>`; i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { closeLists(); html += '<hr>'; i++; continue; }
      if (/^\s*>/.test(line)) { closeLists(); const buf = []; while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*> ?/, '')); const inner = render(buf.join('\n'), opt).html; const cm = /^<p>\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]/i.exec(inner); html += cm ? `<blockquote class="callout ${cm[1].toLowerCase()}"><b>${cm[1]}</b>${inner.replace(/^<p>\[![A-Z]+\]\s*/i, '<p>')}</blockquote>` : `<blockquote>${inner}</blockquote>`; continue; }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        closeLists(); const row = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
        const head = row(line); const al = row(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : 'left')); i += 2;
        html += '<table><thead><tr>' + head.map((c, k) => `<th style="text-align:${al[k] || 'left'}">${inline(c, opt)}</th>`).join('') + '</tr></thead><tbody>';
        while (i < lines.length && /^\s*\|/.test(lines[i])) { html += '<tr>' + row(lines[i]).map((c, k) => `<td style="text-align:${al[k] || 'left'}">${inline(c, opt)}</td>`).join('') + '</tr>'; i++; }
        html += '</tbody></table>'; continue;
      }
      if ((m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line))) {
        const indent = m[1].replace(/\t/g, '    ').length; const type = /\d/.test(m[2]) ? 'ol' : 'ul'; const depth = Math.floor(indent / 2) + 1;
        while (listStack.length > depth) html += `</${listStack.pop().type}>`;
        if (listStack.length === depth && listStack[depth - 1].type !== type) html += `</${listStack.pop().type}>`;
        while (listStack.length < depth) { html += `<${type}${type === 'ol' && /\d+/.test(m[2]) && listStack.length === depth - 1 ? ` start="${parseInt(m[2])}"` : ''}>`; listStack.push({ type }); }
        let content = m[3]; const t = /^\[([ xX])\]\s+(.*)$/.exec(content);
        if (t) html += `<li class="task"><input type="checkbox" data-task="${taskIdx++}" ${t[1] !== ' ' ? 'checked' : ''} ${opt.interactive ? '' : 'disabled'}>${inline(t[2], opt)}</li>`;
        else html += `<li>${inline(content, opt)}</li>`;
        i++; continue;
      }
      if (!line.trim()) { closeLists(); i++; continue; }
      closeLists();
      const buf = [line]; i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|\s*>|\s*([-*+]|\d+[.)])\s|\s*\|.*\|\s*$|\s*([-*_])(\s*\3){2,}\s*$)/.test(lines[i])) buf.push(lines[i++]);
      html += `<p>${buf.map((b) => inline(b, opt)).join(/ {2}$/.test(buf[0]) ? '<br>' : ' ')}</p>`;
    }
    closeLists();
    return { html, toc };
  }

  function toggleTask(md, index) {
    let n = -1;
    return md.replace(/^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/gm, (all, pre, ch) => { n++; return n === index ? `${pre}[${ch === ' ' ? 'x' : ' '}]` : all; });
  }

  /** Highlight and split into lines, re-opening spans that cross line breaks (e.g. docstrings, block comments). */
  function highlightLines(code, lang) {
    const out = []; let open = [];
    for (const line of highlight(code, lang).split('\n')) {
      let html = open.join('') + line; const re = /<span class="[^"]*">|<\/span>/g; let m; const stack = open.slice();
      while ((m = re.exec(line))) { if (m[0] === '</span>') stack.pop(); else stack.push(m[0]); }
      open = stack; out.push(html + '</span>'.repeat(stack.length));
    }
    return out;
  }
  window.Markdown = { render: (md, o) => render(md, o).html, renderFull: render, highlight, highlightLines, toggleTask, slug };
})();
