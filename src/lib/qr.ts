import QRCode from "qrcode";

export interface QrMatrix {
  size: number;
  /** true = dunkles Modul. Index: row * size + col */
  dark: boolean[];
}

/** QR-Code als Modul-Matrix (für verlustfreie Vektor-Ausgabe im PDF). Fehlerkorrektur M. */
export function qrMatrix(text: string): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" }) as unknown as {
    modules: { size: number; data: ArrayLike<number> };
  };
  const { size, data } = qr.modules;
  const dark: boolean[] = new Array(size * size);
  for (let i = 0; i < size * size; i++) dark[i] = !!data[i];
  return { size, dark };
}
