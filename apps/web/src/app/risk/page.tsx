import { Suspense } from "react";
import RiskPage from "./risk";

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Ładowanie…</p>}>
      <RiskPage />
    </Suspense>
  );
}
