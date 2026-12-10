"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { code128Bars } from "@/lib/code128";

/** QR-Code als Bild (Client-seitig erzeugt). */
export function QrImage({ value, size = 160, className }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { errorCorrectionLevel: "M", margin: 2, width: size * 2 }).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [value, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="QR-Code" width={size} height={size} className={className} style={{ background: "#fff" }} /> : <div style={{ width: size, height: size }} />;
}

/** Code-128-Barcode als SVG. */
export function BarcodeSvg({ value, height = 56, className }: { value: string; height?: number; className?: string }) {
  const { bars, totalModules } = code128Bars(value);
  const quiet = 10;
  const w = totalModules + quiet * 2;
  return (
    <svg viewBox={`0 0 ${w} ${height / 2}`} preserveAspectRatio="none" className={className} style={{ background: "#fff", width: "100%", height }} role="img" aria-label={`Barcode ${value}`}>
      {bars.map((b, i) => (
        <rect key={i} x={quiet + b.x} y={0} width={b.w} height={height / 2} fill="#000" />
      ))}
    </svg>
  );
}
