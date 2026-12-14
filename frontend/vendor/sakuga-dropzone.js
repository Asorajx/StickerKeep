// From https://github.com/finktheartist/sakuga-vfx (dropzone/dropzone.js, commit 7528b25), MIT licence in sakuga.LICENSE.
// Changed: the shared core is left out, as sakuga-button.js already provides it, so import that file first. Only the box, its rocks and its slam are kept, and it fills its space. It has a picture and a hint, a quieter edge and a compact size. The page reads the files.

// Sakuga Crater Dropzone: a dashed box that bows under a dragged file, then slams on the drop.
(() => {
function component(fx) {
const { Spring, rnd, later, at, esc, burst, ring, yutaponCubes, smokePlume, impactRays, windRibbon, pebble, donut, wob, sfx } = fx;

class SakugaDropzone extends fx.Base {
  static observedAttributes = ['label', 'hint'];
  attributeChangedCallback(name, _, value) { if (name === 'label' && this.zone) this.$('.lbl').textContent = value; }
  static css = `
    :host { display: block; }
    .zone { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; height: 8.5rem; cursor: pointer; perspective: 560px; user-select: none; -webkit-user-select: none; touch-action: manipulation; will-change: transform; }
    .zone svg.box { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
    .zone .bg { fill: var(--sk-card); stroke: none; }
    .zone .dash { fill: none; stroke: var(--sk-ink); stroke-width: 1.5; stroke-dasharray: 7 6; stroke-linecap: round; opacity: .6; }
    .zone { transition: height .25s; }
    :host([compact]) .zone { flex-direction: row; gap: .5rem; height: 2.75rem; }
    :host([compact]) .lbl { padding: 0; font-size: .95rem; }
    :host([compact]) .hint { display: none; }
    :host([compact]) .icon { width: 1.25rem; height: 1.25rem; }
    @media (prefers-reduced-motion: reduce) { .zone { transition: none; } }
    .zone.inv .bg { fill: var(--sk-ink); }
    .zone.inv .lbl, .zone.inv .hint, .zone.inv .icon { color: var(--sk-card); }
    .zone.inv .dash { stroke: var(--sk-card); }
    .lbl { position: relative; padding: 0 18px; color: var(--sk-ink); font-weight: 800; font-size: 1.05rem; text-align: center; pointer-events: none; }
    .hint { position: relative; padding: 0 18px; color: var(--muted, var(--sk-ink)); font-size: .85rem; text-align: center; pointer-events: none; }
    .icon { position: relative; width: 2rem; height: 2rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; color: var(--sk-ink); pointer-events: none; }`;

  render() {
    const label = esc(this.getAttribute('label') || 'Drop files here');
    return `<div class="zone" part="zone" role="button" tabindex="0">
      <svg class="box" aria-hidden="true"><path class="bg"/><path class="dash"/></svg>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 10l5-5 5 5M5 19h14"/></svg>
      <div class="lbl">${label}</div>
      <div class="hint">${esc(this.getAttribute('hint') || '')}</div>
    </div>`;
  }

  boxPath(x, y, w, h, r, bow) {
    const b = bow, mx = x + w / 2, my = y + h / 2;
    return `M${x + r} ${y} Q${mx} ${y + b} ${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} ` +
      `Q${x + w - b} ${my} ${x + w} ${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} ` +
      `Q${mx} ${y + h - b} ${x + r} ${y + h} Q${x} ${y + h} ${x} ${y + h - r} ` +
      `Q${x + b} ${my} ${x} ${y + r} Q${x} ${y} ${x + r} ${y}Z`;
  }

  setup() {
    this.zone = this.$('.zone');
    this.bgPath = this.$('.bg');
    this.dashPath = this.$('.dash');
    this.back = this.backLayer();
    this.bow = new Spring(0, 340, 16);
    this.sy = new Spring(1, 460, 16);
    this.pop = new Spring(1, 320, 13);
    this.tilt = new Spring(0, 260, 11);
    this.rx = new Spring(0, 280, 13);
    this.ry = new Spring(0, 280, 13);
    this.hovering = false;
    this.hoverAcc = 0;
    this.hoverSfxT = -9;
    this.t = 0;
    this.seq = 0;

    this.zone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.zone.click(); }
    });

    let depth = 0;
    this.zone.addEventListener('dragenter', () => { depth++; this.setHover(true); });
    this.zone.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; this.setHover(false); } });
    this.zone.addEventListener('drop', (e) => { depth = 0; this.setHover(false); if (e.dataTransfer?.files.length) this.slam(); });
  }

  setHover(on) {
    if (on === this.hovering) return;
    this.hovering = on;
    this.bow.to = on ? 13 : 0;
    this.rx.to = on ? 9 : 0;
    if (on) {
      const c = at(this.zone);
      wob(c.x - c.w / 2 - 10, c.y, { dir: -1, r: 12, life: 0.38 });
      wob(c.x + c.w / 2 + 10, c.y, { dir: 1, r: 12, life: 0.38 });
      for (let i = 0; i < 4; i++) pebble(c.x + rnd(-68, 68), c.y + c.h / 2 + 28, { size: rnd(7.2, 10.5), vy: -rnd(26, 44), life: rnd(0.7, 1.05) });
      if (this.t - this.hoverSfxT > 1.1) {
        this.hoverSfxT = this.t;
        sfx('gogo', c.x + c.w / 2 + 22, c.y - c.h / 2 - 20, { size: 76, rot: -0.1, life: 0.24 });
      }
    }
  }

  slam() {
    const n = ++this.seq;

    // Beat 3: Wide-angle 3D crater impact!
    const c = at(this.zone);
    this.bow.x = -16; this.bow.to = 0;
    this.sy.x = 0.72; this.sy.to = 1;
    this.pop.x = 1.16; this.pop.to = 1;
    this.tilt.x = -6.5; this.tilt.to = 0;
    this.rx.x = 22; this.rx.to = 0;
    this.ry.x = -12; this.ry.to = 0;
    this.zone.classList.add('inv');
    later(125, () => this.zone.classList.remove('inv'));

    // Perspective thrust wedges, hot-pink Promare spikes & starburst behind the crater
    impactRays(c.x, c.y, { innerR: 62, outerR: 196, life: 0.44, layer: this.back });
    burst(c.x, c.y, { r: 122, spikes: 15, life: 0.42, layer: this.back });
    // Tilted perspective shockwave ring
    ring(c.x, c.y, { rx: 98, ry: 84, rot: -0.22, life: 0.48, w: 14 });
    // Dual-layer true-perspective Yutapon monoliths, chiseled slabs & fast Promare shards!
    yutaponCubes(c.x, c.y, { n: 5,  speed: 250, size: 15, life: 0.54, grav: 320, spread: 36, focal: 200, depth: 'back',  layer: this.back });
    yutaponCubes(c.x, c.y, { n: 12, speed: 295, size: 19, life: 0.58, grav: 310, spread: 40, focal: 195, depth: 'front' });
    // Sculpted asymmetric Yoshinari angled crater smoke plumes erupting outward FROM the shockwave rim!
    smokePlume(c.x, c.y, { ang: -0.74, startR: 72, len: 138, headR: 34, life: 0.54 });
    smokePlume(c.x, c.y, { ang:  0.70, startR: 72, len: 134, headR: 32, life: 0.52 });
    smokePlume(c.x, c.y, { ang:  Math.PI - 0.16, startR: 68, len: 118, headR: 26, life: 0.50, layer: this.back });
    sfx('dogon', c.x + 4, c.y - c.h / 2 - 64, { size: 176, rot: -0.09, life: 0.56 });

    // Beat 4: Settle rebound with sweeping anime wind-smoke ribbons & floating smoke rings
    later(195, () => {
      if (n !== this.seq) return;
      this.sy.x = 1.16;
      wob(c.x - c.w / 2 - 12, c.y, { dir: -1, r: 16 });
      wob(c.x + c.w / 2 + 12, c.y, { dir: 1, r: 16 });
      windRibbon(c.x + 74, c.y - 46, { len: 108, ang: -0.45, curl: -0.9, thick: 9.5, life: 0.42 });
      windRibbon(c.x - 76, c.y + 42, { len: 102, ang:  2.72, curl:  0.85, thick: 9.0, life: 0.40, layer: this.back });
      donut(c.x + 54, c.y - c.h / 2 - 18, { r: 22, vx: 26, vy: -42, life: 0.52 });
      later(60, () => donut(c.x - 56, c.y + c.h / 2 - 4, { r: 16, vx: -28, vy: -20, life: 0.48 }));
    });
  }

  frame(dt) {
    this.t += dt;
    const bow = this.bow.step(dt);
    const y = this.sy.step(dt), p = this.pop.step(dt), r = this.tilt.step(dt);
    const rx = this.rx.step(dt), ry = this.ry.step(dt);

    /* The box is drawn at its real size, so its corners never stretch. */
    const { clientWidth: w, clientHeight: h } = this.zone;
    this.bgPath.setAttribute('d', this.boxPath(0, 0, w, h, 16, bow));
    this.dashPath.setAttribute('d', this.boxPath(7, 7, w - 14, h - 14, 11, bow * 0.92));

    const still = Math.abs(y - 1) < 0.001 && Math.abs(this.sy.v) < 0.01 && Math.abs(p - 1) < 0.001 && Math.abs(r) < 0.02 && Math.abs(rx) < 0.05 && Math.abs(ry) < 0.05;
    this.zone.style.transform = still ? '' : `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${r.toFixed(2)}deg) scale(${((1 + (1 - y) * 0.28) * p).toFixed(3)}, ${(y * p).toFixed(3)})`;

    if (this.hovering) {
      this.hoverAcc += dt * 4.5;
      if (this.hoverAcc >= 1) {
        this.hoverAcc -= 1;
        const c = at(this.zone);
        pebble(c.x + rnd(-70, 70), c.y + c.h / 2 + 18, { size: rnd(6.4, 9.6), vy: -rnd(26, 46), life: 0.78 });
      }
    }
  }
}
fx.define('sakuga-dropzone', SakugaDropzone);
}

