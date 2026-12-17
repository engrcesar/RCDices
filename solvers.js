/* RCD solver — offline step-by-step solvers following the methods of
   M.J.B. Castro, "Simplified Reinforced Concrete Design" (2nd ed., NSCP 2015).
   Units: mm, N, MPa; moments kN·m; forces kN. Each solver returns Markdown with LaTeX. */
(function (root) {
'use strict';
const S = String.raw;
const ES = 200000;

/* ---------- number formatting (book style) ---------- */
const f3 = x => fmtFix(x, 3);
const f2 = x => fmtFix(x, 2);
const f5 = x => fmtFix(x, 5);
const f6 = x => fmtFix(x, 6);
function fmtFix(x, n) { if (!Number.isFinite(x)) return String(x); const v = Math.round(x * 10 ** n) / 10 ** n; return (Object.is(v, -0) ? 0 : v).toFixed(n); }
const g = x => { if (!Number.isFinite(x)) return String(x); const a = Math.abs(x); if (a !== 0 && (a < 0.001)) return x.toPrecision(4); return String(+x.toFixed(a >= 1000 ? 2 : 3)); };

/* ---------- code helpers ---------- */
const beta1 = fc => fc <= 28 ? 0.85 : fc >= 55 ? 0.65 : 0.85 - 0.05 * (fc - 28) / 7;
const Ab = db => Math.PI / 4 * db * db;
function phiOf(fs, fy, spiral) {
  const lo = spiral ? 0.75 : 0.65, k = spiral ? 0.15 : 0.25;
  if (fs >= 1000) return 0.9;
  if (fs <= fy) return lo;
  return lo + k * (fs - fy) / (1000 - fy);
}
function bisect(f, a, b, n = 200) {
  let fa = f(a), fb = f(b);
  if (!(fa * fb <= 0)) return NaN;
  for (let i = 0; i < n; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; } }
  return (a + b) / 2;
}
/* scan for first sign change, then bisect */
function rootIn(f, a, b, N = 2000) {
  let x0 = a, f0 = f(a);
  for (let i = 1; i <= N; i++) {
    const x1 = a + (b - a) * i / N, f1 = f(x1);
    if (Number.isFinite(f0) && Number.isFinite(f1) && f0 * f1 <= 0) return bisect(f, x0, x1);
    x0 = x1; f0 = f1;
  }
  return NaN;
}
const quadPos = (A, B, C) => (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);

/* ---------- markdown builder ---------- */
class Doc {
  constructor(topic, ch, sec) { this.o = []; this.ans = []; this.basis = []; this.o.push(`**Topic:** ${topic} · Chapter ${ch}${sec ? ', Sec. ' + sec : ''}`); this.stepN = 0; }
  given(items) { this.o.push('### Given'); items.forEach(i => this.o.push('- ' + i)); }
  req(items) { this.o.push('### Required'); items.forEach(i => this.o.push('- ' + i)); this.o.push('### Solution'); }
  step(t) { const R = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV']; this.o.push(`#### Step ${R[this.stepN++] || this.stepN} — ${t}`); }
  p(t) { this.o.push(t); }
  eq(t) { this.o.push('$$' + t + '$$'); }
  ok(t) { this.o.push('→ ' + t); }
  warn(t) { this.o.push('**Note:** ' + t); }
  a(label, tex) { this.ans.push(`> **${label}** ${tex}`); }
  ref(t) { this.basis.push('- ' + t); }
  md() {
    const out = this.o.slice();
    if (this.ans.length) { out.push('### Answers'); out.push(this.ans.join('\n>\n')); }
    if (this.basis.length) { out.push('### Basis'); out.push(this.basis.join('\n')); }
    return out.join('\n\n');
  }
}
const bad = msg => { const e = new Error(msg); e.user = true; throw e; };
const need = (v, keys) => keys.forEach(k => { if (!(Number.isFinite(v[k]) && v[k] > 0)) bad('Enter a positive value for ' + k + '.'); });

/* =====================================================================
   CHAPTER 2 — singly reinforced rectangular beams
   ===================================================================== */
function rectMax(D, b, d, fc, fy) {
  const B1 = beta1(fc), c = 3 / 7 * d, a = B1 * c;
  const rho = 3 / 7 * 0.85 * B1 * fc / fy, As = rho * b * d;
  const phi = 0.65 + 0.25 * (800 - fy) / (1000 - fy);
  const Mn = 0.85 * fc * a * b * (d - a / 2) / 1e6, M = phi * Mn;
  if (D) {
    D.p(S`The maximum steel condition has $\varepsilon_t = 0.004$, so $c_{max} = \tfrac{3}{7}d$.`);
    D.eq(S`c_{max} = \tfrac{3}{7}(${g(d)}) = ${f3(c)}\ \text{mm},\qquad a = \beta_1 c_{max} = ${g(B1)}(${f3(c)}) = ${f3(a)}\ \text{mm}`);
    D.eq(S`\rho_{max} = \frac{3}{7}\cdot\frac{0.85\beta_1 f'_c}{f_y} = \frac{3}{7}\cdot\frac{0.85(${g(B1)})(${g(fc)})}{${g(fy)}} = ${f5(rho)}`);
    D.eq(S`\phi = 0.65 + 0.25\,\frac{800 - f_y}{1000 - f_y} = 0.65 + 0.25\,\frac{800 - ${g(fy)}}{1000 - ${g(fy)}} = ${f3(phi)}`);
    D.eq(S`\phi M_{n,max} = \phi(0.85f'_c)ab\left(d - \tfrac{a}{2}\right)`);
    D.eq(S`\phi M_{n,max} = ${f3(phi)}(0.85)(${g(fc)})(${f3(a)})(${g(b)})\left(${g(d)} - \tfrac{${f3(a)}}{2}\right) = ${f3(M)}\ \text{kN·m}`);
  }
  return { c, a, rho, As, phi, Mn, M, B1 };
}
function rectTC(D, b, d, fc) {
  const B1 = beta1(fc), c = 3 / 8 * d, a = B1 * c;
  const M = 0.9 * 0.85 * fc * a * b * (d - a / 2) / 1e6;
  if (D) {
    D.p(S`At the tension-controlled limit $\varepsilon_t = 0.005$ ($f_s = 1000$ MPa), $c = \tfrac{3}{8}d = ${f3(c)}$ mm and $a = \beta_1 c = ${f3(a)}$ mm.`);
    D.eq(S`\phi M_{nt} = 0.90(0.85)(${g(fc)})(${f3(a)})(${g(b)})\left(${g(d)} - \tfrac{${f3(a)}}{2}\right) = ${f3(M)}\ \text{kN·m}`);
  }
  return { c, a, M };
}
/* factored moment from service dead/live moments when Mu is not given */
function factoredMu(v) {
  if (v.Mu > 0) return { Mu: v.Mu, fromService: false };
  const D = v.MDL > 0 ? v.MDL : 0, L = v.MLL > 0 ? v.MLL : 0;
  if (D + L > 0) return { Mu: 1.2 * D + 1.6 * L, fromService: true, D, L };
  let wD = v.wD > 0 ? v.wD : 0, wL = v.wL > 0 ? v.wL : 0, trib = null;
  const span = v.L > 0 ? v.L : 0, k = +v.mc > 0 ? +v.mc : 8;
  if (!(wD + wL > 0) && (v.DLk > 0 || v.LLk > 0) && v.S > 0) { trib = { DLk: v.DLk || 0, LLk: v.LLk || 0, S: v.S, sw: v.sw || 0 }; wD = trib.DLk * v.S + trib.sw; wL = trib.LLk * v.S; }
  if (wD + wL > 0 && span > 0) { const wu = 1.2 * wD + 1.6 * wL; return { Mu: wu * span * span / k, fromLoads: true, wD, wL, wu, span, k, trib }; }
  bad('Enter Mu, the service moments MDL and MLL, the uniform loads wD, wL (kN/m) with the span L, or the floor loads DL, LL (kPa) with the beam spacing S.');
}
function muStep(Dc, m) {
  if (m.fromService) {
    Dc.step('Factored moment');
    Dc.eq(S`M_u = 1.2M_{DL} + 1.6M_{LL} = 1.2(${g(m.D)}) + 1.6(${g(m.L)}) = ${f3(m.Mu)}\ \text{kN·m}`);
  } else if (m.fromLoads) {
    Dc.step('Factored load and moment');
    if (m.trib) Dc.eq(S`w_D = ${g(m.trib.DLk)}(${g(m.trib.S)})${m.trib.sw ? S` + ${g(m.trib.sw)}` : ''} = ${f3(m.wD)}\ \text{kN/m},\qquad w_L = ${g(m.trib.LLk)}(${g(m.trib.S)}) = ${f3(m.wL)}\ \text{kN/m}`);
    Dc.eq(S`w_u = 1.2w_D + 1.6w_L = 1.2(${g(m.wD)}) + 1.6(${g(m.wL)}) = ${f3(m.wu)}\ \text{kN/m}`);
    Dc.eq(S`M_u = \frac{w_u L^2}{${g(m.k)}} = \frac{${f3(m.wu)}(${g(m.span)})^2}{${g(m.k)}} = ${f3(m.Mu)}\ \text{kN·m}`);
  }
}
const muGiven = m => m.fromService ? S`$M_{DL} = ${g(m.D)}$ kN·m, $M_{LL} = ${g(m.L)}$ kN·m` : m.fromLoads ? S`$w_D = ${g(m.wD)}$ kN/m, $w_L = ${g(m.wL)}$ kN/m, span $L = ${g(m.span)}$ m` : S`$M_u = ${g(m.Mu)}$ kN·m`;
function rhoMin(fc, fy) { const r1 = 0.25 * Math.sqrt(fc) / fy, r2 = 1.4 / fy; return { r1, r2, r: Math.max(r1, r2) }; }

function beamRequiredAs(v) {
  need(v, ['b', 'd', 'fc', 'fy']);
  const mu = factoredMu(v), Mu = mu.Mu;
  const { b, d, fc, fy, db } = v;
  const D = new Doc('Required tension steel of a rectangular beam', 2, '2.3.3');
  const B1 = beta1(fc);
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$`, S`$f_y = ${g(fy)}$ MPa`, muGiven(mu)].concat(db ? [S`Bar diameter $d_b = ${g(db)}$ mm`] : []));
  D.req([S`Required tension steel area $A_s$` + (db ? ' and number of bars' : '')]);
  muStep(D, mu);
  D.step('Solve for ρmax and φMn,max');
  const mx = rectMax(D, b, d, fc, fy);
  const tc0 = rectTC(null, b, d, fc);
  if (mx.M < Mu && tc0.M < Mu) {
    D.ok(S`$\phi M_{n,max} = ${f3(mx.M)} < M_u = ${f3(Mu)}$ kN·m → compression reinforcement is necessary. Use the doubly reinforced beam solver (Chapter 3, Sec. 3.3.1).`);
    D.a('(a)', S`$M_u = ${f3(Mu)}$ kN·m exceeds $\phi M_{n,max} = ${f3(mx.M)}$ kN·m — singly reinforced is not enough; design as doubly reinforced`);
    D.ref('Castro, Simplified RCD 2nd ed., Sec. 2.3.1.2 and 2.3.3, Step V');
    return D.md();
  }
  D.ok(mx.M >= Mu ? S`$\phi M_{n,max} = ${f3(mx.M)} \ge M_u = ${f3(Mu)}$ kN·m → design as singly reinforced.` : S`$\phi M_{n,max} < M_u$, but the tension-controlled capacity is larger (next step) → singly reinforced.`);
  D.step('Determine if the section is tension-controlled or transition');
  const tc = rectTC(D, b, d, fc);
  let As, rho;
  if (tc.M >= Mu) {
    D.ok(S`$\phi M_{nt} = ${f3(tc.M)} \ge M_u$ → tension-controlled, $\phi = 0.90$.`);
    D.step('Solve for ρ and As');
    const Rn = Mu * 1e6 / (0.9 * b * d * d);
    rho = 0.85 * fc / fy * (1 - Math.sqrt(1 - 2 * Rn / (0.85 * fc)));
    D.eq(S`R_n = \frac{M_u}{\phi b d^2} = \frac{${g(Mu)}\times10^6}{0.90(${g(b)})(${g(d)})^2} = ${f3(Rn)}\ \text{MPa}`);
    D.eq(S`\rho = \frac{0.85f'_c}{f_y}\left[1 - \sqrt{1 - \frac{2R_n}{0.85f'_c}}\right] = \frac{0.85(${g(fc)})}{${g(fy)}}\left[1 - \sqrt{1 - \frac{2(${f3(Rn)})}{0.85(${g(fc)})}}\right] = ${f5(rho)}`);
    As = rho * b * d;
  } else {
    D.ok(S`$\phi M_{nt} = ${f3(tc.M)} < M_u$ → transition region.`);
    D.step('Solve for c and As (transition region)');
    D.eq(S`M_u = \phi\,(0.85f'_c)(\beta_1 c)b\left(d - \tfrac{\beta_1 c}{2}\right),\quad \phi = 0.65 + 0.25\,\frac{f_s - f_y}{1000 - f_y},\quad f_s = 600\,\frac{d - c}{c}`);
    const f = c => { const fs = 600 * (d - c) / c; return phiOf(fs, fy) * 0.85 * fc * B1 * c * b * (d - B1 * c / 2) / 1e6 - Mu; };
    const c = bisect(f, tc.c, mx.c), a = B1 * c, fs = 600 * (d - c) / c, phi = phiOf(fs, fy);
    D.p(S`Solving (by trial or calculator): $c = ${f3(c)}$ mm, $a = ${f3(a)}$ mm.`);
    D.eq(S`f_s = 600\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f3(fs)}\ \text{MPa},\qquad \phi = 0.65 + 0.25\,\frac{${f3(fs)} - ${g(fy)}}{1000 - ${g(fy)}} = ${f3(phi)}`);
    As = 0.85 * fc * a * b / fy; rho = As / (b * d);
    D.eq(S`C_c = T:\ 0.85f'_c a b = A_s f_y \;\Rightarrow\; A_s = \frac{0.85(${g(fc)})(${f3(a)})(${g(b)})}{${g(fy)}} = ${f3(As)}\ \text{mm}^2`);
  }
  const rm = rhoMin(fc, fy);
  D.p(S`$\rho_{min}$ is the greater of $\frac{0.25\sqrt{${g(fc)}}}{${g(fy)}} = ${f5(rm.r1)}$ and $\frac{1.4}{${g(fy)}} = ${f5(rm.r2)}$ → $\rho_{min} = ${f5(rm.r)}$ (NSCP 409.6.1.2).`);
  if (rho < rm.r) { D.ok(S`$\rho = ${f5(rho)} < \rho_{min}$ → use $\rho_{min}$.`); rho = rm.r; As = rho * b * d; }
  else D.ok(S`$\rho = ${f5(rho)} > \rho_{min}$ → OK.`);
  if (tc.M >= Mu) D.eq(S`A_s = \rho b d = ${f5(rho)}(${g(b)})(${g(d)}) = ${f3(As)}\ \text{mm}^2`);
  D.a('(a)', S`$A_s = ${f3(As)}\ \text{mm}^2$`);
  if (db) {
    const n = As / Ab(db), N = Math.ceil(n - 1e-9);
    D.step('Number of bars');
    D.eq(S`N = \frac{A_s}{\tfrac{\pi}{4}d_b^2} = \frac{${f3(As)}}{\tfrac{\pi}{4}(${g(db)})^2} = ${f3(n)} \;\Rightarrow\; \text{use } ${N}\text{ bars}`);
    D.a('(b)', S`Use ${N} – ${g(db)} mm bars ($A_s = ${f3(N * Ab(db))}\ \text{mm}^2$)`);
  }
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 2.3.1 (balanced, maximum and tension-controlled conditions) and Sec. 2.3.3 (steps for required As)');
  D.ref('NSCP 2015 Table 421.2.2 (φ), Sec. 409.6.1.2 (minimum flexural reinforcement)');
  return D.md();
}

