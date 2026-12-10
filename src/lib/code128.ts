// Code 128 (Zeichensatz B, ASCII 32–126). Liefert Balkenbreiten in Modulen; keine Abhängigkeiten.

const PATTERNS = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112",
];

const START_B = 104;
const STOP = 106;

export function code128Values(text: string): number[] {
  const values: number[] = [START_B];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code > 126) throw new Error(`Zeichen nicht in Code 128 B darstellbar: ${JSON.stringify(ch)}`);
    values.push(code - 32);
  }
  let sum = START_B;
  for (let i = 1; i < values.length; i++) sum += values[i] * i;
  values.push(sum % 103);
  values.push(STOP);
  return values;
}

/** Abfolge Balken/Lücke-Breiten (Start immer mit einem Balken). */
export function code128Widths(text: string): number[] {
  const out: number[] = [];
  for (const v of code128Values(text)) for (const c of PATTERNS[v]) out.push(Number(c));
  return out;
}

export interface Bar {
  x: number; // in Modulen
  w: number; // in Modulen
}

/** Nur die dunklen Balken mit Position und Breite (in Modulen). */
export function code128Bars(text: string): { bars: Bar[]; totalModules: number } {
  const widths = code128Widths(text);
  const bars: Bar[] = [];
  let x = 0;
  widths.forEach((w, i) => {
    if (i % 2 === 0) bars.push({ x, w });
    x += w;
  });
  return { bars, totalModules: x };
}

export const __PATTERNS_FOR_TEST = PATTERNS;
