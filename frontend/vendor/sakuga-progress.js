// From https://github.com/finktheartist/sakuga-vfx (progress/progress.js, commit 7528b25), MIT licence in sakuga.LICENSE.
// Changed: the shared core is left out, as sakuga-button.js already provides it, so import that file first.
// The smoke is smaller, and smaller again on a bar with the compact class.

// Sakuga Progress: a loading bar with a storm cloud riding the leading edge.
// The cloud grows as the bar fills and drags back when it surges; wisps tear off it and speed lines trail it. Pebbles lift off a ground
// line as the edge passes over them, and ゴゴゴゴ rumbles once it is under way. At 100 a burst goes off behind the bar with ドン!, a check
// lands above it, and two small clouds are left on the ground.
//
// One file, no dependencies. Load it with a script tag and use <sakuga-progress label="Loading"></sakuga-progress>,
// then call el.set(n) with progress from 0 to 1. It fires sakuga:done once when the bar reaches the end.
// With the demo attribute it plays a load by itself, on a loop.
(() => {
function component(fx) {
const { Spring, clamp, lerp, rnd, at, esc, persist, blob, shape, puff, lines, ticks, burst, shards, sfx } = fx;
const LOBES = [[0, -0.95, 1], [0.78, -0.55, 0.74], [-0.72, -0.78, 0.72], [0.36, -1.7, 0.7], [-0.4, -1.62, 0.62], [1.1, -1.32, 0.52], [-1.18, -0.28, 0.52], [0.62, 0.3, 0.5], [-0.86, 0.5, 0.52], [-1.5, 0.82, 0.38], [-2.05, 1.0, 0.24], [0.16, 0.72, 0.4]];

class SakugaProgress extends fx.Base {
  static observedAttributes = ['value', 'label'];
  static css = `
    :host { display: block; width: var(--sk-progress-width, 280px); max-width: 100%; }
    .prog { position: relative; padding-top: 70px; }
    :host([demo]) .prog { cursor: pointer; }
    .bar { position: relative; height: 38px; border: 4px solid var(--sk-ink); border-radius: 19px; background: var(--sk-card); overflow: hidden; }
    .bar i { position: relative; display: block; height: 100%; width: calc(var(--v, 0) * 100%); background: var(--sk-fill); }
    .bar i::before, .bar i::after { content: ""; position: absolute; top: 5px; height: 11px; width: 9px; background: #fff; border-radius: 2px; transform: skewX(-28deg); left: 22px; opacity: .92; }
    .bar i::after { left: 37px; width: 6px; }
    .pct { display: table; margin: 64px auto 0; padding: 3px 13px 4px; border: 2.5px solid var(--sk-ink); background: var(--sk-card); box-shadow: 5px 5px 0 var(--sk-fill); transform: skewX(-12deg); font: italic 900 21px/1.1 "Marker Felt", "Chalkboard SE", "Comic Sans MS", -apple-system, "Segoe UI", sans-serif; letter-spacing: -.01em; white-space: nowrap; will-change: transform; }`;
  get value() { return this.goal; }
  get done() { return !!this.doneAt; }
  attributeChangedCallback(name, _, v) { if (!this.box) return; if (name === 'value') this.set(v === null ? 0 : +v); else this.box.setAttribute('aria-label', v || 'Loading'); }
  render() { return `<div class="prog" role="progressbar" part="progress" aria-label="${esc(this.getAttribute('label') || 'Loading')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="bar" part="bar"><i></i></div><span class="pct" part="label">0%</span></div>`; }
  // progress from 0 to 1. The bar eases toward it, so a jump still gets ridden. instant goes straight there.
  set(n, instant) {
    n = clamp(+n || 0); if (this.doneAt && n >= 1) return;
    if (n < this.p - 0.001 || instant) { if (n < this.p) this.clear(); this.p = n; }
    this.goal = n;
  }
  reset() { this.clear(); this.p = 0; this.goal = 0; }
  clear() { this.doneAt = 0; this.said = false; }
  setup() {
    this.box = this.$('.prog'); this.bar = this.$('.bar'); this.pct = this.$('.pct'); this.back = this.backLayer();
    this.p = 0; this.goal = clamp(+this.getAttribute('value') || 0); this.doneAt = 0; this.said = false; this.t = 0; this.acc = 0; this.spd = 0; this.lastPct = ''; this.vis = false;
    this.lobes = LOBES.map(([x, y, r], i) => ({ x, y, r, ph: rnd(6.28), w: rnd(1.4, 2.6), i }));
    this.peb = [0.14, 0.31, 0.5, 0.69, 0.87].map((u) => ({ u, s: rnd(3.4, 5.6), ph: rnd(6.28), rot: rnd(-0.5, 0.5), lift: new Spring(0, 70, 7), pts: [[-1, 0.4], [-0.5, -0.8], [0.5, -1], [1, 0.1], [0.3, 0.9]].map(([x, y]) => [x * rnd(0.8, 1.2), y * rnd(0.8, 1.2)]) }));
    this.size = new Spring(0, 90, 13); this.lag = new Spring(0, 120, 16); this.ck = new Spring(0, 260, 13); this.tag = new Spring(1, 500, 13); this.rest = new Spring(0, 160, 14);
    this.box.addEventListener('click', () => { if (this.hasAttribute('demo')) this.reset(); });
  }
  connectedCallback() { super.connectedCallback(); if (this.ready && !this.layer) this.layer = persist((k, tt, dt) => this.paint(tt, dt)); }
  disconnectedCallback() { super.disconnectedCallback(); if (this.layer) { this.layer.dead = true; this.layer = null; } }
  // the ground, the pebbles, the cloud and the check: drawn every frame on the effects layer
  paint(tt, dt) {
    if (!this.vis) return; const g = fx.g, P = fx.P, b = at(this.bar), L = b.x - b.w / 2, R = b.x + b.w / 2, p = this.p, done = this.doneAt, lead = L + 4 + (b.w - 8) * p, cy = b.y, gy = cy + b.h / 2 + 30;
    const reach = clamp(p * 1.25 + (done ? 1 : 0)), gx1 = lerp(L + 10, R - 10, reach);   // the ground draws itself out under the fill
    if (reach > 0.02) { g.strokeStyle = P.line; g.lineWidth = 1.4; g.beginPath(); g.moveTo(L + 10, gy); g.lineTo(gx1, gy); for (let x = L + 26; x < gx1 - 6; x += 37) { g.moveTo(x, gy); g.lineTo(x + 3, gy - 4); g.moveTo(x + 5, gy); g.lineTo(x + 6.5, gy - 2.5); } g.stroke(); }
    for (const q of this.peb) {   // a pebble lifts when the edge goes over it and drops when the load is done
      const px = L + b.w * q.u; q.lift.to = !done && lead > px - 16 ? 1 : 0; const up = q.lift.step(dt); if (reach < q.u - 0.04 && up < 0.01) continue;
      const y = gy - q.s * 0.7 - up * (7 + q.s * 1.5) + Math.sin(tt * 3 + q.ph) * 2 * up, path = new Path2D();
      g.save(); g.translate(px, y); g.rotate(q.rot + up * Math.sin(tt * 2 + q.ph) * 0.5); q.pts.forEach(([x, yy], n) => path[n ? 'lineTo' : 'moveTo'](x * q.s, yy * q.s)); path.closePath(); shape(path, 1.1, q.s * 0.5); g.restore();
      if (up > 0.15 && up < 0.9 && q.lift.v > 0.6) { g.save(); g.strokeStyle = P.accent; g.lineWidth = 2.4; g.beginPath(); for (const a of [-1.9, -1.57, -1.24]) { g.moveTo(px + Math.cos(a) * (q.s + 5), y + Math.sin(a) * (q.s + 5)); g.lineTo(px + Math.cos(a) * (q.s + 11), y + Math.sin(a) * (q.s + 11)); } g.stroke(); g.restore(); }
    }
    this.rest.to = done ? 1 : 0; const rs = Math.max(0, this.rest.step(dt));   // the two small clouds left on the ground when it is over
    if (rs > 0.02) for (const [x, d] of [[L + 34, -1], [R - 40, 1]]) { blob([[x, gy - 9 * rs, 8 * rs], [x + 8 * d, gy - 6 * rs, 6 * rs], [x - 6 * d, gy - 5 * rs, 5.5 * rs], [x + 2 * d, gy - 15 * rs, 5.5 * rs]].map(([cx, cyy, r], n) => [cx, cyy, r * (1 + Math.sin(tt * 3 + n) * 0.06)]), 1.3, true, { lx: 1, arcs: true }); g.strokeStyle = P.line; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + d * 18, gy - 6); g.lineTo(x + d * 25, gy - 6); g.moveTo(x + d * 19, gy - 1.5); g.lineTo(x + d * 23, gy - 1.5); g.stroke(); }
    this.size.to = done || p < 0.015 ? 0 : (10 + 25 * Math.sqrt(p)) * (this.classList.contains('compact') ? 0.4 : 0.65); this.lag.to = this.spd; const S = Math.max(0, this.size.step(dt)), drag = this.lag.step(dt);   // the cloud
    if (S > 0.6) blob(this.lobes.map((l) => { const boil = 1 + 0.16 * Math.sin(tt * l.w + l.ph), roll = 0.82 + 0.22 * Math.sin(tt * 2.6 - l.i * 0.9);   // lobes swell in turn, so it reads as rolling forward
      return [lead + 3 + (l.x + Math.cos(tt * l.w * 0.7 + l.ph) * 0.1 - drag * 1.6 * Math.max(0, -l.y) * 0.5) * S, cy - 3 + (l.y + Math.sin(tt * l.w * 0.7 + l.ph) * 0.1) * S, l.r * S * boil * roll]; }), 1.6, true, { lx: 1, arcs: true, deep: 1.7 });
    this.ck.to = done ? 1 : 0; const c = Math.max(0, this.ck.step(dt));   // the check
    if (c > 0.02) { const x = b.x + 4, y = cy - b.h / 2 - 56; g.save(); g.translate(x, y); g.rotate((1 - c) * -0.5); g.scale(c, c);
      g.save(); g.strokeStyle = P.accent; g.lineWidth = 9; g.lineJoin = 'miter'; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-28, 2); g.lineTo(-8, 22); g.lineTo(30, -26); g.stroke();
      g.lineCap = 'round'; g.lineWidth = 4; g.beginPath(); for (const [a, d] of [[-2.6, 58], [-2.95, 60], [-0.35, 56], [-0.1, 60]]) { g.moveTo(Math.cos(a) * d, Math.sin(a) * d * 0.7); g.lineTo(Math.cos(a) * (d + 13), Math.sin(a) * (d + 13) * 0.7); } g.stroke(); g.restore();
      const s = 15 * (0.9 + 0.1 * Math.sin(tt * 5)), q = s * 0.14, sp = new Path2D(); g.translate(74, 28); sp.moveTo(0, -s); sp.quadraticCurveTo(q, -q, s * 0.75, 0); sp.quadraticCurveTo(q, q, 0, s); sp.quadraticCurveTo(-q, q, -s * 0.75, 0); sp.quadraticCurveTo(-q, -q, 0, -s); g.fillStyle = P.fill; g.fill(sp); g.strokeStyle = P.ink; g.lineWidth = 2.4; g.stroke(sp); g.restore(); }
  }
  frame(dt) {
    this.t += dt; const r = this.box.getBoundingClientRect(); this.vis = r.bottom > -80 && r.top < innerHeight + 80;
    const demo = this.hasAttribute('demo'), smoke = this.classList.contains('compact') ? 0.4 : 0.65;
    if (demo && !this.doneAt) this.goal = Math.min(1, this.goal + dt * (0.14 + 0.115 * Math.sin(this.t * 2.1) + 0.07 * Math.sin(this.t * 4.7)));   // it loads in surges, not at one speed
    const was = this.p; if (!this.doneAt && this.p < this.goal) this.p = Math.min(this.goal, this.p + dt * clamp((this.goal - this.p) * 3, 0.12, 0.9));
    this.spd = lerp(this.spd, dt > 0 ? (this.p - was) / dt : 0, Math.min(1, dt * 8));
    const b = at(this.bar), L = b.x - b.w / 2, lead = L + 4 + (b.w - 8) * this.p, top = b.y - b.h / 2, p = this.p, spd = this.spd;
    if (!this.doneAt && this.vis) {
      if (p > 0.06 && spd > 0.02) { this.acc += dt * (4 + spd * 60) * smoke;   // wisps torn off the back of the cloud, and the lines of its speed
        while (this.acc > 1) { this.acc -= 1; const S = (10 + 25 * Math.sqrt(p)) * smoke;

          if (Math.random() < 0.5) puff(lead - S * rnd(0.9, 1.6), top - S * rnd(0.1, 0.9), { size: (rnd(3, 5.5) + p * 3) * smoke, n: 2, vx: -rnd(40, 90), vy: rnd(-12, 4), life: rnd(0.4, 0.7) });
          else lines(lead - S * 1.4, top - S * rnd(0.2, 1.3), { n: 1, dir: Math.PI, len: 30 + spd * 160, spread: 3, life: 0.3 });
          if (Math.random() < 0.16) ticks(lead + S * 1.1, top - S * 1.5, { dir: -0.7, n: 3, r: 4, len: 8, life: 0.35 }); } }
      if (!this.said && p > 0.3 && p < 0.9) { this.said = true; sfx('gogo', b.x - 34, top - 66, { size: 150, rot: -0.1, life: 2.9 }); ticks(b.x + 52, top - 84, { dir: -0.5, n: 2, r: 4, len: 10, life: 0.6 }); ticks(L + 8, top - 40, { dir: Math.PI + 0.3, n: 2, r: 4, len: 10, life: 0.6 }); }
    }
    if (!this.doneAt && p >= 1) {   // the end: a burst behind the bar, ドン!, clouds all round
      this.doneAt = this.t; const R = b.x + b.w / 2;
      if (this.vis) { burst(R - 74, b.y, { r: 92, spikes: 15, life: 0.5, layer: this.back }); burst(R - 60, b.y, { r: 40, life: 0.3 }); shards(R - 60, b.y, { n: 11, speed: 270, size: 7, life: 0.9, arc: 6.28 });
        for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + rnd(0.5); puff(R - 70 + Math.cos(a) * 70, b.y + Math.sin(a) * 34, { size: rnd(8, 13) * smoke, n: 4, vx: Math.cos(a) * 46, vy: Math.sin(a) * 30 - 8, life: rnd(0.6, 1) }); }
        sfx('don', b.x - 26, top - 62, { size: 170, rot: -0.12, life: 1.05 }); }
      this.tag.x = 1.5; this.emit('sakuga:done');
    } else if (demo && this.doneAt && this.t - this.doneAt > 3.6) this.reset();
    const n = this.doneAt ? 100 : Math.floor(p * 100), key = this.doneAt ? (this.getAttribute('done-label') || 'Complete ✓') : n + '%';
    if (key !== this.lastPct) { this.lastPct = key; this.pct.textContent = key; if (n % 5 === 0 && !this.doneAt) this.tag.x = 1.1; }
    this.pct.style.transform = `skewX(-12deg) scale(${this.tag.step(dt)})`;
    this.box.style.setProperty('--v', p); this.box.setAttribute('aria-valuenow', n);
  }
}
fx.define('sakuga-progress', SakugaProgress);
}