window.SakugaFX.registerWords({"gogo":[520,288,"M1 284C1 281 1 274 1 268L2 257L15 253C22 250 32 247 37 246C42 245 46 244 46 243C47 243 50 217 49 216C48 215 31 222 19 228C4 235 6 235 6 231C7 229 7 229 6 229C4 230 4 231 6 220C8 215 9 208 10 206C10 202 10 201 13 201C15 200 24 197 34 194C43 190 51 187 52 187C52 187 52 189 52 192C52 198 53 199 60 196C66 193 79 190 80 190C80 191 79 198 77 207C73 225 70 242 70 254C69 263 72 261 44 270C28 275 18 279 1 288C0 288 0 286 1 284ZM84 281C84 280 85 273 87 263C88 254 89 245 89 243L88 239L102 234C109 232 122 228 129 226C136 224 143 222 143 222C143 221 149 189 149 187C149 185 148 186 133 192C119 197 105 204 97 209L93 211L93 207C94 203 94 202 93 203C91 203 91 202 93 198C98 186 102 173 102 169C102 167 103 166 103 166C109 164 125 159 137 154C154 148 153 148 154 156C154 160 154 163 155 163C155 163 159 161 164 159C171 156 190 152 191 153C191 153 189 164 185 178C179 205 174 231 174 240L174 245L163 248C157 250 148 253 142 255C131 258 101 271 90 278C85 281 84 281 84 281ZM191 269C191 268 192 260 193 251C195 241 196 230 196 225L196 217L200 216C203 215 217 211 233 206C249 200 263 196 265 196C267 195 268 194 269 194C269 193 276 149 276 148C275 147 241 160 230 166C226 168 219 172 214 175C201 182 202 183 205 165C206 159 208 147 209 140L211 126L215 125C217 125 231 121 247 116C263 110 276 106 278 106C280 105 280 105 281 114C281 122 281 123 283 123C284 122 289 120 294 118C307 113 327 109 327 112C327 113 324 125 321 139C312 173 305 212 307 219L307 223L298 226C293 228 283 231 276 232C259 237 209 259 196 267C192 269 192 269 191 269ZM321 255C321 253 333 202 333 201C334 201 333 199 332 197C330 192 331 191 338 191C342 190 357 187 372 184C387 180 404 176 410 175C415 174 420 173 420 172C421 172 433 117 433 115C433 109 373 133 353 146C342 153 342 153 344 144C346 137 346 136 343 138C340 139 340 139 344 124C349 108 352 94 352 88C352 83 353 81 356 81C359 81 381 75 402 69C421 63 436 59 437 59C437 60 437 65 438 70C438 76 439 81 439 82C440 82 446 80 454 77C466 72 469 72 481 70C500 68 498 68 496 73C496 76 493 84 491 92C489 99 485 112 483 119C478 132 470 167 469 178C468 182 467 187 466 191C465 195 465 200 465 203L464 209L455 211C450 212 441 215 435 216C429 218 420 221 415 223C395 228 372 237 353 246C332 257 332 257 332 254C333 251 331 251 326 254C322 257 321 258 321 255ZM55 179L56 164L64 160C69 158 74 156 74 157C74 157 73 164 71 173L67 188L62 191C59 193 56 194 56 194C55 194 55 187 55 179ZM72 188C72 186 78 162 79 161C80 160 93 155 94 155C95 155 93 162 89 173L85 184L79 186C73 188 72 188 72 188ZM157 140C157 130 157 121 156 119C156 116 156 115 159 115C160 114 166 112 171 109C176 107 181 105 181 106C182 106 181 111 179 116C178 122 176 132 175 138C174 145 173 151 173 151C172 151 158 158 158 158C157 158 157 150 157 140ZM178 149C178 146 185 115 186 114C187 113 202 107 204 107C206 107 205 113 199 131L195 146L188 148C184 149 180 150 179 150C179 150 178 150 178 149ZM285 103C285 95 285 84 285 78C285 67 285 67 288 66C293 65 300 63 308 59C320 54 319 54 315 69C311 81 308 93 306 102C305 108 305 109 302 109C301 110 296 112 292 114C288 115 285 117 285 117C284 117 284 111 285 103ZM311 106C311 105 313 97 316 87C318 77 320 68 321 67C321 66 322 65 323 64C325 63 345 56 346 56C348 56 347 62 341 78C332 104 334 102 323 105C318 106 313 107 312 108C312 108 311 107 311 106ZM443 74C442 73 442 15 442 14C443 14 445 13 447 13C450 13 458 10 466 6C474 3 481 0 481 1C482 1 480 10 478 20C475 30 472 45 470 52C469 60 467 66 467 66C466 66 461 68 455 71C442 76 443 75 443 74ZM475 64C475 64 478 52 481 37L487 11L503 5C512 2 519 0 519 1C521 2 505 55 502 59C502 59 497 61 490 62C484 63 478 64 477 65C476 65 475 65 475 64Z"],"dogon":[520,283,"M79 277C79 277 78 275 77 274C76 273 75 272 74 271C72 270 71 269 70 266C69 263 66 255 63 247C60 239 58 232 57 231C57 230 57 229 56 228C56 225 47 199 45 193C43 187 43 185 45 190L47 192L47 190C46 188 46 187 46 187C47 187 55 202 56 207C57 210 58 212 59 212C59 211 58 206 56 200C54 194 51 186 50 181C49 176 48 172 47 171C47 171 47 170 47 170C47 169 46 168 45 167C44 167 43 164 42 163C41 159 42 167 43 172C43 173 43 173 42 172C42 172 39 166 37 159C33 147 31 141 31 144C31 144 32 146 33 149C33 151 34 153 34 154C33 155 32 154 29 140C26 132 24 121 22 116C20 110 18 99 15 92C11 77 11 76 9 79C7 83 6 83 6 77C5 73 6 71 7 67C9 63 9 63 7 59C4 53 5 52 9 49C11 48 12 47 13 46C13 45 14 44 15 43C16 43 22 38 27 33C45 15 48 13 52 21C53 22 54 23 57 23C65 22 67 25 68 46C68 53 69 61 70 64C71 69 76 94 76 97C76 99 74 97 74 93C73 89 70 80 69 80C69 80 70 87 72 96C76 116 79 135 79 136C78 136 78 135 78 134C78 133 78 132 77 132C76 132 76 133 76 134C77 135 77 137 78 140C78 144 78 144 80 143C81 142 82 141 82 141C83 141 92 134 103 126C135 102 150 94 151 100C151 101 151 103 150 103C148 105 147 108 149 109C150 111 150 111 148 116C147 119 147 123 146 134C146 149 145 152 140 152C135 152 105 172 92 183L90 185L93 194C96 209 96 208 95 208C94 208 93 206 92 204C88 191 93 216 98 234C101 242 102 241 99 233C98 226 97 220 98 223C98 224 99 226 100 228C106 242 108 258 104 261C104 262 103 264 103 266C103 268 103 269 102 268C101 268 100 268 101 270C101 272 101 272 100 271C99 271 98 270 98 270C98 270 96 270 93 270C90 270 89 270 89 271C90 274 82 279 79 277ZM169 240C165 239 165 239 166 237C168 233 167 225 163 215C162 210 163 207 167 206C169 205 174 204 178 202C186 197 196 194 207 191L215 189L214 185C214 181 214 144 215 138C215 134 215 134 213 134C208 136 188 149 178 157C175 160 164 160 159 157L157 156L159 154C161 152 161 152 160 151C158 150 157 144 157 131C156 127 156 125 156 124C153 122 160 109 165 107C169 106 170 106 170 107C167 111 175 108 199 96C220 86 233 82 232 85C232 86 229 87 227 88C223 90 223 90 226 89C233 88 232 88 233 95C234 104 235 105 242 102C243 102 244 102 244 101C244 101 246 101 248 100C254 97 255 98 250 118C245 146 240 178 240 187C240 191 240 192 242 192C245 193 246 196 244 197C243 198 242 199 242 201C242 208 239 211 226 216C210 222 203 226 193 233C182 241 177 243 169 240ZM422 231C420 231 419 230 419 229C419 228 415 227 412 227C411 226 409 224 409 223C409 222 408 221 408 220C406 218 417 194 419 193C420 193 422 193 423 194C424 194 426 195 427 196C436 200 439 205 435 212C434 213 433 216 433 219C432 224 427 233 426 233C425 233 423 232 422 231ZM453 230C451 228 449 227 448 227C446 227 441 224 441 223C441 222 446 208 449 204C451 198 454 198 462 201C464 202 467 203 468 203C470 204 470 205 470 206C469 207 469 211 468 213C468 215 467 218 466 220C465 221 464 223 463 225C461 232 457 234 453 230ZM253 221C254 220 254 219 253 219C252 219 262 203 277 182C286 169 286 169 273 177C260 184 260 184 258 182C256 180 256 179 256 175C256 172 256 168 255 166C253 160 255 156 263 154C267 153 275 150 282 148L295 144L295 138C294 135 294 129 293 126L293 119L298 117C300 116 304 114 306 113C312 110 320 114 318 118C317 120 315 135 316 136C316 136 319 135 323 134C328 133 330 133 332 134C334 135 335 137 332 137C331 138 331 138 332 139C333 140 333 140 332 141C332 141 331 144 331 147C330 153 330 153 322 155C314 158 314 156 313 188C313 220 313 217 308 220L303 223L299 221C297 220 295 218 294 217C294 216 292 212 289 210C286 207 284 204 285 204C286 204 286 203 286 202C286 201 287 201 288 201C293 203 295 201 295 194L295 186L291 191C289 193 282 201 276 208C266 221 263 223 265 219C265 217 265 217 264 218C263 218 263 218 263 216C264 213 261 215 257 220C254 223 252 224 253 221ZM358 219C357 218 354 216 353 214C352 212 349 209 347 207C345 204 343 202 343 202C343 201 342 200 341 198C335 191 335 191 336 188C336 187 337 183 337 180C339 172 342 170 347 174C349 174 350 175 350 175C351 174 367 155 372 148C386 133 402 114 410 103C421 88 424 87 415 100C413 104 414 104 417 102C420 100 433 83 434 80C434 80 435 79 435 79C436 79 434 82 431 86C423 98 422 99 422 100C422 101 424 99 427 96C432 91 432 91 430 94C428 98 428 98 429 98C430 97 431 97 431 98C431 100 429 106 427 108L425 112L428 108L431 106L431 108C430 110 430 112 429 114C429 115 430 113 432 111C436 107 438 105 438 106C438 107 432 117 425 126C409 148 403 156 398 165C395 170 392 174 392 175C392 176 399 166 405 158C409 152 414 145 413 148C412 149 401 167 396 175C389 185 384 196 379 207C376 216 373 219 370 218C369 217 366 218 365 218C362 220 361 220 358 219ZM464 188C460 183 462 174 471 150C477 132 477 129 471 145C466 156 462 165 462 164C462 162 474 128 482 110C485 101 489 91 491 87C494 78 495 77 498 77C499 77 500 76 501 75C501 74 502 74 504 76C506 79 512 82 514 82C516 82 520 87 520 90C520 91 516 100 511 110C505 120 498 135 494 144C480 177 474 189 483 166C487 155 488 150 485 155C484 158 477 174 477 175C477 177 473 181 473 179C473 178 472 180 471 182C468 188 465 190 464 188ZM435 186C435 185 435 183 436 181C436 177 434 175 432 179C432 182 430 182 430 179C430 178 430 177 428 178C428 178 427 178 427 177C427 177 426 176 425 177C424 177 424 177 424 176C425 175 425 174 424 173C423 172 424 165 427 156C429 152 429 151 430 153C431 155 434 149 434 146C434 145 435 143 436 141C438 137 438 134 436 137C435 138 435 138 435 137C436 135 440 122 442 114C443 111 445 102 447 96C449 89 452 79 454 74C457 60 462 46 464 45C465 43 468 46 468 49C468 51 470 52 471 51C473 50 475 50 476 51C476 52 478 52 479 52C483 53 485 54 485 55C485 56 486 58 487 59C490 61 490 63 467 118C462 129 458 139 458 140C458 145 443 186 442 186C441 185 440 186 438 186C437 187 436 187 435 186ZM45 184C44 183 44 180 45 180C46 180 46 180 46 181C46 181 46 183 47 183C47 185 46 186 45 184ZM41 148C36 131 35 128 38 142C38 146 39 151 39 152C40 154 40 156 40 157C40 158 40 159 41 159C41 158 43 160 44 162C47 169 46 165 41 148ZM453 149C453 148 455 143 456 138C460 128 461 124 459 127C458 129 452 148 451 152C450 154 450 154 452 153C452 151 453 150 453 149ZM438 142C441 135 440 135 438 140C435 145 435 147 436 147C436 147 437 145 438 142ZM373 125C372 124 369 123 367 122C365 121 362 120 362 120C360 120 345 111 344 110C344 109 343 109 341 109C338 109 331 105 330 103C329 101 330 92 332 90C333 89 334 87 334 86C334 81 341 72 344 74C346 74 346 74 345 71C344 66 345 65 349 66C352 67 361 77 364 82C365 84 370 89 375 94C382 101 387 107 387 108C387 109 386 109 384 108C382 108 382 108 382 112C382 116 380 119 378 118C377 118 377 118 377 120C380 125 378 127 373 125ZM95 110C92 110 90 101 89 78C88 73 87 62 86 54C84 33 84 27 87 24C88 23 89 20 90 19C92 16 95 15 95 17C95 19 97 18 104 15C109 12 112 12 116 12C125 11 125 12 122 25C120 36 118 60 119 61C120 62 120 61 120 60C120 59 120 57 121 56C122 55 122 57 121 62C121 66 121 75 120 82C119 96 119 97 113 96C110 96 109 97 107 99C105 101 104 102 102 101C101 101 100 101 100 105C99 109 97 111 95 110ZM263 102C262 100 262 93 265 72C267 55 266 56 272 53C274 52 277 51 278 51C280 51 283 51 286 51C290 50 291 50 293 52L295 54L293 61C292 65 290 71 289 74C283 96 283 98 280 97C278 97 276 97 275 98C275 99 273 99 271 99C268 98 268 98 268 100C268 104 265 105 263 102ZM236 99C236 98 236 88 236 75C236 54 236 53 238 48C240 45 241 44 243 44C244 44 247 43 250 42C255 40 264 40 265 41C266 41 265 43 265 46C264 51 261 65 260 76C258 89 257 92 253 94C251 95 250 96 249 96C249 95 248 96 247 96C246 97 246 97 245 96C245 95 244 96 243 97C242 99 240 100 240 99C239 99 238 99 238 100C237 101 237 101 236 99ZM134 85C129 84 129 82 130 61C133 10 133 8 136 9C137 10 138 9 138 8C139 7 139 7 140 8C142 10 153 7 156 5C157 3 164 4 167 6C173 9 173 9 171 14C169 16 168 23 167 28C166 32 164 42 163 48C162 54 161 64 160 69C160 80 158 81 150 81C144 81 138 82 137 84C137 85 136 85 134 85Z"]});
component(window.SakugaFX);
})();
