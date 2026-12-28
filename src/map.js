// Street map on a canvas. Coordinates are simulator metres, y points north.
const PLACE = { 'Republic Square': 'Trg republike', 'Nikola Tesla Museum': 'Muzej Nikole Tesle', 'Saint Sava Temple': 'Hram Svetog Save' };
const place = n => PLACE[n] || n;

class CityMap {
  constructor(canvas, { focus, soft = false }) {
    this.canvas = canvas; this.focus = focus; this.soft = soft; this.paths = null;
  }
  // focus() returns [x0, y0, x1, y1, shift]; shift moves the centre right by a share of the width
  fit() {
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio || 1;
    if (!w || !h) return false;
    const [x0, y0, x1, y1, shift = 0, share = 1] = this.focus();
    const signature = [w, h, d, x0, y0, x1, y1, shift].join();
    if (signature === this.signature) return true;
    this.signature = signature;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    this.k = Math.min(w * share / (x1 - x0), h / (y1 - y0)); this.d = d; this.w = w; this.h = h;
    this.ox = w * (.5 + shift) - (x0 + x1) / 2 * this.k; this.oy = h / 2 + (y0 + y1) / 2 * this.k;
    this.base();
    return true;
  }
  X(x) { return this.ox + x * this.k; }
  Y(y) { return this.oy - y * this.k; }
  base() {
    const map = DATA.map, back = this.back = document.createElement('canvas');
    back.width = this.canvas.width; back.height = this.canvas.height;
    const c = back.getContext('2d');
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    c.fillStyle = this.soft ? css('--ground') : '#f8fafb'; c.fillRect(0, 0, this.w, this.h);
    if (!map) return;
    c.setTransform(this.d * this.k, 0, 0, -this.d * this.k, this.d * this.ox, this.d * this.oy);
    const area = (list, color) => {
      c.fillStyle = color;
      for (const rings of list) {
        c.beginPath();
        for (const r of rings) { for (let i = 0; i < r.length; i += 2) i ? c.lineTo(r[i], r[i + 1]) : c.moveTo(r[0], r[1]); c.closePath(); }
        c.fill('evenodd');
      }
    };
    area(map.park, '#dfeadf'); area(map.water, '#cfe0ea');
    const lines = (list, color, px) => {
      c.beginPath();
      for (const l of list) {
        let x = l[0], y = l[1]; c.moveTo(x, y);
        for (let i = 2; i < l.length; i += 2) c.lineTo(x += l[i], y += l[i + 1]);
      }
      c.strokeStyle = color; c.lineWidth = px / this.k; c.lineJoin = c.lineCap = 'round'; c.stroke();
    };
    const u = rem() / 20;
    lines(map.walk, '#d5c9b8', .9 * u);
    lines(map.local, '#cdd6db', 1.2 * u);
    lines(map.major, '#a9b8c1', 2.4 * u);
  }
  start() {
    if (!this.fit()) return null;
    const c = this.canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.back, 0, 0);
    c.setTransform(this.d, 0, 0, this.d, 0, 0); c.lineJoin = c.lineCap = 'round';
    return c;
  }
  path(c, points, color, width, alpha = 1) {
    c.beginPath(); points.forEach((p, i) => i ? c.lineTo(this.X(p[0]), this.Y(p[1])) : c.moveTo(this.X(p[0]), this.Y(p[1])));
    c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width; c.stroke(); c.globalAlpha = 1;
  }
  dot(c, x, y, r, color, ring) {
    c.beginPath(); c.arc(this.X(x), this.Y(y), r, 0, 7);
    if (ring) { c.strokeStyle = '#fff'; c.lineWidth = ring * 2; c.stroke(); }
    c.fillStyle = color; c.fill();
  }
  // Numbered stops with names. The first and last are the start and the end of the tour.
  stops(c, order, color, on = '#fff', reached = 99) {
    const r = rem(), at = Object.fromEntries((DATA.map?.attractions || []).map(a => [a.name, a.at]));
    const side = { 'Nikola Tesla Museum': 1, 'Slavija': -1, 'Saint Sava Temple': 1, 'Kalemegdan': -1, 'Republic Square': -1 };
    order.forEach((name, i) => {
      if (!at[name]) return;
      const [x, y] = at[name], hit = i <= reached, px = this.X(x), py = this.Y(y);
      this.dot(c, x, y, .78 * r, color, .14 * r);
      if (!hit) this.dot(c, x, y, .62 * r, '#fff');
      c.font = `600 ${.8 * r}px Fira`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = hit ? on : css('--ink');
      c.fillText(i + 1, px, py + .04 * r);
      const s = side[name] || 1;
      const extra = i === 0 ? ' (početak)' : i === order.length - 1 ? ' (kraj)' : '';
      c.font = `500 ${.95 * r}px Fira`; c.textAlign = s > 0 ? 'left' : 'right';
      c.lineWidth = .3 * r; c.strokeStyle = '#ffffffe6'; c.strokeText(place(name) + extra, px + s * 1.15 * r, py);
      c.fillStyle = css('--ink'); c.fillText(place(name) + extra, px + s * 1.15 * r, py);
    });
  }
}

/* Recorded street geometry between consecutive stops, taken from the simulator traces. */
const LEGS = {};
for (const id of ['initial', 'nearest', 'normal']) {
  const run = DATA['replay_' + id];
  if (run) run.legs.forEach((leg, i) => { LEGS[run.order[i] + '>' + run.order[i + 1]] = leg; });
}
const routePath = order => {
  const legs = order.slice(1).map((b, i) => LEGS[order[i] + '>' + b]);
  return legs.every(Boolean) ? legs : null;
};

// Position on a list of [t, x, y] samples by linear interpolation between recorded samples
function along(samples, t) {
  let a = 0, b = samples.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; samples[m][0] <= t ? a = m : b = m - 1; }
  const p = samples[a], q = samples[a + 1];
  if (!q || t <= p[0]) return [p[1], p[2]];
  const w = (t - p[0]) / (q[0] - p[0]);
  return [p[1] + w * (q[1] - p[1]), p[2] + w * (q[2] - p[2])];
}
// Current part of a tourist track: [state, stops visited, samples]
function touristAt(track, t) {
  const parts = track.parts, last = parts[parts.length - 1];
  if (t < parts[0][2][0][0]) return null;
  let i = 0;
  while (i + 1 < parts.length && parts[i + 1][2][0][0] <= t) i++;
  const part = parts[i], next = parts[i + 1];
  // Bridge the single step between two recorded states
  const samples = next ? [...part[2], next[2][0]] : part[2];
  return { state: part[0], stop: part[1], at: along(samples, t), done: part === last && part[0] === 4 };
}
const clock = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

class Player {
  constructor(draw) { this.t = 0; this.end = 1; this.speed = 120; this.on = false; this.draw = draw; }
  play() { if (this.t >= this.end) this.t = 0; this.on = true; this.last = performance.now(); requestAnimationFrame(n => this.tick(n)); this.draw(); }
  pause() { this.on = false; this.draw(); }
  toggle() { this.on ? this.pause() : this.play(); }
  seek(t) { this.t = Math.max(0, Math.min(this.end, t)); this.draw(); }
  tick(now) {
    if (!this.on) return;
    this.t = Math.min(this.end, this.t + Math.min(.1, (now - this.last) / 1000) * this.speed); this.last = now;
    if (this.t >= this.end) this.on = false;
    this.draw();
    if (this.on) requestAnimationFrame(n => this.tick(n));
  }
}
