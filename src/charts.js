// Small SVG chart helpers. No external library, so the page works offline.
const $ = (s, root = document) => root.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return n;
};
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
// Serbian number format: decimal comma, thousands dot
const nf = (v, d = 0) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'nije dostupno';
  const [a, b] = Math.abs(v).toFixed(d).split('.');
  return (v < 0 && +v.toFixed(d) !== 0 ? '−' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (b ? ',' + b : '');
};
const pct = (v, d = 1) => nf(100 * v, d) + '%';
// 1 scenario, 2-4 scenarija, 5+ scenarija
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
const niti = n => `${n} ${plural(n, 'nit', 'niti', 'niti')}`;

const tip = $('#tip');
function showTip(e, text) {
  tip.textContent = text; tip.classList.add('on');
  const r = tip.getBoundingClientRect(), gap = 14;
  tip.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX + gap + r.width > innerWidth ? e.clientX - r.width - gap : e.clientX + gap)) + 'px';
  tip.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, e.clientY - r.height - gap < 0 ? e.clientY + gap : e.clientY - r.height - gap)) + 'px';
}
const hideTip = () => tip.classList.remove('on');

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, text) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
  if (text !== undefined) n.textContent = text;
  return n;
}
function ticks(low, high, count = 5) {
  const raw = (high - low) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw - 1e-12);
  const out = [];
  for (let v = Math.ceil(low / step - 1e-9) * step; v <= high + step * 1e-6; v += step) out.push(+v.toPrecision(12));
  return out;
}

/* A plot area with axes.
   x, y: {min, max, ticks, format, label, log}; returns drawing helpers in data coordinates. */