window.SakugaFX.registerWords({"don":[520,297,"M3 290C4 287 6 283 7 281C9 277 18 252 19 248C20 246 19 246 15 250C13 253 11 255 11 254C12 253 15 242 19 230C24 218 30 195 34 180C38 165 43 144 46 133C49 122 51 113 51 113C50 113 50 110 51 107C52 104 52 98 52 94C53 86 57 69 63 54C69 41 69 40 70 41C71 42 72 42 74 40L76 38L75 40C75 43 76 42 85 34C90 28 94 24 95 24C95 24 94 27 92 30C87 40 88 40 100 28C106 22 111 18 111 18C111 18 110 20 109 22C107 28 108 28 114 23C123 15 124 15 122 19C120 21 120 22 121 21C124 20 132 14 136 10C141 5 141 5 136 14C132 23 132 23 135 23C136 22 136 22 135 24C133 29 131 36 132 36C132 36 133 35 135 34C136 32 138 31 138 31C138 31 136 39 132 48C123 71 97 147 98 148C98 148 101 147 105 145C108 144 116 141 122 138C128 136 141 131 150 128C179 117 232 98 234 98C235 98 233 101 229 104C226 108 223 111 223 111C224 111 222 114 219 117C213 124 213 124 216 123C218 123 218 124 214 128C209 133 205 139 204 142C203 143 203 143 205 142C208 140 208 141 204 147C201 150 200 152 201 152C204 151 203 152 197 159C193 163 192 166 194 166C196 166 192 169 182 173C176 175 172 177 170 176C169 176 166 177 163 178C157 180 144 185 143 185C143 185 143 184 144 184C144 183 144 183 143 183C142 183 137 185 132 186C122 189 99 198 90 201L85 204L80 216C73 232 61 258 59 261C57 263 57 263 58 258L58 252L55 255C54 256 52 259 51 260C50 261 49 262 50 261C51 258 48 261 43 267C37 274 36 274 39 268C40 265 41 262 41 262C41 261 36 266 29 273C23 280 18 285 17 285C17 284 18 282 19 279C23 271 22 272 14 281C10 286 5 291 4 292L1 296L3 290ZM223 274C222 274 221 273 220 273C219 273 218 272 218 271C218 266 214 260 212 260C211 261 210 260 210 258C208 251 208 247 208 247C208 246 208 246 207 246C207 246 206 243 207 239C207 234 207 232 206 232C205 233 205 232 206 227C207 225 210 222 214 218C222 213 223 212 220 217C218 221 220 220 233 211C244 203 247 201 243 205C242 207 241 208 241 208C242 210 296 172 333 144C343 137 352 131 353 130C356 129 382 110 397 98C403 94 408 90 408 90C408 91 403 99 397 107C393 112 393 116 396 111C397 111 398 110 398 110C398 111 394 116 390 122C379 135 379 136 382 134C384 133 384 133 383 134C379 140 373 148 372 149C371 151 371 151 381 143C390 136 390 137 382 147C378 151 375 155 375 156C377 158 353 182 344 189C342 191 332 199 323 206C304 222 280 241 277 242C276 242 273 244 269 247C259 255 226 276 225 276C225 276 224 275 223 274ZM373 264C372 264 372 263 372 262C372 261 371 259 370 259C369 257 369 257 370 252C373 244 372 243 370 246C366 249 366 248 369 243C373 237 378 226 378 225C378 222 386 217 398 211C411 204 415 202 413 204C412 205 412 206 412 207C413 207 429 203 432 202C434 201 435 200 429 212C425 222 425 222 432 217C436 214 436 214 428 226C424 231 420 238 418 242L414 249L403 255C397 258 391 261 389 263C384 266 384 266 385 263C385 261 383 261 378 264C375 265 374 265 373 264ZM392 199C392 196 438 54 441 46C444 41 453 28 458 23C463 18 463 18 462 21C461 23 460 25 459 27L458 29L461 27C462 26 467 22 470 19C477 13 477 13 473 21C471 24 470 27 470 27C471 27 476 24 483 20C496 12 497 11 495 14C491 17 494 16 505 9C512 5 517 2 517 2C518 2 515 6 512 10C507 17 500 29 502 29C502 29 504 28 506 26C509 25 511 23 512 23C514 22 514 21 507 32C499 44 497 49 502 44C505 41 504 44 498 55C488 70 483 79 477 92C473 98 470 103 470 104C467 107 455 132 456 131C460 128 459 131 450 145C446 153 438 166 434 174C425 190 425 191 426 184L426 179L420 184C416 188 412 191 411 193C409 196 408 194 410 189C411 185 410 185 405 191C403 193 401 195 401 194C402 191 401 192 396 196C394 199 392 200 392 199ZM226 147C228 140 228 140 226 141C225 141 225 140 227 136C232 128 235 122 234 121C234 120 235 118 237 115C245 103 245 103 242 104C241 105 241 104 244 102C250 96 260 88 264 87C268 86 282 87 281 88C281 89 283 89 285 89C287 89 289 90 289 90C289 91 294 92 299 94C304 95 309 96 309 97C310 98 319 102 325 102C331 103 331 103 326 108C325 110 323 113 323 113C323 114 320 118 316 121C312 125 309 129 309 129C310 129 307 132 304 136L299 142L290 142C279 141 265 142 245 148C235 150 226 152 225 153L223 153L226 147ZM133 121C133 103 157 28 160 39C160 41 161 41 166 35C173 28 174 28 173 32C171 36 172 36 180 32C184 30 188 28 188 29C189 29 192 28 195 26C201 22 202 22 199 29C197 31 196 36 195 39C192 46 167 99 165 101C164 102 164 102 164 100C164 99 163 100 158 104C153 109 153 109 153 107L153 104L149 107C147 108 143 112 139 116C136 120 133 122 133 121ZM180 104C180 102 189 74 192 66C202 43 221 11 218 22L218 25L225 21C231 16 233 15 231 18C226 25 230 23 245 13C256 6 257 6 251 15C246 22 245 25 248 22C251 20 250 22 246 30C241 38 240 39 243 38C245 37 245 36 228 62C212 85 208 91 209 87C209 85 208 84 207 86C206 86 204 88 202 90L198 93L199 90C200 87 198 88 188 98C184 102 180 105 180 104Z"],"gogo":[520,288,"M1 284C1 281 1 274 1 268L2 257L15 253C22 250 32 247 37 246C42 245 46 244 46 243C47 243 50 217 49 216C48 215 31 222 19 228C4 235 6 235 6 231C7 229 7 229 6 229C4 230 4 231 6 220C8 215 9 208 10 206C10 202 10 201 13 201C15 200 24 197 34 194C43 190 51 187 52 187C52 187 52 189 52 192C52 198 53 199 60 196C66 193 79 190 80 190C80 191 79 198 77 207C73 225 70 242 70 254C69 263 72 261 44 270C28 275 18 279 1 288C0 288 0 286 1 284ZM84 281C84 280 85 273 87 263C88 254 89 245 89 243L88 239L102 234C109 232 122 228 129 226C136 224 143 222 143 222C143 221 149 189 149 187C149 185 148 186 133 192C119 197 105 204 97 209L93 211L93 207C94 203 94 202 93 203C91 203 91 202 93 198C98 186 102 173 102 169C102 167 103 166 103 166C109 164 125 159 137 154C154 148 153 148 154 156C154 160 154 163 155 163C155 163 159 161 164 159C171 156 190 152 191 153C191 153 189 164 185 178C179 205 174 231 174 240L174 245L163 248C157 250 148 253 142 255C131 258 101 271 90 278C85 281 84 281 84 281ZM191 269C191 268 192 260 193 251C195 241 196 230 196 225L196 217L200 216C203 215 217 211 233 206C249 200 263 196 265 196C267 195 268 194 269 194C269 193 276 149 276 148C275 147 241 160 230 166C226 168 219 172 214 175C201 182 202 183 205 165C206 159 208 147 209 140L211 126L215 125C217 125 231 121 247 116C263 110 276 106 278 106C280 105 280 105 281 114C281 122 281 123 283 123C284 122 289 120 294 118C307 113 327 109 327 112C327 113 324 125 321 139C312 173 305 212 307 219L307 223L298 226C293 228 283 231 276 232C259 237 209 259 196 267C192 269 192 269 191 269ZM321 255C321 253 333 202 333 201C334 201 333 199 332 197C330 192 331 191 338 191C342 190 357 187 372 184C387 180 404 176 410 175C415 174 420 173 420 172C421 172 433 117 433 115C433 109 373 133 353 146C342 153 342 153 344 144C346 137 346 136 343 138C340 139 340 139 344 124C349 108 352 94 352 88C352 83 353 81 356 81C359 81 381 75 402 69C421 63 436 59 437 59C437 60 437 65 438 70C438 76 439 81 439 82C440 82 446 80 454 77C466 72 469 72 481 70C500 68 498 68 496 73C496 76 493 84 491 92C489 99 485 112 483 119C478 132 470 167 469 178C468 182 467 187 466 191C465 195 465 200 465 203L464 209L455 211C450 212 441 215 435 216C429 218 420 221 415 223C395 228 372 237 353 246C332 257 332 257 332 254C333 251 331 251 326 254C322 257 321 258 321 255ZM55 179L56 164L64 160C69 158 74 156 74 157C74 157 73 164 71 173L67 188L62 191C59 193 56 194 56 194C55 194 55 187 55 179ZM72 188C72 186 78 162 79 161C80 160 93 155 94 155C95 155 93 162 89 173L85 184L79 186C73 188 72 188 72 188ZM157 140C157 130 157 121 156 119C156 116 156 115 159 115C160 114 166 112 171 109C176 107 181 105 181 106C182 106 181 111 179 116C178 122 176 132 175 138C174 145 173 151 173 151C172 151 158 158 158 158C157 158 157 150 157 140ZM178 149C178 146 185 115 186 114C187 113 202 107 204 107C206 107 205 113 199 131L195 146L188 148C184 149 180 150 179 150C179 150 178 150 178 149ZM285 103C285 95 285 84 285 78C285 67 285 67 288 66C293 65 300 63 308 59C320 54 319 54 315 69C311 81 308 93 306 102C305 108 305 109 302 109C301 110 296 112 292 114C288 115 285 117 285 117C284 117 284 111 285 103ZM311 106C311 105 313 97 316 87C318 77 320 68 321 67C321 66 322 65 323 64C325 63 345 56 346 56C348 56 347 62 341 78C332 104 334 102 323 105C318 106 313 107 312 108C312 108 311 107 311 106ZM443 74C442 73 442 15 442 14C443 14 445 13 447 13C450 13 458 10 466 6C474 3 481 0 481 1C482 1 480 10 478 20C475 30 472 45 470 52C469 60 467 66 467 66C466 66 461 68 455 71C442 76 443 75 443 74ZM475 64C475 64 478 52 481 37L487 11L503 5C512 2 519 0 519 1C521 2 505 55 502 59C502 59 497 61 490 62C484 63 478 64 477 65C476 65 475 65 475 64Z"]});
component(window.SakugaFX);
})();
