/* Run file for Carbide Motion (mm). Zero: front left corner, Z 0 on the board. s = {name, T: stock thickness, tool: number, d: bit, rpm, plunge, ramp, steps: [{l: layer, a: start depth, b: max depth, dp: depth per pass, f: feed}]}, paths = paths.json[id] */
function gcode(s, paths) {
  const n = v => (Math.abs(v) < .0005 ? 0 : v).toFixed(3), o = [], up = s.air || 0, safe = s.T + 5 + up; let X, Y, Z, F, min = 0;
  const go = (g, x, y, z, f) => {
    const D = (a, b) => a === undefined || b === undefined ? 0 : a - b, d = Math.hypot(D(x, X), D(y, Y), D(z, Z)); let w = g;
    if (x !== undefined && (x !== X || y !== Y)) { w += ' X' + n(x) + ' Y' + n(y); X = x; Y = y }
    if (z !== undefined && z !== Z) { w += ' Z' + n(z); Z = z }
    if (w == g) return; if (g == 'G1' && f !== F) { w += ' F' + f; F = f }
    o.push(w); min += d / (g == 'G1' ? f : 5000);
  };
  o.push('(' + s.name + ')', '(Stock thickness ' + n(s.T) + ' mm. X0 Y0: front left corner. Z0: on the board, under the stock)', '(Bit: flat ' + n(s.d) + ' mm. Air run first. Not tested on a machine yet)',
    ...(up ? ['(AIR RUN, ' + up + ' mm above the real cut. Empty board, nothing on it)'] : []), 'G90', 'G21', 'G17', 'M5', 'G53 G0 Z-5.000', '(TOOL/MILL,' + n(s.d) + ',0.000,0.000,0.00)', 'M6 T' + s.tool, 'M3 S' + s.rpm, 'G4 P5', 'G53 G0 Z-5.000');
  for (const t of s.steps) {
    const np = up ? 1 : Math.max(1, Math.ceil((t.b - t.a) / t.dp - .001)), z = k => s.T + up - (t.a + (t.b - t.a) * k / np); o.push('(' + t.l + ', ' + np + (np > 1 ? ' passes' : ' pass') + ')');
    for (const c of paths[t.l]) {
      for (let k = 1; k <= np; k++) c.p.forEach((p, i) => {
        const x = p[0], y = p[1], down = i ? c.j[i] : k > 1 && c.w;
        if (!down) { if (Z !== undefined) go('G0', undefined, undefined, safe); go('G0', x, y); go('G0', undefined, undefined, safe); if (z(k - 1) + 1 < safe) go('G0', undefined, undefined, z(k - 1) + 1) }
        else go('G1', x, y, undefined, t.f);
        let m = 2;
        if (s.ramp && !(i && down)) {          /* slide down along the line, then cut that bit again at full depth */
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
if (typeof module != 'undefined') module.exports = gcode;
