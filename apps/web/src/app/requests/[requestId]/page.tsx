import { Suspense } from "react";
import RequestDetail from "./detail";

async function FromParams({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  return <RequestDetail requestId={requestId} />;
}

export default function Page({ params }: { params: Promise<{ requestId: string }> }) {
  return (
    <Suspense fallback={<p>Ładowanie…</p>}>
      <FromParams params={params} />
    </Suspense>
  );
}
