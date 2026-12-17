/* RCD solver app shell */
(function () {
'use strict';
const VERSION = '1.8.1';
const $ = id => document.getElementById(id);
const { SOLVERS, CHAPTERS } = self.RCD;
const AI = self.RCD_AI;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
$('ver').textContent = VERSION;

/* ---------- rendering ---------- */
let currentMd = '';
function renderMd(md) {
  currentMd = md;
  const out = $('out');
  if (!md) { out.innerHTML = '<div class="empty">Your solution will appear here.</div>'; return; }
  const math = [];
  const keep = (tex, disp) => { math.push([tex, disp]); return 'MATHTOKEN' + (math.length - 1) + 'END'; };
  const t = md
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, x) => keep(x, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, x) => keep(x, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, x) => keep(x, false))
    .replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (_, p, x) => p + keep(x, false));
  let html = marked.parse(t, { gfm: true, breaks: false });
  html = DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'img', 'iframe'], FORBID_ATTR: ['style', 'color', 'bgcolor'] });
  html = html.replace(/MATHTOKEN(\d+)END/g, (_, n) => {
    let [tex, disp] = math[+n];
    tex = tex.replace(/\\text\{([^{}]*)·([^{}]*)\}/g, '\\text{$1}\\cdot\\text{$2}').replace(/·/g, '\\cdot ');
    try { return katex.renderToString(tex, { displayMode: disp, throwOnError: false, trust: false, strict: 'ignore' }); }
    catch (e) { const s = document.createElement('span'); s.textContent = tex; return s.innerHTML; }
  });
  out.innerHTML = html;
}
const setStatus = (t, on) => { const s = $('status'); s.textContent = t; s.classList.toggle('on', !!on); };

/* ---------- tabs ---------- */
function showView(v) {
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', String(b.dataset.v === v));
  $('v-calc').hidden = v !== 'calc'; $('v-photo').hidden = v !== 'photo';
  $('work').hidden = v === 'set'; $('lower').hidden = v === 'set'; $('v-set').hidden = v !== 'set';
  store.set('rcd.view', v);
}
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showView(b.dataset.v); });

