/* Problem-text parser: picks the matching calculator and pulls the given values
   out of recognized (OCR) or typed problem text. Works fully offline. */
(function (root) {
'use strict';

function normalize(raw) {
  let s = ' ' + String(raw || '') + ' ';
  s = s.replace(/[\r\n\t]+/g, ' ')
    .replace(/[“”«»]/g, '"').replace(/[‘’`´]/g, "'")
    .replace(/(\d),(\d{3})\b/g, '$1$2')                 // 200,000 -> 200000
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2')              // 20 . 7 -> 20.7
    .replace(/(\d)\s*[oO](?=\s*(mm|MPa|kN|m\b))/g, '$10') // 30O mm -> 300 mm
    .replace(/\bmm\s*(\?|2|²|\^2|sq)(?![0-9.])/gi, 'mm2 ')
    .replace(/\bsq\.?\s*mm\b/gi, 'mm2 ')
    .replace(/kN\s*[-·.•*'’`´,:]?\s*m\b(?!m)/gi, 'kNm ')
    .replace(/kN\s*\/\s*m\b(?!m)/gi, 'kN/m ')
    .replace(/\bkn\b/gi, 'kN').replace(/(\d)\s*(mpa|mp[aqo0e]|mpq|nmpa|rnpa|mfa|mpa\.)(?![a-z])/gi, '$1 MPa').replace(/\bmpa\b/gi, 'MPa').replace(/\bkpa\b/gi, 'kPa')
    .replace(/\s+/g, ' ');
  return s;
}

const Q = /(\d+(?:\.\d+)?)\s*(mm2|mm|kNm|kN\/m|kN|kPa|MPa|m)(?![a-z])/gi;

function quantities(s) {
  const out = []; let m;
  Q.lastIndex = 0;
  while ((m = Q.exec(s))) {
    out.push({ v: parseFloat(m[1]), u: m[2].toLowerCase() === 'knm' ? 'kNm' : m[2].replace(/^kn/i, 'kN').replace(/^mpa$/i, 'MPa').replace(/^kpa$/i, 'kPa'), i: m.index, end: m.index + m[0].length,
      pre: s.slice(Math.max(0, m.index - 90), m.index).toLowerCase(), post: s.slice(m.index + m[0].length, m.index + m[0].length + 22).toLowerCase() });
  }
  return out;
}
const last = (pre, re) => { const t = pre.slice(-30); return re.test(t); };   // keyword close before the number

function extract(text) {
  const s = normalize(text), low = s.toLowerCase(), v = {}, src = {};
  const set = (k, val, why) => { if (v[k] == null && Number.isFinite(val) && val > 0) { v[k] = val; src[k] = why; } };

  /* bars: "4-25mm", "4 pcs 25 mm", "4 – Ø25"; classified as tension/compression from nearby words */
  const barRe = /(\d{1,2})\s*(?:pcs\.?|nos?\.?|no\.|-|–|—|_|~)\s*(?:[øφ∅Ø]\s*)?(\d{2})(?=\s*(?:mm|ø|φ|∅|Ø|@|dia|bars?|rsb))\s*(?:mm|ø|φ|∅|Ø)?(?:\s*(?:dia|diameter|bars?|ø|φ|Ø))?/gi;
  const groups = [];
  let m;
  while ((m = barRe.exec(s))) {
    const n = +m[1], db = +m[2];
    if (n < 1 || n > 40 || ![10, 12, 16, 20, 22, 25, 28, 32, 36, 40].includes(db)) continue;
    const after = low.slice(m.index + m[0].length, m.index + m[0].length + 30), before = low.slice(Math.max(0, m.index - 30), m.index);
    let role = /compression|top\b/.test(after) ? 'c' : /tension|bottom\b/.test(after) ? 't' : /compression|top bars/.test(before.slice(-18)) ? 'c' : /tension/.test(before.slice(-18)) ? 't' : '';
    if (!groups.some(g => g.n === n && g.db === db)) groups.push({ n, db, role, A: n * Math.PI / 4 * db * db, tag: m[0] });
    else { const g = groups.find(g => g.n === n && g.db === db); if (!g.role) g.role = role; }
  }
  /* b x h */
  const bx = /(\d{3,4})\s*(?:mm)?\s*(?:[x×X]|by)\s*(\d{3,4})\s*mm/.exec(s);
  if (bx) { set('b', +bx[1], bx[0]); set('h', +bx[2], bx[0]); }

  let mpa = [];
  for (const q of quantities(s)) {
    const { v: x, u, pre, post } = q, tag = `${x} ${u}`;
    if (u === 'MPa') {
      if (x > 100000) continue;                                  // Es
      if (x <= 80 && (last(pre, /f'?\s*c|fc|f.c|concrete|compressive|f[éeo]\b|f!/) || !v.fc)) set('fc', x, tag);
      else if (x >= 200) { if (last(pre, /stirrup|tie|hoop|transverse|fyt|fyv|lateral/)) set('fyt', x, tag); else if (!v.fy) set('fy', x, tag); else set('fyt', x, tag); }
      else if (x >= 100 && x < 200) set('fsa', x, tag);           // allowable steel stress (WSD)
      mpa.push(x);
    } else if (u === 'mm2') {
      if (last(pre, /compression|a's|as'|top/)) set('Asp', x, tag); else set('As', x, tag);
    } else if (u === 'mm' || (u === 'm' && x >= 50 && x <= 2000)) {
      const after = post;
      if (/^\s*(ø|φ)?\s*(main\s+|longitudinal\s+|tension\s+|top\s+|bottom\s+)?(dia\.?|diameter|bars?|rebars?|deformed)/.test(after) && x <= 40 && !/^\s*(in\s+)?diam/.test(after) || false) { if (/^\s*(stirrups?|ties?)/.test(after)) set('ds', x, tag); else set('db', x, tag); continue; }
      if (/^\s*(stirrups?|ties?|hoops?)/.test(after) && x <= 16) { set('ds', x, tag); continue; }
      if (/^\s*(in\s+)?(diameter|dia)/.test(after) && x > 150) { set('D', x, tag); continue; }
      if (!/web|stem/.test(pre.slice(-30)) && (last(pre, /flange width|width of (the )?flange|effective width/) || /\bb\s*f\s*=\s*$|\bby\s*=\s*$|\bbf\s*=?\s*$/.test(pre))) set('bf', x, tag);
      else if (last(pre, /flange thickness|slab thickness|thickness of (the )?(flange|slab)|\bt\s*=\s*$|\bhf\b|\bh\s*f\s*=\s*$|slab is\s*(h\s*f?\s*=)?\s*$/) || (/^\s*thick/.test(after) && /slab/.test(pre.slice(-25)))) set('t', x, tag);
      else if (last(pre, /web|stem/) || /\bb\s*w\s*=\s*$|\bb,+\s*=\s*$|\bbw\s*=?\s*$/.test(pre)) set('bw', x, tag);
      else if (last(pre, /eccentric|\be\s*=\s*$/)) set('e', x, tag);
      else if (last(pre, /stirrup|\bties?\b|hoop|lateral/) && x <= 16) set('ds', x, tag);
      else if (/d\s*(['’"]|'')\s*=\s*$|\bd\s+'\s*=\s*$/.test(pre) || last(pre, /compression (steel|bars?|reinforcement)[^.]{0,25}(centroid|from|at)/)) set('dp', x, tag);
      else if (last(pre, /ffective depth|ective depth|eff\.? depth|\bd\s*=\s*$|depth to (the )?(centroid|tension)/)) set('d', x, tag);
      else if (last(pre, /total depth|overall depth|\bh\s*=\s*$|thick(ness)?|\bdepth of/) || /^\s*(deep|thick|depth)/.test(after)) { if (/slab/.test(low) && !v.h && x <= 300) set('h', x, tag); else set('h', x, tag); }
      else if (last(pre, /cover/)) set('cover', x, tag);
      else if (last(pre, /diameter|dia\.?|ø|φ|bars?\b/) && x <= 40) set('db', x, tag);
      else if (last(pre, /unsupported|height|length/)) set('Lu', x, tag);
      else if (last(pre, /width|wide|breadth|\bb\s*=\s*$/) || /^\s*(wide|width)/.test(after)) set('b', x, tag);
      else if (last(pre, /spacing|spaced|@/)) set('s', x, tag);
      else if (last(pre, /diameter/) && x > 200) set('D', x, tag);
      else if (/^\s*(diameter|dia)/.test(after) && x > 200) set('D', x, tag);
    } else if (u === 'kNm') {
      if (last(pre, /tors|twist|\btu\b/)) set('Tu', x, tag);
      else if (/dead[^0-9]{0,45}$/.test(pre) && !/live[^0-9]{0,45}$/.test(pre.slice(-30))) set('MDL', x, tag);
      else if (/live[^0-9]{0,45}$/.test(pre)) set('MLL', x, tag);
      else if (/dead[^0-9]{0,28}moment[^0-9]{0,14}$|\bm\s*_?\s*dl\s*=?\s*$|\bmd\s*=?\s*$|moment due to dead[^0-9]{0,10}$/.test(pre)) set('MDL', x, tag);
      else if (/live[^0-9]{0,28}moment[^0-9]{0,14}$|\bm\s*_?\s*ll\s*=?\s*$|\bml\s*=?\s*$|moment due to live[^0-9]{0,10}$/.test(pre)) set('MLL', x, tag);
      else if (last(pre, /m1|smaller/)) set('M1', x, tag);
      else if (last(pre, /m2|larger|bigger/)) set('M2', x, tag);
      else if (last(pre, /service|working|unfactored|allowable|bending moment of|m\s*=\s*$/) && /working stress|allowable|service|alternate/.test(low)) set('M', x, tag);
      else if (/end moments?|moments? at (the )?(ends|top|bottom)/.test(low)) { (v.Mends = v.Mends || []).push(x); }
      else set('Mu', x, tag);
    } else if (u === 'kN') {
      if (last(pre, /shear|\bvu\b|v\s*u\s*=/)) set('Vu', x, tag);
      else if (last(pre, /axial|\bpu\b|p\s*u\s*=|load|\bp\s*=/)) set('Pu', x, tag);
      else if (/shear|stirrup/.test(low) && !/column/.test(low)) set('Vu', x, tag);
      else set('Pu', x, tag);
    } else if (u === 'kN/m') {
      if (/live|\bll\b|\bwl\b|w\s*_?\s*l\s*=\s*$/.test(pre.slice(-40))) set('wL', x, tag);
      else if (/dead|\bdl\b|\bwd\b|w\s*_?\s*d\s*=\s*$|superimposed|weight/.test(pre.slice(-40))) set('wD', x, tag);
      else if (/factored|\bwu\b|ultimate/.test(pre.slice(-30))) set('wu', x, tag);
    } else if (u === 'kPa') {
      if (last(pre, /superimposed|\bsdl\b|finish|ceiling|partition/)) set('SDL', x, tag);
      else if (last(pre, /live|\bll\b|occupancy/)) set('LL', x, tag);
      else if (/dead load[^0-9]{0,70}$/.test(pre)) set('DL', x, tag);
      else if (last(pre, /factored|\bwu\b|ultimate/)) set('wu', x, tag);
      else if (last(pre, /dead|\bdl\b/)) set('DL', x, tag);
    } else if (u === 'm') {
      const lab = [['Lu', /unsupported|height|effective length/g], ['swc', /clear distance between|between (adjacent )?webs|\bs\s*w\s*=|\bsw\b/g], ['S', /spaced|spacing|center[- ]to[- ]center|on centers?|\bs\s*=/g], ['ln', /clear span|\bln\b|l\s*n\s*=|\{,|ℓ\s*n/g], ['l2', /long|\bl2\b|l\s*2\s*=/g], ['l1', /short|\bl1\b|l\s*1\s*=/g], ['L', /span|length|\bl\s*=/g]];
      const t = pre.slice(-40); let best = null, at = -1;
      for (const [k, re] of lab) { let mm; re.lastIndex = 0; while ((mm = re.exec(t))) { if (mm.index + mm[0].length > at) { at = mm.index + mm[0].length; best = k; } } }
      if (best === 'Lu') set('Lu', x * 1000, tag); else if (best) set(best, x, tag);
    }
  }
  // tension / compression bar groups
  if (groups.length) {
    let t = groups.find(g => g.role === 't'), c = groups.find(g => g.role === 'c');
    const rest = groups.filter(g => g !== t && g !== c).sort((a, b) => b.A - a.A);
    if (!t && rest.length) t = rest.shift();
    if (!c && rest.length && groups.length > 1) c = rest.shift();
    if (t && c && !t.role && !c.role && c.A > t.A) [t, c] = [c, t];
    if (t) { set('n', t.n, t.tag); set('db', t.db, t.tag); }
    if (c) { set('nc', c.n, c.tag); set('dbc', c.db, c.tag); }
  }
  // a dimension standing alone (figure label such as "300 mm") is taken as b when b is not stated
  if (v.b == null) {
    const lone = /(?:^|\n)\s*(\d{3,4})\s*mm\s*(?=\n|$)/g; let q;
    const raw = String(text || '');
    while ((q = lone.exec(raw))) { const x = +q[1]; if (x >= 150 && x <= 1200 && x !== v.d && x !== v.h && x !== v.dp) { set('b', x, q[0].trim() + ' (figure)'); break; } }
  }
  if (v.d != null && v.dp != null && v.d <= v.dp) delete v.d;
  if (v.bf != null && v.bw != null && v.bf <= v.bw) delete v.bf;
  if (v.Mends && v.Mends.length >= 2) { const a = v.Mends.slice(0, 2).sort((p, q) => p - q); set('M1', a[0], 'end moments'); set('M2', a[1], 'end moments'); }
  delete v.Mends;
  const kk = /\bk\s*=\s*(\d(?:\.\d+)?)/.exec(low); if (kk) set('k', +kk[1], kk[0]);
  const lg = /(two|2|three|3|four|4)[\s-]*legg?ed|(\d)\s*legs/.exec(low); if (lg) set('legs', { two: 2, three: 3, four: 4 }[lg[1]] || +(lg[1] || lg[2]), lg[0]);
  const bd = /beta\s*d(ns)?\s*=\s*(\d?\.\d+)|βdns?\s*=\s*(\d?\.\d+)/.exec(low); if (bd) set('bdns', +(bd[2] || bd[3]), bd[0]);
  const flags = {
    spiral: /spiral/.test(low), circular: /circular|round column|in diameter|diameter of the column|column diameter/.test(low),
    double: /double curvature|reverse curvature/.test(low), single: /single curvature/.test(low),
    top: /top bars?|more than 300 ?mm of (fresh )?concrete/.test(low), epoxy: /epoxy/.test(low),
    trans: /transverse load|lateral load between/.test(low),
    tc005: /=\s*0\.005|tension[-\s]*controlled/.test(low)
  };
  return { v, src, flags, low };
}

function detect(low) {
  const has = re => re.test(low);
  if (has(/development length|anchorage|standard hook|lap splice|\bsplices?\b|\bl\s*d\s*=/)) return 'dev';
  if (has(/working stress|alternate design|allowable stress|modular ratio|transformed|cracked section|service load stress|uncracked/)) return 'wsd';
  if (has(/two[- ]way|direct design|column strip|middle strip/)) return 'slab2';
  const beam = has(/\bbeams?\b|girder|joist|t-?b[ec]am/);
  if (has(/one[- ]way slab/) || (has(/\bslab\b/) && !beam)) return 'slab1';
  if (has(/torsion|torsional|twisting/)) return 'tors';
  if (has(/slender|unsupported length|effective length factor|moment magnif|sway|\bk\s*=/) && has(/column/)) return 'slender';
  if (has(/column|pedestal/)) return has(/eccentric|eccentricity|\be\s*=|bending|moment/) ? 'col-ecc' : 'col-ax';
  if (has(/shear|stirrup|\bvu\b/)) return 'shear';
  const cap = has(/capacity|strength|safe|ultimate moment|nominal moment|design moment|can (carry|resist|support)|maximum (moment|load)|φmn|resisting/);
  const fam = has(/t-?b[ec]am|tee beam|flange|l-?beam|slab thickness|thickness of (the )?slab/) ? 't' : has(/compression (steel|bars?|reinforcement)|doubly|a's\b/) ? 'd' : 'b';
  const bal = has(/balanced|maximum (tension )?(steel|reinforcement)|maximum moment|max\.? steel/);
  return { fam, cap, bal };
}

const TYP = { fy: [230, 248, 275, 276, 280, 300, 345, 400, 414, 415, 420, 500, 520, 550], fyt: [230, 248, 275, 276, 280, 345, 400, 414, 415, 420] };
const plausible = (k, x) => TYP[k] ? TYP[k].includes(x) : k === 'fc' ? x >= 17 && x <= 70 : true;
const WORDS = /\b(the|beam|steel|bars?|mm|mpa|kn|reinforced|reinforcement|compression|tension|determine|column|slab|width|depth|effective|concrete|strength|moment|shear|load|using|nscp|stirrups?|spacing|capacity|area|ratio|span|figure|shown|has|and|with)\b/g;
const quality = t => (String(t).toLowerCase().match(WORDS) || []).length;
function merge(texts) {
  texts = texts.slice().sort((a, b) => quality(b) - quality(a));
  const parts = texts.map(extract), v = {}, src = {}, flags = {};
  const keys = new Set(parts.flatMap(p => Object.keys(p.v)));
  for (const k of keys) {
    const cands = parts.map(p => p.v[k]).filter(x => x != null);
    const count = x => cands.filter(y => y === x).length;
    // majority vote across reading passes; ties go to realistic values, then to the clearer reading
    const best = cands.slice().sort((a, b) => (count(b) - count(a)) || ((plausible(k, b) ? 1 : 0) - (plausible(k, a) ? 1 : 0)) || (cands.indexOf(a) - cands.indexOf(b)))[0];
    v[k] = plausible(k, best) || !cands.some(x => plausible(k, x)) ? best : cands.find(x => plausible(k, x));
    src[k] = (parts.find(p => p.v[k] === v[k]) || parts[0]).src[k];
  }
  for (const p of parts) for (const f in p.flags) flags[f] = flags[f] || p.flags[f];
  return { v, src, flags, low: parts.map(p => p.low).join(' \n ') };
}
function analyze(text) {
  const { v, src, flags, low } = Array.isArray(text) ? merge(text.filter(Boolean)) : extract(text);
  if (v.bf != null && v.bw != null && v.bf <= v.bw) delete v.bf;
  if (v.d != null && v.dp != null && v.d <= v.dp) delete v.d;
  let id = detect(low);
  if (typeof id === 'object') {
    const hasSteel = v.As > 0 || (v.n > 0 && v.db > 0);
    const hasM = v.Mu > 0 || v.MDL > 0 || v.MLL > 0 || ((v.wD > 0 || v.wL > 0) && (v.L > 0 || v.ln > 0)) || ((v.LL > 0) && v.S > 0 && !/maximum (service )?live|safe live|allowable live/.test(low));
    const capacity = hasSteel && (id.cap || !hasM);
    const r3 = x => Math.round(x * 1000) / 1000;
    if (id.fam === 'd' && v.nc > 0 && v.dbc > 0) { v.Asp = v.Asp || r3(v.nc * Math.PI / 4 * v.dbc ** 2); }
    if (id.fam === 'd' && hasSteel && !v.As) v.As = r3(v.n * Math.PI / 4 * v.db ** 2);
    id = (id.fam === 'd' ? 'd-' : id.fam === 't' ? 't-' : 'b-') + (id.bal && !hasSteel && !hasM && id.fam !== 'd' ? 'bal' : capacity ? 'cap' : 'req');
  }
  const out = {};
  const put = (k, val) => { if (val != null && Number.isFinite(+val) && +val > 0) out[k] = +val; };
  const copy = (...ks) => ks.forEach(k => put(k, v[k]));
  switch (id) {
    case 'b-req': copy('b', 'd', 'fc', 'fy', 'Mu', 'MDL', 'MLL', 'db', 'wD', 'wL'); put('L', v.L || v.ln); break;
    case 'b-cap': copy('b', 'd', 'fc', 'fy', 'As', 'n', 'db'); break;
    case 'b-bal': copy('b', 'd', 'fc', 'fy'); break;
    case 't-bal': copy('bf', 'bw', 't', 'd', 'fc', 'fy'); if (!out.bw) put('bw', v.b); break;
    case 't-req': copy('bf', 'bw', 't', 'd', 'fc', 'fy', 'Mu', 'MDL', 'MLL', 'db', 'wD', 'wL', 'S', 'swc', 'ln', 'L'); put('DLk', v.DL || v.SDL); put('LLk', v.LL); if (!out.bw) put('bw', v.b); break;
    case 't-cap': copy('bf', 'bw', 't', 'd', 'fc', 'fy', 'As', 'n', 'db', 'S'); put('L', v.L || v.ln); put('DLk', v.DL); if (!out.bw) put('bw', v.b); break;
    case 'd-req': copy('b', 'd', 'dp', 'fc', 'fy', 'Mu', 'MDL', 'MLL', 'wD', 'wL'); put('L', v.L || v.ln); break;
    case 'd-cap': copy('b', 'd', 'dp', 'fc', 'fy', 'As', 'Asp'); break;
    case 'shear': copy('d', 'fc', 'Vu', 'ds', 'legs', 'wD', 'wL'); put('ln', v.ln || v.L); put('bw', v.bw || v.b); put('fyt', v.fyt || v.fy); break;
    case 'tors': copy('b', 'h', 'd', 'cover', 'ds', 'fc', 'fy', 'Tu', 'Vu'); put('fyt', v.fyt || v.fy); break;
    case 'col-ax': copy('b', 'h', 'D', 'fc', 'fy', 'db', 'Pu'); put('nb', v.n); if (v.b && !v.h && !flags.circular) put('h', v.b); break;
    case 'col-ecc': copy('b', 'h', 'fc', 'fy', 'db', 'e'); put('dp', v.dp || v.cover); break;
    case 'slender': copy('b', 'h', 'Lu', 'k', 'fc', 'Pu', 'M1', 'M2', 'bdns'); if (v.b && !v.h) put('h', v.b); break;
    case 'dev': copy('db', 'fc', 'fy'); break;
    case 'slab1': put('L', v.L || v.ln); copy('fc', 'fy', 'SDL', 'LL', 'db', 'h', 'cover'); break;
    case 'slab2': copy('l1', 'l2', 'ln', 'wu', 'DL', 'LL'); break;
    case 'wsd': copy('b', 'd', 'As', 'fc', 'M', 'fsa'); if (!out.M) put('M', v.Mu); break;
  }
  const sel = {};
  if (id === 'col-ax') { sel.type = flags.spiral ? 'spiral' : 'tied'; sel.shape = flags.circular ? 'circular' : 'rect'; }
  if (id === 'slender') { sel.curv = flags.double ? 'double' : 'single'; sel.trans = flags.trans ? 'yes' : 'no'; }
  if (id === 't-cap' || id === 't-req') sel.pos = /exterior|end beam|edge beam|l-?beam|spandrel/.test(low) ? 'end' : 'int';
  if (id === 'd-req') sel.lim = flags.tc005 ? '0.005' : '0.004';
  if (id === 'dev') { sel.top = flags.top ? 'yes' : 'no'; sel.epoxy = flags.epoxy ? 'b' : 'none'; }
  return { id, values: out, selects: sel, src };
}

function agreement(texts) {   // true when the passes agree on every value they both found and nothing key is missing
  const parts = texts.map(extract), keys = new Set(parts.flatMap(p => Object.keys(p.v)));
  for (const k of keys) { const c = parts.map(p => p.v[k]).filter(x => x != null); if (new Set(c).size > 1 || c.some(x => !plausible(k, x))) return false; }
  return ['fc', 'fy'].every(k => parts.some(p => p.v[k] != null)) || !parts.some(p => /mpa/i.test(p.low));
}
const api = { analyze, normalize, extract, detect, quality, agreement };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RCDParse = api;
})(typeof self !== 'undefined' ? self : this);
