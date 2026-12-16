/* Run file for Carbide Motion (mm). Zero: front left corner, Z 0 on the board. s = {name, T: stock thickness, tool: number, d: bit, rpm, plunge, ramp, steps: [{l: layer, a: start depth, b: max depth, dp: depth per pass, f: feed}]}, paths = paths.json[id] */
function gcode(s, paths) {
  const n = v => (Math.abs(v) < .0005 ? 0 : v).toFixed(3), o = [], up = s.air || 0, foam = s.T > 15, safe = s.T + 5 + (foam ? 0 : up); low = s.low || 0; let X, Y, Z, F, min = 0;
  const go = (g, x, y, z, f) => {
    const D = (a, b) => a === undefined || b === undefined ? 0 : a - b, d = Math.hypot(D(x, X), D(y, Y), D(z, Z)); let w = g;
    if (x !== undefined && (x !== X || y !== Y)) { w += ' X' + n(x) + ' Y' + n(y); X = x; Y = y }
    if (z !== undefined && z !== Z) { w += ' Z' + n(z); Z = z }
    if (w == g) return; if (g == 'G1' && f !== F) { w += ' F' + f; F = f }
    o.push(w); min += d / (g == 'G1' ? f : 5000);
  };
  o.push('(' + s.name + ')', '(Stock thickness ' + n(s.T) + ' mm. X0 Y0: front left corner. Z0: on the board, under the stock)', '(Bit: flat ' + n(s.d) + ' mm. Air run first. Not tested on a machine yet)',
    ...(up ? [foam ? '(AIR RUN, ' + up + ' mm higher, outer lines only. Empty board, nothing on it)' : '(AIR RUN, ' + up + ' mm above the real cut. Empty board, nothing on it)'] : []), ...(low ? ['(Cut lowered ' + n(low) + ' mm: for a Z zero that sits that far above the board)'] : []), 'G90', 'G21', 'G17', 'M5', 'G53 G0 Z-5.000', '(TOOL/MILL,' + n(s.d) + ',0.000,0.000,0.00)', 'M6 T' + s.tool, 'M3 S' + s.rpm, 'G4 P5', 'G53 G0 Z-5.000');
  const wide = p => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]) } return b - a + d - c };
  for (const t of s.steps) {
    o.push('(' + t.l + ')');
    for (let c of paths[t.l]) {
      const a = t.a - (c.u || 0), np = up ? 1 : Math.max(1, Math.ceil((t.b - a) / t.dp - .001)), z = k => Math.min(s.T + up - low - (a + (t.b - a) * k / np), up && foam ? s.T + 2 : 1e9);
      if (up && foam) c = { p: [c.p.reduce((a, b) => wide(b) > wide(a) ? b : a)], j: [0], w: 1 };   /* air run on foam files: only the outer line of every opening */
      for (let k = 1; k <= np; k++) c.p.forEach((p, i) => {
        const x = p[0], y = p[1], down = i ? c.j[i] : k > 1 && c.w;
        if (!down) { if (Z !== undefined) go('G0', undefined, undefined, safe); go('G0', x, y); go('G0', undefined, undefined, safe); if (z(k - 1) + 1 + low < safe) go('G0', undefined, undefined, z(k - 1) + 1 + low) }   /* fast move stops higher, in case the zero is not that far off */
        else go('G1', x, y, undefined, t.f);
        let m = 2;
        if (s.ramp && c.o) {                   /* open stroke between two tabs (polycarb): slide down along it, slide back to its start at full depth, then cut it all. The bit never moves down on one spot and never crosses a tab */
          const z0 = z(k - 1) + .2, dz = z(k) - z0; let Ln = 0; for (let q = 2; q < p.length; q += 2) Ln += Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1]); const rl = Math.min(s.ramp, Ln * .9), e = [x, y]; let l = 0; go('G1', undefined, undefined, z0, s.plunge);
          for (let q = 2; q < p.length && l < rl - 1e-6; q += 2) { const h = Math.hypot(p[q] - X, p[q + 1] - Y), f = l + h > rl ? (rl - l) / h : 1, u = X + (p[q] - X) * f, v = Y + (p[q + 1] - Y) * f; l += h * f; go('G1', u, v, z0 + dz * Math.min(1, l / rl), Math.round(t.f / 2)); e.push(u, v) }
          go('G1', undefined, undefined, z(k), s.plunge); for (let q = e.length - 4; q >= 0; q -= 2) go('G1', e[q], e[q + 1], undefined, t.f); for (; m < p.length; m += 2) go('G1', p[m], p[m + 1], undefined, t.f);
        } else if (s.ramp && !(i && down)) {          /* slide down along the line, then cut that bit again at full depth */
          go('G1', undefined, undefined, z(k - 1) + .2, s.plunge); const z0 = z(k - 1) + .2, dz = z(k) - z0; let l = 0, e = [];
          for (; m < p.length && l < s.ramp; m += 2) { const h = Math.hypot(p[m] - X, p[m + 1] - Y), q = l + h > s.ramp ? (s.ramp - l) / h : 1, u = X + (p[m] - X) * q, v = Y + (p[m + 1] - Y) * q; l += h * q; go('G1', u, v, z0 + dz * Math.min(1, l / s.ramp), Math.round(t.f / 2)); e.push(u, v); if (q < 1) break }
          go('G1', undefined, undefined, z(k), s.plunge); for (; m < p.length; m += 2) go('G1', p[m], p[m + 1], undefined, t.f); for (m = 0; m < e.length; m += 2) go('G1', e[m], e[m + 1], undefined, t.f);
        } else { go('G1', undefined, undefined, z(k), s.plunge); for (; m < p.length; m += 2) go('G1', p[m], p[m + 1], undefined, t.f) }
      });
      go('G0', undefined, undefined, safe);
    }
  }
  o.push('M5', 'G53 G0 Z-5.000', 'M30'); return { text: o.join('\r\n') + '\r\n', min: min };
}
/* Run file for one foam block from runs.json. All heights are above the board. s = {name, T: top of the tallest foam, low, air, rpm, plunge, feed, dp, thin: depth per pass for levelling}, r = runs.json[id] */
function foamrun(s, r) {
  const n = v => (Math.abs(v) < .0005 ? 0 : v).toFixed(3), low = s.low || 0, up = s.air || 0, o = [], lift = T => 5 + (up && T < 25 ? up : 0); let T = s.T, safe = T + lift(T), X, Y, Z, F, min = 0;
  const go = (g, x, y, z, f) => {
    const D = (a, b) => a === undefined || b === undefined ? 0 : a - b, d = Math.hypot(D(x, X), D(y, Y), D(z, Z)); let w = g;
    if (x !== undefined && (x !== X || y !== Y)) { w += ' X' + n(x) + ' Y' + n(y); X = x; Y = y }
    if (z !== undefined && z !== Z) { w += ' Z' + n(z); Z = z }
    if (w == g) return; if (g == 'G1' && f !== F) { w += ' F' + f; F = f }
    o.push(w); min += d / (g == 'G1' ? f : 5000);
  };
  const wide = p => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]) } return b - a + d - c };
  o.push('(' + s.name + ')', '(Top of the foam ' + n(s.T) + ' mm above the board. X0 Y0: front left corner)', '(Bit: flat 6.350 mm, 50.8 mm out)', ...(low ? ['(Cut lowered ' + n(low) + ' mm: for a Z zero that sits that far above the board)'] : []), ...(up ? ['(AIR RUN, ' + up + ' mm higher, outer lines only. Empty board, nothing on it)'] : []),
    'G90', 'G21', 'G17', 'M5', 'G53 G0 Z-5.000', '(TOOL/MILL,6.350,0.000,0.000,0.00)', 'M6 T201', 'M3 S' + s.rpm, 'G4 P5', 'G53 G0 Z-5.000');
  for (const t of r.ops) {
    /* glue stop: spindle off, bit all the way up, gantry parked back right. Motion can stop one line late, so the line after M0 is a tiny safe move, never M3 */
    if (t.pause) { const m = '(' + t.pause + ')'; o.push('M5', 'G53 G0 Z-5.000', 'G4 P10', 'G53 G0 X-10.000 Y-10.000', m, 'M0', m, 'G53 G0 X-11.000 Y-11.000', 'G4 P1', 'M3 S' + s.rpm, 'G4 P10', 'G53 G0 Z-5.000'); T = t.T; safe = T + lift(T); X = Y = Z = F = undefined; continue }
    const top = T + t.dt, z0 = t.z0 === null ? top : Math.min(t.z0, top), dp = t.l == 'THIN' ? s.thin : s.dp; o.push('(' + t.l + ' to ' + [...new Set(t.c.map(c => n(c.z ?? t.z1)))].join(' and ') + ')');
    for (let c of t.c) {
      const z1 = Math.max(c.z ?? t.z1, s.reach ? T - s.reach : -1e9), np = up ? 1 : Math.max(1, Math.ceil((z0 - z1) / dp - .001)), z = k => Math.min(z0 + (z1 - z0) * k / np + up, up ? safe - 2 : 1e9) - low;
      if (z0 - z1 < .01) continue;
      if (up) c = { p: [c.p.reduce((a, b) => wide(b) > wide(a) ? b : a)], j: [0], w: 1 };
      for (let k = 1; k <= np; k++) c.p.forEach((p, i) => {
        const down = i ? c.j[i] : k > 1 && c.w, q = z(k - 1) + 1 + low;
        if (!down) { if (Z !== undefined) go('G0', undefined, undefined, safe); go('G0', p[0], p[1]); go('G0', undefined, undefined, safe); if (q < safe) go('G0', undefined, undefined, q) }
        else go('G1', p[0], p[1], undefined, s.feed);
        go('G1', undefined, undefined, z(k), s.plunge); for (let m = 2; m < p.length; m += 2) go('G1', p[m], p[m + 1], undefined, s.feed);
      });
      go('G0', undefined, undefined, safe);
    }
  }
  o.push('M5', 'G53 G0 Z-5.000', 'M30'); return { text: o.join('\r\n') + '\r\n', min };
}
if (typeof module != 'undefined') { module.exports = gcode; gcode.foamrun = foamrun }