function beamCapacity(v) {
  need(v, ['b', 'd', 'fc', 'fy']);
  let { b, d, fc, fy, As, n, db } = v;
  if (!(As > 0)) { if (n > 0 && db > 0) As = n * Ab(db); else bad('Enter As, or the number and diameter of bars.'); }
  const D = new Doc('Design moment capacity of a rectangular beam', 2, '2.3.4');
  const B1 = beta1(fc);
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`, (n > 0 && db > 0 && !(v.As > 0)) ? S`$A_s = ${g(n)}\cdot\tfrac{\pi}{4}(${g(db)})^2 = ${f3(As)}$ mm²` : S`$A_s = ${g(As)}$ mm²`]);
  D.req([S`Design moment capacity $\phi M_n$`]);
  D.step('Solve for ρ and check ρmin');
  const rho = As / (b * d), rm = rhoMin(fc, fy);
  D.eq(S`\rho = \frac{A_s}{bd} = \frac{${f3(As)}}{${g(b)}(${g(d)})} = ${f5(rho)}`);
  D.p(S`$\rho_{min} = \max\left(\frac{0.25\sqrt{f'_c}}{f_y}, \frac{1.4}{f_y}\right) = \max(${f5(rm.r1)}, ${f5(rm.r2)}) = ${f5(rm.r)}$`);
  if (rho < rm.r) D.warn(S`$\rho < \rho_{min}$ — the given $A_s$ is not adequate for this beam size (NSCP 409.6.1.2). The capacity below is computed anyway.`); else D.ok(S`$\rho \ge \rho_{min}$ → OK.`);
  D.step('Check if steel yields by computing ρb');
  const rb = 0.85 * B1 * fc * 600 / (fy * (600 + fy));
  D.eq(S`\rho_b = \frac{0.85\beta_1 f'_c}{f_y}\cdot\frac{600}{600 + f_y} = \frac{0.85(${f3(B1)})(${g(fc)})}{${g(fy)}}\cdot\frac{600}{600 + ${g(fy)}} = ${f5(rb)}`);
  let a, c, fs, phi;
  if (rho <= rb) {
    D.ok(S`$\rho \le \rho_b$ → tension steel yields.`);
    D.step('Solve for a, c, fs and φ');
    a = As * fy / (0.85 * fc * b); c = a / B1; fs = 600 * (d - c) / c; phi = phiOf(fs, fy);
    D.eq(S`0.85f'_c a b = A_s f_y \;\Rightarrow\; a = \frac{${f3(As)}(${g(fy)})}{0.85(${g(fc)})(${g(b)})} = ${f3(a)}\ \text{mm},\qquad c = \frac{a}{\beta_1} = ${f3(c)}\ \text{mm}`);
    D.eq(S`f_s = 600\,\frac{d - c}{c} = 600\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f3(fs)}\ \text{MPa}`);
    if (fs >= 1000) D.ok(S`$f_s \ge 1000$ MPa → tension-controlled, $\phi = 0.90$.`);
    else D.eq(S`f_s < 1000\text{ MPa (transition)}:\ \phi = 0.65 + 0.25\,\frac{${f3(fs)} - ${g(fy)}}{1000 - ${g(fy)}} = ${f3(phi)}`);
  } else {
    D.ok(S`$\rho > \rho_b$ → steel does not yield; compression-controlled, $\phi = 0.65$.`);
    D.step('Solve for c from equilibrium');
    D.eq(S`0.85f'_c\beta_1 c\,b = A_s\left(600\,\frac{d - c}{c}\right)`);
    const A = 0.85 * fc * B1 * b, B = 600 * As, C = -600 * As * d;
    c = quadPos(A, B, C); a = B1 * c; fs = 600 * (d - c) / c; phi = 0.65;
    D.eq(S`${f3(A)}\,c^2 + ${f3(B)}\,c - ${f3(-C)} = 0 \;\Rightarrow\; c = ${f3(c)}\ \text{mm},\quad a = ${f3(a)}\ \text{mm}`);
    D.eq(S`f_s = 600\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f3(fs)}\ \text{MPa} < f_y`);
  }
  D.step('Solve for φMn');
  const Mn = 0.85 * fc * a * b * (d - a / 2) / 1e6, M = phi * Mn;
  D.eq(S`\phi M_n = \phi(0.85f'_c)ab\left(d - \tfrac{a}{2}\right) = ${f3(phi)}(0.85)(${g(fc)})(${f3(a)})(${g(b)})\left(${g(d)} - \tfrac{${f3(a)}}{2}\right)`);
  D.eq(S`\phi M_n = ${f3(M)}\ \text{kN·m}`);
  D.a('(a)', S`$\phi M_n = ${f3(M)}$ kN·m ($\phi = ${f3(phi)}$, $c = ${f3(c)}$ mm)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 2.3.1.1 (balanced condition) and Sec. 2.3.4 (steps for φMn)');
  D.ref('NSCP 2015 Table 421.2.2 (φ), Sec. 409.6.1.2');
  return D.md();
}

function beamBalanced(v) {
  need(v, ['b', 'd', 'fc', 'fy']);
  const { b, d, fc, fy } = v, B1 = beta1(fc);
  const D = new Doc('Balanced and maximum steel of a rectangular beam', 2, '2.3.1');
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa, $E_s = 200{,}000$ MPa`]);
  D.req(['Balanced condition: cb, ab, ρb, Asb, Mnb and φMnb', 'Maximum condition: ρmax, As,max and φMn,max']);
  D.step('Balanced condition');
  const cb = 600 * d / (600 + fy), ab = B1 * cb, rb = 0.85 * B1 * fc * 600 / (fy * (600 + fy)), Asb = rb * b * d;
  D.eq(S`c_b = \frac{600d}{600 + f_y} = \frac{600(${g(d)})}{600 + ${g(fy)}} = ${f3(cb)}\ \text{mm},\qquad a_b = \beta_1 c_b = ${f3(ab)}\ \text{mm}`);
  D.eq(S`\rho_b = 0.85\beta_1\frac{f'_c}{f_y}\left(\frac{600}{600 + f_y}\right) = 0.85(${f3(B1)})\frac{${g(fc)}}{${g(fy)}}\left(\frac{600}{600 + ${g(fy)}}\right) = ${f5(rb)}`);
  D.eq(S`A_{sb} = \rho_b b d = ${f5(rb)}(${g(b)})(${g(d)}) = ${f3(Asb)}\ \text{mm}^2`);
  const Mnb = 0.85 * fc * ab * b * (d - ab / 2) / 1e6;
  D.eq(S`M_{nb} = 0.85f'_c a_b b\left(d - \tfrac{a_b}{2}\right) = 0.85(${g(fc)})(${f3(ab)})(${g(b)})\left(${g(d)} - \tfrac{${f3(ab)}}{2}\right) = ${f3(Mnb)}\ \text{kN·m}`);
  D.eq(S`\phi M_{nb} = 0.65(${f3(Mnb)}) = ${f3(0.65 * Mnb)}\ \text{kN·m}\quad(\text{balanced: } f_s = f_y,\ \phi = 0.65)`);
  D.step('Maximum condition (εt = 0.004)');
  const mx = rectMax(D, b, d, fc, fy);
  D.eq(S`A_{s,max} = \rho_{max} b d = ${f5(mx.rho)}(${g(b)})(${g(d)}) = ${f3(mx.As)}\ \text{mm}^2,\qquad M_{n,max} = ${f3(mx.Mn)}\ \text{kN·m}`);
  D.a('(a)', S`$c_b = ${f3(cb)}$ mm, $a_b = ${f3(ab)}$ mm, $\rho_b = ${f5(rb)}$, $A_{sb} = ${f3(Asb)}\ \text{mm}^2$`);
  D.a('(b)', S`$M_{nb} = ${f3(Mnb)}$ kN·m, $\phi M_{nb} = ${f3(0.65 * Mnb)}$ kN·m`);
  D.a('(c)', S`$\rho_{max} = ${f5(mx.rho)}$, $A_{s,max} = ${f3(mx.As)}\ \text{mm}^2$`);
  D.a('(d)', S`$M_{n,max} = ${f3(mx.Mn)}$ kN·m, $\phi M_{n,max} = ${f3(mx.M)}$ kN·m ($\phi = ${f3(mx.phi)}$)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 2.3.1.1 (balanced) and 2.3.1.2 (maximum condition)');
  D.ref('NSCP 2015 Table 421.2.2 (φ)');
  return D.md();
}

/* =====================================================================
   CHAPTER 3 — T-beams and doubly reinforced beams
   ===================================================================== */
function tMn(c, bf, bw, t, d, fc, B1) {
  const a = B1 * c;
  if (a <= t) return { a, Cc: 0.85 * fc * a * bf, Mn: 0.85 * fc * a * bf * (d - a / 2), rect: true };
  const z = a - t, C1 = 0.85 * fc * bf * t, C2 = 0.85 * fc * bw * z;
  return { a, z, C1, C2, Cc: C1 + C2, Mn: C1 * (d - t / 2) + C2 * (d - t - z / 2), rect: false };
}

function tbeamRequiredAs(v) {
  need(v, ['bw', 't', 'd', 'fc', 'fy']);
  const mu = factoredMu(v), Mu = mu.Mu;
  let { bf, bw, t, d, fc, fy, db } = v;
  const B1 = beta1(fc);
  const D = new Doc('Required tension steel of a T-beam', 3, '3.2.1');
  D.given([(bf > bw ? S`$b_f = ${g(bf)}$ mm, ` : (v.swc > 0 ? S`Clear web distance $s_w = ${g(v.swc)}$ m` : S`Spacing $S = ${g(v.S)}$ m`) + (v.ln > 0 && !(v.L > 0) ? S`, clear span $l_n = ${g(v.ln)}$ m` : '') + ` (${v.pos === 'end' ? 'end' : 'interior'} beam), `) + S`$b_w = ${g(bw)}$ mm, $t = ${g(t)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`, muGiven(mu)]);
  D.req([S`Required tension steel area $A_s$`]);
  if (!(bf > bw)) bf = flangeWidth(D, v);
  muStep(D, mu);
  D.step('Solve for φMn,max');
  const cm = 3 / 7 * d, mx = tMn(cm, bf, bw, t, d, fc, B1), phm = 0.65 + 0.25 * (800 - fy) / (1000 - fy), Mmax = phm * mx.Mn / 1e6;
  D.eq(S`c_{max} = \tfrac{3}{7}d = ${f3(cm)}\ \text{mm},\qquad a = \beta_1 c_{max} = ${f3(mx.a)}\ \text{mm}`);
  if (mx.rect) D.eq(S`a \le t:\ M_{n,max} = 0.85f'_c a b_f\left(d - \tfrac{a}{2}\right) = ${f3(mx.Mn / 1e6)}\ \text{kN·m}`);
  else {
    D.eq(S`z = a - t = ${f3(mx.z)}\ \text{mm}`);
    D.eq(S`C_1 = 0.85f'_c b_f t = ${f3(mx.C1 / 1000)}\ \text{kN},\qquad C_2 = 0.85f'_c b_w z = ${f3(mx.C2 / 1000)}\ \text{kN}`);
    D.eq(S`M_{n,max} = C_1\left(d - \tfrac{t}{2}\right) + C_2\left(d - t - \tfrac{z}{2}\right) = ${f3(mx.Mn / 1e6)}\ \text{kN·m}`);
  }
  D.eq(S`\phi = 0.65 + 0.25\,\frac{800 - f_y}{1000 - f_y} = ${f3(phm)},\qquad \phi M_{n,max} = ${f3(Mmax)}\ \text{kN·m}`);
  if (Mmax < Mu) {
    const ct = 3 / 8 * d, st = tMn(ct, bf, bw, t, d, fc, B1), Mt = 0.9 * st.Mn / 1e6;
    D.eq(S`\text{Tension-controlled limit } (\varepsilon_t = 0.005):\ c = \tfrac{3}{8}d = ${f3(ct)}\ \text{mm},\quad \phi M_{nt} = 0.90(${f3(st.Mn / 1e6)}) = ${f3(Mt)}\ \text{kN·m}`);
    if (Mt < Mu) { D.ok(S`$\phi M_{n} < M_u$ at both limits → compression steel is required (doubly reinforced T-beam).`); D.a('(a)', S`$M_u = ${f3(Mu)}$ kN·m exceeds the singly reinforced capacity — compression steel is required`); D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.2.1'); return D.md(); }
    D.ok(S`$\phi M_{nt} = ${f3(Mt)} \ge M_u = ${f3(Mu)}$ kN·m → singly reinforced, tension-controlled.`);
  } else D.ok(S`$\phi M_{n,max} = ${f3(Mmax)} \ge M_u$ → singly reinforced.`);
  D.step('Check moment capacity of the flange (assume a = t)');
  const cf = t / B1, fsf = 600 * (d - cf) / cf, phf = phiOf(fsf, fy), Mf = phf * 0.85 * fc * bf * t * (d - t / 2) / 1e6;
  D.eq(S`c = \frac{t}{\beta_1} = ${f3(cf)}\ \text{mm},\quad f_s = 600\,\frac{d - c}{c} = ${f3(fsf)}\ \text{MPa} \Rightarrow \phi = ${f3(phf)}`);
  D.eq(S`\phi M_{nf} = \phi(0.85f'_c)b_f t\left(d - \tfrac{t}{2}\right) = ${f3(phf)}(0.85)(${g(fc)})(${g(bf)})(${g(t)})\left(${g(d)} - \tfrac{${g(t)}}{2}\right) = ${f3(Mf)}\ \text{kN·m}`);
  let c, sec;
  const f = cc => { const s = tMn(cc, bf, bw, t, d, fc, B1); return phiOf(600 * (d - cc) / cc, fy) * s.Mn / 1e6 - Mu; };
  if (Mu <= Mf) {
    D.ok(S`$M_u \le \phi M_{nf}$ → $a \le t$, analyze as a rectangular beam with $b = b_f$.`);
    D.step('Solve for As (rectangular, b = bf)');
    const Rn = Mu * 1e6 / (0.9 * bf * d * d), rho = 0.85 * fc / fy * (1 - Math.sqrt(1 - 2 * Rn / (0.85 * fc)));
    c = rho * bf * d * fy / (0.85 * fc * bf) / B1;
    const fs = 600 * (d - c) / c;
    D.eq(S`\text{Assume }\phi = 0.90:\ R_n = \frac{M_u}{\phi b_f d^2} = ${f3(Rn)}\ \text{MPa},\quad \rho = \frac{0.85f'_c}{f_y}\left[1 - \sqrt{1 - \frac{2R_n}{0.85f'_c}}\right] = ${f5(rho)}`);
    if (fs < 1000) { c = rootIn(f, cf * 0.02, cf); D.p(S`Check: $f_s = ${f3(fs)} < 1000$ MPa, so φ is recomputed in the transition region by solving for c.`); }
  } else {
    D.ok(S`$M_u > \phi M_{nf}$ → $a > t$, analyze as a T-beam.`);
    D.step('Analysis as T-beam (solve for a)');
    D.eq(S`M_u = \phi\left[C_1\left(d - \tfrac{t}{2}\right) + C_2\left(d - t - \tfrac{z}{2}\right)\right],\quad z = a - t`);
    c = rootIn(f, cf, cm);
  }
  sec = tMn(c, bf, bw, t, d, fc, B1);
  const fs = 600 * (d - c) / c, phi = phiOf(fs, fy), As = sec.Cc / fy;
  D.eq(S`c = ${f3(c)}\ \text{mm},\quad a = ${f3(sec.a)}\ \text{mm}` + (sec.rect ? '' : S`,\quad z = ${f3(sec.z)}\ \text{mm}`));
  D.eq(S`f_s = 600\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f3(fs)}\ \text{MPa} \Rightarrow ` + (fs >= 1000 ? S`\text{tension-controlled, }\phi = 0.90\text{ (OK)}` : S`\phi = 0.65 + 0.25\,\frac{f_s - f_y}{1000 - f_y} = ${f3(phi)}`));
  if (sec.rect) D.eq(S`A_s = \frac{0.85f'_c a b_f}{f_y} = \frac{0.85(${g(fc)})(${f3(sec.a)})(${g(bf)})}{${g(fy)}} = ${f3(As)}\ \text{mm}^2`);
  else D.eq(S`C_1 + C_2 = T:\ A_s = \frac{0.85f'_c\left[b_f t + b_w z\right]}{f_y} = \frac{0.85(${g(fc)})\left[${g(bf)}(${g(t)}) + ${g(bw)}(${f3(sec.z)})\right]}{${g(fy)}} = ${f3(As)}\ \text{mm}^2`);
  D.step('Check As,min');
  const m1 = 0.25 * Math.sqrt(fc) / fy * bw * d, m2 = 1.4 / fy * bw * d, Amin = Math.max(m1, m2);
  D.eq(S`A_{s,min} = \max\left(\frac{0.25\sqrt{f'_c}}{f_y}b_w d,\ \frac{1.4}{f_y}b_w d\right) = \max(${f3(m1)},\ ${f3(m2)}) = ${f3(Amin)}\ \text{mm}^2`);
  const Af = Math.max(As, Amin);
  D.ok(As >= Amin ? S`$A_s > A_{s,min}$ → OK.` : S`$A_s < A_{s,min}$ → use $A_{s,min}$.`);
  // a if the beam acted as a rectangle of width bf (phi = 0.90): classifies the T-beam
  const Mn9 = Mu / 0.9, kr = 0.85 * fc * bf, disc = d * d - 2 * Mn9 * 1e6 / kr, ar = disc >= 0 ? d - Math.sqrt(disc) : NaN;
  D.step('Classify: stress block as a rectangular beam of width bf');
  D.eq(S`\frac{M_u}{\phi} = 0.85f'_c a b_f\left(d - \tfrac{a}{2}\right) \Rightarrow a = ${f3(ar)}\ \text{mm}\ ${ar > t ? '>' : '\le'}\ h_f = ${g(t)}\ \text{mm}`);
  D.ok(ar > t ? 'Stress block extends into the web → true T-beam.' : 'Stress block is within the flange → rectangular beam of width bf.');
  D.a('(a)', S`$b_f = ${f3(bf)}$ mm`);
  D.a('(b)', S`$a = ${f3(ar)}$ mm (as rectangular, $b = b_f$) → ${ar > t ? 'true T-beam' : 'acts as a rectangular beam'}`);
  if (!sec.rect) {
    D.step('Breakdown by flange and web couples');
    const Cf = 0.85 * fc * (bf - bw) * t, Asf = Cf / fy, Mnf = Cf * (d - t / 2) / 1e6, Mn = Mu / phi, Mnw = Mn - Mnf;
    const kw = 0.85 * fc * bw, aw = d - Math.sqrt(Math.max(0, d * d - 2 * Mnw * 1e6 / kw)), Asw = kw * aw / fy, rw = Asw / (bw * d);
    D.eq(S`C_f = 0.85f'_c(b_f - b_w)h_f = 0.85(${g(fc)})(${f3(bf)} - ${g(bw)})(${g(t)}) = ${f3(Cf / 1000)}\ \text{kN}`);
    D.eq(S`A_{sf} = \frac{C_f}{f_y} = ${f3(Asf)}\ \text{mm}^2,\qquad M_{nf} = C_f\left(d - \tfrac{h_f}{2}\right) = ${f3(Mnf)}\ \text{kN·m}`);
    D.eq(S`M_{nw} = \frac{M_u}{\phi} - M_{nf} = ${f3(Mn)} - ${f3(Mnf)} = ${f3(Mnw)}\ \text{kN·m}`);
    D.eq(S`M_{nw} = 0.85f'_c b_w a\left(d - \tfrac{a}{2}\right) \Rightarrow a = ${f3(aw)}\ \text{mm}`);
    D.eq(S`A_{sw} = \frac{0.85f'_c b_w a}{f_y} = ${f3(Asw)}\ \text{mm}^2,\qquad \rho_w = \frac{A_{sw}}{b_w d} = ${f5(rw)}`);
    D.eq(S`A_s = A_{sf} + A_{sw} = ${f3(Asf)} + ${f3(Asw)} = ${f3(Asf + Asw)}\ \text{mm}^2`);
    D.a('(c)', S`$A_{sf} = ${f3(Asf)}\ \text{mm}^2$`);
    D.a('(d)', S`$\rho_w = ${f5(rw)}$`);
  }
  D.a(sec.rect ? '(c)' : '(e)', S`$A_s = ${f3(Af)}\ \text{mm}^2$`);
  if (db) { const N = Math.ceil(Af / Ab(db) - 1e-9); D.a('(f)', S`Use ${N} – ${g(db)} mm bars`); }
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.2 (T-beam cases) and Sec. 3.2.1 (steps)');
  D.ref('NSCP 2015 Sec. 406.3.2.1 (flange width), 409.6.1.2 (As,min), Table 421.2.2 (φ)');
  return D.md();
}

function flangeWidth(D, v) {
  const { bw, t } = v, end = v.pos === 'end';
  const L = (v.L > 0 ? v.L : v.ln > 0 ? v.ln : 0) * 1000, Lsym = v.L > 0 ? 'L' : 'l_n';
  const sw = v.swc > 0 ? v.swc * 1000 : v.S > 0 ? v.S * 1000 - bw : 0;
  if (!(L > 0 && sw > 0)) bad('Enter bf, or the span (L or ln) and the beam spacing S or clear web distance sw.');
  const c = end ? [bw + L / 12, bw + 6 * t, bw + sw / 2] : [L / 4, bw + 16 * t, bw + sw];
  const bf = Math.min(...c);
  D.step('Effective flange width (NSCP 406.3.2.1)');
  if (end) D.eq(S`b_f = \min\left(b_w + \tfrac{${Lsym}}{12},\ b_w + 6h_f,\ b_w + \tfrac{s_w}{2}\right) = \min(${f3(c[0])},\ ${f3(c[1])},\ ${f3(c[2])}) = ${f3(bf)}\ \text{mm}`);
  else {
    D.eq(S`\tfrac{${Lsym}}{4} = \tfrac{${g(L)}}{4} = ${f3(c[0])},\qquad b_w + 16h_f = ${g(bw)} + 16(${g(t)}) = ${f3(c[1])}`);
    D.eq(S`b_w + s_w = ${g(bw)} + ${g(sw)} = ${f3(c[2])}\ \Rightarrow\ b_f = ${f3(bf)}\ \text{mm}`);
  }
  return bf;
}
function tbeamCapacity(v) {
  need(v, ['bw', 't', 'd', 'fc', 'fy']);
  let { bf, bw, t, d, fc, fy, As, n, db } = v;
  if (!(As > 0)) { if (n > 0 && db > 0) As = n * Ab(db); else bad('Enter As, or the number and diameter of bars.'); }
  const B1 = beta1(fc);
  const D = new Doc('Design moment capacity of a T-beam', 3, '3.2.2');
  D.given([S`$b_w = ${g(bw)}$ mm, $t = ${g(t)}$ mm, $d = ${g(d)}$ mm` + (bf > 0 ? S`, $b_f = ${g(bf)}$ mm` : S`, span $L = ${g(v.L)}$ m, spacing $S = ${g(v.S)}$ m (${v.pos === 'end' ? 'end' : 'interior'} beam)`),
    S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`, (n > 0 && db > 0 && !(v.As > 0)) ? S`$A_s = ${g(n)}\cdot\tfrac{\pi}{4}(${g(db)})^2 = ${f3(As)}$ mm²` : S`$A_s = ${f3(As)}$ mm²`]
    .concat(v.DLk > 0 ? [S`Total dead load $= ${g(v.DLk)}$ kPa over the tributary width`] : []));
  D.req(['Effective flange width bf, depth of stress block a, net tensile strain εt, design strength φMn'].concat(v.DLk > 0 ? ['Maximum service live load'] : []));
  if (!(bf > bw) && (v.L > 0 || v.ln > 0) && (v.S > 0 || v.swc > 0)) bf = 0;
  if (!(bf > 0)) bf = flangeWidth(D, v);
  if (bf < bw) bad('Flange width bf must be at least bw.');
  D.step('Locate the neutral axis (assume tension steel yields)');
  const Ac = As * fy / (0.85 * fc);
  let a, c;
  D.eq(S`\text{Assume } a \le t:\ a = \frac{A_s f_y}{0.85f'_c b_f} = \frac{${f3(As)}(${g(fy)})}{0.85(${g(fc)})(${f3(bf)})} = ${f3(Ac / bf)}\ \text{mm}`);
  if (Ac <= bf * t) { a = Ac / bf; D.ok(S`$a = ${f3(a)} \le t = ${g(t)}$ mm → rectangular section with $b = b_f$.`); }
  else { const z = (Ac - bf * t) / bw; a = t + z; D.ok(S`$a > t$ → T-section: $z = \dfrac{A_s f_y/(0.85f'_c) - b_f t}{b_w} = ${f3(z)}$ mm, $a = t + z = ${f3(a)}$ mm.`); }
  c = a / B1;
  let fs = 600 * (d - c) / c;
  if (fs < fy) {
    D.ok('Tension steel does not yield — solve c from equilibrium.');
    c = rootIn(cc => tMn(cc, bf, bw, t, d, fc, B1).Cc - As * 600 * (d - cc) / cc, 1, d); a = B1 * c; fs = 600 * (d - c) / c;
  }
  D.step('Net tensile strain and φ');
  const et = 0.003 * (d - c) / c, phi = phiOf(fs, fy);
  D.eq(S`c = \frac{a}{\beta_1} = ${f3(c)}\ \text{mm},\qquad \varepsilon_t = 0.003\,\frac{d - c}{c} = 0.003\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f6(et)}`);
  D.p(et >= 0.005 ? S`$\varepsilon_t \ge 0.005$ → tension-controlled, $\phi = 0.90$.` : S`$\phi = ${f3(phi)}$.`);
  D.step('Design flexural strength');
  const s2 = tMn(c, bf, bw, t, d, fc, B1), Mn = s2.Mn / 1e6, M = phi * Mn;
  if (s2.rect) D.eq(S`M_n = A_s f_y\left(d - \tfrac{a}{2}\right) = ${f3(As)}(${g(fy)})\left(${g(d)} - \tfrac{${f3(a)}}{2}\right) = ${f3(Mn)}\ \text{kN·m}`);
  else D.eq(S`M_n = C_1\left(d - \tfrac{t}{2}\right) + C_2\left(d - t - \tfrac{z}{2}\right) = ${f3(Mn)}\ \text{kN·m}`);
  D.eq(S`\phi M_n = ${f3(phi)}(${f3(Mn)}) = ${f3(M)}\ \text{kN·m}`);
  const m1 = Math.max(0.25 * Math.sqrt(fc), 1.4) / fy * bw * d;
  D.p(S`$A_{s,min} = ${f3(m1)}$ mm² ${As >= m1 ? '<' : '>'} $A_s$ → ${As >= m1 ? 'OK' : 'not adequate'} (NSCP 409.6.1.2).`);
  D.a('(a)', S`$b_f = ${f3(bf)}$ mm`);
  D.a('(b)', S`$a = ${f3(a)}$ mm`);
  D.a('(c)', S`$\varepsilon_t = ${f6(et)}$`);
  D.a('(d)', S`$\phi M_n = ${f3(M)}$ kN·m`);
  if (v.DLk > 0) {
    const L = v.L > 0 ? v.L : bad('Enter the span L for the live-load check.'), trib = v.S > 0 ? v.S : bad('Enter the beam spacing S (tributary width).');
    const k = +v.mc > 0 ? +v.mc : 8;
    D.step('Maximum service live load');
    const wu = k * M / (L * L), wD = v.DLk * trib, wL = (wu - 1.2 * wD) / 1.6, LL = wL / trib;
    D.eq(S`M_u = \phi M_n = \frac{w_u L^2}{${g(k)}} \Rightarrow w_u = \frac{${g(k)}(${f3(M)})}{(${g(L)})^2} = ${f3(wu)}\ \text{kN/m}`);
    D.eq(S`w_D = ${g(v.DLk)}(${g(trib)}) = ${f3(wD)}\ \text{kN/m};\quad w_u = 1.2w_D + 1.6w_L \Rightarrow w_L = ${f3(wL)}\ \text{kN/m}`);
    D.eq(S`LL = \frac{w_L}{S} = \frac{${f3(wL)}}{${g(trib)}} = ${f3(LL)}\ \text{kPa}`);
    D.a('(e)', S`Maximum service live load $= ${f3(LL)}$ kPa`);
  }
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.1 (effective flange width) and 3.2.2');
  D.ref('NSCP 2015 Sec. 406.3.2.1, 409.6.1.2, Table 421.2.2');
  return D.md();
}

function tbeamBalanced(v) {
  need(v, ['bf', 'bw', 't', 'd', 'fc', 'fy']);
  const { bf, bw, t, d, fc, fy } = v, B1 = beta1(fc);
  if (bf < bw) bad('Flange width bf must be at least bw.');
  const D = new Doc('Balanced and maximum steel of a T-beam', 3, '3.2');
  D.given([S`$b_f = ${g(bf)}$ mm, $b_w = ${g(bw)}$ mm, $t = ${g(t)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`]);
  D.req(['Balanced steel area and balanced moment capacity', 'Maximum steel area and maximum moment capacity']);
  const show = (s, lbl) => {
    if (s.rect) D.eq(S`a = ${f3(s.a)} \le t:\ C_c = 0.85f'_c a b_f = ${f3(s.Cc / 1000)}\ \text{kN},\quad M_{n${lbl}} = C_c\left(d - \tfrac{a}{2}\right) = ${f3(s.Mn / 1e6)}\ \text{kN·m}`);
    else {
      D.eq(S`a = ${f3(s.a)} > t \;\Rightarrow\; z = a - t = ${f3(s.z)}\ \text{mm}`);
      D.eq(S`C_1 = 0.85f'_c b_f t = ${f3(s.C1 / 1000)}\ \text{kN},\qquad C_2 = 0.85f'_c b_w z = ${f3(s.C2 / 1000)}\ \text{kN}`);
      D.eq(S`M_{n${lbl}} = C_1\left(d - \tfrac{t}{2}\right) + C_2\left(d - t - \tfrac{z}{2}\right) = ${f3(s.Mn / 1e6)}\ \text{kN·m}`);
    }
  };
  D.step('Balanced steel area');
  const cb = 600 * d / (600 + fy), sb = tMn(cb, bf, bw, t, d, fc, B1), Asb = sb.Cc / fy;
  D.eq(S`c_b = \frac{600d}{600 + f_y} = \frac{600(${g(d)})}{600 + ${g(fy)}} = ${f3(cb)}\ \text{mm},\qquad a_b = \beta_1 c_b = ${f3(sb.a)}\ \text{mm}`);
  show(sb, 'b');
  D.eq(S`C_1 + C_2 = T:\ A_{sb} = \frac{C_c}{f_y} = \frac{${f3(sb.Cc)}}{${g(fy)}} = ${f3(Asb)}\ \text{mm}^2`);
  D.step('Balanced moment capacity');
  D.eq(S`\phi M_{nb} = 0.65(${f3(sb.Mn / 1e6)}) = ${f3(0.65 * sb.Mn / 1e6)}\ \text{kN·m}`);
  D.step('Maximum steel area (εt = 0.004)');
  const cm = 3 / 7 * d, sm = tMn(cm, bf, bw, t, d, fc, B1), Asm = sm.Cc / fy, phm = 0.65 + 0.25 * (800 - fy) / (1000 - fy);
  D.eq(S`c_{max} = \tfrac{3}{7}d = ${f3(cm)}\ \text{mm},\qquad a = \beta_1 c_{max} = ${f3(sm.a)}\ \text{mm}`);
  show(sm, ',max');
  D.eq(S`A_{s,max} = \frac{C_c}{f_y} = ${f3(Asm)}\ \text{mm}^2`);
  D.step('Maximum moment capacity');
  D.eq(S`\phi = 0.65 + 0.25\,\frac{800 - f_y}{1000 - f_y} = ${f3(phm)},\qquad \phi M_{n,max} = ${f3(phm)}(${f3(sm.Mn / 1e6)}) = ${f3(phm * sm.Mn / 1e6)}\ \text{kN·m}`);
  D.a('(a)', S`$A_{sb} = ${f3(Asb)}\ \text{mm}^2$`);
  D.a('(b)', S`$M_{nb} = ${f3(sb.Mn / 1e6)}$ kN·m, $\phi M_{nb} = ${f3(0.65 * sb.Mn / 1e6)}$ kN·m`);
  D.a('(c)', S`$A_{s,max} = ${f3(Asm)}\ \text{mm}^2$`);
  D.a('(d)', S`$M_{n,max} = ${f3(sm.Mn / 1e6)}$ kN·m, $\phi M_{n,max} = ${f3(phm * sm.Mn / 1e6)}$ kN·m`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.2 (T-beam analysis) and 3.2.2 (balanced condition)');
  D.ref('NSCP 2015 Table 421.2.2 (φ)');
  return D.md();
}

function doublyRequired(v) {
  need(v, ['b', 'd', 'dp', 'fc', 'fy']);
  const { b, d, dp, fc, fy } = v;
  const mu = factoredMu(v), Mu = mu.Mu;
  const tc = String(v.lim) === '0.005';
  const B1 = beta1(fc);
  const D = new Doc('Tension and compression steel of a doubly reinforced beam', 3, '3.3.1');
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm, $d' = ${g(dp)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`,
    muGiven(mu),
    tc ? S`Singly reinforced portion limited to $\varepsilon_t = 0.005$ (tension-controlled, $\phi = 0.90$)` : S`Singly reinforced portion at $\rho_{max}$ ($\varepsilon_t = 0.004$)`,
    'Concrete displaced by the compression steel is neglected']);
  D.req([S`$M_{n1}$ of the singly reinforced portion`, S`$M_{n2}$ carried by the compression steel couple`, S`Compression steel $A'_s$ and total tension steel $A_s$`]);
  muStep(D, mu);
  D.step(tc ? 'Singly reinforced portion at εt = 0.005' : 'Singly reinforced portion at ρmax (εt = 0.004)');
  const c = tc ? 3 / 8 * d : 3 / 7 * d, a = B1 * c, phi = tc ? 0.9 : 0.65 + 0.25 * (800 - fy) / (1000 - fy);
  const Cc = 0.85 * fc * a * b, Mn1 = Cc * (d - a / 2) / 1e6, As1 = Cc / fy;
  D.eq(S`c = \tfrac{${tc ? 3 : 3}}{${tc ? 8 : 7}}d = \tfrac{${tc ? 3 : 3}}{${tc ? 8 : 7}}(${g(d)}) = ${f3(c)}\ \text{mm},\qquad a = \beta_1 c = ${f3(a)}\ \text{mm}`);
  D.eq(S`C_c = 0.85f'_c a b = 0.85(${g(fc)})(${f3(a)})(${g(b)}) = ${f3(Cc / 1000)}\ \text{kN}`);
  D.eq(S`M_{n1} = C_c\left(d - \tfrac{a}{2}\right) = ${f3(Cc / 1000)}\left(${g(d)} - \tfrac{${f3(a)}}{2}\right)/1000 = ${f3(Mn1)}\ \text{kN·m}`);
  D.eq(S`A_{s1} = \frac{C_c}{f_y} = \frac{${f3(Cc)}}{${g(fy)}} = ${f3(As1)}\ \text{mm}^2`);
  D.eq(tc ? S`\phi = 0.90` : S`\phi = 0.65 + 0.25\,\frac{800 - f_y}{1000 - f_y} = ${f3(phi)}`);
  D.step('Moment to be carried by the compression steel couple');
  const Mn = Mu / phi, Mn2 = Mn - Mn1;
  D.eq(S`M_n = \frac{M_u}{\phi} = \frac{${f3(Mu)}}{${f3(phi)}} = ${f3(Mn)}\ \text{kN·m}`);
  if (Mn2 <= 0) { D.ok(S`$M_n \le M_{n1}$ → compression steel is not needed; design as singly reinforced (Chapter 2).`); D.a('(a)', S`$M_{n1} = ${f3(Mn1)}$ kN·m ≥ $M_n = ${f3(Mn)}$ kN·m — singly reinforced is enough`); D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.3.1'); return D.md(); }
  D.eq(S`M_{n2} = M_n - M_{n1} = ${f3(Mn)} - ${f3(Mn1)} = ${f3(Mn2)}\ \text{kN·m}`);
  D.step('Stress in the compression steel');
  const fsp0 = 600 * (c - dp) / c, fsp = Math.min(fy, fsp0);
  D.eq(S`f'_s = 600\,\frac{c - d'}{c} = 600\,\frac{${f3(c)} - ${g(dp)}}{${f3(c)}} = ${f3(fsp0)}\ \text{MPa}`);
  D.ok(fsp0 >= fy ? S`$f'_s \ge f_y$ → compression steel yields, use $f'_s = f_y = ${g(fy)}$ MPa.` : S`$f'_s < f_y$ → compression steel does not yield, use $f'_s = ${f3(fsp)}$ MPa.`);
  if (fsp <= 0) bad("Compression steel is below the neutral axis (d' too large for this section).");
  D.step("Compression steel A's and tension steel As");
  const Asp = Mn2 * 1e6 / (fsp * (d - dp)), As2 = Mn2 * 1e6 / (fy * (d - dp)), As = As1 + As2;
  D.eq(S`M_{n2} = A'_s f'_s (d - d') \;\Rightarrow\; A'_s = \frac{${f3(Mn2)}\times10^6}{${f3(fsp)}(${g(d)} - ${g(dp)})} = ${f3(Asp)}\ \text{mm}^2`);
  D.eq(S`A_{s2} = \frac{A'_s f'_s}{f_y} = \frac{M_{n2}}{f_y(d - d')} = ${f3(As2)}\ \text{mm}^2`);
  D.eq(S`A_s = A_{s1} + A_{s2} = ${f3(As1)} + ${f3(As2)} = ${f3(As)}\ \text{mm}^2`);
  D.a('(a)', S`$M_{n1} = ${f3(Mn1)}$ kN·m`);
  D.a('(b)', S`$M_{n2} = ${f3(Mn2)}$ kN·m`);
  D.a('(c)', S`$A'_s = ${f3(Asp)}\ \text{mm}^2$ ($f'_s = ${f3(fsp)}$ MPa)`);
  D.a('(d)', S`$A_s = ${f3(As)}\ \text{mm}^2$`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.3 and 3.3.1 (displaced concrete neglected, $C_s = A\'_s f\'_s$)');
  D.ref('NSCP 2015 Sec. 405.3 (load combinations), Table 421.2.2 (φ)');
  return D.md();
}

function doublyCapacity(v) {
  need(v, ['b', 'd', 'dp', 'fc', 'fy', 'As', 'Asp']);
  const { b, d, dp, fc, fy, As, Asp } = v;
  const B1 = beta1(fc), ey = fy / ES;
  const D = new Doc('Design moment capacity of a doubly reinforced beam', 3, '3.3.2');
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm, $d' = ${g(dp)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa, $E_s = 200{,}000$ MPa`, S`$A_s = ${f3(As)}$ mm², $A'_s = ${f3(Asp)}$ mm²`]);
  D.req(['Depth of neutral axis c', "Strain in compression steel ε's (does it yield?)", 'Net tensile strain εt', 'Design moment capacity φMn']);
  D.step('Assume all steel yields: solve for a and c');
  let a = (As - Asp) * fy / (0.85 * fc * b), c = a / B1;
  D.eq(S`0.85f'_c a b = (A_s - A'_s)f_y`);
  D.eq(S`a = \frac{(${f3(As)} - ${f3(Asp)})(${g(fy)})}{0.85(${g(fc)})(${g(b)})} = ${f3(a)}\ \text{mm}`);
  D.eq(S`c = \frac{a}{\beta_1} = \frac{${f3(a)}}{${f3(B1)}} = ${f3(c)}\ \text{mm}`);
  D.step('Check the strains');
  let esp = 0.003 * (c - dp) / c, et = 0.003 * (d - c) / c;
  D.eq(S`\varepsilon_y = \frac{f_y}{E_s} = \frac{${g(fy)}}{200000} = ${f6(ey)}`);
  D.eq(S`\varepsilon'_s = 0.003\,\frac{c - d'}{c} = 0.003\,\frac{${f3(c)} - ${g(dp)}}{${f3(c)}} = ${f6(esp)}`);
  D.eq(S`\varepsilon_t = 0.003\,\frac{d - c}{c} = 0.003\,\frac{${g(d)} - ${f3(c)}}{${f3(c)}} = ${f6(et)}`);
  let fsp, fs;
  if (a > 0 && esp >= ey && et >= ey) {
    D.ok(S`$\varepsilon'_s \ge \varepsilon_y$ and $\varepsilon_t \ge \varepsilon_y$ → both steels yield; assumption OK.`);
    fsp = fy; fs = 600 * (d - c) / c;
  } else {
    D.ok(esp < ey && et >= ey ? S`$\varepsilon'_s < \varepsilon_y$ → compression steel does not yield; revise.` : S`$\varepsilon_t < \varepsilon_y$ → tension steel does not yield; revise.`);
    D.step('Solve for c from equilibrium');
    D.eq(S`A_s f_s = 0.85f'_c\beta_1 c\,b + A'_s f'_s`);
    D.eq(S`f_s = 600\,\frac{d - c}{c} \le f_y,\qquad f'_s = 600\,\frac{c - d'}{c} \le f_y`);
    const F = cc => As * Math.min(fy, 600 * (d - cc) / cc) - 0.85 * fc * B1 * cc * b - Asp * Math.max(-fy, Math.min(fy, 600 * (cc - dp) / cc));
    c = rootIn(F, 1, d); a = B1 * c; fs = 600 * (d - c) / c; fsp = Math.max(-fy, Math.min(fy, 600 * (c - dp) / c));
    esp = 0.003 * (c - dp) / c; et = 0.003 * (d - c) / c;
    D.eq(S`c = ${f3(c)}\ \text{mm},\qquad a = \beta_1 c = ${f3(a)}\ \text{mm}`);
    D.eq(S`f'_s = ${f3(fsp)}\ \text{MPa},\quad \varepsilon'_s = ${f6(esp)},\quad \varepsilon_t = ${f6(et)}`);
  }
  const phi = phiOf(fs, fy);
  D.step('Strength reduction factor');
  D.p(et >= 0.005 ? S`$\varepsilon_t = ${f6(et)} \ge 0.005$ → tension-controlled, $\phi = 0.90$.` : et <= ey ? S`$\varepsilon_t \le \varepsilon_y$ → compression-controlled, $\phi = 0.65$.` : S`Transition: $\phi = 0.65 + 0.25\,\dfrac{\varepsilon_t - \varepsilon_y}{0.005 - \varepsilon_y} = ${f3(phi)}$.`);
  D.step('Design moment capacity');
  const M1 = 0.85 * fc * a * b * (d - a / 2) / 1e6, M2 = Asp * fsp * (d - dp) / 1e6, Mn = M1 + M2;
  D.eq(S`M_{n1} = 0.85f'_c ab\left(d - \tfrac{a}{2}\right) = ${f3(M1)}\ \text{kN·m}`);
  D.eq(S`M_{n2} = A'_s f'_s(d - d') = ${f3(Asp)}(${f3(fsp)})(${g(d - dp)}) = ${f3(M2)}\ \text{kN·m}`);
  D.eq(S`M_n = ${f3(M1)} + ${f3(M2)} = ${f3(Mn)}\ \text{kN·m}`);
  D.eq(S`\phi M_n = ${f3(phi)}(${f3(Mn)}) = ${f3(phi * Mn)}\ \text{kN·m}`);
  D.a('(a)', S`$c = ${f3(c)}$ mm`);
  D.a('(b)', S`$\varepsilon'_s = ${f6(esp)}$ — ${esp >= ey ? 'compression steel yields' : 'compression steel does not yield'} ($\varepsilon_y = ${f6(ey)}$)`);
  D.a('(c)', S`$\varepsilon_t = ${f6(et)}$`);
  D.a('(d)', S`$\phi M_n = ${f3(phi * Mn)}$ kN·m ($\phi = ${f3(phi)}$)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 3.3.2 (εt taken at d, the centroid of the tension steel)');
  D.ref('NSCP 2015 Table 421.2.2 (φ)');
  return D.md();
}

/* =====================================================================
   CHAPTER 5 — shear (vertical stirrups)
   ===================================================================== */
function stirrups(v) {
  need(v, ['bw', 'd', 'fc', 'fyt', 'ds']);
  const { bw, d, fc, fyt, ds } = v; const legs = v.legs > 0 ? v.legs : 2;
  let Vu = v.Vu, sh = null;
  if (!(Vu > 0)) {
    const wD = v.wD > 0 ? v.wD : 0, wL = v.wL > 0 ? v.wL : 0, ln = v.ln > 0 ? v.ln : 0;
    if (!(wD + wL > 0 && ln > 0)) bad('Enter Vu, or the uniform loads wD, wL with the clear span ln.');
    const wu = 1.2 * wD + 1.6 * wL; sh = { wD, wL, ln, wu, Vs0: wu * ln / 2 }; Vu = wu * (ln / 2 - d / 1000);
  }
  const D = new Doc('Design of vertical stirrups', 5, '5.3');
  const sq = Math.sqrt(fc), Av = legs * Ab(ds);
  D.given([S`$b_w = ${g(bw)}$ mm, $d = ${g(d)}$ mm`, S`$f'_c = ${g(fc)}$ MPa, $f_{yt} = ${g(fyt)}$ MPa`, sh ? S`$w_D = ${g(sh.wD)}$ kN/m, $w_L = ${g(sh.wL)}$ kN/m, clear span $l_n = ${g(sh.ln)}$ m` : S`$V_u = ${g(Vu)}$ kN (at the critical section)`, S`Stirrups: ${legs} legs of ${g(ds)} mm → $A_v = ${legs}\cdot\tfrac{\pi}{4}(${g(ds)})^2 = ${f3(Av)}$ mm²`]);
  D.req(['Required stirrup spacing']);
  D.step('Factored shear at the critical section');
  if (sh) {
    D.eq(S`w_u = 1.2w_D + 1.6w_L = 1.2(${g(sh.wD)}) + 1.6(${g(sh.wL)}) = ${f3(sh.wu)}\ \text{kN/m}`);
    D.eq(S`V_{u,face} = \frac{w_u l_n}{2} = \frac{${f3(sh.wu)}(${g(sh.ln)})}{2} = ${f3(sh.Vs0)}\ \text{kN}`);
    D.eq(S`V_u = w_u\left(\frac{l_n}{2} - d\right) = ${f3(sh.wu)}\left(\frac{${g(sh.ln)}}{2} - ${g(d / 1000)}\right) = ${f3(Vu)}\ \text{kN}`);
    D.p('Critical section at $d$ from the face of support (NSCP 409.4.3.2).');
  } else D.p(S`$V_u = ${g(Vu)}$ kN (taken at $d$ from the face of support, NSCP 409.4.3).`);
  D.step('Shear strength provided by concrete, Vc');
  const Vc = sq * bw * d / 6 / 1000, phi = 0.75;
  D.eq(S`V_c = \tfrac{1}{6}\lambda\sqrt{f'_c}\,b_w d = \tfrac{1}{6}(1)\sqrt{${g(fc)}}(${g(bw)})(${g(d)}) = ${f3(Vc)}\ \text{kN}`);
  D.eq(S`\phi V_c = 0.75(${f3(Vc)}) = ${f3(phi * Vc)}\ \text{kN},\qquad \tfrac{1}{2}\phi V_c = ${f3(phi * Vc / 2)}\ \text{kN}`);
  const smaxA = Math.min(d / 2, 600), smaxB = Math.min(d / 4, 300);
  const sMinAv = Av * fyt / Math.max(0.062 * sq * bw, 0.35 * bw);
  if (Vu <= phi * Vc / 2) {
    D.ok(S`$V_u \le \tfrac{1}{2}\phi V_c$ → the section can carry the shear; stirrups are not required by analysis.`);
    D.a('(a)', 'No stirrups required by analysis');
  } else if (Vu <= phi * Vc) {
    D.ok(S`$\tfrac{1}{2}\phi V_c < V_u \le \phi V_c$ → provide minimum shear reinforcement (Step V).`);
    D.step('Minimum stirrups');
    D.eq(S`\frac{A_{v,min}}{s} = \max\left(0.062\sqrt{f'_c}\,\frac{b_w}{f_{yt}},\ 0.35\,\frac{b_w}{f_{yt}}\right) \;\Rightarrow\; s = \frac{A_v f_{yt}}{\max(0.062\sqrt{f'_c},\,0.35)\,b_w} = ${f3(sMinAv)}\ \text{mm}`);
    D.eq(S`s_{max} = \min\left(\tfrac{d}{2},\ 600\right) = ${f3(smaxA)}\ \text{mm}`);
    const s = Math.min(sMinAv, smaxA);
    D.a('(a)', S`$s = ${f3(s)}$ mm → use ${Math.floor(s / 10) * 10} mm o.c.`);
  } else {
    D.ok(S`$V_u > \phi V_c$ → stirrups are necessary.`);
    D.step('Shear strength to be provided by stirrups, Vs');
    const Vs = Vu / phi - Vc, lim = 2 / 3 * sq * bw * d / 1000, th = sq * bw * d / 3 / 1000;
    D.eq(S`V_s = \frac{V_u}{\phi} - V_c = \frac{${g(Vu)}}{0.75} - ${f3(Vc)} = ${f3(Vs)}\ \text{kN}`);
    D.eq(S`\tfrac{2}{3}\sqrt{f'_c}\,b_w d = ${f3(lim)}\ \text{kN}`);
    if (Vs > lim) { D.ok(S`$V_s > \tfrac{2}{3}\sqrt{f'_c}b_w d$ → adjust (enlarge) the beam section (NSCP 422.5.1.2).`); D.a('(a)', 'Section is too small for this shear — enlarge the beam'); D.ref('Castro, Simplified RCD 2nd ed., Sec. 5.3'); return D.md(); }
    D.ok(S`$V_s \le \tfrac{2}{3}\sqrt{f'_c}b_w d$ → section is adequate.`);
    D.step('Spacing of stirrups');
    const s = Av * fyt * d / (Vs * 1000), smax = Vs <= th ? smaxA : smaxB;
    D.eq(S`s = \frac{A_v f_{yt} d}{V_s} = \frac{${f3(Av)}(${g(fyt)})(${g(d)})}{${f3(Vs)}\times10^3} = ${f3(s)}\ \text{mm}`);
    D.eq(S`\tfrac{1}{3}\sqrt{f'_c}\,b_w d = ${f3(th)}\ \text{kN} \Rightarrow s_{max} = ${Vs <= th ? S`\min\left(\tfrac{d}{2}, 600\right)` : S`\min\left(\tfrac{d}{4}, 300\right)`} = ${f3(smax)}\ \text{mm}`);
    D.eq(S`\text{Minimum } A_v\text{ governs } s \le \frac{A_v f_{yt}}{\max(0.062\sqrt{f'_c},\,0.35)\,b_w} = ${f3(sMinAv)}\ \text{mm}`);
    const sf = Math.min(s, smax, sMinAv);
    D.a('(a)', S`$s = ${f3(sf)}$ mm → use ${Math.floor(sf / 10) * 10} mm o.c.`);
  }
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 5.2 and 5.3 (steps in vertical stirrup design)');
  D.ref('NSCP 2015 Sec. 422.5.5.1 (Vc), 422.5.10.5.3 (Vs), Table 409.7.6.2.2 (s max), Table 409.6.3.3 (Av,min)');
  return D.md();
}

/* =====================================================================
   CHAPTER 6 — torsion
   ===================================================================== */
function torsion(v) {
  need(v, ['b', 'h', 'd', 'cover', 'ds', 'fc', 'fy', 'fyt', 'Tu']);
  const { b, h, d, cover, ds, fc, fy, fyt, Tu } = v; const Vu = v.Vu > 0 ? v.Vu : 0;
  const D = new Doc('Torsion design of a rectangular beam', 6, '6.2');
  const sq = Math.sqrt(fc), phi = 0.75;
  D.given([S`$b = ${g(b)}$ mm, $h = ${g(h)}$ mm, $d = ${g(d)}$ mm, clear cover $= ${g(cover)}$ mm, stirrup $= ${g(ds)}$ mm`, S`$f'_c = ${g(fc)}$ MPa, $f_y = ${g(fy)}$ MPa, $f_{yt} = ${g(fyt)}$ MPa`, S`$T_u = ${g(Tu)}$ kN·m, $V_u = ${g(Vu)}$ kN`]);
  D.req(['Check if torsion may be neglected', 'Adequacy of section, stirrup spacing and longitudinal torsion steel']);
  D.step('Threshold torsion');
  const Acp = b * h, pcp = 2 * (b + h), Tth = sq * Acp * Acp / pcp / 12 / 1e6;
  D.eq(S`A_{cp} = bh = ${g(Acp)}\ \text{mm}^2,\qquad p_{cp} = 2(b + h) = ${g(pcp)}\ \text{mm}`);
  D.eq(S`T_{th} = \tfrac{1}{12}\lambda\sqrt{f'_c}\left(\frac{A_{cp}^2}{p_{cp}}\right) = \tfrac{1}{12}\sqrt{${g(fc)}}\left(\frac{${g(Acp)}^2}{${g(pcp)}}\right) = ${f3(Tth)}\ \text{kN·m},\quad \phi T_{th} = ${f3(phi * Tth)}\ \text{kN·m}`);
  if (Tu < phi * Tth) { D.ok(S`$T_u < \phi T_{th}$ → torsion may be neglected (NSCP 422.7.1.1).`); D.a('(a)', 'Torsion may be neglected'); D.ref('Castro, Simplified RCD 2nd ed., Sec. 6.2.1'); D.ref('NSCP 2015 Sec. 422.7.4.1'); return D.md(); }
  D.ok(S`$T_u \ge \phi T_{th}$ → torsion must be considered.`);
  D.step('Section properties of the closed stirrup');
  const x1 = b - 2 * cover - ds, y1 = h - 2 * cover - ds, Aoh = x1 * y1, ph = 2 * (x1 + y1), Ao = 0.85 * Aoh;
  D.eq(S`x_1 = b - 2(\text{cover}) - d_s = ${f3(x1)},\quad y_1 = ${f3(y1)}\ \text{mm}`);
  D.eq(S`A_{oh} = x_1 y_1 = ${f3(Aoh)}\ \text{mm}^2,\quad p_h = 2(x_1 + y_1) = ${f3(ph)}\ \text{mm},\quad A_o = 0.85A_{oh} = ${f3(Ao)}\ \text{mm}^2`);
  D.step('Check cross-sectional limits');
  const Vc = sq * b * d / 6 / 1000;
  const lhs = Math.sqrt((Vu * 1000 / (b * d)) ** 2 + (Tu * 1e6 * ph / (1.7 * Aoh * Aoh)) ** 2), rhs = phi * (Vc * 1000 / (b * d) + 0.66 * sq);
  D.eq(S`V_c = \tfrac{1}{6}\sqrt{f'_c}\,b d = ${f3(Vc)}\ \text{kN}`);
  D.eq(S`\sqrt{\left(\frac{V_u}{b_w d}\right)^2 + \left(\frac{T_u p_h}{1.7A_{oh}^2}\right)^2} = ${f3(lhs)}\ \text{MPa}\quad\text{vs}\quad \phi\left(\frac{V_c}{b_w d} + 0.66\sqrt{f'_c}\right) = ${f3(rhs)}\ \text{MPa}`);
  if (lhs > rhs) { D.ok('The section is too small — enlarge it (NSCP 422.7.7.1).'); D.a('(a)', 'Section is inadequate for combined shear and torsion'); D.ref('Castro, Simplified RCD 2nd ed., Sec. 6.2.2'); return D.md(); }
  D.ok('Section is adequate.');
  D.step('Transverse reinforcement');
  const Ats = Tu * 1e6 / (phi * 2 * Ao * fyt), Avs = Math.max(0, (Vu / phi - Vc) * 1000 / (fyt * d));
  D.eq(S`\frac{A_t}{s} = \frac{T_u}{\phi\,2A_o f_{yt}\cot\theta} = \frac{${g(Tu)}\times10^6}{0.75(2)(${f3(Ao)})(${g(fyt)})(1)} = ${f5(Ats)}\ \text{mm}^2/\text{mm per leg}`);
  D.eq(S`\frac{A_v}{s} = \frac{V_u/\phi - V_c}{f_{yt} d} = ${f5(Avs)}\ \text{mm}^2/\text{mm}`);
  const tot = Avs + 2 * Ats, minT = Math.max(0.062 * sq * b / fyt, 0.35 * b / fyt), use = Math.max(tot, minT);
  D.eq(S`\frac{A_v + 2A_t}{s} = ${f5(tot)};\quad \text{min} = \max\left(0.062\sqrt{f'_c}\tfrac{b_w}{f_{yt}},\ 0.35\tfrac{b_w}{f_{yt}}\right) = ${f5(minT)}`);
  const s = 2 * Ab(ds) / use, smax = Math.min(ph / 8, 300, Math.min(d / 2, 600));
  D.eq(S`s = \frac{2\cdot\tfrac{\pi}{4}(${g(ds)})^2}{${f5(use)}} = ${f3(s)}\ \text{mm};\quad s_{max} = \min\left(\tfrac{p_h}{8},\ 300,\ \tfrac{d}{2}\right) = ${f3(smax)}\ \text{mm}`);
  const sf = Math.min(s, smax);
  D.step('Longitudinal torsion reinforcement');
  const Al = Ats * ph * fyt / fy, AtsMin = Math.max(Ats, 0.175 * b / fyt), Almin = 0.42 * sq * Acp / fy - AtsMin * ph * fyt / fy, AlF = Math.max(Al, Almin);
  D.eq(S`A_l = \frac{A_t}{s}p_h\frac{f_{yt}}{f_y}\cot^2\theta = ${f5(Ats)}(${f3(ph)})\frac{${g(fyt)}}{${g(fy)}} = ${f3(Al)}\ \text{mm}^2`);
  D.eq(S`A_{l,min} = \frac{0.42\sqrt{f'_c}A_{cp}}{f_y} - \frac{A_t}{s}p_h\frac{f_{yt}}{f_y} = ${f3(Almin)}\ \text{mm}^2`);
  D.a('(a)', S`Closed stirrups at $s = ${f3(sf)}$ mm → use ${Math.floor(sf / 10) * 10} mm o.c.`);
  D.a('(b)', S`Longitudinal torsion steel $A_l = ${f3(AlF)}\ \text{mm}^2$ (distributed around the perimeter, in addition to flexural steel)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 6.2.1–6.2.5');
  D.ref('NSCP 2015 Sec. 422.7.4.1, 422.7.6.1, 422.7.7.1, 409.6.4, 409.7.6.3.3');
  return D.md();
}

/* =====================================================================
   CHAPTER 7 — short columns
   ===================================================================== */
function axialColumn(v) {
  need(v, ['fc', 'fy', 'nb', 'db']);
  const { fc, fy, nb, db } = v; const spiral = v.type === 'spiral';
  const circ = v.shape === 'circular';
  if (circ) need(v, ['D']); else need(v, ['b', 'h']);
  const Ag = circ ? Math.PI / 4 * v.D ** 2 : v.b * v.h, Ast = nb * Ab(db);
  const D = new Doc(`Axial load capacity of a ${spiral ? 'spiral' : 'tied'} column`, 7, '7.2');
  D.given([circ ? S`Circular column, $D = ${g(v.D)}$ mm` : S`$b = ${g(v.b)}$ mm, $h = ${g(v.h)}$ mm`, S`$f'_c = ${g(fc)}$ MPa, $f_y = ${g(fy)}$ MPa`, S`${g(nb)} – ${g(db)} mm bars`].concat(v.Pu > 0 ? [S`$P_u = ${g(v.Pu)}$ kN`] : []));
  D.req(['Steel ratio check and design axial capacity φPn,max'].concat(v.Pu > 0 ? ['Adequacy for Pu'] : []));
  D.step('Gross area, steel area and steel ratio');
  const rho = Ast / Ag;
  D.eq(S`A_g = ${circ ? S`\tfrac{\pi}{4}(${g(v.D)})^2` : S`${g(v.b)}(${g(v.h)})`} = ${f3(Ag)}\ \text{mm}^2,\qquad A_{st} = ${g(nb)}\cdot\tfrac{\pi}{4}(${g(db)})^2 = ${f3(Ast)}\ \text{mm}^2`);
  D.eq(S`\rho_g = \frac{A_{st}}{A_g} = ${f5(rho)}`);
  D.ok(rho < 0.01 ? S`$\rho_g < 0.01$ → below the minimum (NSCP 410.6.1.1).` : rho > 0.08 ? S`$\rho_g > 0.08$ → exceeds the maximum (NSCP 410.6.1.1).` : S`$0.01 \le \rho_g \le 0.08$ → OK (NSCP 410.6.1.1).`);
  const minBars = spiral ? 6 : 4; if (nb < minBars) D.warn(`At least ${minBars} bars are required for a ${spiral ? 'spiral' : 'tied'} column (NSCP 410.7.3.1).`);
  D.step('Design axial strength');
  const Pn = (0.85 * fc * (Ag - Ast) + fy * Ast) / 1000, phi = spiral ? 0.75 : 0.65, k = spiral ? 0.85 : 0.80, P = phi * k * Pn;
  D.eq(S`P_n = 0.85f'_c(A_g - A_{st}) + f_y A_{st} = 0.85(${g(fc)})(${f3(Ag)} - ${f3(Ast)}) + ${g(fy)}(${f3(Ast)}) = ${f3(Pn)}\ \text{kN}`);
  D.eq(S`\phi P_{n,max} = \phi(${k.toFixed(2)})P_n = ${phi}(${k.toFixed(2)})(${f3(Pn)}) = ${f3(P)}\ \text{kN}`);
  D.a('(a)', S`$\rho_g = ${f5(rho)}$`);
  D.a('(b)', S`$\phi P_{n,max} = ${f3(P)}$ kN`);
  if (v.Pu > 0) { const ok = P >= v.Pu; D.ok(ok ? S`$\phi P_{n,max} \ge P_u = ${g(v.Pu)}$ kN → adequate.` : S`$\phi P_{n,max} < P_u = ${g(v.Pu)}$ kN → not adequate.`); D.a('(c)', ok ? 'Column is adequate for Pu' : 'Column is NOT adequate for Pu'); }
  if (!spiral) {
    D.step('Lateral ties');
    const dt = db <= 32 ? 10 : 12, smin = Math.min(16 * db, 48 * dt, circ ? v.D : Math.min(v.b, v.h));
    D.eq(S`\text{Tie size } ${dt}\text{ mm};\quad s \le \min(16d_b,\ 48d_t,\ \text{least dimension}) = \min(${g(16 * db)},\ ${g(48 * dt)},\ ${g(circ ? v.D : Math.min(v.b, v.h))}) = ${g(smin)}\ \text{mm}`);
    D.a('(d)', S`${dt} mm ties at ${g(smin)} mm o.c. maximum`);
  }
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 7.2.1–7.2.4');
  D.ref('NSCP 2015 Sec. 410.6.1.1, 410.7.3.1, 425.7.2, Table 421.2.2');
  return D.md();
}

function parseLayers(s) { return String(s || '').split(/[,\s]+/).map(Number).filter(x => x > 0); }
function eccentricColumn(v) {
  need(v, ['b', 'h', 'dp', 'fc', 'fy', 'db', 'e']);
  const { b, h, dp, fc, fy, db, e } = v; const rows = parseLayers(v.layers);
  if (rows.length < 2) bad('Enter bars per row from the compression face, e.g. "3, 2, 3".');
  const B1 = beta1(fc), Ab1 = Ab(db), n = rows.length;
  const y = rows.map((_, i) => dp + (h - 2 * dp) * i / (n - 1)), As = rows.map(k => k * Ab1);
  const Ast = As.reduce((s, x) => s + x, 0);
  // plastic centroid from compression face
  const P0 = 0.85 * fc * b * h + fy * Ast;
  const pc = (0.85 * fc * b * h * h / 2 + fy * As.reduce((s, A, i) => s + A * y[i], 0)) / P0;
  const D = new Doc('Eccentrically loaded short column (strain compatibility)', 7, '7.3.1');
  D.given([S`$b = ${g(b)}$ mm, $h = ${g(h)}$ mm (bending along $h$), cover to bar centre $d' = ${g(dp)}$ mm`, S`$f'_c = ${g(fc)}$ MPa → $\beta_1 = ${f3(B1)}$, $f_y = ${g(fy)}$ MPa`, S`Bars per row from the compression face: ${rows.join(', ')} (${g(db)} mm, $A_b = ${f3(Ab1)}$ mm²)`, S`Eccentricity from the plastic centroid $e = ${g(e)}$ mm`]);
  D.req(['Nominal and design axial load Pn, φPn and moment φMn']);
  D.step('Plastic centroid');
  D.p(S`Row depths from the compression face: ${y.map((yy, i) => S`$y_${i + 1} = ${f3(yy)}$`).join(', ')} mm.`);
  D.eq(S`\bar{x} = \frac{0.85f'_c bh\,(h/2) + \sum A_{si} f_y y_i}{0.85f'_c bh + f_y A_{st}} = ${f3(pc)}\ \text{mm from the compression face}`);
  const state = c => {
    const a = Math.min(B1 * c, h), Cc = 0.85 * fc * a * b;
    const fs = y.map(yy => Math.max(-fy, Math.min(fy, 600 * (c - yy) / c)));
    const F = fs.map((f, i) => f * As[i]);
    const Pn = Cc + F.reduce((s, x) => s + x, 0);
    const M = Cc * (pc - a / 2) + F.reduce((s, x, i) => s + x * (pc - y[i]), 0);
    return { a, Cc, fs, F, Pn, M };
  };
  D.step('Solve for c by strain compatibility (ΣM about the plastic centroid = Pn·e)');
  D.eq(S`f_{si} = 600\,\frac{c - y_i}{c}\ (\le f_y,\ +\text{compression}),\quad C_c = 0.85f'_c a b,\ a = \beta_1 c`);
  D.eq(S`P_n = C_c + \sum A_{si}f_{si},\qquad P_n e = C_c\left(\bar{x} - \tfrac{a}{2}\right) + \sum A_{si}f_{si}(\bar{x} - y_i)`);
  const c = rootIn(cc => { const s = state(cc); return s.M - s.Pn * e; }, 1, 5 * h, 6000);
  if (!Number.isFinite(c)) bad('Could not find equilibrium for this eccentricity. Check the inputs.');
  const s = state(c);
  D.p(S`Solving: $c = ${f3(c)}$ mm, $a = ${f3(s.a)}$ mm.`);
  D.p('| Row | Bars | yᵢ (mm) | fsᵢ (MPa) | Force (kN) |\n|---|---|---|---|---|\n' + rows.map((k, i) => `| ${i + 1} | ${k} | ${f3(y[i])} | ${f3(s.fs[i])} ${s.fs[i] >= 0 ? 'C' : 'T'} | ${f3(s.F[i] / 1000)} |`).join('\n'));
  D.eq(S`C_c = 0.85(${g(fc)})(${f3(s.a)})(${g(b)}) = ${f3(s.Cc / 1000)}\ \text{kN}`);
  const Pn = s.Pn / 1000, Mn = Pn * e / 1000;
  D.eq(S`P_n = ${f3(Pn)}\ \text{kN},\qquad M_n = P_n e = ${f3(Mn)}\ \text{kN·m}`);
  D.step('Strength reduction factor');
  const dt = y[n - 1], fst = 600 * (dt - c) / c, phi = phiOf(fst, fy);
  D.eq(S`f_s\text{ (extreme tension row)} = 600\,\frac{${f3(dt)} - ${f3(c)}}{${f3(c)}} = ${f3(fst)}\ \text{MPa} \Rightarrow \phi = ${f3(phi)}`);
  const Pmax = 0.65 * 0.8 * (0.85 * fc * (b * h - Ast) + fy * Ast) / 1000;
  let P = phi * Pn; const capped = P > Pmax; if (capped) P = Pmax;
  D.eq(S`\phi P_n = ${f3(phi)}(${f3(Pn)}) = ${f3(phi * Pn)}\ \text{kN}${capped ? S` > \phi P_{n,max} = ${f3(Pmax)} \Rightarrow \phi P_n = ${f3(Pmax)}` : ''}`);
  D.step('Balanced condition (for reference)');
  const cb = 600 * dt / (600 + fy), sb = state(cb), eb = sb.M / sb.Pn;
  D.eq(S`c_b = \frac{600d}{600 + f_y} = ${f3(cb)}\ \text{mm},\quad P_b = ${f3(sb.Pn / 1000)}\ \text{kN},\quad M_b = ${f3(sb.M / 1e6)}\ \text{kN·m},\quad e_b = ${f3(eb)}\ \text{mm}`);
  D.ok(e < eb ? S`$e < e_b$ → compression controls.` : S`$e > e_b$ → tension controls.`);
  D.a('(a)', S`$P_n = ${f3(Pn)}$ kN, $M_n = ${f3(Mn)}$ kN·m`);
  D.a('(b)', S`$\phi P_n = ${f3(P)}$ kN, $\phi M_n = ${f3(P * e / 1000)}$ kN·m ($\phi = ${f3(phi)}$)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 7.3.1–7.3.3 (the book takes steel forces as $A_s f_s$ without deducting displaced concrete)');
  D.ref('NSCP 2015 Table 421.2.2 (φ), Sec. 422.4 (axial strength)');
  return D.md();
}

/* =====================================================================
   CHAPTER 8 — slender columns, nonsway moment magnification
   ===================================================================== */
function slenderNonsway(v) {
  need(v, ['b', 'h', 'Lu', 'k', 'fc', 'Pu', 'M2']);
  const { b, h, Lu, k, fc, Pu } = v; const M1a = Math.abs(v.M1 || 0), M2 = Math.abs(v.M2);
  const single = v.curv !== 'double';
  const r12 = (single ? -1 : 1) * M1a / M2;
  const bdns = v.bdns >= 0 ? v.bdns : 0.6;
  const D = new Doc('Slender column in a nonsway frame (moment magnification)', 8, '8.4.2');
  D.given([S`$b = ${g(b)}$ mm, $h = ${g(h)}$ mm (in the direction considered)`, S`$L_u = ${g(Lu)}$ mm, $k = ${g(k)}$, $f'_c = ${g(fc)}$ MPa`, S`$P_u = ${g(Pu)}$ kN, $M_1 = ${g(M1a)}$ kN·m, $M_2 = ${g(M2)}$ kN·m, ${single ? 'single' : 'double'} curvature`, S`$\beta_{dns} = ${g(bdns)}$`, v.trans === 'yes' ? 'Transverse load between supports' : 'No transverse load between supports']);
  D.req(['Check slenderness', 'Magnified design moment Mc']);
  D.step('Slenderness ratio');
  const r = 0.3 * h, sr = k * Lu / r, lim = Math.min(34 + 12 * r12, 40);
  D.eq(S`r = 0.30h = ${f3(r)}\ \text{mm},\qquad \frac{kL_u}{r} = \frac{${g(k)}(${g(Lu)})}{${f3(r)}} = ${f3(sr)}`);
  D.eq(S`\frac{M_1}{M_2} = ${f3(r12)}\ (${single ? '-\\text{ single curvature}' : '+\\text{ double curvature}'});\quad 34 + 12\frac{M_1}{M_2} = ${f3(34 + 12 * r12)} \le 40 \Rightarrow \text{limit} = ${f3(lim)}`);
  if (sr <= lim) { D.ok(S`$kL_u/r \le ${f3(lim)}$ → slenderness may be neglected; design as a short column with $M_c = M_2$.`); D.a('(a)', S`Short column; $M_c = ${g(M2)}$ kN·m`); D.ref('Castro, Simplified RCD 2nd ed., Sec. 8.2'); D.ref('NSCP 2015 Sec. 406.2.5'); return D.md(); }
  D.ok(S`$kL_u/r > ${f3(lim)}$ → slender; magnify the moment.`);
  D.step('Critical buckling load');
  const Ec = 4700 * Math.sqrt(fc), Ig = b * h ** 3 / 12, EI = 0.4 * Ec * Ig / (1 + bdns), Pc = Math.PI ** 2 * EI / (k * Lu) ** 2 / 1000;
  D.eq(S`E_c = 4700\sqrt{f'_c} = ${f3(Ec)}\ \text{MPa},\qquad I_g = \frac{bh^3}{12} = ${g(Ig)}\ \text{mm}^4`);
  D.eq(S`(EI)_{eff} = \frac{0.4E_c I_g}{1 + \beta_{dns}} = ${(EI).toExponential(4).replace('e+', '\\times10^{') + '}'}\ \text{N·mm}^2`);
  D.eq(S`P_c = \frac{\pi^2 (EI)_{eff}}{(kL_u)^2} = ${f3(Pc)}\ \text{kN}`);
  D.step('Moment magnifier');
  const Cm = v.trans === 'yes' ? 1 : 0.6 + 0.4 * r12;
  const M2min = Pu * (15 + 0.03 * h) / 1000;
  const useCm = (M2min > M2 && v.trans !== 'yes') ? Cm : Cm;
  const dl = Math.max(1, useCm / (1 - Pu / (0.75 * Pc)));
  D.eq(v.trans === 'yes' ? S`C_m = 1.0\ (\text{transverse load})` : S`C_m = 0.6 + 0.4\frac{M_1}{M_2} = 0.6 + 0.4(${f3(r12)}) = ${f3(Cm)}`);
  if (Pu >= 0.75 * Pc) { D.ok(S`$P_u \ge 0.75P_c$ → the column is unstable; enlarge the section.`); D.a('(a)', 'Column is unstable (Pu ≥ 0.75Pc)'); return D.md(); }
  D.eq(S`\delta = \frac{C_m}{1 - \dfrac{P_u}{0.75P_c}} = \frac{${f3(Cm)}}{1 - \dfrac{${g(Pu)}}{0.75(${f3(Pc)})}} = ${f3(useCm / (1 - Pu / (0.75 * Pc)))} ${useCm / (1 - Pu / (0.75 * Pc)) < 1 ? '\\Rightarrow \\delta = 1.0' : ''}`);
  D.eq(S`M_{2,min} = P_u(15 + 0.03h) = ${g(Pu)}(15 + 0.03(${g(h)}))/1000 = ${f3(M2min)}\ \text{kN·m}`);
  const M2u = Math.max(M2, M2min), Mc = dl * M2u;
  D.eq(S`M_c = \delta M_2 = ${f3(dl)}(${f3(M2u)}) = ${f3(Mc)}\ \text{kN·m}`);
  D.a('(a)', S`$kL_u/r = ${f3(sr)}$ → slender`);
  D.a('(b)', S`$\delta = ${f3(dl)}$, $M_c = ${f3(Mc)}$ kN·m (design with $P_u = ${g(Pu)}$ kN)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 8.2 and 8.4.2');
  D.ref('NSCP 2015 Sec. 406.2.5, 406.6.4.4.2, 406.6.4.4.4, 406.6.4.5');
  return D.md();
}

/* =====================================================================
   CHAPTER 10 — development length and splices
   ===================================================================== */
function development(v) {
  need(v, ['db', 'fc', 'fy']);
  const { db, fc, fy } = v; const sq = Math.sqrt(fc);
  const lam = v.lw === 'yes' ? 0.75 : 1.0, pt = v.top === 'yes' ? 1.3 : 1.0, pe = v.epoxy === 'a' ? 1.5 : v.epoxy === 'b' ? 1.2 : 1.0;
  const pte = Math.min(pt * pe, 1.7), ps = db <= 20 ? 0.8 : 1.0;
  const ratio = v.Asreq > 0 && v.Asprov > 0 ? Math.min(1, v.Asreq / v.Asprov) : 1;
  const D = new Doc('Development length and lap splices', 10, '10.2–10.4');
  D.given([S`$d_b = ${g(db)}$ mm, $f'_c = ${g(fc)}$ MPa, $f_y = ${g(fy)}$ MPa`, S`$\lambda = ${lam}$, $\psi_t = ${pt}$ (${v.top === 'yes' ? 'top bar' : 'not a top bar'}), $\psi_e = ${pe}$, $\psi_s = ${ps}$`, v.method === 'general' ? S`General equation: $c_b = ${g(v.cb)}$ mm, $K_{tr} = ${g(v.Ktr || 0)}$` : (v.case === 'other' ? 'Simplified equation, other cases' : 'Simplified equation, Case 1/2 (adequate spacing and cover)')].concat(ratio < 1 ? [S`$A_{s,req}/A_{s,prov} = ${f3(ratio)}$`] : []));
  D.req(['Ld (tension), Ldh (standard hook), Ldc (compression), tension and compression lap splices']);
  D.step('Development length in tension, Ld');
  let Ld;
  if (v.method === 'general') {
    need(v, ['cb']);
    const conf = Math.min(2.5, (v.cb + (v.Ktr || 0)) / db);
    Ld = fy / (1.1 * lam * sq) * (pte * ps / conf) * db;
    D.eq(S`\frac{c_b + K_{tr}}{d_b} = \frac{${g(v.cb)} + ${g(v.Ktr || 0)}}{${g(db)}} = ${f3((v.cb + (v.Ktr || 0)) / db)} ${(v.cb + (v.Ktr || 0)) / db > 2.5 ? '\\Rightarrow 2.5' : ''}`);
    D.eq(S`L_d = \frac{f_y}{1.1\lambda\sqrt{f'_c}}\cdot\frac{\psi_t\psi_e\psi_s}{\left(\frac{c_b + K_{tr}}{d_b}\right)}d_b = \frac{${g(fy)}}{1.1(${lam})\sqrt{${g(fc)}}}\cdot\frac{${f3(pte)}(${ps})}{${f3(conf)}}(${g(db)}) = ${f3(Ld)}\ \text{mm}`);
  } else {
    const k = v.case === 'other' ? (db <= 20 ? 1.4 : 1.1) : (db <= 20 ? 2.1 : 1.7);
    Ld = fy * pte / (k * lam * sq) * db;
    D.eq(S`L_d = \frac{f_y\psi_t\psi_e}{${k}\lambda\sqrt{f'_c}}d_b = \frac{${g(fy)}(${f3(pte)})}{${k}(${lam})\sqrt{${g(fc)}}}(${g(db)}) = ${f3(Ld)}\ \text{mm}`);
  }
  let Ldr = Ld * ratio;
  if (ratio < 1) D.eq(S`\text{Excess reinforcement: } L_d = ${f3(Ld)}(${f3(ratio)}) = ${f3(Ldr)}\ \text{mm}`);
  const LdF = Math.max(Ldr, 300);
  D.ok(S`$L_d = ${f3(LdF)}$ mm ${Ldr < 300 ? '(minimum 300 mm governs)' : '(≥ 300 mm, OK)'}.`);
  D.step('Standard hook in tension, Ldh');
  const pc = v.hookcover === 'yes' ? 0.7 : 1.0, pr = v.hookconf === 'yes' ? 0.8 : 1.0;
  const pe2 = v.epoxy === 'none' || !v.epoxy ? 1.0 : 1.2;
  const L1 = 0.24 * fy * pe2 * pc * pr / (lam * sq) * db * ratio, Ldh = Math.max(L1, 8 * db, 150);
  D.eq(S`L_{dh} = \max\left(\frac{0.24f_y\psi_e\psi_c\psi_r}{\lambda\sqrt{f'_c}}d_b,\ 8d_b,\ 150\right) = \max(${f3(L1)},\ ${g(8 * db)},\ 150) = ${f3(Ldh)}\ \text{mm}`);
  D.step('Development length in compression, Ldc');
  const c1 = 0.24 * fy / (lam * sq) * db, c2 = 0.043 * fy * db, Ldc = Math.max(Math.max(c1, c2) * ratio, 200);
  D.eq(S`L_{dc} = \max\left(\frac{0.24f_y}{\lambda\sqrt{f'_c}}d_b,\ 0.043f_y d_b\right) = \max(${f3(c1)},\ ${f3(c2)})${ratio < 1 ? S`\times${f3(ratio)}` : ''} \Rightarrow ${f3(Ldc)}\ \text{mm}\ (\ge 200)`);
  D.step('Lap splices');
  const LdNoRatio = Math.max(Ld, 300), lA = Math.max(LdNoRatio, 300), lB = Math.max(1.3 * LdNoRatio, 300);
  const lc0 = fy <= 420 ? 0.071 * fy * db : (0.13 * fy - 24) * db, lc = Math.max(lc0 * (fc < 21 ? 4 / 3 : 1), 300);
  D.eq(S`\text{Tension: Class A} = 1.0L_d = ${f3(lA)}\ \text{mm},\quad \text{Class B} = 1.3L_d = ${f3(lB)}\ \text{mm}\ (\ge 300)`);
  D.eq(S`\text{Compression: } ${fy <= 420 ? S`0.071f_y d_b` : S`(0.13f_y - 24)d_b`} = ${f3(lc0)}${fc < 21 ? S`\times\tfrac{4}{3}` : ''} \Rightarrow ${f3(lc)}\ \text{mm}\ (\ge 300)`);
  D.a('(a)', S`$L_d = ${f3(LdF)}$ mm`);
  D.a('(b)', S`$L_{dh} = ${f3(Ldh)}$ mm`);
  D.a('(c)', S`$L_{dc} = ${f3(Ldc)}$ mm`);
  D.a('(d)', S`Tension lap: Class A ${f3(lA)} mm, Class B ${f3(lB)} mm; compression lap ${f3(lc)} mm`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 10.2.1–10.2.5 and 10.4');
  D.ref('NSCP 2015 Sec. 425.4.2, 425.4.3, 425.4.9, 425.4.10, 425.5');
  return D.md();
}

/* =====================================================================
   CHAPTER 11 — one-way slab design (1 m strip)
   ===================================================================== */
const SUP = { ss: ['Simply supported', 20, 8], one: ['One end continuous', 24, 0], both: ['Both ends continuous', 28, 0], cant: ['Cantilever', 10, 2] };
function oneWaySlab(v) {
  need(v, ['L', 'fc', 'fy', 'LL', 'db']);
  const { L, fc, fy, db } = v; const SDL = v.SDL > 0 ? v.SDL : 0, LL = v.LL, cover = v.cover > 0 ? v.cover : 20;
  const sup = SUP[v.sup] || SUP.ss, coef = v.coef > 0 ? v.coef : sup[2] || 8;
  const B1 = beta1(fc), fac = fy === 420 ? 1 : 0.4 + fy / 700;
  const D = new Doc('Design of a one-way slab', 11, '11.4');
  D.given([S`Span $L = ${g(L)}$ m, ${sup[0].toLowerCase()}`, S`$f'_c = ${g(fc)}$ MPa, $f_y = ${g(fy)}$ MPa`, S`Superimposed dead load $= ${g(SDL)}$ kPa, live load $= ${g(LL)}$ kPa`, S`Main bars $${g(db)}$ mm, clear cover $${g(cover)}$ mm, $M_u = w_u L^2/${g(coef)}$`, S`Unit weight of concrete $= 23.54$ kN/m³`]);
  D.req(['Slab thickness, main bar spacing and temperature bar spacing']);
  D.step('Minimum slab thickness (Table 407.3.1.1)');
  const hmin = L * 1000 / sup[1] * fac; let h = v.h > 0 ? v.h : Math.ceil(hmin / 10) * 10;
  D.eq(S`h_{min} = \frac{L}{${sup[1]}}${fac !== 1 ? S`\left(0.4 + \frac{f_y}{700}\right)` : ''} = \frac{${g(L * 1000)}}{${sup[1]}}${fac !== 1 ? S`(${f3(fac)})` : ''} = ${f3(hmin)}\ \text{mm}\ \Rightarrow\ \text{use } h = ${g(h)}\ \text{mm}`);
  if (h < hmin) D.warn('The given h is less than the minimum; deflections must be computed (NSCP 407.3.2).');
  D.step('Effective depth');
  const d = h - cover - db / 2;
  D.eq(S`d = h - \text{cover} - \frac{d_b}{2} = ${g(h)} - ${g(cover)} - \frac{${g(db)}}{2} = ${f3(d)}\ \text{mm}`);
  D.step('Factored moment (1 m strip)');
  const wD = 23.54 * h / 1000 + SDL, wu = 1.2 * wD + 1.6 * LL, Mu = wu * L * L / coef;
  D.eq(S`w_D = 23.54(${g(h / 1000)}) + ${g(SDL)} = ${f3(wD)}\ \text{kPa},\qquad w_u = 1.2(${f3(wD)}) + 1.6(${g(LL)}) = ${f3(wu)}\ \text{kN/m}`);
  D.eq(S`M_u = \frac{w_u L^2}{${g(coef)}} = \frac{${f3(wu)}(${g(L)})^2}{${g(coef)}} = ${f3(Mu)}\ \text{kN·m}`);
  D.step('Check if the thickness is adequate (φ = 0.90)');
  const K = 0.9 * 0.85 * fc * B1 * (3 / 7) * 1000 * (1 - 3 / 14 * B1), dreq = Math.sqrt(Mu * 1e6 / K);
  D.eq(S`M_u = \phi(0.85f'_c)\beta_1\tfrac{3}{7}\,b\,d^2\left(1 - \tfrac{3}{14}\beta_1\right) \Rightarrow d_{req} = ${f3(dreq)}\ \text{mm}`);
  D.ok(d >= dreq ? S`$d = ${f3(d)} \ge d_{req}$ → thickness is adequate.` : S`$d = ${f3(d)} < d_{req}$ → increase $h$.`);
  D.step('Solve for As');
  const Rn = Mu * 1e6 / (0.9 * 1000 * d * d); let rho = 0.85 * fc / fy * (1 - Math.sqrt(1 - 2 * Rn / (0.85 * fc)));
  let As = rho * 1000 * d;
  D.eq(S`R_n = \frac{M_u}{\phi b d^2} = \frac{${f3(Mu)}\times10^6}{0.90(1000)(${f3(d)})^2} = ${f3(Rn)}\ \text{MPa},\quad \rho = ${f5(rho)},\quad A_s = ${f3(As)}\ \text{mm}^2/\text{m}`);
  const rt = fy < 420 ? 0.002 : Math.max(0.0018 * 420 / fy, 0.0014), Amin = rt * 1000 * h;
  D.eq(S`A_{s,min} = ${f5(rt)}\,bh = ${f5(rt)}(1000)(${g(h)}) = ${f3(Amin)}\ \text{mm}^2/\text{m}\ (\text{NSCP Table 407.6.1.1})`);
  if (As < Amin) { As = Amin; D.ok('Use As,min.'); }
  D.step('Spacing of main bars');
  const s = 1000 * Ab(db) / As, smax = Math.min(3 * h, 450), sm = Math.min(s, smax);
  D.eq(S`s = \frac{1000\,A_b}{A_s} = \frac{1000(\tfrac{\pi}{4})(${g(db)})^2}{${f3(As)}} = ${f3(s)}\ \text{mm};\quad s_{max} = \min(3h,\ 450) = ${g(smax)}\ \text{mm}`);
  D.step('Temperature and shrinkage bars');
  const dt = v.dbt > 0 ? v.dbt : 10, st = 1000 * Ab(dt) / Amin, stmax = Math.min(5 * h, 450), stf = Math.min(st, stmax);
  D.eq(S`A_{st} = ${f3(Amin)}\ \text{mm}^2/\text{m};\quad s = \frac{1000(\tfrac{\pi}{4})(${g(dt)})^2}{${f3(Amin)}} = ${f3(st)}\ \text{mm};\quad s_{max} = \min(5h,\ 450) = ${g(stmax)}\ \text{mm}`);
  D.a('(a)', S`$h = ${g(h)}$ mm`);
  D.a('(b)', S`Main bars: ${g(db)} mm at ${Math.floor(sm / 10) * 10} mm o.c. ($s = ${f3(sm)}$ mm)`);
  D.a('(c)', S`Temperature bars: ${g(dt)} mm at ${Math.floor(stf / 10) * 10} mm o.c. ($s = ${f3(stf)}$ mm)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 11.2 and 11.4 (steps in the design of one-way slab)');
  D.ref('NSCP 2015 Table 407.3.1.1, Table 407.6.1.1, Sec. 424.4.3, 407.7.2.3, 406.5');
  return D.md();
}

/* =====================================================================
   CHAPTER 12 — two-way slab, Direct Design Method
   ===================================================================== */
const END = {
  int: ['Interior span', [0.65, 0.35, 0.65]],
  unres: ['End span, exterior edge unrestrained', [0, 0.63, 0.75]],
  beams: ['End span, slab with beams between all supports', [0.16, 0.57, 0.70]],
  nobeam: ['End span, no beams between interior supports, no edge beam', [0.26, 0.52, 0.70]],
  edge: ['End span, no beams between interior supports, with edge beam', [0.30, 0.50, 0.70]],
  fixed: ['End span, exterior edge fully restrained', [0.65, 0.35, 0.65]]
};
const lerp = (x, x0, x1, y0, y1) => x <= x0 ? y0 : x >= x1 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
function csPct(kind, r, al, bt) {
  // r = l2/l1 (0.5–2), al = αf1·l2/l1, bt = βt
  const byR = arr => r <= 1 ? lerp(r, 0.5, 1, arr[0], arr[1]) : lerp(r, 1, 2, arr[1], arr[2]);
  if (kind === 'neg') return lerp(al, 0, 1, 75, byR([90, 75, 45]));
  if (kind === 'pos') return lerp(al, 0, 1, 60, byR([90, 75, 45]));
  // exterior negative
  const at0 = lerp(bt, 0, 2.5, 100, 75), at1 = lerp(bt, 0, 2.5, 100, byR([90, 75, 45]));
  return lerp(al, 0, 1, at0, at1);
}
function twoWayDDM(v) {
  need(v, ['l1', 'l2', 'ln']);
  const { l1, l2, ln } = v; const al = v.alpha > 0 ? v.alpha : 0, bt = v.bt > 0 ? v.bt : 0;
  let wu = v.wu > 0 ? v.wu : (1.2 * (v.DL || 0) + 1.6 * (v.LL || 0));
  if (!(wu > 0)) bad('Enter wu, or the dead and live loads.');
  const span = END[v.span] || END.int, [cn, cp, ci] = span[1];
  const D = new Doc('Two-way slab moments by the Direct Design Method', 12, '12.3');
  D.given([S`$l_1 = ${g(l1)}$ m (direction of moments), $l_2 = ${g(l2)}$ m, clear span $l_n = ${g(ln)}$ m`, v.wu > 0 ? S`$w_u = ${g(wu)}$ kPa` : S`$w_u = 1.2(${g(v.DL || 0)}) + 1.6(${g(v.LL || 0)}) = ${f3(wu)}$ kPa`, S`${span[0]}`, S`$\alpha_{f1} = ${g(al)}$, $\beta_t = ${g(bt)}$`]);
  D.req(['Total static moment Mo', 'Negative and positive moments, and their column-strip, beam and middle-strip shares']);
  D.step('Total factored static moment');
  const lnu = Math.max(ln, 0.65 * l1), Mo = wu * l2 * lnu * lnu / 8;
  D.eq(S`l_n = ${g(ln)}\ \text{m} ${ln < 0.65 * l1 ? S`< 0.65l_1 \Rightarrow l_n = ${f3(lnu)}` : S`\ge 0.65l_1 = ${f3(0.65 * l1)}\ \text{m (OK)}`}`);
  D.eq(S`M_o = \frac{w_u l_2 l_n^2}{8} = \frac{${f3(wu)}(${g(l2)})(${f3(lnu)})^2}{8} = ${f3(Mo)}\ \text{kN·m}`);
  D.step('Distribution of Mo to negative and positive moments');
  const Mneg_e = cn * Mo, Mpos = cp * Mo, Mneg_i = ci * Mo;
  const interior = v.span === 'int' || !v.span;
  if (interior) D.eq(S`M^- = 0.65M_o = ${f3(Mneg_i)}\ \text{kN·m},\qquad M^+ = 0.35M_o = ${f3(Mpos)}\ \text{kN·m}`);
  else D.eq(S`M^-_{ext} = ${cn}M_o = ${f3(Mneg_e)},\quad M^+ = ${cp}M_o = ${f3(Mpos)},\quad M^-_{int} = ${ci}M_o = ${f3(Mneg_i)}\ \text{kN·m}`);
  D.step('Column-strip, beam and middle-strip moments');
  const r = l2 / l1, a2 = al * r;
  D.p(S`$l_2/l_1 = ${f3(r)}$, $\alpha_{f1}l_2/l_1 = ${f3(a2)}$. Column-strip percentages are interpolated from the NSCP tables (Sec. 408.10.5).`);
  const beamPct = lerp(a2, 0, 1, 0, 85);
  const rows = [];
  const add = (name, M, kind) => { const p = csPct(kind, r, a2, bt); const cs = M * p / 100, bm = cs * beamPct / 100; rows.push([name, M, p, cs - bm, bm, M - cs]); };
  if (!interior) add('Exterior negative', Mneg_e, 'ext');
  add('Positive', Mpos, 'pos');
  add(interior ? 'Negative' : 'Interior negative', Mneg_i, 'neg');
  D.p('| Moment | Total (kN·m) | Col. strip % | Slab col. strip | Beam | Middle strip |\n|---|---|---|---|---|---|\n' + rows.map(x => `| ${x[0]} | ${f3(x[1])} | ${f2(x[2])} | ${f3(x[3])} | ${f3(x[4])} | ${f3(x[5])} |`).join('\n'));
  if (beamPct > 0) D.p(S`Beam share of the column-strip moment: ${f2(beamPct)}% (85% when $\alpha_{f1}l_2/l_1 \ge 1.0$).`);
  D.a('(a)', S`$M_o = ${f3(Mo)}$ kN·m`);
  rows.forEach((x, i) => D.a(`(${String.fromCharCode(98 + i)})`, `${x[0]}: ${f3(x[1])} kN·m — column strip ${f3(x[3] + x[4])} kN·m${beamPct > 0 ? ` (beam ${f3(x[4])})` : ''}, middle strip ${f3(x[5])} kN·m`));
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 12.3.2–12.3.6');
  D.ref('NSCP 2015 Sec. 408.10.3, 408.10.4, 408.10.5 (column-strip tables), 408.10.6');
  return D.md();
}

/* =====================================================================
   CHAPTER 13 — working stress design (cracked section)
   ===================================================================== */
function wsd(v) {
  need(v, ['b', 'd', 'fc', 'As', 'M']);
  const { b, d, fc, As, M } = v;
  const Ec = 4700 * Math.sqrt(fc); const n = v.n > 0 ? v.n : Math.max(6, Math.round(ES / Ec));
  const fsAll = v.fsa > 0 ? v.fsa : 170, fcAll = 0.45 * fc;
  const D = new Doc('Stresses by working stress design (cracked section)', 13, '13.3');
  D.given([S`$b = ${g(b)}$ mm, $d = ${g(d)}$ mm, $A_s = ${g(As)}$ mm²`, S`$f'_c = ${g(fc)}$ MPa, service moment $M = ${g(M)}$ kN·m`, S`Allowable: $f_c = 0.45f'_c = ${f3(fcAll)}$ MPa, $f_s = ${g(fsAll)}$ MPa`]);
  D.req(['Maximum concrete and steel stresses', 'Allowable moment capacity']);
  D.step('Modular ratio');
  if (!(v.n > 0)) D.eq(S`E_c = 4700\sqrt{f'_c} = ${f3(Ec)}\ \text{MPa},\quad n = \frac{E_s}{E_c} = ${f3(ES / Ec)} \Rightarrow n = ${n}`);
  else D.p(S`$n = ${n}$ (given).`);
  D.step('Neutral axis of the transformed cracked section');
  const kd = (-n * As + Math.sqrt((n * As) ** 2 + 2 * b * n * As * d)) / b, k = kd / d, j = 1 - k / 3;
  D.eq(S`b\frac{(kd)^2}{2} = nA_s(d - kd) \Rightarrow kd = \frac{-nA_s + \sqrt{(nA_s)^2 + 2bnA_s d}}{b} = ${f3(kd)}\ \text{mm}`);
  D.eq(S`k = \frac{kd}{d} = ${f5(k)},\qquad j = 1 - \frac{k}{3} = ${f5(j)}`);
  D.step('Stresses');
  const fcS = 2 * M * 1e6 / (k * j * b * d * d), fsS = M * 1e6 / (As * j * d);
  D.eq(S`f_c = \frac{2M}{kjbd^2} = \frac{2(${g(M)}\times10^6)}{${f5(k)}(${f5(j)})(${g(b)})(${g(d)})^2} = ${f3(fcS)}\ \text{MPa} ${fcS <= fcAll ? '\\le' : '>'} ${f3(fcAll)}`);
  D.eq(S`f_s = \frac{M}{A_s j d} = \frac{${g(M)}\times10^6}{${g(As)}(${f5(j)})(${g(d)})} = ${f3(fsS)}\ \text{MPa} ${fsS <= fsAll ? '\\le' : '>'} ${g(fsAll)}`);
  D.step('Allowable moment');
  const Mc = 0.5 * fcAll * k * j * b * d * d / 1e6, Ms = As * fsAll * j * d / 1e6, Ma = Math.min(Mc, Ms);
  D.eq(S`M_c = \tfrac{1}{2}f_c kjbd^2 = ${f3(Mc)}\ \text{kN·m},\qquad M_s = A_s f_s jd = ${f3(Ms)}\ \text{kN·m}`);
  D.a('(a)', S`$f_c = ${f3(fcS)}$ MPa, $f_s = ${f3(fsS)}$ MPa ` + (fcS <= fcAll && fsS <= fsAll ? '(both within allowable)' : '(exceeds allowable)'));
  D.a('(b)', S`Allowable moment $= ${f3(Ma)}$ kN·m (${Mc < Ms ? 'concrete' : 'steel'} governs)`);
  D.ref('Castro, Simplified RCD 2nd ed., Sec. 13.3–13.5');
  D.ref('NSCP 2015 Sec. 429.4 (permissible service load stresses)');
  return D.md();
}

/* =====================================================================
   registry
   ===================================================================== */
const num = (k, label, unit, def, extra) => Object.assign({ k, label, unit, def, type: 'num' }, extra || {});
const opt = (k, label, opts, def) => ({ k, label, type: 'sel', opts, def });
const fcfy = [num('fc', "f'c", 'MPa', 28), num('fy', 'fy', 'MPa', 420)];
const SOLVERS = [
  { id: 'b-req', ch: 2, title: 'Rectangular beam: required As for Mu', fn: beamRequiredAs, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), ...fcfy, num('Mu', 'Mu (or service moments below)', 'kN·m', 350, { opt: true }), num('MDL', 'Service dead load moment MDL', 'kN·m', 0, { opt: true }), num('MLL', 'Service live load moment MLL', 'kN·m', 0, { opt: true }), num('L', 'Span L (for uniform loads)', 'm', 0, { opt: true }), num('wD', 'Uniform dead load wD', 'kN/m', 0, { opt: true }), num('wL', 'Uniform live load wL', 'kN/m', 0, { opt: true }), opt('mc', 'Mu = wuL²/…', [['8', '8 (simple span)'], ['2', '2 (cantilever)'], ['9', '9'], ['10', '10'], ['11', '11'], ['12', '12'], ['14', '14'], ['16', '16']], '8'), num('db', 'Bar diameter (optional)', 'mm', 25, { opt: true })] },
  { id: 'b-cap', ch: 2, title: 'Rectangular beam: φMn for given As', fn: beamCapacity, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), ...fcfy, num('As', 'As (or bars below)', 'mm²', 0, { opt: true }), num('n', 'Number of bars', '', 4, { opt: true }), num('db', 'Bar diameter', 'mm', 25, { opt: true })] },
  { id: 'b-bal', ch: 2, title: 'Rectangular beam: balanced and maximum steel', fn: beamBalanced, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), ...fcfy] },
  { id: 't-req', ch: 3, title: 'T-beam: required As for Mu', fn: tbeamRequiredAs, f: [num('bf', 'bf (0 = compute from L and S)', 'mm', 900, { opt: true }), num('bw', 'bw (web)', 'mm', 300), num('t', 't (flange)', 'mm', 100), num('d', 'd', 'mm', 500), ...fcfy, num('Mu', 'Mu (or loads below)', 'kN·m', 500, { opt: true }), num('MDL', 'Service dead load moment MDL', 'kN·m', 0, { opt: true }), num('MLL', 'Service live load moment MLL', 'kN·m', 0, { opt: true }), num('S', 'Beam spacing S (c/c)', 'm', 0, { opt: true }), num('swc', 'Clear web distance sw (instead of S)', 'm', 0, { opt: true }), num('ln', 'Clear span ln (if L not given)', 'm', 0, { opt: true }), opt('pos', 'Beam position', [['int', 'Interior'], ['end', 'End (L-beam)']], 'int'), num('DLk', 'Floor dead load (with S)', 'kPa', 0, { opt: true }), num('LLk', 'Floor live load (with S)', 'kPa', 0, { opt: true }), num('sw', 'Beam weight not in DL (optional)', 'kN/m', 0, { opt: true }), num('L', 'Span L (for uniform loads)', 'm', 0, { opt: true }), num('wD', 'Uniform dead load wD', 'kN/m', 0, { opt: true }), num('wL', 'Uniform live load wL', 'kN/m', 0, { opt: true }), opt('mc', 'Mu = wuL²/…', [['8', '8 (simple span)'], ['2', '2 (cantilever)'], ['9', '9'], ['10', '10'], ['11', '11'], ['12', '12'], ['14', '14'], ['16', '16']], '8'), num('db', 'Bar diameter (optional)', 'mm', 28, { opt: true })] },
  { id: 't-cap', ch: 3, title: 'T-beam: φMn for given As', fn: tbeamCapacity, f: [num('bf', 'bf (0 = compute from L and S)', 'mm', 900, { opt: true }), num('bw', 'bw (web)', 'mm', 300), num('t', 't (flange)', 'mm', 100), num('d', 'd', 'mm', 500), ...fcfy, num('As', 'As (or bars below)', 'mm²', 0, { opt: true }), num('n', 'Number of bars', '', 6, { opt: true }), num('db', 'Bar diameter', 'mm', 28, { opt: true }), num('L', 'Span L', 'm', 0, { opt: true }), num('S', 'Beam spacing S (c/c)', 'm', 0, { opt: true }), opt('pos', 'Beam position', [['int', 'Interior'], ['end', 'End (L-beam)']], 'int'), num('DLk', 'Total dead load (for max live load)', 'kPa', 0, { opt: true }), opt('mc', 'Mu = wuL²/…', [['8', '8 (simple span)'], ['10', '10'], ['11', '11'], ['14', '14'], ['16', '16']], '8')] },
  { id: 't-bal', ch: 3, title: 'T-beam: balanced and maximum steel', fn: tbeamBalanced, f: [num('bf', 'bf (flange)', 'mm', 900), num('bw', 'bw (web)', 'mm', 310), num('t', 't (flange)', 'mm', 110), num('d', 'd', 'mm', 460), num('fc', "f'c", 'MPa', 20.7), num('fy', 'fy', 'MPa', 414)] },
  { id: 'd-req', ch: 3, title: "Doubly reinforced: As and A's for Mu", fn: doublyRequired, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), num('dp', "d'", 'mm', 65), ...fcfy, num('Mu', 'Mu (or service moments below)', 'kN·m', 600, { opt: true }), num('MDL', 'Service dead load moment MDL', 'kN·m', 0, { opt: true }), num('MLL', 'Service live load moment MLL', 'kN·m', 0, { opt: true }), num('L', 'Span L (for uniform loads)', 'm', 0, { opt: true }), num('wD', 'Uniform dead load wD', 'kN/m', 0, { opt: true }), num('wL', 'Uniform live load wL', 'kN/m', 0, { opt: true }), opt('mc', 'Mu = wuL²/…', [['8', '8 (simple span)'], ['2', '2 (cantilever)'], ['9', '9'], ['10', '10'], ['11', '11'], ['12', '12'], ['14', '14'], ['16', '16']], '8'), opt('lim', 'Singly reinforced portion limited to', [['0.004', 'ρmax, εt = 0.004 (book)'], ['0.005', 'εt = 0.005, tension-controlled φ = 0.90']], '0.004')] },
  { id: 'd-cap', ch: 3, title: 'Doubly reinforced: φMn for given steel', fn: doublyCapacity, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), num('dp', "d'", 'mm', 65), ...fcfy, num('As', 'As', 'mm²', 4000), num('Asp', "A's", 'mm²', 1200)] },
  { id: 'shear', ch: 5, title: 'Shear: vertical stirrup spacing', fn: stirrups, f: [num('bw', 'bw', 'mm', 300), num('d', 'd', 'mm', 500), num('fc', "f'c", 'MPa', 28), num('fyt', 'fyt', 'MPa', 275), num('Vu', 'Vu at critical section (or loads below)', 'kN', 250, { opt: true }), num('ln', 'Clear span ln', 'm', 0, { opt: true }), num('wD', 'Uniform dead load wD', 'kN/m', 0, { opt: true }), num('wL', 'Uniform live load wL', 'kN/m', 0, { opt: true }), num('ds', 'Stirrup diameter', 'mm', 10), num('legs', 'Number of legs', '', 2)] },
  { id: 'tors', ch: 6, title: 'Torsion: check and closed stirrups', fn: torsion, f: [num('b', 'b', 'mm', 350), num('h', 'h', 'mm', 600), num('d', 'd', 'mm', 540), num('cover', 'Clear cover', 'mm', 40), num('ds', 'Stirrup diameter', 'mm', 12), num('fc', "f'c", 'MPa', 28), num('fy', 'fy (long.)', 'MPa', 420), num('fyt', 'fyt (stirrups)', 'MPa', 420), num('Tu', 'Tu', 'kN·m', 40), num('Vu', 'Vu', 'kN', 200)] },
  { id: 'col-ax', ch: 7, title: 'Column: axial capacity (tied or spiral)', fn: axialColumn, f: [opt('type', 'Column type', [['tied', 'Tied'], ['spiral', 'Spiral']], 'tied'), opt('shape', 'Shape', [['rect', 'Rectangular'], ['circular', 'Circular']], 'rect'), num('b', 'b', 'mm', 400, { opt: true }), num('h', 'h', 'mm', 400, { opt: true }), num('D', 'D (circular)', 'mm', 450, { opt: true }), ...fcfy, num('nb', 'Number of bars', '', 8), num('db', 'Bar diameter', 'mm', 25), num('Pu', 'Pu (optional check)', 'kN', 0, { opt: true })] },
  { id: 'col-ecc', ch: 7, title: 'Column: eccentric load (Pn, Mn)', fn: eccentricColumn, f: [num('b', 'b', 'mm', 400), num('h', 'h (bending direction)', 'mm', 500), num('dp', "d' (to bar centre)", 'mm', 65), ...fcfy, opt('layers', 'Bars per row from compression face', [['3,3', '3, 3'], ['2,2', '2, 2'], ['3,2,3', '3, 2, 3'], ['4,4', '4, 4'], ['4,2,4', '4, 2, 4'], ['3,2,2,3', '3, 2, 2, 3'], ['5,5', '5, 5'], ['4,2,2,4', '4, 2, 2, 4']], '3,2,3'), num('db', 'Bar diameter', 'mm', 25), num('e', 'Eccentricity e', 'mm', 150)] },
  { id: 'slender', ch: 8, title: 'Slender column (nonsway frame)', fn: slenderNonsway, f: [num('b', 'b', 'mm', 400), num('h', 'h (direction considered)', 'mm', 400), num('Lu', 'Unsupported length Lu', 'mm', 6000), num('k', 'k', '', 1), num('fc', "f'c", 'MPa', 28), num('Pu', 'Pu', 'kN', 1500), num('M1', 'M1 (smaller end)', 'kN·m', 60), num('M2', 'M2 (larger end)', 'kN·m', 90), opt('curv', 'Curvature', [['single', 'Single'], ['double', 'Double']], 'single'), num('bdns', 'βdns', '', 0.6), opt('trans', 'Transverse load between supports', [['no', 'No'], ['yes', 'Yes']], 'no')] },
  { id: 'dev', ch: 10, title: 'Development length, hooks and splices', fn: development, f: [num('db', 'Bar diameter', 'mm', 25), ...fcfy, opt('method', 'Ld equation', [['simple', 'Simplified (Table 425.4.2.2)'], ['general', 'General (Eq. 425.4.2.3)']], 'simple'), opt('case', 'Spacing and cover (simplified)', [['1', 'Case 1/2: adequate'], ['other', 'Other cases']], '1'), num('cb', 'cb (general eq.)', 'mm', 50, { opt: true }), num('Ktr', 'Ktr (general eq.)', 'mm', 0, { opt: true }), opt('top', 'Top bar (> 300 mm fresh concrete below)', [['no', 'No'], ['yes', 'Yes']], 'no'), opt('epoxy', 'Coating', [['none', 'Uncoated'], ['a', 'Epoxy, cover < 3db or spacing < 6db'], ['b', 'Epoxy, other']], 'none'), opt('lw', 'Lightweight concrete', [['no', 'No'], ['yes', 'Yes']], 'no'), opt('hookcover', 'Hook side cover ≥ 65 mm (ψc = 0.7)', [['no', 'No'], ['yes', 'Yes']], 'no'), opt('hookconf', 'Hook enclosed by ties (ψr = 0.8)', [['no', 'No'], ['yes', 'Yes']], 'no'), num('Asreq', 'As required (optional)', 'mm²', 0, { opt: true }), num('Asprov', 'As provided (optional)', 'mm²', 0, { opt: true })] },
  { id: 'slab1', ch: 11, title: 'One-way slab design', fn: oneWaySlab, f: [num('L', 'Span L', 'm', 3.6), opt('sup', 'Support (for minimum h)', [['ss', 'Simply supported'], ['one', 'One end continuous'], ['both', 'Both ends continuous'], ['cant', 'Cantilever']], 'ss'), opt('coef', 'Moment coefficient Mu = wuL²/…', [['8', '8 (simple span)'], ['2', '2 (cantilever)'], ['9', '9'], ['10', '10'], ['11', '11'], ['12', '12'], ['14', '14'], ['16', '16'], ['24', '24']], '8'), ...fcfy, num('SDL', 'Superimposed dead load', 'kPa', 1.5), num('LL', 'Live load', 'kPa', 2.4), num('db', 'Main bar diameter', 'mm', 12), num('dbt', 'Temperature bar diameter', 'mm', 10), num('cover', 'Clear cover', 'mm', 20), num('h', 'Thickness h (0 = use minimum)', 'mm', 0, { opt: true })] },
  { id: 'slab2', ch: 12, title: 'Two-way slab: Direct Design Method', fn: twoWayDDM, f: [num('l1', 'l1 (span, c/c)', 'm', 6), num('l2', 'l2 (transverse, c/c)', 'm', 5), num('ln', 'ln (clear span in l1)', 'm', 5.6), opt('span', 'Span', Object.entries(END).map(([k, x]) => [k, x[0]]), 'int'), num('wu', 'wu (or loads below)', 'kPa', 0, { opt: true }), num('DL', 'Dead load', 'kPa', 6, { opt: true }), num('LL', 'Live load', 'kPa', 4.8, { opt: true }), num('alpha', 'αf1 (0 = flat plate)', '', 0, { opt: true }), num('bt', 'βt (edge beam torsion)', '', 0, { opt: true })] },
  { id: 'wsd', ch: 13, title: 'Working stress: cracked-section stresses', fn: wsd, f: [num('b', 'b', 'mm', 300), num('d', 'd', 'mm', 500), num('As', 'As', 'mm²', 1800), num('fc', "f'c", 'MPa', 21), num('M', 'Service moment M', 'kN·m', 90), num('n', 'n (0 = compute)', '', 0, { opt: true }), num('fsa', 'Allowable fs', 'MPa', 170)] }
];
const CHAPTERS = { 2: 'Beams for flexure', 3: 'T-beams and doubly reinforced beams', 5: 'Shear', 6: 'Torsion', 7: 'Short columns', 8: 'Slender columns', 10: 'Development and splices', 11: 'One-way slabs', 12: 'Two-way slabs', 13: 'Working stress design' };

const api = { SOLVERS, CHAPTERS, beta1, phiOf, Ab };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RCD = api;
})(typeof self !== 'undefined' ? self : this);