function frame(box, { x, y, left = 3.6, right = 1.2, top = .8, bottom = 3 }) {
  const w = box.clientWidth, h = box.clientHeight, r = rem(), s = svg('svg', { role: 'img', viewBox: `0 0 ${w} ${h}` });
  box.replaceChildren(s);
  const L = left * r, R = w - right * r, T = top * r, B = h - bottom * r, fs = .84 * r;
  const map = (a, p, q) => a.log ? v => p + (Math.log(v) - Math.log(a.min)) / (Math.log(a.max) - Math.log(a.min)) * (q - p)
    : v => p + (v - a.min) / (a.max - a.min) * (q - p);
  const X = map(x, L, R), Y = map(y, B, T);
  const add = (tag, a, t) => { const n = svg(tag, a, t); s.append(n); return n; };
  const text = (px, py, t, a = {}) => add('text', { x: px, y: py, 'font-size': fs, fill: css('--ink'), ...a }, t);
  for (const v of y.ticks || ticks(y.min, y.max)) {
    add('line', { x1: L, x2: R, y1: Y(v), y2: Y(v), stroke: css('--grid') });
    text(L - .5 * r, Y(v) + fs * .35, (y.format || nf)(v), { 'text-anchor': 'end', fill: css('--soft') });
  }
  if (x.ticks !== false) for (const v of x.ticks || ticks(x.min, x.max))
    text(X(v), B + 1.25 * r, (x.format || nf)(v), { 'text-anchor': 'middle', fill: css('--soft') });
  add('line', { x1: L, x2: R, y1: B, y2: B, stroke: '#9fb0ba' });
  if (x.label) text((L + R) / 2, B + 2.55 * r, x.label, { 'text-anchor': 'middle', fill: css('--soft') });
  const halo = { stroke: css('--surface'), 'stroke-width': .28 * r, 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
  return {
    s, X, Y, L, R, T, B, r, fs, add, text, halo,
    line(points, color, a = {}) {
      add('path', { d: points.map((p, i) => (i ? 'L' : 'M') + X(p[0]) + ' ' + Y(p[1])).join(''), fill: 'none', stroke: color, 'stroke-width': .13 * r, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...a });
    },
    dot(vx, vy, color, note, size = .3) {
      const c = add('circle', { cx: X(vx), cy: Y(vy), r: size * r, fill: color, stroke: css('--surface'), 'stroke-width': .1 * r });
      if (note) this.hover(add('circle', { cx: X(vx), cy: Y(vy), r: .95 * r, fill: 'transparent' }), note);
      return c;
    },
    range(vx, low, high, color, a = {}) {
      add('line', { x1: X(vx), x2: X(vx), y1: Y(low), y2: Y(high), stroke: color, 'stroke-width': .1 * r, 'stroke-linecap': 'round', ...a });
    },
    hover(node, note) {
      node.addEventListener('pointermove', e => showTip(e, note));
      node.addEventListener('pointerleave', hideTip);
      node.append(svg('title', {}, note));
      node.addEventListener('pointerenter', () => node.querySelector('title')?.remove(), { once: true });
    }
  };
}

/* Horizontal bars. rows: {name, value, color, label, note, parts:[{value,color,opacity}]} */
function bars(box, rows, { max, labelWidth = 9, valueWidth = 5.5, thick = 1.15 } = {}) {
  const w = box.clientWidth, h = box.clientHeight, r = rem(), s = svg('svg', { role: 'img', viewBox: `0 0 ${w} ${h}` });
  box.replaceChildren(s);
  max = max || Math.max(...rows.map(d => d.value), 1e-9);
  const L = labelWidth * r, W = w - L - valueWidth * r, step = h / rows.length, t = Math.min(thick * r, step * .62), fs = Math.min(.95 * r, step * .8);
  const block = (x, y, width, last) => {
    const q = last ? Math.min(.2 * r, width) : 0;
    return `M${x} ${y}h${width - q}q${q} 0 ${q} ${q}v${t - 2 * q}q0 ${q} ${-q} ${q}h${q - width}z`;
  };
  rows.forEach((d, i) => {
    const y = step * i + (step - t) / 2;
    s.append(svg('text', { x: 0, y: y + t / 2 + fs * .35, 'font-size': fs, fill: css('--ink') }, d.name));
    let x = L;
    const parts = d.parts || [{ value: d.value, color: d.color }];
    parts.forEach((p, k) => {
      const width = Math.max(p.value / max * W - (k ? 2 : 0), p.value > 0 ? 2 : 0);
      if (p.value > 0) s.append(svg('path', { d: block(x + (k ? 2 : 0), y, width, k === parts.length - 1 || !parts.slice(k + 1).some(q => q.value > 0)), fill: p.color, 'fill-opacity': p.opacity || 1 }));
      x += p.value / max * W;
    });
    s.append(svg('text', { x: x + .55 * r, y: y + t / 2 + fs * .35, 'font-size': fs, 'font-weight': 500, fill: css('--ink') }, d.label));
    const hit = svg('rect', { x: 0, y: step * i, width: w, height: step, fill: 'transparent' });
    hit.addEventListener('pointermove', e => showTip(e, d.note || `${d.name}: ${d.label}`));
    hit.addEventListener('pointerleave', hideTip);
    s.append(hit);
  });
}

function table(head, rows) {
  return el('table', {}, el('thead', {}, el('tr', {}, head.map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', {}, c instanceof Node ? c : String(c)))))));
}
const key = (color, kind = '') => el('span', { class: 'key ' + kind, style: `--c:${color}` });
const legend = items => el('div', { class: 'legend' }, items.map(([c, name, kind]) => el('span', {}, key(c, kind), name)));

/* Card with a chart that can be flipped to its data and source file.
   spec() returns {title, take, draw(box), legend, table:[head, rows], source, extra} for the current controls. */
const cards = [];
function card(spec, cls = '') {
  const node = el('div', { class: 'card ' + cls });
  let flipped = false;
  const update = () => {
    const d = spec();
    const plot = el('div', { class: 'plot', 'aria-label': d.title });
    const flip = d.table && el('button', { class: 'flip', onclick: () => { flipped = !flipped; update(); } }, flipped ? 'Grafikon' : 'Podaci');
    node.replaceChildren(
      el('header', {}, el('h3', {}, d.title), d.control, flip || null),
      ...(d.take ? [el('p', { class: 'take' }, d.take)] : []),
      ...(flipped && d.table
        ? [el('div', { class: 'data', tabindex: 0 }, el('div', {}, table(...d.table))), el('p', { class: 'source' }, 'Izvor: ' + d.source)]
        : [d.legend ? legend(d.legend) : null, plot, d.extra].filter(Boolean)));
    if (!(flipped && d.table) && plot.clientWidth && plot.clientHeight) d.draw(plot);
  };
  cards.push({ node, update });
  return node;
}
function redraw(root = document) {
  hideTip();
  for (const c of cards) if (root.contains(c.node) && c.node.offsetParent) c.update();
}
function segment(options, get, set, cls = '') {
  const node = el('div', { class: 'seg ' + cls, role: 'group' });
  const paint = () => node.replaceChildren(...options().map(([value, name, off]) =>
    el('button', { 'aria-pressed': String(get() === value), disabled: off, onclick: () => { set(value); } }, name)));
  paint(); node.paint = paint;
  return node;
}
