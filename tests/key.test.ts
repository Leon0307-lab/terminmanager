import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateKey, generateKeyPairSync } from "node:crypto";
import { normalizePrivateKey } from "../src/lib/private-key";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const variants: Record<string, string> = {
  "echte Zeilenumbrüche": privateKey,
  "wörtliche \\n": privateKey.replace(/\n/g, "\\n"),
  "in Anführungszeichen": `"${privateKey.replace(/\n/g, "\\n")}"`,
  "Leerzeichen statt Zeilenumbrüchen": privateKey.trim().replace(/\n/g, " "),
  "mit Komma und Anführungszeichen": `"${privateKey.replace(/\n/g, "\\n")}",`,
};
for (const [name, v] of Object.entries(variants)) {
  test(`Private Key wird lesbar: ${name}`, () => {
    assert.doesNotThrow(() => createPrivateKey(normalizePrivateKey(v)));
  });
}
test("abgeschnittener Key wird erkannt", () => {
  assert.throws(() => normalizePrivateKey(privateKey.slice(0, 200)), /BEGIN|kurz/);
});
test("ganze JSON-Zeile wird toleriert", () => {
  const line = `"private_key": "${privateKey.replace(/\n/g, "\\n")}",`;
  assert.doesNotThrow(() => createPrivateKey(normalizePrivateKey(line)));
});
test("nur Base64-Teil ohne BEGIN/END wird akzeptiert", () => {
  const body = privateKey.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  assert.doesNotThrow(() => createPrivateKey(normalizePrivateKey(body)));
});
test("falscher Wert (z. B. E-Mail) wird mit klarer Meldung abgelehnt", () => {
  assert.throws(() => normalizePrivateKey("firebase-adminsdk-fbsvc@terminverwaltung-59950.iam.gserviceaccount.com"), /kein Private Key/);
});
