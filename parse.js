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
    .replace(/\bmm\s*(\?|2|²|\^2|sq)/gi, 'mm2 ')
    .replace(/\bsq\.?\s*mm\b/gi, 'mm2 ')
    .replace(/kN\s*[-·.•*]?\s*m\b(?!m)/gi, 'kNm ')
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
      pre: s.slice(Math.max(0, m.index - 48), m.index).toLowerCase(), post: s.slice(m.index + m[0].length, m.index + m[0].length + 22).toLowerCase() });
  }
  return out;
}
const last = (pre, re) => { const t = pre.slice(-30); return re.test(t); };   // keyword close before the number

function extract(text) {
  const s = normalize(text), low = s.toLowerCase(), v = {}, src = {};
  const set = (k, val, why) => { if (v[k] == null && Number.isFinite(val) && val > 0) { v[k] = val; src[k] = why; } };

  /* bars: "4-25mm", "4 pcs 25 mm", "4 – Ø25" */
  const barRe = /(\d{1,2})\s*(?:pcs\.?|nos?\.?|no\.|-|–|—|_|~)\s*(?:[øφ∅]\s*)?(\d{2})\s*(?:mm|ø|φ)?(?:\s*(?:dia|diameter|bars?|ø|φ))?/gi;
  let m;
  while ((m = barRe.exec(s))) {
    const n = +m[1], db = +m[2];
    if (n < 1 || n > 40 || db < 8 || db > 40 || ![8, 10, 12, 16, 20, 22, 25, 28, 32, 36, 40].includes(db)) continue;
    const ctx = low.slice(Math.max(0, m.index - 50), m.index + m[0].length + 30);
    if (/compression|top bars|at the top|a's/.test(ctx) && v.n != null) { set('nc', n, m[0]); set('dbc', db, m[0]); }
    else { set('n', n, m[0]); set('db', db, m[0]); }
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
      if (last(pre, /flange width|width of (the )?flange|\bbf\b|b\s*f\s*=|\bby\s*=|effective width/)) set('bf', x, tag);
      else if (last(pre, /flange thickness|slab thickness|thickness of (the )?(flange|slab)|\bt\s*=\s*$|\bhf\b/)) set('t', x, tag);
      else if (last(pre, /web|stem|\bbw\b|b\s*w\s*=|\bb,\s*=/)) set('bw', x, tag);
      else if (last(pre, /eccentric|\be\s*=\s*$/)) set('e', x, tag);
      else if (last(pre, /stirrup|\bties?\b|hoop|lateral/) && x <= 16) set('ds', x, tag);
      else if (last(pre, /d'\s*=|d '\s*=|compression (steel|bars?|reinforcement)[^.]{0,25}(centroid|from|at)|\bd\s*['’]\s*=/)) set('dp', x, tag);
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
    } else if (u === 'kPa') {
      if (last(pre, /live|\bll\b|occupancy/)) set('LL', x, tag);
      else if (last(pre, /superimposed|\bsdl\b|finish|ceiling|partition/)) set('SDL', x, tag);
      else if (last(pre, /factored|\bwu\b|ultimate/)) set('wu', x, tag);
      else if (last(pre, /dead|\bdl\b/)) set('DL', x, tag);
    } else if (u === 'm') {
      if (last(pre, /unsupported|height|effective length/)) set('Lu', x * 1000, tag);
      else if (last(pre, /clear span|\bln\b|l\s*n\s*=/)) set('ln', x, tag);
      else if (last(pre, /long|l2|l\s*2/)) set('l2', x, tag);
      else if (last(pre, /short|l1|l\s*1/)) set('l1', x, tag);
      else if (last(pre, /span|length|\bl\s*=/)) set('L', x, tag);
    }
  }
  if (v.Mends && v.Mends.length >= 2) { const a = v.Mends.slice(0, 2).sort((p, q) => p - q); set('M1', a[0], 'end moments'); set('M2', a[1], 'end moments'); }
  delete v.Mends;
  const kk = /\bk\s*=\s*(\d(?:\.\d+)?)/.exec(low); if (kk) set('k', +kk[1], kk[0]);
  const lg = /(two|2|three|3|four|4)[\s-]*legg?ed|(\d)\s*legs/.exec(low); if (lg) set('legs', { two: 2, three: 3, four: 4 }[lg[1]] || +(lg[1] || lg[2]), lg[0]);
  const bd = /beta\s*d(ns)?\s*=\s*(\d?\.\d+)|βdns?\s*=\s*(\d?\.\d+)/.exec(low); if (bd) set('bdns', +(bd[2] || bd[3]), bd[0]);
  const flags = {
    spiral: /spiral/.test(low), circular: /circular|round column|in diameter|diameter of the column|column diameter/.test(low),
    double: /double curvature|reverse curvature/.test(low), single: /single curvature/.test(low),
    top: /top bars?|more than 300 ?mm of (fresh )?concrete/.test(low), epoxy: /epoxy/.test(low),
    trans: /transverse load|lateral load between/.test(low)
  };
  return { v, src, flags, low };
}

function detect(low) {
  const has = re => re.test(low);
  if (has(/development length|anchorage|standard hook|lap splice|\bsplices?\b|\bl\s*d\s*=/)) return 'dev';
  if (has(/working stress|alternate design|allowable stress|modular ratio|transformed|cracked section|service load stress|uncracked/)) return 'wsd';
  if (has(/two[- ]way|direct design|column strip|middle strip/)) return 'slab2';
  if (has(/one[- ]way|\bslab\b/)) return 'slab1';
  if (has(/torsion|torsional|twisting/)) return 'tors';
  if (has(/slender|unsupported length|effective length factor|moment magnif|sway|\bk\s*=/) && has(/column/)) return 'slender';
  if (has(/column|pedestal/)) return has(/eccentric|eccentricity|\be\s*=|bending|moment/) ? 'col-ecc' : 'col-ax';
  if (has(/shear|stirrup|\bvu\b/)) return 'shear';
  const cap = has(/capacity|strength|safe|ultimate moment|nominal moment|design moment|can (carry|resist|support)|maximum (moment|load)|φmn|resisting/);
  const fam = has(/t-?b[ec]am|tee beam|flange/) ? 't' : has(/compression (steel|bars?|reinforcement)|doubly|a's\b/) ? 'd' : 'b';
  const bal = has(/balanced|maximum (tension )?(steel|reinforcement)|maximum moment|max\.? steel/);
  return { fam, cap, bal };
}

function analyze(text) {
  const { v, src, flags, low } = extract(text);
  let id = detect(low);
  if (typeof id === 'object') {
    const hasSteel = v.As > 0 || (v.n > 0 && v.db > 0);
    const capacity = hasSteel && (id.cap || !(v.Mu > 0));
    if (id.fam === 'd' && v.nc > 0 && v.dbc > 0) { v.Asp = v.Asp || v.nc * Math.PI / 4 * v.dbc ** 2; }
    if (id.fam === 'd' && hasSteel && !v.As) v.As = v.n * Math.PI / 4 * v.db ** 2;
    id = (id.fam === 'd' ? 'd-' : id.fam === 't' ? 't-' : 'b-') + (id.bal && !hasSteel && !(v.Mu > 0) && id.fam !== 'd' ? 'bal' : capacity ? 'cap' : 'req');
  }
  const out = {};
  const put = (k, val) => { if (val != null && Number.isFinite(+val) && +val > 0) out[k] = +val; };
  const copy = (...ks) => ks.forEach(k => put(k, v[k]));
  switch (id) {
    case 'b-req': copy('b', 'd', 'fc', 'fy', 'Mu', 'db'); break;
    case 'b-cap': copy('b', 'd', 'fc', 'fy', 'As', 'n', 'db'); break;
    case 'b-bal': copy('b', 'd', 'fc', 'fy'); break;
    case 't-bal': copy('bf', 'bw', 't', 'd', 'fc', 'fy'); if (!out.bw) put('bw', v.b); break;
    case 't-req': copy('bf', 'bw', 't', 'd', 'fc', 'fy', 'Mu', 'db'); if (!out.bw) put('bw', v.b); break;
    case 't-cap': copy('bf', 'bw', 't', 'd', 'fc', 'fy', 'As', 'n', 'db'); if (!out.bw) put('bw', v.b); break;
    case 'd-req': copy('b', 'd', 'dp', 'fc', 'fy', 'Mu'); break;
    case 'd-cap': copy('b', 'd', 'dp', 'fc', 'fy', 'As', 'Asp'); break;
    case 'shear': copy('d', 'fc', 'Vu', 'ds', 'legs'); put('bw', v.bw || v.b); put('fyt', v.fyt || v.fy); break;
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
  if (id === 'dev') { sel.top = flags.top ? 'yes' : 'no'; sel.epoxy = flags.epoxy ? 'b' : 'none'; }
  return { id, values: out, selects: sel, src };
}

const api = { analyze, normalize, extract, detect };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RCDParse = api;
})(typeof self !== 'undefined' ? self : this);
