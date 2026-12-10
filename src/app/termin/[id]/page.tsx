import { Suspense } from "react";
import { TerminStatus } from "./TerminStatus";

export const metadata = { title: "Ihr Termin" };

export default function TerminPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-slate-500">Lädt …</p>}>
      <TerminStatus />
    </Suspense>
  );
}
