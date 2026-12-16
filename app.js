/* RCD solver app shell */
(function () {
'use strict';
const VERSION = '1.0.1';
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
$('chs').innerHTML = Object.keys(byCh).map(ch => `<div><b>Ch. ${ch}</b> — ${byCh[ch].map(s => s.title.replace(/^[^:]+:\s*/, '')).join('; ')}</div>`).join('');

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
    const s = document.createElement('small'); s.textContent = (it.kind === 'ai' ? 'Photo (AI) · ' : 'Calculator · ') + new Date(it.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    b.append(t, s); li.append(b); ul.append(li);
  });
}
function record(md, kind) { const h = store.get(HK, []); h.unshift({ t: Date.now(), md, kind }); store.set(HK, h.slice(0, 20)); drawHist(); }
$('hist').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const it = store.get(HK, [])[+b.dataset.k]; if (!it) return; renderMd(it.md); setStatus('Saved'); $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(currentMd); setStatus('Copied'); } catch (e) { setStatus("Couldn't copy"); } });

/* ---------- photo (AI) ---------- */
let images = [];
async function toJpeg(file) {
  let src = await createImageBitmap(file).catch(() => null);
  if (!src) { const url = URL.createObjectURL(file); src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('bad image')); im.src = url; }); }
  const k = Math.min(1, 1600 / Math.max(src.width, src.height));
  const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
function drawThumbs() {
  $('thumbs').hidden = !images.length; $('dropEmpty').hidden = !!images.length;
  $('thumbs').innerHTML = images.map((u, k) => `<figure><img alt="Problem photo ${k + 1}" src="${u}"><button class="x" type="button" data-k="${k}" aria-label="Remove photo ${k + 1}">×</button></figure>`).join('');
}
async function addFiles(list) {
  $('photoMsg').textContent = '';
  for (const f of Array.from(list || [])) {
    if (images.length >= 3) { $('photoMsg').textContent = 'Up to 3 photos per problem.'; break; }
    try { images.push(await toJpeg(f)); } catch (e) { $('photoMsg').textContent = "Couldn't open that image. Try a JPEG or PNG."; }
  }
  drawThumbs();
}
$('thumbs').addEventListener('click', e => { const b = e.target.closest('.x'); if (b) { images.splice(+b.dataset.k, 1); drawThumbs(); } });
for (const id of ['cam', 'up']) $(id).addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
const drop = $('drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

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
    if (!r.ok) { const m = j && j.error && j.error.message ? j.error.message : 'HTTP ' + r.status; const e = new Error(m); e.status = r.status; throw e; }
    const blocks = j.content || [];
    text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
    const uses = blocks.filter(b => b.type === 'tool_use');
    if (j.stop_reason !== 'tool_use' || !uses.length) return text;
    messages.push({ role: 'assistant', content: blocks });
    const results = uses.map(u => {
      const t = AI.AI_TOOLS.find(x => x.name === u.name);
      let out; try { out = t ? t.execute(u.input || {}) : { error: 'unknown tool' }; } catch (e) { out = { error: e.message }; }
      calls++;
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) };
    });
    messages.push({ role: 'user', content: results });
    onStep(calls);
  }
  return text || 'The solver stopped after too many steps. Try again or simplify the request.';
}
$('v-photo').addEventListener('submit', async e => {
  e.preventDefault();
  $('photoMsg').textContent = '';
  const notes = $('notes').value.trim();
  if (!images.length && !notes) { $('photoMsg').textContent = 'Add a photo of the problem, or type it in the box.'; return; }
  if (!store.get('rcd.key', '')) { $('photoMsg').textContent = 'Add your Anthropic API key in Settings first. The calculators work without it.'; return; }
  if (!navigator.onLine) { $('photoMsg').textContent = "You're offline. Photo solving needs internet; the calculators work offline."; return; }
  const content = images.map(u => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: u.split(',')[1] } }));
  content.push({ type: 'text', text: (images.length ? images.length + ' photo(s) of the problem are attached.' : 'No photo; the problem is typed below.') + '\n' + (notes ? 'Student notes / typed problem:\n' + notes : 'No notes.') + '\n\nSolve it now in the required format.' });
  ctrl = new AbortController();
  $('aiGo').disabled = true; $('stop').hidden = false; setStatus('Reading the photo…', true);
  renderMd('_Working… this usually takes 20–60 seconds._');
  if (matchMedia('(max-width:900px)').matches) $('solBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const md = await callClaude(content, n => setStatus(`Solving… ${n} calculation${n > 1 ? 's' : ''}`, true));
    renderMd(md); setStatus('Done'); record(md, 'ai');
  } catch (err) {
    if (err.name === 'AbortError') { setStatus('Stopped'); renderMd(''); }
    else {
      setStatus('Error');
      $('photoMsg').textContent = err.status === 401 ? 'The API key was rejected. Check it in Settings.' : err.status === 429 ? 'Rate limit or credit limit reached. Wait a moment or check your Anthropic balance.' : (err.message === 'Failed to fetch' ? "Couldn't reach Anthropic. Check your internet connection." : 'Error: ' + err.message);
      renderMd('');
    }
  } finally { $('aiGo').disabled = false; $('stop').hidden = true; ctrl = null; }
});
$('stop').addEventListener('click', () => ctrl && ctrl.abort());

/* ---------- settings ---------- */
function keyState() { const k = store.get('rcd.key', ''); $('keyState').textContent = k ? 'Key saved (…' + k.slice(-4) + ')' : 'No key'; }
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
    const ready = () => { $('offlineState').textContent = 'Offline files: ready'; };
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
  }).catch(() => { $('offlineState').textContent = 'Offline files: unavailable'; });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'updated') updateBar(); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) updateBar(); });
} else { $('offlineState').textContent = 'Offline files: open from the web address to enable'; }

/* ---------- boot ---------- */
const sv = store.get('rcd.solver', SOLVERS[0].id); if (SOLVERS.some(s => s.id === sv)) pick.value = sv;
drawFields(false); drawHist();
showView(store.get('rcd.view', 'calc'));
const h = store.get(HK, []); if (h[0]) { renderMd(h[0].md); setStatus('Last solution'); }
})();
