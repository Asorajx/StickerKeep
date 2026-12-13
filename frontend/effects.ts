import './vendor/sakuga-button.js';

/* One number sets how big the drawn effects are. 1 is the library's own size. */
const { SakugaFX } = window as unknown as { SakugaFX: { tune: { fxScale: number } } };

SakugaFX.tune.fxScale = 0.6;
