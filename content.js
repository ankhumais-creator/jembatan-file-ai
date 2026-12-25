// Jembatan File AI — pilih file/folder di PC lalu masukkan ke chat AI.
// Semua proses terjadi di browser Anda. Ekstensi ini tidak mengirim data ke mana pun;
// isi file baru terkirim ke layanan AI saat Anda sendiri menekan tombol kirim di chat.
(() => {
  if (window.__jembatanFileAI) return;
  window.__jembatanFileAI = true;

  // ---------- Bahasa ----------
  // Pilihan di panel dulu; kalau belum memilih, ikut bahasa browser atau zona waktu.
  const OTOMATIS = (navigator.languages || [navigator.language]).some((l) => /^(id|in)\b/i.test(l)) ||
    /^Asia\/(Jakarta|Pontianak|Makassar|Ujung_Pandang|Jayapura)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'id' : 'en';
  let bahasa = OTOMATIS;
  const t = (id, en) => bahasa === 'id' ? id : en;

  // ---------- Aturan penyaringan ----------
  // Folder sistem yang isinya tidak berguna untuk AI: tidak ditampilkan sama sekali.
  const SKIP_DIRS = new Set([
    'node_modules', '.git', '.svn', '.hg', '__pycache__', '.venv', 'venv',
    '.next', '.nuxt', '.cache', '.gradle', '.dart_tool', 'Pods', 'coverage',
    '.pytest_cache', '.mypy_cache', '.tox', '.idea', '.parcel-cache', '.turbo'
  ]);
  // Folder hasil build: ditampilkan tapi tidak dicentang.
  const BUILD_DIRS = new Set(['dist', 'build', 'out', 'target', 'bin', 'obj', '.output']);
  const BINARY_EXT = new Set(('png jpg jpeg gif webp bmp ico tif tiff heic avif svgz psd ai ' +
    'pdf doc docx xls xlsx ppt pptx odt ods odp rtf ' +
    'zip rar 7z gz tgz bz2 xz tar iso dmg apk aab ipa jar war ' +
    'exe dll so dylib msi bin dat class pyc pyo o a lib obj ' +
    'mp3 wav ogg flac m4a aac mp4 mkv avi mov wmv webm flv ' +
    'woff woff2 ttf otf eot sqlite sqlite3 db mdb accdb').split(' '));
  const AUTO_FILES = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|Cargo\.lock|poetry\.lock|Gemfile\.lock|bun\.lockb)$|\.min\.(js|css)$|\.map$/i;
  const SECRET_FILES = /(^|\/)([^/]*\.env(\..*)?|\.envrc|\.npmrc|\.netrc|\.pypirc|\.pgpass|\.htpasswd|id_(rsa|dsa|ecdsa|ed25519)|.*\.(pem|key|p12|pfx|jks|keystore)|.*credential.*|.*secret.*|.*password.*|.*passwd.*)$/i;
  const MAX_TEXT_SIZE = 500 * 1024; // file teks di atas 500 KB tidak dicentang otomatis
  const MAX_ROWS = 3000;
  const LANG = {
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx',
    py: 'python', html: 'html', htm: 'html', css: 'css', scss: 'scss', json: 'json', md: 'markdown',
    php: 'php', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cs: 'csharp',
    go: 'go', rs: 'rust', rb: 'ruby', sh: 'bash', bat: 'bat', ps1: 'powershell', sql: 'sql',
    yml: 'yaml', yaml: 'yaml', xml: 'xml', swift: 'swift', dart: 'dart', vue: 'vue', svelte: 'svelte',
    csv: 'csv', ini: 'ini', toml: 'toml', svg: 'svg', txt: 'text', log: 'text'
  };

  const extOf = (p) => { const m = /\.([^./]+)$/.exec(p); return m ? m[1].toLowerCase() : ''; };
  const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const fmtNum = (n) => Math.round(n).toLocaleString(bahasa === 'id' ? 'id-ID' : 'en-US');
  const enFiles = (n) => fmtNum(n) + (n === 1 ? ' file' : ' files');
  // Kunci tag dipakai di kode dan CSS; cuma tulisannya yang ikut bahasa.
  const namaTag = (tag) => ({
    'rahasia?': t('rahasia?', 'secret?'), biner: t('biner', 'binary'), 'hasil build': t('hasil build', 'build output'),
    otomatis: t('otomatis', 'auto'), besar: t('besar', 'large'), kosong: t('kosong', 'empty')
  })[tag];

  // ---------- Daftar file ----------
  /** @type {{path:string,file:File,size:number,binary:boolean,tag:string,checked:boolean}[]} */
  let items = [];
  let skippedCount = 0;

  function addFiles(fileList) {
    const existing = new Set(items.map((i) => i.path));
    let skipped = 0;
    for (const file of fileList) {
      const path = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      const dirs = path.split('/').slice(0, -1);
      if (dirs.some((d) => SKIP_DIRS.has(d))) { skipped++; continue; }
      if (existing.has(path)) continue;
      existing.add(path);
      const binary = BINARY_EXT.has(extOf(path));
      let tag = '';
      if (SECRET_FILES.test(path)) tag = 'rahasia?';
      else if (binary) tag = 'biner';
      else if (dirs.some((d) => BUILD_DIRS.has(d))) tag = 'hasil build';
      else if (AUTO_FILES.test(path)) tag = 'otomatis';
      else if (file.size > MAX_TEXT_SIZE) tag = 'besar';
      else if (file.size === 0) tag = 'kosong';
      items.push({ path, file, size: file.size, binary, tag, checked: tag === '' });
    }
    skippedCount += skipped;
    items.sort((a, b) => a.path.localeCompare(b.path));
    render();
  }

  function buildTree(paths) {
    const root = {};
    for (const p of paths) {
      let node = root;
      for (const part of p.split('/')) node = node[part] = node[part] || {};
    }
    const lines = [];
    const walk = (node, prefix) => {
      const keys = Object.keys(node).sort((a, b) => {
        const da = Object.keys(node[a]).length > 0, db = Object.keys(node[b]).length > 0;
        return da === db ? a.localeCompare(b) : da ? -1 : 1;
      });
      keys.forEach((k, i) => {
        const last = i === keys.length - 1;
        const isDir = Object.keys(node[k]).length > 0;
        lines.push(prefix + (last ? '└── ' : '├── ') + k + (isDir ? '/' : ''));
        if (isDir) walk(node[k], prefix + (last ? '    ' : '│   '));
      });
    };
    walk(root, '');
    return lines.join('\n');
  }

  function fenceFor(text) {
    const runs = text.match(/`{3,}/g) || [];
    const longest = runs.reduce((m, r) => Math.max(m, r.length), 2);
    return '`'.repeat(longest + 1);
  }

  async function buildBundle() {
    const chosen = items.filter((i) => i.checked);
    const parts = [];
    const included = [];
    const skipped = [];
    for (const it of chosen) {
      if (it.binary) { skipped.push(it.path + t(' (biner, pakai "Lampirkan asli")', ' (binary, use "Attach originals")')); continue; }
      let text = await it.file.text();
      if (text.slice(0, 8000).includes('\u0000')) { skipped.push(it.path + t(' (biner)', ' (binary)')); continue; }
      text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
      included.push(it.path);
      const fence = fenceFor(text);
      parts.push(`----- FILE: ${it.path} -----\n${fence}${LANG[extOf(it.path)] || ''}\n${text}${text.endsWith('\n') ? '' : '\n'}${fence}`);
    }
    if (!included.length) return { text: '', included, skipped };
    const n = included.length;
    let out = t(`Berikut isi ${n} file dari PC saya.`, n === 1 ? 'Here is 1 file from my PC.' : `Here are ${n} files from my PC.`) + '\n\n';
    if (ui.tree.checked && n > 1) out += `${t('Struktur', 'Structure')}:\n\`\`\`text\n${buildTree(included)}\n\`\`\`\n\n`;
    out += parts.join('\n\n');
    if (skipped.length) out += `\n\n(${t('Tidak disertakan', 'Not included')}: ${skipped.join(', ')})`;
    return { text: out, included, skipped };
  }

  // ---------- Interaksi dengan halaman chat ----------
  let lastEditable = null;
  document.addEventListener('focusin', (e) => {
    const el = e.composedPath()[0];
    if (el instanceof Element && !host.contains(el) && isEditable(el)) lastEditable = el;
  }, true);

  function isEditable(el) {
    return el.tagName === 'TEXTAREA' || el.isContentEditable;
  }
  function isVisible(el) {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function findComposer() {
    if (lastEditable && lastEditable.isConnected && isVisible(lastEditable)) return lastEditable;
    const selectors = [
      '#prompt-textarea[contenteditable="true"]',          // ChatGPT
      'div.ProseMirror[contenteditable="true"]',           // Claude & lainnya
      'rich-textarea [contenteditable="true"]',            // Gemini
      '.ql-editor[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
      'textarea:not([readonly]):not([disabled])',
      '[contenteditable="true"]'
    ];
    for (const sel of selectors) {
      const els = [...document.querySelectorAll(sel)].filter(isVisible);
      if (els.length) return els[els.length - 1];
    }
    return null;
  }
  function caretToEnd(el) {
    el.focus();
    if (el.tagName === 'TEXTAREA') { el.selectionStart = el.selectionEnd = el.value.length; return; }
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function insertText(text) {
    const el = findComposer();
    if (!el) return false;
    caretToEnd(el);
    // 1) Simulasi "tempel" (Ctrl+V) — cara yang paling dimengerti editor chat modern.
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    if (ev.defaultPrevented) return true;
    // 2) Ketik langsung.
    if (document.execCommand('insertText', false, text)) return true;
    // 3) Isi nilai textarea secara langsung.
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, el.value + text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  function findFileInput(files) {
    const allImages = files.every((f) => f.type.startsWith('image/'));
    const score = (inp) => {
      const a = (inp.accept || '').toLowerCase();
      if (!a || a.includes('*/*')) return 3;
      if (/text|\.txt|\.md|application|\.pdf/.test(a)) return 2;
      if (/image/.test(a) && !/,/.test(a)) return allImages ? 1 : 0;
      return 1;
    };
    const inputs = [...document.querySelectorAll('input[type="file"]')]
      .filter((i) => !host.contains(i) && !i.disabled)
      .sort((a, b) => score(b) - score(a));
    return inputs.length && score(inputs[0]) > 0 ? inputs[0] : null;
  }

  function attachFiles(files) {
    const make = () => { const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); return dt; };
    const inp = findFileInput(files);
    if (inp) {
      if (files.length > 1 && !inp.multiple) { /* tetap coba, situs akan menolak bila tidak bisa */ }
      inp.files = make().files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return 'input';
    }
    const el = findComposer();
    if (el) {
      el.focus();
      const paste = new ClipboardEvent('paste', { clipboardData: make(), bubbles: true, cancelable: true });
      el.dispatchEvent(paste);
      if (paste.defaultPrevented) return 'paste';
      const drop = new DragEvent('drop', { dataTransfer: make(), bubbles: true, cancelable: true });
      el.dispatchEvent(drop);
      if (drop.defaultPrevented) return 'drop';
    }
    return null;
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.style.display = 'none';
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* coba cara lama */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    shadow.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }

  // ---------- Tampilan ----------
  const host = document.createElement('div');
  host.id = 'jembatan-file-ai';
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
<style>
  :host { --bg:#ffffff; --fg:#1f2328; --muted:#656d76; --line:#d0d7de; --soft:#f6f8fa; --accent:#2563eb; --accent-fg:#fff; --warn:#b45309; --warn-bg:#fef3c7; --bad:#b91c1c; --bad-bg:#fee2e2; }
  @media (prefers-color-scheme: dark) {
    :host { --bg:#1e1f22; --fg:#e6e6e6; --muted:#9aa0a6; --line:#3a3d42; --soft:#2a2c30; --accent:#60a5fa; --accent-fg:#0b1220; --warn:#fbbf24; --warn-bg:#3b2f12; --bad:#fca5a5; --bad-bg:#3b1515; }
  }
  * { box-sizing:border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .fab { position:fixed; right:16px; top:var(--fab-top, 60%); padding:8px 12px; border-radius:999px; border:1px solid var(--line);
    background:var(--bg); color:var(--fg); font-size:13px; font-weight:600; cursor:grab; box-shadow:0 2px 10px rgba(0,0,0,.18); user-select:none; touch-action:none; }
  .fab:hover { border-color:var(--accent); }
  .panel { position:fixed; right:16px; top:64px; width:420px; max-width:calc(100vw - 32px); max-height:calc(100vh - 96px);
    display:none; flex-direction:column; background:var(--bg); color:var(--fg); border:1px solid var(--line); border-radius:12px;
    box-shadow:0 10px 40px rgba(0,0,0,.25); font-size:13px; overflow:hidden; }
  .panel.open { display:flex; }
  header { display:flex; align-items:center; justify-content:space-between; padding:10px 14px; border-bottom:1px solid var(--line); font-weight:700; font-size:14px; }
  .x { border:0; background:none; color:var(--muted); font-size:20px; line-height:1; cursor:pointer; padding:0 4px; }
  .sec { padding:10px 14px; border-bottom:1px solid var(--line); }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  button.b { border:1px solid var(--line); background:var(--soft); color:var(--fg); border-radius:8px; padding:7px 10px; font-size:13px; cursor:pointer; }
  button.b:hover:not(:disabled) { border-color:var(--accent); }
  button.b.primary { background:var(--accent); color:var(--accent-fg); border-color:var(--accent); font-weight:600; }
  button.b:disabled { opacity:.45; cursor:default; }
  button.link { border:0; background:none; color:var(--accent); cursor:pointer; padding:0; font-size:12px; }
  .muted { color:var(--muted); font-size:12px; }
  input.search { width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; background:var(--bg); color:var(--fg); font-size:13px; margin-top:8px; }
  .list { overflow:auto; flex:1; min-height:60px; padding:4px 0; }
  .item { display:flex; align-items:center; gap:8px; padding:3px 14px; cursor:pointer; }
  .item:hover { background:var(--soft); }
  .item .p { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; direction:rtl; text-align:left; }
  .item .s { color:var(--muted); font-size:11px; white-space:nowrap; }
  .tag { font-size:10px; padding:1px 6px; border-radius:999px; background:var(--soft); color:var(--muted); white-space:nowrap; }
  .tag.rahasia\\? { background:var(--bad-bg); color:var(--bad); }
  .tag.besar, .tag.biner { background:var(--warn-bg); color:var(--warn); }
  .empty { padding:18px 14px; color:var(--muted); text-align:center; line-height:1.5; }
  .status { min-height:18px; font-size:12px; margin-top:8px; line-height:1.4; }
  .status.err { color:var(--bad); }
  label.opt { display:flex; align-items:center; gap:6px; font-size:12px; color:var(--muted); cursor:pointer; }
  input[type=checkbox] { accent-color:var(--accent); margin:0; }
  .foot { display:flex; justify-content:center; gap:18px; padding:6px 14px; border-top:1px solid var(--line); font-size:11px; }
  .foot a { color:var(--muted); }
  .foot select { border:0; padding:0; background:var(--bg); color:var(--muted); font-size:11px; cursor:pointer; }
  .don { position:absolute; inset:0; z-index:1; display:flex; overflow:auto; padding:12px; background:rgba(0,0,0,.55); }
  .don[hidden] { display:none; }
  .card { margin:auto; width:100%; max-width:320px; display:flex; flex-direction:column; gap:8px; padding:16px; background:var(--bg); border:1px solid var(--line); border-radius:12px; }
  .card h2 { margin:0; font-size:16px; }
  .card p { margin:0 0 4px; color:var(--muted); line-height:1.5; }
  .card .b, .card .link { min-height:44px; flex:none; }
  .card a.b { display:flex; align-items:center; justify-content:center; text-decoration:none; border:1px solid var(--accent); border-radius:8px; }
  .card a.primary { background:var(--accent); color:var(--accent-fg); font-weight:600; }
  .card button.link { color:var(--muted); font-size:13px; }
  .card :focus-visible { outline:2px solid var(--fg); outline-offset:2px; }
</style>
<div class="fab"></div>
<div class="panel" role="dialog" aria-label="Jembatan File AI">
  <header>Jembatan File AI <button class="x">×</button></header>
  <div class="sec">
    <div class="row">
      <button class="b" data-act="pick-files"></button>
      <button class="b" data-act="pick-folder"></button>
      <button class="link" data-act="clear" style="margin-left:auto"></button>
    </div>
    <input class="search" type="search">
    <div class="row muted" style="margin-top:6px">
      <span class="info"></span>
      <span style="margin-left:auto"><button class="link" data-act="all"></button> · <button class="link" data-act="none"></button></span>
    </div>
  </div>
  <div class="list"></div>
  <div class="sec" style="border-bottom:0;border-top:1px solid var(--line)">
    <div class="row" style="justify-content:space-between">
      <span class="summary"></span>
      <label class="opt"><input type="checkbox" class="tree" checked> <span></span></label>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="b primary" data-act="paste"></button>
      <button class="b" data-act="attach-txt"></button>
      <button class="b" data-act="attach-orig"></button>
      <button class="b" data-act="copy"></button>
    </div>
    <div class="status"></div>
  </div>
  <div class="foot">
    <a class="saran" target="_blank" rel="noopener noreferrer"></a>
    <a class="dukung" href="https://kodokapp.com/dukung" target="_blank" rel="noopener noreferrer">Dukung pakai donasi</a>
    <select class="bhs"><option value=""></option><option value="id">Indonesia</option><option value="en">English</option></select>
  </div>
  <div class="don" hidden>
    <div class="card" role="dialog" aria-modal="true" aria-labelledby="don-t" aria-describedby="don-i">
      <h2 id="don-t">Aplikasi ini gratis</h2>
      <p id="don-i">Kalau kepake, boleh dukung pakai donasi. Jumlahnya bebas.</p>
      <a class="b primary" data-don="qris" href="https://kodokapp.com/dukung" target="_blank" rel="noopener noreferrer">Donasi lewat QRIS</a>
      <button class="b" type="button" data-don="nanti">Nanti aja</button>
      <button class="link" type="button" data-don="sudah">Aku sudah donasi</button>
    </div>
  </div>
</div>
<input type="file" class="in-files" multiple hidden>
<input type="file" class="in-folder" webkitdirectory multiple hidden>`;

  const $ = (s) => shadow.querySelector(s);
  const ui = {
    fab: $('.fab'), panel: $('.panel'), list: $('.list'), info: $('.info'), summary: $('.summary'),
    don: $('.don'), status: $('.status'), search: $('.search'), tree: $('.tree'), inFiles: $('.in-files'), inFolder: $('.in-folder')
  };

  // ---------- Penyimpanan ----------
  // Sesudah ekstensi dimuat ulang, script lama di halaman kehilangan konteksnya: jangan sampai crash.
  const ekstensiHidup = () => { try { return !!chrome.runtime.id; } catch (_) { return false; } };
  function ambil(key, fn) {
    if (!ekstensiHidup()) return;
    try { chrome.storage.local.get(key, (v) => { if (!chrome.runtime.lastError) fn(v || {}); }); } catch (_) { /* abaikan */ }
  }
  function simpan(obj) {
    if (!ekstensiHidup()) return;
    try { chrome.storage.local.set(obj, () => void chrome.runtime.lastError); } catch (_) { /* abaikan */ }
  }

  let versi = '';
  try { versi = chrome.runtime.getManifest().version; } catch (_) { /* abaikan */ }

  // Teks yang nggak berubah sendiri: diisi di sini, diulang tiap bahasa diganti.
  // Popup dan tautan donasi cuma ada di versi Indonesia, jadi teksnya tetap di markup.
  function tulisTeks() {
    const isi = (s, v, a) => { const el = $(s); if (a) el.setAttribute(a, v); else el.textContent = v; };
    isi('.fab', t('📁 File PC', '📁 PC files'));
    isi('.fab', t('Jembatan File AI: geser buat mindahin', 'Jembatan File AI: drag to move'), 'title');
    isi('.x', t('Tutup (Esc)', 'Close (Esc)'), 'title');
    isi('[data-act=pick-files]', t('Pilih file…', 'Choose files…'));
    isi('[data-act=pick-folder]', t('Pilih folder…', 'Choose folder…'));
    isi('[data-act=clear]', t('Kosongkan daftar', 'Clear list'));
    isi('.search', t('Cari file di daftar…', 'Search the list…'), 'placeholder');
    isi('[data-act=all]', t('Centang semua', 'Select all'));
    isi('[data-act=none]', t('Hapus centang', 'Select none'));
    isi('.opt span', t('Ikutkan struktur folder', 'Include folders'));
    isi('[data-act=paste]', t('Tempel ke chat', 'Paste into chat'));
    isi('[data-act=attach-txt]', t('Lampirkan .txt', 'Attach .txt'));
    isi('[data-act=attach-txt]', t('Semua file teks digabung jadi satu .txt, lalu dilampirkan', 'Combines all text files into one .txt, then attaches it'), 'title');
    isi('[data-act=attach-orig]', t('Lampirkan asli', 'Attach originals'));
    isi('[data-act=attach-orig]', t('Lampirkan file aslinya (pas buat PDF, Word, gambar)', 'Attaches the files as they are (good for PDF, Word, images)'), 'title');
    isi('[data-act=copy]', t('Salin', 'Copy'));
    isi('.saran', t('Kirim saran', 'Send feedback'));
    $('.saran').href = t('https://kodokapp.com/saran', 'https://kodokapp.com/en/feedback') + '?app=jembatan&v=' + encodeURIComponent(versi);
    $('.dukung').hidden = bahasa !== 'id';
    isi('.bhs', t('Bahasa', 'Language'), 'aria-label');
    isi('.bhs option', t('Otomatis', 'Automatic'));
  }

  // ---------- Popup donasi (sekali per halaman, saat panel pertama dibuka) ----------
  let donasiDicek = false;
  function cekDonasi() {
    if (donasiDicek) return;
    donasiDicek = true;
    ambil('sudah_donasi', (v) => {
      if (v.sudah_donasi === '1' || bahasa !== 'id' || !ui.panel.classList.contains('open')) return;
      ui.don.hidden = false;
      $('[data-don=qris]').focus();
    });
  }
  const tutupDonasi = () => { ui.don.hidden = true; };
  ui.don.addEventListener('click', (e) => {
    const b = e.target.closest('[data-don]');
    if (b && b.dataset.don === 'sudah') simpan({ sudah_donasi: '1' });
    if (b || e.target === ui.don) tutupDonasi();
  });
  ui.don.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const f = [...ui.don.querySelectorAll('[data-don]')];
    f[(f.indexOf(shadow.activeElement) + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || ui.don.hidden) return;
    e.preventDefault();
    e.stopPropagation();
    tutupDonasi();
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!ui.don.hidden && !e.composedPath().includes(host)) tutupDonasi();
  }, true);

  function setStatus(msg, isErr) {
    ui.status.textContent = msg;
    ui.status.className = 'status' + (isErr ? ' err' : '');
  }

  function render() {
    const q = ui.search.value.trim().toLowerCase();
    const visible = items.map((it, idx) => ({ it, idx }))
      .filter(({ it }) => !q || it.path.toLowerCase().includes(q));
    ui.list.textContent = '';
    if (!items.length) {
      ui.list.innerHTML = t('<div class="empty">Belum ada file.<br>Klik <b>Pilih file…</b> atau <b>Pilih folder…</b> di atas.</div>',
        '<div class="empty">No files yet.<br>Click <b>Choose files…</b> or <b>Choose folder…</b> above.</div>');
    } else {
      const frag = document.createDocumentFragment();
      visible.slice(0, MAX_ROWS).forEach(({ it, idx }) => {
        const row = document.createElement('label');
        row.className = 'item';
        row.title = it.path;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = it.checked;
        cb.dataset.idx = String(idx);
        const p = document.createElement('span');
        p.className = 'p';
        p.textContent = '‎' + it.path + '‎';
        row.append(cb, p);
        if (it.tag) {
          const tg = document.createElement('span');
          tg.className = 'tag ' + it.tag;
          tg.textContent = namaTag(it.tag);
          row.append(tg);
        }
        const s = document.createElement('span');
        s.className = 's';
        s.textContent = fmtSize(it.size);
        row.append(s);
        frag.append(row);
      });
      if (visible.length > MAX_ROWS) {
        const more = document.createElement('div');
        more.className = 'empty';
        const sisa = visible.length - MAX_ROWS;
        more.textContent = t(`…dan ${fmtNum(sisa)} file lagi. Pakai kolom pencarian buat nyaring.`, `…and ${enFiles(sisa)} more. Use the search box to narrow the list.`);
        frag.append(more);
      }
      ui.list.append(frag);
    }
    ui.info.textContent = items.length
      ? t(`${fmtNum(items.length)} file`, enFiles(items.length)) +
        (skippedCount ? t(` · ${fmtNum(skippedCount)} file di folder sistem dilewati`, ` · ${enFiles(skippedCount)} in system folders skipped`) : '')
      : '';
    updateSummary();
  }

  function updateSummary() {
    const chosen = items.filter((i) => i.checked);
    const textBytes = chosen.filter((i) => !i.binary).reduce((s, i) => s + i.size, 0);
    const tokens = textBytes / 4;
    ui.summary.textContent = chosen.length
      ? t(`Dipilih ${fmtNum(chosen.length)} file · ${fmtSize(textBytes)} teks · ±${fmtNum(tokens)} token`,
          `${enFiles(chosen.length)} selected · ${fmtSize(textBytes)} of text · ~${fmtNum(tokens)} tokens`)
      : t('Belum ada file dipilih', 'No files selected');
    ui.summary.style.color = tokens > 100000 ? 'var(--warn)' : '';
    ui.summary.title = tokens > 100000 ? t('Teksnya kebanyakan, mungkin lewat batas chat. Kurangi file atau pakai "Lampirkan .txt".',
      'That’s a lot of text and may go over the chat limit. Pick fewer files or use "Attach .txt".') : '';
    shadow.querySelectorAll('[data-act=paste],[data-act=attach-txt],[data-act=attach-orig],[data-act=copy]')
      .forEach((b) => { b.disabled = chosen.length === 0; });
  }

  ui.list.addEventListener('change', (e) => {
    const cb = e.target;
    if (cb.dataset && cb.dataset.idx) {
      items[Number(cb.dataset.idx)].checked = cb.checked;
      updateSummary();
    }
  });
  ui.search.addEventListener('input', render);
  ui.inFiles.addEventListener('change', () => { addFiles([...ui.inFiles.files]); ui.inFiles.value = ''; });
  ui.inFolder.addEventListener('change', () => { addFiles([...ui.inFolder.files]); ui.inFolder.value = ''; });
  $('.x').addEventListener('click', () => togglePanel(false));
  shadow.addEventListener('keydown', (e) => { if (e.key === 'Escape') togglePanel(false); });

  function togglePanel(open) {
    const willOpen = open ?? !ui.panel.classList.contains('open');
    ui.panel.classList.toggle('open', willOpen);
    if (willOpen) { render(); cekDonasi(); } else tutupDonasi();
  }

  async function withBundle(fn) {
    setStatus(t('Membaca file…', 'Reading files…'));
    try {
      const b = await buildBundle();
      if (!b.text) { setStatus(t('Nggak ada file teks yang kebaca. Buat PDF/Word/gambar, pakai "Lampirkan asli".', 'No readable text files. For PDF, Word, or images, use "Attach originals".'), true); return; }
      await fn(b);
    } catch (err) {
      setStatus(t('Gagal: ', 'Failed: ') + (err && err.message ? err.message : err), true);
    }
  }

  function bundleFileName() {
    const first = items.find((i) => i.checked);
    const root = first ? first.path.split('/')[0].replace(/\.[^.]+$/, '') : 'file';
    return t(`konteks-${root}.txt`, `context-${root}.txt`);
  }

  shadow.addEventListener('click', async (e) => {
    const btn = e.target.closest && e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'pick-files') ui.inFiles.click();
    else if (act === 'pick-folder') ui.inFolder.click();
    else if (act === 'clear') { items = []; skippedCount = 0; ui.search.value = ''; setStatus(''); render(); }
    else if (act === 'all' || act === 'none') {
      const q = ui.search.value.trim().toLowerCase();
      items.forEach((i) => { if (!q || i.path.toLowerCase().includes(q)) i.checked = act === 'all' && i.tag !== 'rahasia?'; });
      render();
    } else if (act === 'paste') {
      await withBundle(async (b) => {
        if (insertText(b.text)) {
          setStatus(t(`✓ ${b.included.length} file ditempel ke kotak chat. Tulis pertanyaanmu lalu kirim.`, `✓ Pasted ${enFiles(b.included.length)} into the chat box. Type your question, then send.`));
        } else {
          await copyText(b.text);
          setStatus(t('Kotak chat nggak ketemu. Isinya sudah disalin. Klik kotak chat, lalu pencet Ctrl+V.', "Can't find the chat box. The text is copied. Click the chat box, then press Ctrl+V."), true);
        }
      });
    } else if (act === 'attach-txt') {
      await withBundle(async (b) => {
        const file = new File([b.text], bundleFileName(), { type: 'text/plain' });
        const how = attachFiles([file]);
        if (how) setStatus(t(`✓ ${file.name} (${b.included.length} file) dilampirkan. Tunggu selesai diunggah, lalu kirim.`, `✓ Attached ${file.name} (${enFiles(b.included.length)}). Wait for the upload to finish, then send.`));
        else { download(file); setStatus(t(`Situs ini nolak lampiran otomatis. ${file.name} sudah diunduh, tinggal seret ke kotak chat.`, `This site blocks automatic attachments. Downloaded ${file.name}. Drag it into the chat box.`), true); }
      });
    } else if (act === 'attach-orig') {
      const files = items.filter((i) => i.checked).map((i) => i.file);
      if (files.length > 10) setStatus(t('Banyak situs AI membatasi maksimal 10–20 lampiran sekaligus. Sebagian bisa ditolak.', 'Many AI sites allow only 10–20 attachments at once. Some may be rejected.'));
      const how = attachFiles(files);
      if (how) setStatus(t(`✓ ${files.length} file asli dikirim ke tombol lampiran situs. Tunggu selesai diunggah.`, `✓ Sent ${enFiles(files.length)} to the site's attach button. Wait for the upload to finish.`));
      else setStatus(t('Situs ini nolak lampiran otomatis. Pakai tombol lampiran (📎) bawaan situs.', "This site blocks automatic attachments. Use the site's own attach button (📎)."), true);
    } else if (act === 'copy') {
      await withBundle(async (b) => {
        const ok = await copyText(b.text);
        setStatus(ok ? t(`✓ ${b.included.length} file disalin. Tempel pakai Ctrl+V.`, `✓ Copied ${enFiles(b.included.length)}. Paste with Ctrl+V.`) : t('Gagal salin. Coba lagi.', 'Copy failed. Try again.'), !ok);
      });
    }
  });

  // Tombol melayang yang bisa digeser naik-turun.
  (function makeDraggable() {
    let startY = 0, startTop = 0, dragging = false, pressed = false;
    ambil('fabTop', (v) => { if (typeof v.fabTop === 'number') ui.fab.style.top = v.fabTop + 'px'; });
    ui.fab.addEventListener('pointerdown', (e) => {
      pressed = true; dragging = false; startY = e.clientY; startTop = ui.fab.getBoundingClientRect().top;
      ui.fab.setPointerCapture(e.pointerId);
    });
    ui.fab.addEventListener('pointermove', (e) => {
      if (!pressed) return;
      if (!dragging && Math.abs(e.clientY - startY) > 4) dragging = true;
      if (dragging) {
        const top = Math.min(Math.max(8, startTop + e.clientY - startY), innerHeight - 48);
        ui.fab.style.top = top + 'px';
      }
    });
    ui.fab.addEventListener('pointerup', () => {
      if (!pressed) return;
      pressed = false;
      if (dragging) simpan({ fabTop: parseFloat(ui.fab.style.top) });
      else togglePanel();
    });
  })();

  // ---------- Pilihan bahasa ----------
  function pakaiBahasa(pilihan) {
    if (pilihan !== 'id' && pilihan !== 'en') pilihan = '';
    bahasa = pilihan || OTOMATIS;
    $('.bhs').value = pilihan;
    if (bahasa !== 'id') tutupDonasi();
    tulisTeks();
    setStatus('');
    render();
  }
  $('.bhs').addEventListener('change', (e) => { simpan({ bahasa: e.target.value }); pakaiBahasa(e.target.value); });

  document.documentElement.appendChild(host);
  pakaiBahasa('');
  ambil('bahasa', (v) => pakaiBahasa(v.bahasa));
})();
