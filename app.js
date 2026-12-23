/* ==========================================================================
   Claude Code Docs — design study interactions
   Vanilla JS, no dependencies.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 1800);
  }

  /* ------------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------------ */
  const THEME_KEY = 'ccdocs-theme';
  const themeMeta = $('meta[name="theme-color"]');
  const themeToggle = $('#themeToggle');

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#09090B' : '#FDFDF7');
    if (themeToggle) {
      themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      themeToggle.setAttribute('title', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    if (persist) {
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
    }
  }

  const initialTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  applyTheme(initialTheme, false);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      toast(next === 'dark' ? 'Dark theme on' : 'Light theme on');
    });
  }

  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', (e) => {
      let stored = null;
      try { stored = localStorage.getItem(THEME_KEY); } catch (err) { /* ignore */ }
      if (stored !== 'light' && stored !== 'dark') applyTheme(e.matches ? 'dark' : 'light', false);
    });
  } catch (e) { /* ignore */ }

  /* ------------------------------------------------------------------------
     Clipboard helpers
     ------------------------------------------------------------------------ */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through to legacy path */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     Dropdown menus (.dd)
     ------------------------------------------------------------------------ */
  function closeAllDropdowns(except) {
    $$('.dd.is-open').forEach((dd) => {
      if (dd === except) return;
      dd.classList.remove('is-open');
      const btn = dd.querySelector('[aria-expanded]');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  $$('.dd').forEach((dd) => {
    const trigger = dd.querySelector('button[aria-haspopup="menu"]');
    if (!trigger) return;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !dd.classList.contains('is-open');
      closeAllDropdowns(dd);
      dd.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        const first = dd.querySelector('.menu .menu-item');
        if (first && e.detail === 0) first.focus();
      }
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        closeAllDropdowns(dd);
        dd.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        const first = dd.querySelector('.menu .menu-item');
        if (first) first.focus();
      }
    });

    dd.addEventListener('keydown', (e) => {
      if (!dd.classList.contains('is-open')) return;
      const items = $$('.menu .menu-item', dd);
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        dd.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus();
      } else if (e.key === 'Tab') {
        dd.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });

    dd.addEventListener('click', (e) => {
      const item = e.target.closest('.menu-item');
      if (item && !item.matches('a')) {
        dd.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });
  });

  /* ------------------------------------------------------------------------
     Accessible tabs
     ------------------------------------------------------------------------ */
  $$('[data-tabs]').forEach((group) => {
    const tabs = $$('[role="tab"]', group);
    const panels = $$('[role="tabpanel"]', group);
    if (!tabs.length) return;

    function select(tab, focus) {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      // keep any panel without a matching tab hidden
      panels.forEach((p) => {
        const owner = tabs.find((t) => t.getAttribute('aria-controls') === p.id);
        if (!owner) p.hidden = true;
      });
      if (focus) tab.focus();
      // recalculate TOC visibility / scrollspy after layout change
      scheduleSpy();
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(next, true);
        }
      });
    });

    tabs.forEach((t) => {
      if (t.getAttribute('aria-selected') !== 'true' && !tabs.some((x) => x.getAttribute('aria-selected') === 'true')) {
        /* noop */
      }
    });
  });

  /* ------------------------------------------------------------------------
     Lightweight syntax highlighting
     ------------------------------------------------------------------------ */
  function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function span(cls, text) {
    return cls ? '<span class="tok-' + cls + '">' + escHtml(text) + '</span>' : escHtml(text);
  }

  const KEEP_CMD = new Set(['sudo', 'env', 'time', 'exec', 'command', 'nohup', 'xargs', 'then', 'do', 'else']);

  function highlightCommand(src, kind) {
    const isPS = kind === 'powershell';
    const isBatch = kind === 'batch';
    let out = '';
    let i = 0;
    const n = src.length;
    let atCmd = true;

    const sticky = (re) => { re.lastIndex = i; return re.exec(src); };

    while (i < n) {
      const ch = src[i];

      if (ch === '\n') {
        out += '\n'; i++; atCmd = true; continue;
      }
      if (/\s/.test(ch)) {
        out += ch; i++; continue;
      }

      // comments
      if (ch === '#' && (isPS || (!isBatch))) {
        const m = sticky(/#[^\n]*/y);
        out += span('comment', m[0]); i += m[0].length; continue;
      }

      // strings
      if (ch === '"' || ch === "'") {
        if (isPS && ch === "'") {
          const m = sticky(/'(?:[^']|'')*'/y);
          if (m) { out += span('str', m[0]); i += m[0].length; continue; }
        }
        const m = sticky(/"(?:\\.|[^"\\\n])*"/y);
        if (m) { out += span('str', m[0]); i += m[0].length; continue; }
      }

      // variables
      if ((isPS || !isBatch) && ch === '$') {
        const m = sticky(isPS ? /\$(?:\{[^}\n]*\}|[\w:]+)/y : /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9@#?*!$])/y);
        if (m) { out += span('var', m[0]); i += m[0].length; continue; }
      }

      // operators / punctuation
      if (!isPS) {
        const m = sticky(/2>&1|&&|\|\||>>|<<|[|;&()<>]/y);
        if (m) {
          const tok = m[0];
          out += span('op', tok); i += tok.length;
          if (tok === '|' || tok === '||' || tok === '&&' || tok === ';' || tok === '&' || tok === '(') atCmd = true;
          continue;
        }
      } else {
        if (src.startsWith('::', i) || src.startsWith('&&', i) || src.startsWith('||', i)) {
          const tok = src.slice(i, i + 2);
          out += span('op', tok); i += 2;
          if (tok === '&&' || tok === '||') atCmd = true;
          continue;
        }
        if ('|;&()={}'.includes(ch)) {
          out += span('op', ch); i++;
          if (ch === '|' || ch === ';' || ch === '&' || ch === '(') atCmd = true;
          continue;
        }
        if ('[],'.includes(ch)) {
          out += span('punct', ch); i++; continue;
        }
      }

      // flags
      if (!isBatch && ch === '-' && /[A-Za-z-]/.test(src[i + 1] || '')) {
        const m = sticky(/--?[A-Za-z][\w-]*/y);
        if (m) { out += span('flag', m[0]); i += m[0].length; continue; }
      }

      // numbers
      if (/[0-9]/.test(ch)) {
        const m = sticky(/\d+(?:\.\d+)*/y);
        if (m) { out += span('num', m[0]); i += m[0].length; continue; }
      }

      // words / commands
      const wordMatch = sticky((isPS ? /[A-Za-z_][\w.-]*/y : /[A-Za-z_./][\w./-]*/y));
      if (wordMatch) {
        const word = wordMatch[0];
        i += word.length;
        if (atCmd) {
          // function call in PowerShell, e.g. Create(
          const isFnCall = isPS && src[i] === '(' && !word.includes('/');
          if (isFnCall) { out += span('cmd', word); continue; }
          out += span('cmd', word);
          if (KEEP_CMD.has(word)) { atCmd = true; } else { atCmd = false; }
        } else if (isPS && src[i] === '(') {
          out += span('cmd', word);
        } else {
          out += escHtml(word);
        }
        continue;
      }

      out += escHtml(ch);
      i++;
    }
    return out;
  }

  function highlightJson(src) {
    let out = '';
    let i = 0;
    const n = src.length;
    while (i < n) {
      const ch = src[i];
      if (ch === '"') {
        let j = i + 1;
        while (j < n) {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '"') { j++; break; }
          j++;
        }
        const token = src.slice(i, j);
        let k = j;
        while (k < n && /\s/.test(src[k])) k++;
        out += span(src[k] === ':' ? 'key' : 'str', token);
        i = j;
        continue;
      }
      if (/[-0-9]/.test(ch)) {
        const m = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(src.slice(i));
        if (m) { out += span('num', m[0]); i += m[0].length; continue; }
      }
      if (/[A-Za-z]/.test(ch)) {
        const m = /^[A-Za-z_]\w*/.exec(src.slice(i));
        out += span('num', m[0]); i += m[0].length; continue;
      }
      if ('{}[],:'.includes(ch)) { out += span('punct', ch); i++; continue; }
      out += escHtml(ch);
      i++;
    }
    return out;
  }

  function highlightAll() {
    $$('.code-block code[class*="language-"]').forEach((code) => {
      if (code.dataset.highlighted) return;
      const langClass = Array.from(code.classList).find((c) => c.startsWith('language-'));
      if (!langClass) return;
      const lang = langClass.slice('language-'.length).toLowerCase();
      const src = code.textContent;
      let html = null;
      if (lang === 'json') html = highlightJson(src);
      else if (lang === 'bash' || lang === 'sh' || lang === 'shell' || lang === 'zsh') html = highlightCommand(src, 'bash');
      else if (lang === 'powershell' || lang === 'pwsh' || lang === 'ps1') html = highlightCommand(src, 'powershell');
      else if (lang === 'batch' || lang === 'cmd' || lang === 'bat') html = highlightCommand(src, 'batch');
      if (html !== null) {
        code.innerHTML = html;
        code.dataset.highlighted = 'true';
      }
    });
  }

  /* ------------------------------------------------------------------------
     Copy code buttons
     ------------------------------------------------------------------------ */
  function bindCodeCopy() {
    $$('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const block = btn.closest('.code-block');
        const code = block ? block.querySelector('pre code') : null;
        if (!code) return;
        const ok = await copyText(code.textContent);
        if (!ok) { toast('Could not copy — select the text manually'); return; }
        btn.classList.add('is-copied');
        btn.setAttribute('data-tip', 'Copied');
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => {
          btn.classList.remove('is-copied');
          const lang = block.getAttribute('data-lang') || 'code';
          btn.setAttribute('data-tip', lang);
        }, 1600);
        toast('Copied to clipboard');
      });
    });
  }

  /* ------------------------------------------------------------------------
     Article → Markdown (for "Copy page")
     ------------------------------------------------------------------------ */
  function mdInline(node) {
    if (node.nodeType === 3) return node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    const inner = Array.from(node.childNodes).map(mdInline).join('');
    if (tag === 'code') return '`' + inner.trim() + '`';
    if (tag === 'strong' || tag === 'b') return '**' + inner.trim() + '**';
    if (tag === 'em' || tag === 'i') return '*' + inner.trim() + '*';
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      const text = inner.trim();
      if (/^https?:\/\//.test(href)) return '[' + text + '](' + href + ')';
      return text;
    }
    if (tag === 'svg' || tag === 'button') return '';
    return inner;
  }

  function tidy(s) {
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function mdList(list, indent) {
    const ordered = list.tagName.toLowerCase() === 'ol';
    const lines = [];
    let num = 1;
    Array.from(list.children).forEach((li) => {
      if (li.tagName.toLowerCase() !== 'li') return;
      const marker = ordered ? (num++) + '. ' : '- ';
      const nested = [];
      const parts = [];
      Array.from(li.childNodes).forEach((child) => {
        if (child.nodeType === 1) {
          const t = child.tagName.toLowerCase();
          if (t === 'ul' || t === 'ol') { nested.push(mdList(child, indent + '  ')); return; }
          if (child.classList && child.classList.contains('code-block')) { parts.push('\n' + mdCodeBlock(child)); return; }
        }
        parts.push(mdInline(child));
      });
      const text = parts.join('').replace(/\s+/g, ' ').trim();
      lines.push(indent + marker + text);
      nested.forEach((n) => lines.push(n));
    });
    return lines.join('\n');
  }

  function mdCodeBlock(block) {
    const code = block.querySelector('pre code');
    const lang = block.getAttribute('data-lang') || '';
    if (!code) return '';
    return '```' + lang + '\n' + code.textContent.replace(/\n+$/, '') + '\n```';
  }

  function mdTable(wrap) {
    const table = wrap.querySelector('table');
    if (!table) return '';
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.children).map((cell) => mdInline(cell).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim())
    );
    if (!rows.length) return '';
    const header = rows[0];
    const sep = header.map(() => '---');
    const body = rows.slice(1);
    return [header, sep, ...body].map((r) => '| ' + r.join(' | ') + ' |').join('\n');
  }

  function mdBlocks(root) {
    const out = [];
    Array.from(root.children).forEach((el) => {
      if (el.nodeType !== 1) return;
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        out.push('#'.repeat(Math.min(6, Number(tag[1]))) + ' ' + mdInline(el).replace(/\s+/g, ' ').trim());
      } else if (tag === 'p') {
        const t = mdInline(el).replace(/\s+/g, ' ').trim();
        if (t) out.push(t);
      } else if (tag === 'ul' || tag === 'ol') {
        out.push(mdList(el, ''));
      } else if (el.classList.contains('code-block')) {
        out.push(mdCodeBlock(el));
      } else if (el.classList.contains('callout')) {
        const body = el.querySelector('.callout-body');
        const inner = body ? mdBlocks(body) : [];
        out.push(inner.join('\n\n').split('\n').map((l) => l ? '> ' + l : '>').join('\n'));
      } else if (el.classList.contains('tabs')) {
        const tabs = $$('[role="tab"]', el);
        const panels = $$('[role="tabpanel"]', el);
        tabs.forEach((tab, i) => {
          const panel = panels[i];
          if (!panel) return;
          out.push('**' + tab.textContent.trim() + '**\n\n' + mdBlocks(panel).join('\n\n'));
        });
      } else if (el.classList.contains('table-wrap')) {
        out.push(mdTable(el));
      } else {
        const inner = mdBlocks(el);
        if (inner.length) out.push(inner.join('\n\n'));
        else {
          const t = mdInline(el).replace(/\s+/g, ' ').trim();
          if (t) out.push(t);
        }
      }
    });
    return out;
  }

  function articleToMarkdown() {
    const header = $('.page-header');
    const article = $('#article');
    const parts = [];
    if (header) {
      const h1 = $('h1', header);
      const lead = $('.lead', header);
      if (h1) parts.push('# ' + h1.textContent.trim());
      if (lead) parts.push(lead.textContent.trim());
    }
    if (article) parts.push(mdBlocks(article).join('\n\n'));
    return tidy(parts.join('\n\n')) + '\n';
  }

  /* ------------------------------------------------------------------------
     Copy page split button + generic menu copy actions
     ------------------------------------------------------------------------ */
  const copyPageBtn = $('#copyPageBtn');
  const copyLabel = copyPageBtn ? $('.copy-label', copyPageBtn) : null;
  let copyLabelTimer = null;

  async function copyPageMarkdown(showFeedback) {
    const md = articleToMarkdown();
    const ok = await copyText(md);
    if (!ok) { toast('Could not copy — try selecting the text'); return; }
    if (showFeedback) {
      toast('Page copied as Markdown');
      if (copyLabel) {
        copyLabel.textContent = 'Copied!';
        clearTimeout(copyLabelTimer);
        copyLabelTimer = setTimeout(() => { copyLabel.textContent = 'Copy page'; }, 1600);
      }
    }
  }

  if (copyPageBtn) {
    copyPageBtn.addEventListener('click', () => copyPageMarkdown(true));
  }

  $$('[data-copy]').forEach((item) => {
    item.addEventListener('click', async () => {
      const mode = item.getAttribute('data-copy');
      if (mode === 'markdown') {
        await copyPageMarkdown(false);
        toast('Page copied as Markdown');
      } else if (mode === 'link') {
        const ok = await copyText(location.href);
        toast(ok ? 'Link copied to clipboard' : 'Could not copy link');
      }
    });
  });

  /* ------------------------------------------------------------------------
     TOC: collapse toggle + scrollspy
     ------------------------------------------------------------------------ */
  const toc = $('#toc');
  const tocToggle = $('#tocToggle');
  const tocLinks = $$('.toc-link');
  const tocLinkById = new Map();
  tocLinks.forEach((a) => {
    const id = (a.getAttribute('href') || '').slice(1);
    if (id) tocLinkById.set(id, a);
  });

  const TOC_KEY = 'ccdocs-toc-collapsed';
  function setTocCollapsed(collapsed, persist) {
    if (!toc || !tocToggle) return;
    toc.classList.toggle('is-collapsed', collapsed);
    tocToggle.setAttribute('aria-expanded', String(!collapsed));
    tocToggle.setAttribute('aria-label', collapsed ? 'Expand table of contents' : 'Collapse table of contents');
    if (persist) {
      try { localStorage.setItem(TOC_KEY, collapsed ? '1' : '0'); } catch (e) { /* ignore */ }
    }
  }
  if (toc && tocToggle) {
    let stored = null;
    try { stored = localStorage.getItem(TOC_KEY); } catch (e) { /* ignore */ }
    setTocCollapsed(stored === '1', false);
    tocToggle.addEventListener('click', () => setTocCollapsed(!toc.classList.contains('is-collapsed'), true));
  }

  const spyHeadings = $$('#article h2[id], #article h3[id], #article h4[id]');
  let spyTicking = false;
  let activeHeadingId = null;

  function headerOffset() {
    const nav = $('#navbar');
    return (nav ? nav.getBoundingClientRect().height : 112) + 96;
  }

  function runSpy() {
    spyTicking = false;
    if (!spyHeadings.length) return;
    const line = headerOffset();
    let current = spyHeadings[0];
    for (const h of spyHeadings) {
      // skip headings that live inside a hidden tab panel
      const panel = h.closest('.tab-panel');
      if (panel && panel.hidden) continue;
      const top = h.getBoundingClientRect().top;
      if (top <= line) current = h; else break;
    }
    // bottom of the page: highlight the last heading
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      current = spyHeadings[spyHeadings.length - 1];
    }
    // headings inside the initially hidden tab panels cannot be a target
    let id = current ? current.id : null;
    if (id && !tocLinkById.has(id)) {
      // walk upwards / backwards until one exists
      for (let i = spyHeadings.indexOf(current); i >= 0; i--) {
        if (tocLinkById.has(spyHeadings[i].id)) { id = spyHeadings[i].id; break; }
      }
    }
    if (!id || id === activeHeadingId) return;
    activeHeadingId = id;
    tocLinks.forEach((a) => {
      const on = a.getAttribute('href') === '#' + id;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    const activeLink = tocLinkById.get(id);
    if (activeLink && toc && !toc.classList.contains('is-collapsed')) {
      const box = toc.getBoundingClientRect();
      const r = activeLink.getBoundingClientRect();
      if (r.top < box.top + 40 || r.bottom > box.bottom - 24) {
        activeLink.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function scheduleSpy() {
    if (spyTicking) return;
    spyTicking = true;
    requestAnimationFrame(runSpy);
  }

  window.addEventListener('scroll', scheduleSpy, { passive: true });
  window.addEventListener('resize', scheduleSpy);

  /* smooth anchor navigation (also updates the hash without a jump) */
  function goTo(id, opts) {
    const target = document.getElementById(id);
    if (!target) return false;
    // if the target lives inside a hidden tab panel, reveal that panel's tab
    const panel = target.closest('.tab-panel');
    if (panel && panel.hidden) {
      const tab = document.querySelector('[role="tab"][aria-controls="' + panel.id + '"]');
      if (tab) tab.click();
    }
    try { history.pushState(null, '', '#' + id); } catch (e) { /* ignore */ }
    target.scrollIntoView({ behavior: (opts && opts.instant) || reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    activeHeadingId = null;
    scheduleSpy();
    return true;
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || href === '#') return;
    const id = href.slice(1);
    if (!document.getElementById(id)) return;
    e.preventDefault();
    closeAllDropdowns();
    if (drawerOpen) closeDrawer(false);
    goTo(id);
  });

  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && document.getElementById(id)) {
      // browser handles native jump; just refresh spy
      activeHeadingId = null;
      scheduleSpy();
    }
  });

  /* ------------------------------------------------------------------------
     Search modal
     ------------------------------------------------------------------------ */
  const searchModal = $('#searchModal');
  const searchInput = $('#searchInput');
  const searchResults = $('#searchResults');
  const searchHint = $('#searchHint');

  const searchIndex = [];
  (function buildSearchIndex() {
    let parent = 'Advanced setup';
    spyHeadings.forEach((h) => {
      const level = Number(h.tagName[1]);
      const text = h.textContent.replace(/\s+/g, ' ').trim();
      if (level <= 3) parent = text;
      searchIndex.push({
        id: h.id,
        title: text,
        level,
        parent: level <= 3 ? 'Advanced setup' : parent,
        text: text.toLowerCase() + ' ' + (level <= 3 ? '' : parent.toLowerCase())
      });
    });
  })();

  let searchOpen = false;
  let searchTimer = null;
  let searchActive = 0;
  let searchItems = [];
  let lastFocusBeforeModal = null;

  function syncScrollLock() {
    document.body.classList.toggle('no-scroll', searchOpen || drawerOpen);
  }

  function filterSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q) return searchIndex.slice();
    const terms = q.split(/\s+/).filter(Boolean);
    const scored = [];
    searchIndex.forEach((item, idx) => {
      const title = item.title.toLowerCase();
      let score = 0;
      let all = true;
      for (const term of terms) {
        if (title.startsWith(term)) score += 8;
        else if (title.includes(term)) score += 5;
        else if (item.text.includes(term)) score += 2;
        else { all = false; break; }
      }
      if (all) scored.push({ item, score, idx });
    });
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.map((s) => s.item);
  }

  function renderSearch(query) {
    const results = filterSearch(query);
    searchItems = results;
    searchActive = 0;
    if (searchHint) {
      searchHint.textContent = query.trim()
        ? results.length + (results.length === 1 ? ' section matches' : ' sections match')
        : 'Jump to a section on this page';
    }
    if (!results.length) {
      searchResults.innerHTML = '<div class="search-empty">No sections match “' + escHtml(query.trim()) + '”. Try “install”, “windows”, or “update”.</div>';
      return;
    }
    searchResults.innerHTML = results.slice(0, 30).map((item, i) =>
      '<button type="button" class="search-item' + (i === 0 ? ' is-active' : '') + '" role="option" data-id="' + item.id + '" aria-selected="' + (i === 0) + '">' +
        '<span class="si-lvl">H' + item.level + '</span>' +
        '<span class="si-title">' + escHtml(item.title) + '</span>' +
        '<span class="si-parent">' + escHtml(item.parent) + '</span>' +
      '</button>'
    ).join('');
  }

  function setSearchActive(next) {
    const buttons = $$('.search-item', searchResults);
    if (!buttons.length) return;
    searchActive = (next + buttons.length) % buttons.length;
    buttons.forEach((b, i) => {
      const on = i === searchActive;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      if (on && typeof b.scrollIntoView === 'function') b.scrollIntoView({ block: 'nearest' });
    });
  }

  function openSearch(initialQuery) {
    if (!searchModal) return;
    if (drawerOpen) closeDrawer(false);
    clearTimeout(searchTimer);
    lastFocusBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    searchOpen = true;
    syncScrollLock();
    searchModal.hidden = false;
    requestAnimationFrame(() => searchModal.classList.add('is-open'));
    if (typeof initialQuery === 'string') searchInput.value = initialQuery;
    renderSearch(searchInput.value);
    setTimeout(() => {
      searchInput.focus();
      if (searchInput.value) searchInput.select();
    }, 20);
  }

  function closeSearch(restoreFocus) {
    if (!searchModal || !searchOpen) return;
    searchOpen = false;
    syncScrollLock();
    searchModal.classList.remove('is-open');
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (!searchOpen) searchModal.hidden = true;
    }, 170);
    if (restoreFocus !== false && lastFocusBeforeModal && document.contains(lastFocusBeforeModal)) {
      lastFocusBeforeModal.focus({ preventScroll: true });
    }
    lastFocusBeforeModal = null;
  }

  if (searchModal && searchInput && searchResults) {
    const trigger = $('#searchTrigger');
    if (trigger) trigger.addEventListener('click', () => openSearch(''));
    $$('[data-open-search]').forEach((b) => b.addEventListener('click', () => openSearch('')));

    searchInput.addEventListener('input', () => renderSearch(searchInput.value));

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSearchActive(searchActive + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSearchActive(searchActive - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const pick = searchItems[searchActive] || searchItems[0];
        if (pick) {
          closeSearch(false);
          goTo(pick.id);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch(true);
      }
    });

    searchResults.addEventListener('click', (e) => {
      const btn = e.target.closest('.search-item');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      closeSearch(false);
      if (id) goTo(id);
    });

    searchResults.addEventListener('mousemove', (e) => {
      const btn = e.target.closest('.search-item');
      if (!btn) return;
      const buttons = $$('.search-item', searchResults);
      const idx = buttons.indexOf(btn);
      if (idx >= 0 && idx !== searchActive) {
        searchActive = idx;
        buttons.forEach((b, i) => {
          b.classList.toggle('is-active', i === idx);
          b.setAttribute('aria-selected', String(i === idx));
        });
      }
    });

    searchModal.addEventListener('mousedown', (e) => {
      if (e.target === searchModal) closeSearch(true);
    });
  } else {
    const trigger = $('#searchTrigger');
    if (trigger) trigger.addEventListener('click', () => toast('Search is unavailable'));
  }

  /* ------------------------------------------------------------------------
     Ask bar
     ------------------------------------------------------------------------ */
  const askWrap = $('#askWrap');
  const askForm = $('#askForm');
  const askInput = $('#askInput');

  function updateAskState() {
    if (!askForm || !askInput) return;
    askForm.classList.toggle('has-value', askInput.value.trim().length > 0);
  }

  function focusAsk() {
    if (!askInput) return;
    if (searchOpen) closeSearch(false);
    if (drawerOpen) closeDrawer(false);
    if (askWrap) askWrap.classList.remove('is-hidden');
    askInput.focus({ preventScroll: true });
    askInput.select();
  }

  if (askInput && askForm) {
    askInput.addEventListener('input', updateAskState);
    $$('[data-focus-ask]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        focusAsk();
      });
    });
    askForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = askInput.value.trim();
      if (!q) { askInput.focus(); return; }
      if (searchModal) {
        openSearch(q);
      } else {
        toast('Search is unavailable');
      }
    });
    updateAskState();
  }

  /* hide the floating ask bar while the footer is on screen */
  const footerEl = $('.footer');
  if (footerEl && askWrap && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        askWrap.classList.toggle('is-hidden', entry.isIntersecting);
      });
    }, { rootMargin: '0px 0px -20px 0px', threshold: 0.02 });
    io.observe(footerEl);
  }

  /* ------------------------------------------------------------------------
     Mobile drawer
     ------------------------------------------------------------------------ */
  const drawer = $('#drawer');
  const drawerOverlay = $('#drawerOverlay');
  const drawerBody = $('#drawerBody');
  const drawerClose = $('#drawerClose');
  const mobileMenuBtn = $('#mobileMenuBtn');
  let drawerOpen = false;
  let drawerTimer = null;
  let lastFocusBeforeDrawer = null;

  (function buildDrawer() {
    const sidebarNav = $('#sidebar nav');
    if (!drawerBody || !sidebarNav) return;
    drawerBody.innerHTML = '';
    const clone = sidebarNav.cloneNode(true);
    clone.removeAttribute('id');
    clone.setAttribute('aria-label', 'Mobile pages');
    drawerBody.appendChild(clone);
    $$('a', drawerBody).forEach((a) => {
      a.addEventListener('click', () => closeDrawer(false));
    });
  })();

  function openDrawer() {
    if (!drawer || !drawerOverlay) return;
    clearTimeout(drawerTimer);
    lastFocusBeforeDrawer = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawerOpen = true;
    syncScrollLock();
    drawerOverlay.hidden = false;
    drawer.setAttribute('aria-hidden', 'false');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      drawerOverlay.classList.add('is-open');
      drawer.classList.add('is-open');
    });
    setTimeout(() => { if (drawerClose) drawerClose.focus(); }, 80);
  }

  function closeDrawer(restoreFocus) {
    if (!drawer || !drawerOpen) return;
    drawerOpen = false;
    syncScrollLock();
    drawer.classList.remove('is-open');
    drawerOverlay.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
    clearTimeout(drawerTimer);
    drawerTimer = setTimeout(() => {
      if (!drawerOpen) drawerOverlay.hidden = true;
    }, 260);
    if (restoreFocus !== false && lastFocusBeforeDrawer && document.contains(lastFocusBeforeDrawer)) {
      lastFocusBeforeDrawer.focus({ preventScroll: true });
    }
    lastFocusBeforeDrawer = null;
  }

  if (mobileMenuBtn && drawer) {
    mobileMenuBtn.addEventListener('click', () => {
      if (drawerOpen) closeDrawer(true); else openDrawer();
    });
  }
  if (drawerClose) drawerClose.addEventListener('click', () => closeDrawer(true));
  if (drawerOverlay) drawerOverlay.addEventListener('click', () => closeDrawer(true));

  window.addEventListener('resize', () => {
    if (drawerOpen && window.innerWidth > 1023) closeDrawer(false);
  });

  /* ------------------------------------------------------------------------
     Focus trap for the search dialog
     ------------------------------------------------------------------------ */
  if (searchModal) {
    searchModal.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const focusables = $$('button, [href], input, [tabindex]:not([tabindex="-1"])', searchModal)
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Global keyboard shortcuts
     ------------------------------------------------------------------------ */
  document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();

    if ((e.ctrlKey || e.metaKey) && key === 'k') {
      e.preventDefault();
      if (searchOpen) closeSearch(true); else openSearch('');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'i') {
      e.preventDefault();
      focusAsk();
      return;
    }

    if (e.key === 'Escape') {
      if (searchOpen) {
        closeSearch(true);
        return;
      }
      if (drawerOpen) {
        closeDrawer(true);
        return;
      }
      if ($('.dd.is-open')) {
        const open = $('.dd.is-open');
        closeAllDropdowns();
        const btn = open.querySelector('button[aria-haspopup="menu"]');
        if (btn) btn.focus();
      }
    }

    // "/" focuses search when not typing in a field
    if (e.key === '/' && !searchOpen && !drawerOpen) {
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (!typing) {
        e.preventDefault();
        openSearch('');
      }
    }
  });

  /* close dropdowns on outside click */
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dd')) closeAllDropdowns();
  });

  /* ------------------------------------------------------------------------
     Platform-aware shortcut labels
     ------------------------------------------------------------------------ */
  (function shortcutLabels() {
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
    if (!isMac) return;
    const searchKbd = $('.search-trigger .ctl-kbd');
    const askKbd = $('.assistant-trigger .ctl-kbd');
    if (searchKbd) searchKbd.textContent = '⌘K';
    if (askKbd) askKbd.textContent = '⌘I';
  })();

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  highlightAll();
  bindCodeCopy();
  scheduleSpy();

  // Deep link to a hash on first load (e.g. #install-with-linux-package-managers)
  if (location.hash && location.hash.length > 1) {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = document.getElementById(id);
    if (target) {
      const panel = target.closest('.tab-panel');
      if (panel && panel.hidden) {
        const tab = document.querySelector('[role="tab"][aria-controls="' + panel.id + '"]');
        if (tab) tab.click();
      }
      setTimeout(() => { target.scrollIntoView({ block: 'start' }); scheduleSpy(); }, 40);
    }
  }

  window.addEventListener('load', scheduleSpy);
})();