/* ---------- calculators ---------- */
const pick = $('pick');
const byCh = {};
SOLVERS.forEach(s => (byCh[s.ch] = byCh[s.ch] || []).push(s));
pick.innerHTML = Object.keys(byCh).map(ch => `<optgroup label="Chapter ${ch}: ${CHAPTERS[ch]}">` + byCh[ch].map(s => `<option value="${s.id}">${s.title}</option>`).join('') + '</optgroup>').join('');

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function solver() { return SOLVERS.find(s => s.id === pick.value) || SOLVERS[0]; }
function drawFields(useDefaults) {
  const s = solver(), saved = useDefaults ? {} : store.get('rcd.in.' + s.id, {});
  $('fields').innerHTML = s.f.map(f => {
    const id = 'f_' + f.k, val = saved[f.k] != null ? saved[f.k] : f.def;
    const lab = `<label class="l" for="${id}">${esc(f.label)}${f.unit ? ` <span class="unit">(${esc(f.unit)})</span>` : ''}</label>`;
    if (f.type === 'sel') return `<div class="${f.opts.some(o => o[1].length > 22) ? 'wide' : ''}">${lab}<select id="${id}">${f.opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(val) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
    return `<div>${lab}<input type="number" inputmode="decimal" step="any" id="${id}" value="${esc(val)}"></div>`;
  }).join('');
  $('calcMsg').textContent = '';
}
function readFields() {
  const s = solver(), v = {}, raw = {};
  s.f.forEach(f => { const el = $('f_' + f.k); raw[f.k] = el.value; v[f.k] = f.type === 'num' ? (el.value === '' ? 0 : parseFloat(el.value)) : (/^\d+(\.\d+)?$/.test(el.value) && f.k === 'coef' ? parseFloat(el.value) : el.value); });
  store.set('rcd.in.' + s.id, raw);
  return v;
}
pick.addEventListener('change', () => { store.set('rcd.solver', pick.value); drawFields(false); });
$('reset').addEventListener('click', () => { store.del('rcd.in.' + solver().id); drawFields(true); });
$('v-calc').addEventListener('submit', e => {
  e.preventDefault();
  $('calcMsg').textContent = '';
  const s = solver();
  try {
    const md = s.fn(readFields());
    renderMd(md); setStatus('Solved offline');
    record(md, 'calc');
    if (matchMedia('(max-width:900px)').matches) $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    $('calcMsg').textContent = err.user ? err.message : 'Could not solve with these values: ' + err.message;
  }
});

/* ---------- history ---------- */
const HK = 'rcd.history.v1';
const titleOf = md => { const m = /\*\*Topic:\*\*\s*([^\n]+)/.exec(md); return (m ? m[1] : md.slice(0, 80)).replace(/[*$\\]/g, '').trim(); };
function drawHist() {
  const h = store.get(HK, []), ul = $('hist');
  $('histNone').hidden = h.length > 0; ul.innerHTML = '';
  h.forEach((it, k) => {
    const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
    const t = document.createElement('b'); t.textContent = titleOf(it.md);
    const s = document.createElement('small'); s.textContent = (it.kind === 'ai' ? 'AI · ' : '') + new Date(it.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    b.append(t, s); li.append(b); ul.append(li);
  });
}
function record(md, kind) { const h = store.get(HK, []); h.unshift({ t: Date.now(), md, kind }); store.set(HK, h.slice(0, 20)); drawHist(); }
$('hist').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const it = store.get(HK, [])[+b.dataset.k]; if (!it) return; renderMd(it.md); setStatus('Saved'); $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(currentMd); setStatus('Copied'); } catch (e) { setStatus("Couldn't copy"); } });

/* ---------- scan: photo -> text (on-device) -> calculator ---------- */
let images = [];
async function loadImg(file) {
  let src = await createImageBitmap(file).catch(() => null);
  if (!src) { const url = URL.createObjectURL(file); src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('bad image')); im.src = url; }); }
  return src;
}
async function addFiles(list) {
  $('photoMsg').textContent = '';
  for (const f of Array.from(list || [])) {
    if (images.length >= 3) { $('photoMsg').textContent = 'Up to 3 photos per problem.'; break; }
    try {
      const src = await loadImg(f);
      const k = Math.min(1, 1600 / Math.max(src.width, src.height));
      const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      images.push({ src, url: c.toDataURL('image/jpeg', 0.85) });
    } catch (e) { $('photoMsg').textContent = "Couldn't open that image. Try a JPEG or PNG."; }
  }
  drawThumbs();
  if (images.length) $('notes').value = '';
}
function drawThumbs() {
  $('thumbs').hidden = !images.length; $('dropEmpty').hidden = !!images.length;
  $('thumbs').innerHTML = images.map((im, k) => `<figure><img alt="Problem photo ${k + 1}" src="${im.url}"><button class="x" type="button" data-k="${k}" aria-label="Remove photo ${k + 1}">×</button></figure>`).join('');
}
$('thumbs').addEventListener('click', e => { const b = e.target.closest('.x'); if (b) { images.splice(+b.dataset.k, 1); drawThumbs(); } });
for (const id of ['cam', 'up']) $(id).addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
const drop = $('drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

/* image clean-up for text recognition: grayscale, upscale, adaptive threshold (handles shaded problem boxes) */
function binarize(src, o) {
  o = o || {};
  const W = o.width || Math.max(1600, Math.min(2400, src.width * 2)), H = Math.round(src.height * W / src.width);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (o.blur && 'filter' in g) g.filter = `blur(${o.blur}px)`;
  g.drawImage(src, 0, 0, W, H); g.filter = 'none';
  const img = g.getImageData(0, 0, W, H), d = img.data, n = W * H, gray = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) gray[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  const ii = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += gray[y * W + x]; ii[(y + 1) * (W + 1) + x + 1] = ii[y * (W + 1) + x + 1] + row; } }
  const r = Math.max(8, Math.round(W / (o.div || 32))), t = o.t || 0.15;
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), cnt = (y1 - y0) * (x1 - x0);
      const sum = ii[y1 * (W + 1) + x1] - ii[y0 * (W + 1) + x1] - ii[y1 * (W + 1) + x0] + ii[y0 * (W + 1) + x0];
      const v = gray[y * W + x] * cnt < sum * (1 - t) ? 0 : 255, j = (y * W + x) * 4;
      d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
let ocrWorker = null;
function loadScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s); }); }
function prog(frac, txt) { $('prog').hidden = false; $('progBar').style.width = Math.round(frac * 100) + '%'; $('progTxt').textContent = txt; }
async function getWorker() {
  if (ocrWorker) return ocrWorker;
  await loadScript('vendor/tesseract/tesseract.min.js');
  const base = new URL('vendor/tesseract/', location.href).href;
  ocrWorker = await Tesseract.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true, workerBlobURL: false,
    logger: m => { if (m.status === 'recognizing text') prog(m.progress, `Reading text… ${Math.round(m.progress * 100)}%`); else if (/load|initializ/.test(m.status)) prog(Math.min(1, m.progress || 0) * 0.3, 'Preparing reader…'); }
  });
  return ocrWorker;
}
let lastTexts = null;   // all reading passes of the current photos (used until the text is edited)
async function readPhotos() {
  const w = await getWorker();
  const opts = [{}, { width: 1400, div: 10, t: 0.08, blur: 1.0 }, { width: 1800, div: 16, t: 0.12, blur: 1.4 }];
  const passes = [];
  const clean = t => t.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  for (let p = 0; p < opts.length; p++) {
    if (p === 2 && RCDParse.agreement(passes)) break;          // third pass only when the first two disagree or leave gaps
    const texts = [];
    for (let k = 0; k < images.length; k++) {
      prog(p / opts.length, `Reading${images.length > 1 ? ` photo ${k + 1}/${images.length}` : ''} · pass ${p + 1}…`);
      const { data } = await w.recognize(binarize(images[k].src, opts[p]));
      texts.push(data.text);
    }
    passes.push(clean(texts));
  }
  lastTexts = passes.filter(Boolean).sort((x, y) => RCDParse.quality(y) - RCDParse.quality(x));
  return lastTexts[0] || '';
}

/* detection */
const detPick = $('detPick');
detPick.innerHTML = pick.innerHTML;
let detected = null;
const LBL = k => ({ swc: 'sw', DLk: 'DL', LLk: 'LL', sw: 'wbeam', S: 'S', MDL: 'MDL', MLL: 'MLL', wD: 'wD', wL: 'wL', ln: 'ln', fc: "f'c", dp: "d'", Asp: "A's", nb: 'bars', n: 'bars', db: 'db', ds: 'stirrup', Mu: 'Mu', Vu: 'Vu', Tu: 'Tu', Pu: 'Pu', Lu: 'Lu', SDL: 'SDL', LL: 'LL', DL: 'DL', fsa: 'fs,allow', fyt: 'fyt' }[k] || k);
const KEEP = new Set(['legs', 'k', 'bdns', 'cover', 'dbt', 'ds', 'fsa', 'layers', 'alpha', 'bt', 'h_slab']);
function plan(id, values, selects) {
  const s = SOLVERS.find(x => x.id === id), rows = [];
  for (const f of s.f) {
    if (f.type === 'sel') { rows.push({ f, val: selects[f.k] != null ? selects[f.k] : f.def, st: selects[f.k] != null ? 'auto' : 'sel' }); continue; }
    if (values[f.k] != null) rows.push({ f, val: values[f.k], st: 'auto' });
    else if (KEEP.has(f.k) || (id === 'slab1' && f.k === 'h') || (id === 'slab2' && (f.k === 'alpha' || f.k === 'bt'))) rows.push({ f, val: f.def, st: f.opt && !f.def ? 'blank' : 'as' });
    else rows.push({ f, val: '', st: f.opt ? 'blank' : 'miss' });
  }
  // need some load: Mu, service moments, kN/m loads or kPa floor loads. If none was found, show their boxes so one can be typed
  const R = k => rows.find(x => x.f.k === k), has = k => { const r = R(k); return r && r.st !== 'blank' && r.st !== 'miss' && r.val !== '' && +r.val > 0; };
  const mu = R('Mu');
  if (mu && !['Mu', 'MDL', 'MLL', 'wD', 'wL', 'DLk', 'LLk'].some(has)) {
    mu.st = 'miss';
    for (const k of ['MDL', 'MLL', 'wD', 'wL', 'DLk', 'LLk']) { const r = R(k); if (r) { r.st = 'alt'; r.val = ''; } }
  }
  const vu = R('Vu');
  if (vu && !['Vu', 'wD', 'wL'].some(has)) { vu.st = 'miss'; for (const k of ['ln', 'wD', 'wL']) { const r = R(k); if (r && !has(k)) { r.st = 'alt'; r.val = ''; } } }
  const bf = R('bf');
  if (bf && !has('bf') && !((has('L') || has('ln')) && (has('S') || has('swc')))) { bf.st = 'miss'; const s = R('S'); if (s && !has('S')) { s.st = 'alt'; s.val = ''; } }
  return rows;
}
function showDetect() {
  const text = $('notes').value.trim();
  if (!text) { $('det').hidden = true; detected = null; return; }
  const r = RCDParse.analyze(lastTexts && lastTexts[0] === text ? lastTexts : text);
  detected = { id: r.id, values: r.values, selects: r.selects, extra: (detected && detected.extra) || {} };
  detPick.value = r.id;
  drawDetVals();
  $('det').hidden = false;
}
const r3 = x => { const n = +x; return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : String(x); };
function drawDetVals() {
  if (!detected) return;
  detected.extra = detected.extra || {};
  const rows = plan(detPick.value, Object.assign({}, detected.values, detected.extra), detected.selects);
  $('detVals').innerHTML = rows.filter(r => r.f.type === 'num' && r.st !== 'blank').map(r => {
    const cls = r.st === 'miss' ? 'mv miss' : r.st === 'as' || r.st === 'alt' ? 'mv as' : 'mv';
    const tip = r.st === 'miss' ? 'not found — enter it' : r.st === 'alt' ? 'or enter this instead' : r.st === 'as' ? 'assumed default' : 'read from the text — tap to correct';
    return `<label class="${cls}" title="${tip}">${esc(LBL(r.f.k))} =<input id="m_${esc(r.f.k)}" data-k="${esc(r.f.k)}" type="number" inputmode="decimal" step="any" placeholder="?" value="${r.val === '' ? '' : esc(r3(r.val))}" aria-label="${esc(r.f.label)}">${r.f.unit ? `<small>${esc(r.f.unit)}</small>` : ''}</label>`;
  }).join('');
}
$('detVals').addEventListener('input', e => { const k = e.target.dataset.k; if (k) { const x = parseFloat(e.target.value); if (x > 0) detected.extra[k] = x; else delete detected.extra[k]; e.target.closest('label').classList.remove('miss'); } });
$('detVals').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.k) { e.preventDefault(); $('v-photo').requestSubmit(); } });
detPick.addEventListener('change', drawDetVals);
let detT = 0;
$('notes').addEventListener('input', () => { lastTexts = null; clearTimeout(detT); detT = setTimeout(showDetect, 300); });

function openInCalculator(id, values, selects) {
  pick.value = id; store.set('rcd.solver', id);
  drawFields(true);
  const rows = plan(id, values, selects); let missing = 0;
  for (const r of rows) {
    const el = $('f_' + r.f.k); if (!el) continue;
    el.classList.remove('auto', 'miss', 'as');
    el.value = r.val === '' ? '' : String(r.val);
    if (r.st === 'auto') el.classList.add('auto');
    if (r.st === 'as') el.classList.add('as');
    if (r.st === 'miss') { el.classList.add('miss'); missing++; }
  }
  showView('calc');
  if (missing) {
    $('calcMsg').textContent = `Enter the ${missing} highlighted value${missing > 1 ? 's' : ''} not found in the text, then Solve.`;
    const first = document.querySelector('#fields input.miss'); if (first) first.focus();
    renderMd(''); setStatus('Needs input');
  } else {
    $('v-calc').requestSubmit();
  }
}
$('fields').addEventListener('input', e => e.target.classList.remove('miss', 'auto', 'as'));

function solveHere() {
  const id = detPick.value, s = SOLVERS.find(x => x.id === id);
  // carry over values typed into the inline boxes (even before the input event fired)
  for (const el of document.querySelectorAll('#detVals input[data-k]')) { const x = parseFloat(el.value); if (x > 0) detected.extra[el.dataset.k] = x; else delete detected.extra[el.dataset.k]; }
  const rows = plan(id, Object.assign({}, detected.values, detected.extra), detected.selects);
  const miss = rows.filter(r => r.st === 'miss');
  if (miss.length) {
    drawDetVals();
    const alts = rows.filter(r => r.st === 'alt').map(r => LBL(r.f.k));
    $('photoMsg').textContent = `Not found in the text: ${miss.map(r => LBL(r.f.k)).join(', ')}${alts.length ? ` (or enter ${alts.join(', ')})` : ''}. Fill it in above and tap Solve.`;
    const first = document.querySelector('#detVals .miss input'); if (first) { first.focus(); first.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    setStatus('Needs input');
    return false;
  }
  const v = {}, raw = {};
  for (const r of rows) {
    raw[r.f.k] = r.val === '' ? '' : String(r.val);
    v[r.f.k] = r.f.type === 'num' ? (r.val === '' ? 0 : parseFloat(r.val)) : (r.f.k === 'coef' ? parseFloat(r.val) : r.val);
  }
  store.set('rcd.in.' + id, raw); store.set('rcd.solver', id);   // same values appear if you open Calculators
  try {
    const md = s.fn(v);
    renderMd(md); setStatus('Solved offline'); record(md, 'calc');
    $('photoMsg').textContent = '';
    $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  } catch (err) {
    $('photoMsg').textContent = err.user ? err.message : 'Could not solve with these values: ' + err.message;
    setStatus('Check values');
    return false;
  }
}
$('v-photo').addEventListener('submit', async e => {
  e.preventDefault();
  $('photoMsg').textContent = '';
  let text = $('notes').value.trim();
  try {
    if (images.length && !text) {
      $('scanGo').disabled = true;
      text = await readPhotos();
      $('notes').value = text;
      $('prog').hidden = true;
      if (!text) { $('photoMsg').textContent = 'No text found. Retake the photo closer, flat and well lit.'; return; }
      showDetect();
      resetScanBtn();
    }
    if (!text) { $('photoMsg').textContent = 'Take a photo of the problem, or type it in the box.'; return; }
    if (!detected) showDetect();
    solveHere();
  } catch (err) {
    $('prog').hidden = true;
    $('photoMsg').textContent = 'Could not read the photo: ' + err.message;
  } finally { $('scanGo').disabled = false; }
});
$('detEdit').addEventListener('click', () => {
  if (!detected) return;
  openInCalculator(detPick.value, Object.assign({}, detected.values, detected.extra || {}), detected.selects);
});
function resetScanBtn() { $('scanGo').textContent = images.length && !$('notes').value.trim() ? 'Read & solve' : 'Solve'; }
['input', 'change'].forEach(ev => $('notes').addEventListener(ev, resetScanBtn));
const _draw = drawThumbs; drawThumbs = function () { _draw(); resetScanBtn(); };

/* optional AI solving (API key) */
let ctrl = null;
async function callClaude(content, onStep) {
  const key = store.get('rcd.key', ''), model = store.get('rcd.model', 'claude-sonnet-5-5');
  const tools = AI.AI_TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const messages = [{ role: 'user', content }];
  let text = '', calls = 0;
  for (let round = 0; round < 16; round++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 8000, system: AI.SYS, tools, messages })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j && j.error && j.error.message ? j.error.message : 'HTTP ' + r.status); e.status = r.status; throw e; }
    const blocks = j.content || [];
    text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
    const uses = blocks.filter(b => b.type === 'tool_use');
    if (j.stop_reason !== 'tool_use' || !uses.length) return text;
    messages.push({ role: 'assistant', content: blocks });
    messages.push({ role: 'user', content: uses.map(u => {
      const t = AI.AI_TOOLS.find(x => x.name === u.name);
      let out; try { out = t ? t.execute(u.input || {}) : { error: 'unknown tool' }; } catch (e) { out = { error: e.message }; }
      calls++; return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) };
    }) });
    onStep(calls);
  }
  return text || 'The solver stopped after too many steps.';
}
function aiAvailable() { $('aiGo').hidden = !store.get('rcd.key', ''); }
$('aiGo').addEventListener('click', async () => {
  $('photoMsg').textContent = '';
  const notes = $('notes').value.trim();
  if (!images.length && !notes) { $('photoMsg').textContent = 'Take a photo of the problem, or type it in the box.'; return; }
  if (!navigator.onLine) { $('photoMsg').textContent = 'AI solving needs internet.'; return; }
  const content = images.map(im => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.url.split(',')[1] } }));
  content.push({ type: 'text', text: (images.length ? images.length + ' photo(s) of the problem are attached.' : 'No photo; the problem is typed below.') + '\n' + (notes ? 'Problem text / notes:\n' + notes : '') + '\n\nSolve it now in the required format.' });
  ctrl = new AbortController();
  $('aiGo').disabled = true; $('stop').hidden = false; setStatus('AI: reading…', true);
  renderMd('_Working…_');
  if (matchMedia('(max-width:900px)').matches) $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try { const md = await callClaude(content, n => setStatus(`AI: solving… ${n}`, true)); renderMd(md); setStatus('Done'); record(md, 'ai'); }
  catch (err) {
    if (err.name === 'AbortError') { setStatus('Stopped'); renderMd(''); }
    else { setStatus('Error'); renderMd(''); $('photoMsg').textContent = err.status === 401 ? 'API key rejected.' : err.status === 429 ? 'Rate or credit limit reached.' : (err.message === 'Failed to fetch' ? "Couldn't reach Anthropic." : err.message); }
  } finally { $('aiGo').disabled = false; $('stop').hidden = true; ctrl = null; }
});
$('stop').addEventListener('click', () => ctrl && ctrl.abort());

/* ---------- settings ---------- */
function keyState() { const k = store.get('rcd.key', ''); $('keyState').textContent = k ? 'Saved (…' + k.slice(-4) + ')' : 'Not set'; aiAvailable(); }
$('model').value = store.get('rcd.model', 'claude-sonnet-5-5');
$('saveKey').addEventListener('click', () => { const k = $('key').value.trim(); if (k) store.set('rcd.key', k); store.set('rcd.model', $('model').value); $('key').value = ''; keyState(); });
$('model').addEventListener('change', () => store.set('rcd.model', $('model').value));
$('delKey').addEventListener('click', () => { store.del('rcd.key'); keyState(); });
keyState();

/* ---------- network + offline ---------- */
function net() { const on = navigator.onLine; $('net').textContent = on ? 'Online' : 'Offline'; $('net').classList.toggle('on', !on); }
addEventListener('online', net); addEventListener('offline', net); net();
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install').hidden = false; });
$('install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('install').hidden = true; });
function updateBar() {
  if ($('upd')) return;
  const bar = document.createElement('div'); bar.id = 'upd'; bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>A new version is ready.</span><button type="button" class="btn small" id="updGo">Reload</button>';
  document.body.append(bar);
  $('updGo').addEventListener('click', () => location.reload());
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const ready = () => { $('offlineState').textContent = 'Ready'; };
    if (reg.active) ready();
    navigator.serviceWorker.ready.then(ready);
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    check();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    $('update').addEventListener('click', async () => {
      $('update').disabled = true;
      try { await reg.update(); await fetch('index.html', { cache: 'no-cache' }); $('update').textContent = 'Checked — reload if a notice appears'; }
      catch (e) { $('update').textContent = "Couldn't check (offline?)"; }
      $('update').disabled = false;
    });
  }).catch(() => { $('offlineState').textContent = 'Unavailable'; });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'updated') updateBar(); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) updateBar(); });
} else { $('offlineState').textContent = 'Open from the web address to enable'; }

/* ---------- boot ---------- */
const sv = store.get('rcd.solver', SOLVERS[0].id); if (SOLVERS.some(s => s.id === sv)) pick.value = sv;
drawFields(false); drawHist();
showView(store.get('rcd.view', 'calc'));
renderMd(''); setStatus('Ready');
$('notes').value = ''; $('det').hidden = true; $('photoMsg').textContent = ''; $('calcMsg').textContent = '';
addEventListener('pageshow', e => { if (e.persisted) { renderMd(''); setStatus('Ready'); $('notes').value = ''; $('det').hidden = true; images = []; drawThumbs(); } });
})();
