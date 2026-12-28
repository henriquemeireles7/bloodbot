// BloodBot rich chat blocks: charts, mermaid diagrams and static html, drawn
// locally as SVG or a sandboxed frame. No CDN, no eval, no scripts in frames.
const BB_PAL = ['#dc1f3a', '#38bdf8', '#22c55e', '#f59e0b', '#a78bfa', '#2dd4bf', '#f472b6', '#94a3b8'];
const BB_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const bbEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => BB_ESC[c]);
const bbNum = (v) => { const n = Number(String(v ?? '').trim().replace(/[,_%$]/g, '')); return Number.isFinite(n) ? n : NaN; };
const bbFmt = (n) => (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n * 100) / 100));
const bbCut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
// Round an axis top up to 1, 2, 2.5 or 5 x 10^k so grid labels read cleanly.
const bbNice = (v) => { if (!(v > 0)) return 1; const e = 10 ** Math.floor(Math.log10(v)), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; };
const BB_DRAWN = new Set(['bar', 'funnel', 'line', 'area', 'pie', 'donut', 'gauge', 'scatter']);
const BB_OPTS = new Set(['type', 'target', 'horizontal', 'stacked', 'title', 'max', 'unit', 'min']);

// ---------- charts ----------
function bbChartSpec(raw) {
  const spec = { type: 'bar', opts: {}, header: [], rows: [] }, text = String(raw || '').trim();
  if (text.startsWith('[')) {
    try { JSON.parse(text).forEach((it) => { if (it && it.label != null) spec.rows.push([String(it.label), Number(it.value || 0)]); }); } catch {}
    spec.header = ['label', 'value']; return spec;
  }
  const data = []; spec.data = data.slice();
  for (const ln of text.split('\n')) {
    const t = ln.trim(); if (!t || t.startsWith('#')) continue;
    const kv = t.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
    if (kv && BB_OPTS.has(kv[1].toLowerCase()) && !t.includes(',')) { spec.opts[kv[1].toLowerCase()] = kv[2].trim(); continue; }
    const legacy = t.match(/^([^:,|]+?)\s*[:|]\s*(-?\d+(?:\.\d+)?)\s*$/);
    data.push(legacy ? [legacy[1].trim(), legacy[2]] : t.split(',').map((c) => c.trim()));
  }
  spec.type = String(spec.opts.type || 'bar').toLowerCase(); spec.data = data.slice();
  if (data.length && data[0].slice(1).some((c) => Number.isNaN(bbNum(c)))) spec.header = data.shift();
  else spec.header = ['label', ...((data[0] || []).slice(1).map((_, i) => 'Series ' + (i + 1)))];
  spec.rows = data.filter((r) => r.length >= 2).map((r) => [r[0], ...r.slice(1).map(bbNum)]);
  return spec;
}
function bbLegend(names) {
  if (names.length < 2) return '';
  return `<div class="bbleg">${names.map((n, i) => `<span><i style="background:${BB_PAL[i % BB_PAL.length]}"></i>${bbEsc(n)}</span>`).join('')}</div>`;
}
function bbTarget(spec) {
  const t = String(spec.opts.target || '').split('|'); const v = bbNum(t[0]);
  return !t[0].trim() || Number.isNaN(v) ? null : { v, label: (t[1] || 'Target').trim() };
}
function bbBarChart(spec) {
  const series = spec.header.slice(1), rows = spec.rows, stacked = /^(1|true|yes)$/i.test(spec.opts.stacked || '');
  const horiz = /^(1|true|yes)$/i.test(spec.opts.horizontal || '') || spec.type === 'funnel';
  const sums = rows.map((r) => (stacked ? r.slice(1).reduce((a, b) => a + Math.max(0, b || 0), 0) : Math.max(0, ...r.slice(1).map((v) => v || 0))));
  const tgt = bbTarget(spec), max = bbNice(Math.max(1e-9, ...sums, tgt ? tgt.v : 0)), W = 480, pad = 30;
  let out = '';
  if (horiz) {
    const rowH = 26, H = rows.length * rowH + 8, x0 = 120, span = W - x0 - 46;
    rows.forEach((r, i) => {
      const y = i * rowH + 4; let x = x0;
      out += `<text x="0" y="${y + 15}">${bbEsc(bbCut(r[0], 18))}</text>`;
      r.slice(1).forEach((v, s) => {
        const w = Math.max(1, ((v || 0) / max) * span), h = stacked ? 16 : 16 / series.length, yy = stacked ? y + 2 : y + 2 + s * h;
        out += `<rect x="${x}" y="${yy}" width="${w}" height="${h}" rx="3" fill="${BB_PAL[s % BB_PAL.length]}"><title>${bbEsc(r[0])}: ${v}</title></rect>`;
        if (stacked) x += w;
      });
      out += `<text x="${x0 + (sums[i] / max) * span + 5}" y="${y + 15}" class="bbmut">${bbFmt(sums[i])}</text>`;
    });
    if (tgt) { const tx = x0 + (tgt.v / max) * span; out += `<line x1="${tx}" y1="0" x2="${tx}" y2="${H}" class="bbtgt"/><text x="${tx + 3}" y="10" class="bbmut">${bbEsc(tgt.label)}</text>`; }
    return { svg: out, w: W, h: H, series };
  }
  const H = 210, base = H - 24, top = 14, span = base - top, slot = (W - pad) / Math.max(1, rows.length), bw = Math.min(46, slot * 0.7);
  for (let g = 0; g <= 4; g++) { const y = base - (span * g) / 4; out += `<line x1="${pad}" y1="${y}" x2="${W}" y2="${y}" class="bbgrid"/><text x="0" y="${y + 4}" class="bbmut">${bbFmt((max * g) / 4)}</text>`; }
  rows.forEach((r, i) => {
    const cx = pad + slot * i + slot / 2; let y = base;
    r.slice(1).forEach((v, s) => {
      const h = Math.max(1, ((v || 0) / max) * span), w = stacked ? bw : bw / series.length, x = stacked ? cx - bw / 2 : cx - bw / 2 + s * w;
      out += `<rect x="${x}" y="${(stacked ? y : base) - h}" width="${w}" height="${h}" rx="3" fill="${BB_PAL[s % BB_PAL.length]}"><title>${bbEsc(r[0])} ${bbEsc(series[s] || '')}: ${v}</title></rect>`;
      if (stacked) y -= h;
    });
    out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="bbmut">${bbEsc(bbCut(r[0], Math.max(4, Math.floor(slot / 6.5))))}</text>`;
  });
  if (tgt) { const ty = base - (tgt.v / max) * span; out += `<line x1="${pad}" y1="${ty}" x2="${W}" y2="${ty}" class="bbtgt"/><text x="${W - 4}" y="${ty - 4}" text-anchor="end" class="bbmut">${bbEsc(tgt.label)}</text>`; }
  return { svg: out, w: W, h: H, series };
}
function bbLineChart(spec, area) {
  const series = spec.header.slice(1), rows = spec.rows, W = 480, H = 210, pad = 30, base = H - 24, top = 14, span = base - top;
  const vals = rows.flatMap((r) => r.slice(1).filter((v) => !Number.isNaN(v))), tgt = bbTarget(spec);
  const lo0 = Math.min(0, ...vals), lo = lo0 < 0 ? -bbNice(-lo0) : 0, rng = bbNice(Math.max(1e-9, ...vals, tgt ? tgt.v : 0) - lo);
  const X = (i) => pad + ((W - pad - 8) * i) / Math.max(1, rows.length - 1), Y = (v) => base - ((v - lo) / rng) * span;
  let out = '';
  for (let g = 0; g <= 4; g++) { const v = lo + (rng * g) / 4; out += `<line x1="${pad}" y1="${Y(v)}" x2="${W}" y2="${Y(v)}" class="bbgrid"/><text x="0" y="${Y(v) + 4}" class="bbmut">${bbFmt(v)}</text>`; }
  series.forEach((name, s) => {
    const pts = rows.map((r, i) => [X(i), Y(Number.isNaN(r[s + 1]) ? lo : r[s + 1])]), c = BB_PAL[s % BB_PAL.length];
    const d = pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    if (area && pts.length) out += `<polygon points="${pts[0][0].toFixed(1)},${base} ${d} ${pts[pts.length - 1][0].toFixed(1)},${base}" fill="${c}" opacity=".18"/>`;
    out += `<polyline points="${d}" fill="none" stroke="${c}" stroke-width="2"/>`;
    if (pts.length <= 40) out += pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="${c}"><title>${bbEsc(rows[i][0])} ${bbEsc(name)}: ${rows[i][s + 1]}</title></circle>`).join('');
  });
  const step = Math.max(1, Math.ceil(rows.length / 6));
  rows.forEach((r, i) => { if (i % step === 0 || i === rows.length - 1) out += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="bbmut">${bbEsc(bbCut(r[0], 12))}</text>`; });
  if (tgt) out += `<line x1="${pad}" y1="${Y(tgt.v)}" x2="${W}" y2="${Y(tgt.v)}" class="bbtgt"/><text x="${W - 4}" y="${Y(tgt.v) - 4}" text-anchor="end" class="bbmut">${bbEsc(tgt.label)}</text>`;
  return { svg: out, w: W, h: H, series };
}
function bbPieChart(spec) {
  const rows = spec.rows.filter((r) => (r[1] || 0) > 0), total = rows.reduce((a, r) => a + r[1], 0) || 1, cx = 105, cy = 105, R = 92;
  let a0 = -Math.PI / 2, out = '';
  rows.forEach((r, i) => {
    const a1 = a0 + (r[1] / total) * Math.PI * 2, c = BB_PAL[i % BB_PAL.length], big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a) => `${(cx + R * Math.cos(a)).toFixed(2)},${(cy + R * Math.sin(a)).toFixed(2)}`;
    out += rows.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${c}"/>` : `<path d="M${cx},${cy} L${p(a0)} A${R},${R} 0 ${big} 1 ${p(a1)} Z" fill="${c}" stroke="var(--bg-surf)" stroke-width="1.5"><title>${bbEsc(r[0])}: ${r[1]}</title></path>`;
    out += `<rect x="232" y="${14 + i * 22}" width="10" height="10" rx="2" fill="${c}"/><text x="248" y="${23 + i * 22}">${bbEsc(bbCut(r[0], 20))} <tspan class="bbmut">${Math.round((r[1] / total) * 1000) / 10}%</tspan></text>`;
    a0 = a1;
  });
  return { svg: out, w: 480, h: Math.max(214, rows.length * 22 + 20), series: [] };
}
function bbGauge(spec) {
  const r = spec.rows[0] || ['', 0], v = r[1] || 0, max = r[2] || bbNum(spec.opts.max) || 100, f = Math.max(0, Math.min(1, v / (max || 1)));
  const a = Math.PI * (1 - f), cx = 240, cy = 130, R = 100, end = `${(cx + R * Math.cos(a)).toFixed(1)},${(cy - R * Math.sin(a)).toFixed(1)}`;
  const out = `<path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy}" fill="none" stroke="var(--bg-surf2)" stroke-width="18"/>`
    + `<path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${end}" fill="none" stroke="${BB_PAL[0]}" stroke-width="18"/>`
    + `<text x="${cx}" y="${cy - 10}" text-anchor="middle" class="bbbig">${bbFmt(v)}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" class="bbmut">of ${bbFmt(max)} ${bbEsc(r[0])}</text>`;
  return { svg: out, w: 480, h: 150, series: [] };
}
function bbScatter(spec) {
  const pts = spec.rows.map((r) => [bbNum(r[0]), r[1], r[2]]).filter((p) => !Number.isNaN(p[0]) && !Number.isNaN(p[1]));
  if (!pts.length) return null;
  const W = 480, H = 210, pad = 30, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(...ys), X = (x) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - pad - 10), Y = (y) => 186 - ((y - y0) / (y1 - y0 || 1)) * 170;
  let out = `<line x1="${pad}" y1="186" x2="${W}" y2="186" class="bbgrid"/><text x="0" y="190" class="bbmut">${bbFmt(y0)}</text><text x="0" y="20" class="bbmut">${bbFmt(y1)}</text>`;
  out += pts.map((p) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.5" fill="${BB_PAL[0]}" opacity=".85"><title>${p[0]}, ${p[1]}</title></circle>`).join('');
  return { svg: out, w: W, h: H, series: [] };
}
function bbTable(spec) {
  return `<div class="tblwrap"><table>${spec.header.length ? `<thead><tr>${spec.header.map((h) => `<th>${bbEsc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${spec.rows.map((r) => `<tr>${r.map((c) => `<td>${bbEsc(Number.isNaN(c) ? '' : c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderChartBlock(raw) {
  const spec = bbChartSpec(raw);
  if (!BB_DRAWN.has(spec.type) && spec.data.length) return `<div class="md-chart">${spec.opts.title ? `<div class="bbtitle">${bbEsc(spec.opts.title)}</div>` : ''}<div class="bbmut-note">${bbEsc(spec.type)} chart shown as a table</div>${bbTable({ header: [], rows: spec.data })}</div>`;
  if (!spec.rows.length) return `<div class="codeblk"><div class="codehdr"><span>chart</span></div><pre><code>${bbEsc(raw)}</code></pre></div>`;
  const draw = { bar: bbBarChart, funnel: bbBarChart, line: (s) => bbLineChart(s, false), area: (s) => bbLineChart(s, true), pie: bbPieChart, donut: bbPieChart, gauge: bbGauge, scatter: bbScatter }[spec.type];
  const fig = draw ? draw(spec) : null, title = spec.opts.title ? `<div class="bbtitle">${bbEsc(spec.opts.title)}</div>` : '';
  if (!fig) return `<div class="md-chart">${title}<div class="bbmut-note">${bbEsc(spec.type)} chart shown as a table</div>${bbTable(spec)}</div>`;
  return `<div class="md-chart">${title}<svg class="bbsvg" width="100%" viewBox="0 0 ${fig.w} ${fig.h}" role="img">${fig.svg}</svg>${bbLegend(fig.series)}</div>`;
}

// ---------- mermaid: flowcharts and sequence diagrams ----------
const BB_SHAPES = [['([', '])', 'stadium'], ['((', '))', 'circle'], ['[[', ']]', 'rect'], ['[(', ')]', 'rect'], ['{{', '}}', 'diamond'], ['[', ']', 'rect'], ['(', ')', 'round'], ['{', '}', 'diamond'], ['>', ']', 'rect']];
function bbNodeRef(tok, nodes) {
  const t = tok.trim().replace(/:::\w+$/, ''); if (!t) return '';
  const m = t.match(/^([A-Za-z0-9_\-.]+)\s*(.*)$/); if (!m) return '';
  const id = m[1], rest = m[2].trim();
  if (!nodes.has(id)) nodes.set(id, { id, label: id, shape: 'rect', order: nodes.size });
  for (const [o, c, shape] of BB_SHAPES) {
    if (rest.startsWith(o) && rest.endsWith(c)) { const n = nodes.get(id); n.label = rest.slice(o.length, rest.length - c.length).replace(/^"|"$/g, '').trim() || id; n.shape = shape; break; }
  }
  return id;
}
const BB_EDGE = /\s*--\s*([^->|\s][^>|]*?)\s*-->\s*|\s*(<?(?:-{2,}|={2,}|-\.+-?)(?:>|o|x)?)\s*(?:\|([^|]*)\|)?\s*/;
function bbParseFlow(lines) {
  const nodes = new Map(), edges = []; let dir = 'TD';
  const head = (lines[0] || '').match(/^(?:graph|flowchart)\s+(TD|TB|LR|RL|BT)/i); if (head) dir = head[1].toUpperCase();
  for (const raw of lines.slice(1)) {
    const ln = raw.trim();
    if (!ln || /^(%%|subgraph\b|end\b|classDef\b|class\b|style\b|click\b|linkStyle\b|direction\b)/.test(ln)) continue;
    for (const part of [ln]) {
      let rest = part, prev = '', lbl = '', kind = '';
      while (rest.length) {
        const m = rest.match(BB_EDGE);
        const nodeTok = m ? rest.slice(0, m.index) : rest;
        const id = bbNodeRef(nodeTok, nodes);
        if (prev && id) edges.push({ a: prev, b: id, label: lbl, dashed: kind.includes('.'), thick: kind.includes('=') });
        if (!m) break;
        prev = id; kind = m[2] || '--'; lbl = (m[1] || m[3] || '').trim();
        rest = rest.slice(m.index + m[0].length);
      }
    }
  }
  return { nodes, edges, dir };
}
function bbLayoutFlow(g) {
  const ids = [...g.nodes.keys()], rank = new Map(ids.map((id) => [id, 0])), out = new Map(ids.map((id) => [id, []]));
  g.edges.forEach((e) => out.get(e.a)?.push(e.b));
  const state = new Map(), back = new Set();
  const visit = (id) => { state.set(id, 1); for (const n of out.get(id) || []) { if (state.get(n) === 1) back.add(id + '>' + n); else if (!state.get(n)) visit(n); } state.set(id, 2); };
  ids.forEach((id) => { if (!state.get(id)) visit(id); });
  for (let pass = 0; pass < ids.length; pass++) {
    let moved = false;
    g.edges.forEach((e) => { if (!back.has(e.a + '>' + e.b) && rank.get(e.b) < rank.get(e.a) + 1) { rank.set(e.b, rank.get(e.a) + 1); moved = true; } });
    if (!moved) break;
  }
  const layers = [];
  ids.forEach((id) => { const r = rank.get(id); (layers[r] = layers[r] || []).push(id); });
  const pos = new Map(); layers.forEach((L) => L.forEach((id, i) => pos.set(id, i)));
  for (let r = 1; r < layers.length; r++) {
    const bc = (id) => { const ps = g.edges.filter((e) => e.b === id && rank.get(e.a) === r - 1).map((e) => pos.get(e.a)); return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : pos.get(id); };
    layers[r].sort((a, b) => bc(a) - bc(b)); layers[r].forEach((id, i) => pos.set(id, i));
  }
  return layers;
}
function bbWrap(text, n) {
  const words = String(text).replace(/<br\s*\/?>/gi, ' ').split(/\s+/), lines = [''];
  words.forEach((w) => { const cur = lines[lines.length - 1]; if (cur && (cur + ' ' + w).length > n) lines.push(w); else lines[lines.length - 1] = cur ? cur + ' ' + w : w; });
  return lines.slice(0, 3).map((l, i, a) => (i === 2 && a.length === 3 && lines.length > 3 ? bbCut(l, n - 1) + '…' : bbCut(l, n)));
}
function bbDrawNode(n, x, y, w, h) {
  const lines = n.lines, c = `x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}"`;
  let shape = `<rect ${c} rx="${n.shape === 'round' ? 10 : n.shape === 'stadium' ? h / 2 : 4}" class="bbnode"/>`;
  if (n.shape === 'diamond') shape = `<polygon points="${x},${y - h / 2 - 6} ${x + w / 2 + 8},${y} ${x},${y + h / 2 + 6} ${x - w / 2 - 8},${y}" class="bbnode"/>`;
  if (n.shape === 'circle') shape = `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2 + 4}" class="bbnode"/>`;
  const t = lines.map((l, i) => `<tspan x="${x}" dy="${i ? 14 : 0}">${bbEsc(l)}</tspan>`).join('');
  return `${shape}<text x="${x}" y="${y + 4 - (lines.length - 1) * 7}" text-anchor="middle">${t}</text>`;
}
const bbExt = (n) => (n.shape === 'diamond' ? 6 : n.shape === 'circle' ? 4 : 0);
function renderFlowchart(lines) {
  const g = bbParseFlow(lines); if (!g.nodes.size) return null;
  const layers = bbLayoutFlow(g), horiz = g.dir === 'LR' || g.dir === 'RL', rev = g.dir === 'BT' || g.dir === 'RL';
  g.nodes.forEach((n) => { n.lines = bbWrap(n.label, 22); n.w = Math.max(60, Math.min(180, Math.max(...n.lines.map((l) => l.length)) * 7 + 22)); n.h = 18 + n.lines.length * 14; });
  const gapMain = horiz ? 70 : 54, gapCross = 24, P = new Map();
  const mainSize = layers.map((L) => Math.max(...L.map((id) => (horiz ? g.nodes.get(id).w : g.nodes.get(id).h)))), crossSize = layers.map((L) => L.reduce((a, id) => a + (horiz ? g.nodes.get(id).h : g.nodes.get(id).w) + gapCross, -gapCross));
  const crossMax = Math.max(...crossSize), mainTotal = mainSize.reduce((a, b) => a + b + gapMain, -gapMain);
  let m = 0;
  layers.forEach((L, r) => {
    let c = (crossMax - crossSize[r]) / 2;
    L.forEach((id) => { const n = g.nodes.get(id), cs = horiz ? n.h : n.w; const mm = rev ? mainTotal - m - mainSize[r] / 2 : m + mainSize[r] / 2; P.set(id, horiz ? [mm + 20, c + cs / 2 + 20] : [c + cs / 2 + 20, mm + 20]); c += cs + gapCross; });
    m += mainSize[r] + gapMain;
  });
  const W = (horiz ? mainTotal : crossMax) + 40, H = (horiz ? crossMax : mainTotal) + 40;
  let edges = '', nodes = '';
  g.edges.forEach((e) => {
    const A = P.get(e.a), B = P.get(e.b), na = g.nodes.get(e.a), nb = g.nodes.get(e.b); if (!A || !B) return;
    const sgn = (horiz ? B[0] - A[0] : B[1] - A[1]) >= 0 ? 1 : -1;
    const a = horiz ? [A[0] + sgn * na.w / 2, A[1]] : [A[0], A[1] + sgn * (na.h / 2 + bbExt(na))];
    const b = horiz ? [B[0] - sgn * nb.w / 2, B[1]] : [B[0], B[1] - sgn * (nb.h / 2 + bbExt(nb))];
    const mid = horiz ? `C${(a[0] + b[0]) / 2},${a[1]} ${(a[0] + b[0]) / 2},${b[1]}` : `C${a[0]},${(a[1] + b[1]) / 2} ${b[0]},${(a[1] + b[1]) / 2}`;
    edges += `<path d="M${a[0]},${a[1]} ${mid} ${b[0]},${b[1]}" class="bbedge${e.dashed ? ' dash' : ''}${e.thick ? ' thick' : ''}" marker-end="url(#bbarrow)"/>`;
    if (e.label) { const lx = (a[0] + b[0]) / 2, ly = (a[1] + b[1]) / 2, lw = Math.min(160, e.label.length * 6.5 + 10); edges += `<rect x="${lx - lw / 2}" y="${ly - 9}" width="${lw}" height="17" rx="4" class="bbelbl"/><text x="${lx}" y="${ly + 4}" text-anchor="middle" class="bbmut">${bbEsc(bbCut(e.label, 24))}</text>`; }
  });
  g.nodes.forEach((n, id) => { const p = P.get(id); nodes += bbDrawNode(n, p[0], p[1], n.w, n.h); });
  const defs = '<defs><marker id="bbarrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--tx2)"/></marker></defs>';
  return `<svg class="bbsvg" width="${Math.min(W, 640)}" style="max-width:100%" viewBox="0 0 ${W} ${H}" role="img">${defs}${edges}${nodes}</svg>`;
}
function renderSequence(lines) {
  const parts = [], idx = new Map(), msgs = [];
  const who = (n) => { const k = n.trim(); if (!idx.has(k)) { idx.set(k, parts.length); parts.push(k); } return idx.get(k); };
  for (const raw of lines.slice(1)) {
    const ln = raw.trim(); let m;
    if ((m = ln.match(/^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/))) { const i = who(m[1]); if (m[2]) parts[i] = m[2].trim(); continue; }
    if ((m = ln.match(/^([^-:>]+?)\s*(-{1,2})(>>|>|x|\))([+-]?)\s*([^:]+?)\s*:\s*(.*)$/))) { msgs.push({ a: who(m[1]), b: who(m[5]), text: m[6], dashed: m[2] === '--' }); continue; }
    if ((m = ln.match(/^Note\s+(?:over|left of|right of)\s+([^:,]+)(?:,\s*([^:]+))?\s*:\s*(.*)$/i))) msgs.push({ note: true, a: who(m[1]), b: who(m[2] || m[1]), text: m[3] });
  }
  if (!parts.length) return null;
  const col = 150, W = parts.length * col, H = 70 + msgs.length * 38 + 30, X = (i) => i * col + col / 2;
  let out = '<defs><marker id="bbsarrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--tx2)"/></marker></defs>';
  parts.forEach((p, i) => { out += `<line x1="${X(i)}" y1="40" x2="${X(i)}" y2="${H - 6}" class="bbgrid"/><rect x="${X(i) - 62}" y="6" width="124" height="30" rx="5" class="bbnode"/><text x="${X(i)}" y="25" text-anchor="middle">${bbEsc(bbCut(p, 18))}</text>`; });
  msgs.forEach((m, k) => {
    const y = 70 + k * 38;
    if (m.note) { const x0 = Math.min(X(m.a), X(m.b)) - 60, x1 = Math.max(X(m.a), X(m.b)) + 60; out += `<rect x="${x0}" y="${y - 14}" width="${x1 - x0}" height="24" rx="4" class="bbnote"/><text x="${(x0 + x1) / 2}" y="${y + 2}" text-anchor="middle">${bbEsc(bbCut(m.text, 40))}</text>`; return; }
    if (m.a === m.b) { out += `<path d="M${X(m.a)},${y} h40 v14 h-38" class="bbedge${m.dashed ? ' dash' : ''}" marker-end="url(#bbsarrow)"/><text x="${X(m.a) + 46}" y="${y + 4}" class="bbmut">${bbEsc(bbCut(m.text, 26))}</text>`; return; }
    const x1 = X(m.a), x2 = X(m.b) + (X(m.b) > x1 ? -2 : 2);
    out += `<text x="${(x1 + x2) / 2}" y="${y - 6}" text-anchor="middle">${bbEsc(bbCut(m.text, Math.floor(Math.abs(x2 - x1) / 6.5) || 20))}</text><line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="bbedge${m.dashed ? ' dash' : ''}" marker-end="url(#bbsarrow)"/>`;
  });
  return `<svg class="bbsvg" width="${Math.min(W, 640)}" style="max-width:100%" viewBox="0 0 ${W} ${H}" role="img">${out}</svg>`;
}
function renderMermaidBlock(raw) {
  const lines = String(raw || '').split('\n').flatMap((l) => l.split(/;(?=\s|$)/)).map((l) => l.replace(/%%.*$/, '')).filter((l) => l.trim());
  const kind = (lines[0] || '').trim().split(/\s+/)[0].toLowerCase();
  let svg = null;
  try { svg = kind === 'graph' || kind === 'flowchart' ? renderFlowchart(lines) : kind === 'sequencediagram' ? renderSequence(lines) : null; } catch { svg = null; }
  const hdr = `<div class="codehdr"><span>mermaid${svg ? '' : ' (not drawn: ' + bbEsc(kind || 'empty') + ')'}</span><button class="xs" onclick="copyCode(this)">Copy</button></div>`;
  const src = `<pre${svg ? ' hidden' : ''}><code>${bbEsc(raw.replace(/\n$/, ''))}</code></pre>`;
  return `<div class="codeblk bbdiagram">${hdr}${svg ? `<div class="bbdiag">${svg}</div>` : ''}${src}</div>`;
}

// ---------- static html ----------
const BB_HTML_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`;
const BB_HTML_BASE = '<style>html,body{margin:0;padding:8px;background:#fff;color:#111;font:14px -apple-system,Segoe UI,sans-serif}</style>';
function bbFitFrame(f) {
  try { const d = f.contentDocument; if (d && d.documentElement) f.style.height = Math.min(900, Math.max(40, d.documentElement.scrollHeight + 2)) + 'px'; } catch {}
}
function renderHtmlBlock(raw) {
  // the sandbox grants no script permission, so no JS runs inside; allow-same-origin only lets the parent read the height.
  const doc = BB_HTML_CSP + BB_HTML_BASE + String(raw || '');
  return `<div class="codeblk"><div class="codehdr"><span>html</span><button class="xs" onclick="copyCode(this)">Copy</button></div>`
    + `<iframe class="bbhtml" sandbox="allow-same-origin" referrerpolicy="no-referrer" loading="lazy" onload="bbFitFrame(this)" srcdoc="${bbEsc(doc)}"></iframe>`
    + `<pre hidden><code>${bbEsc(String(raw || '').replace(/\n$/, ''))}</code></pre></div>`;
}
// Finished blocks repeat on every streaming tick and every re-open; draw each once.
const BB_MEMO = new Map(), BB_RICH = { chart: renderChartBlock, mermaid: renderMermaidBlock, html: renderHtmlBlock };
function renderRichBlock(lang, code) {
  const draw = BB_RICH[String(lang || '').toLowerCase()]; if (!draw) return '';
  const key = lang + '\u0000' + code, hit = BB_MEMO.get(key); if (hit !== undefined) return hit;
  const html = draw(code);
  if (BB_MEMO.size >= 64) BB_MEMO.delete(BB_MEMO.keys().next().value);
  BB_MEMO.set(key, html); return html;
}
if (typeof module !== 'undefined') module.exports = { bbChartSpec, renderChartBlock, renderMermaidBlock, renderHtmlBlock, renderRichBlock, bbParseFlow, bbLayoutFlow };
