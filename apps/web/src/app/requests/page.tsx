import { Suspense } from "react";
import RequestsPage from "./requests";
export default function Page() {
  return (
    <Suspense fallback={<p>Ładowanie…</p>}>
      <RequestsPage />
    </Suspense>
  );
}
