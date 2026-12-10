import { Suspense } from "react";
import { BookingFlow } from "./BookingFlow";

export const metadata = { title: "Termin buchen" };

export default function BuchenPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-slate-500">Lädt …</p>}>
      <BookingFlow />
    </Suspense>
  );
}
