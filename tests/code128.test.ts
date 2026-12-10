import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { code128Widths, code128Bars, __PATTERNS_FOR_TEST } from "../src/lib/code128";

// Referenzwerte stammen aus einer unabhängigen Implementierung (reportlab). Ziffernfolgen sind ausgenommen, weil die Referenz dafür automatisch Zeichensatz C nutzt; Zeichensatz B ist ebenfalls gültig und von jedem Scanner lesbar.
const ref: Record<string, string> = JSON.parse(readFileSync(new URL("./code128.ref.json", import.meta.url), "utf8"));

test("Code 128 stimmt mit Referenz-Implementierung überein", () => {
  for (const [text, expected] of Object.entries(ref)) {
    assert.equal(code128Widths(text).join(""), expected, text);
  }
});

test("Muster haben 11 Module (Stopp 13) und sind eindeutig", () => {
  __PATTERNS_FOR_TEST.forEach((p, i) => {
    const sum = [...p].reduce((a, c) => a + Number(c), 0);
    assert.equal(sum, i === 106 ? 13 : 11, `Muster ${i}`);
  });
  assert.equal(new Set(__PATTERNS_FOR_TEST).size, 107);
});

test("Balken beginnen mit Balken und enden mit Balken", () => {
  const { bars, totalModules } = code128Bars("TM-7K4Q9X2M");
  assert.equal(bars[0].x, 0);
  const last = bars[bars.length - 1];
  assert.equal(last.x + last.w, totalModules);
});

test("nicht darstellbare Zeichen werden abgelehnt", () => {
  assert.throws(() => code128Widths("Ä"));
});
