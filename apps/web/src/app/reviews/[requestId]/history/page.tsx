import { Suspense } from "react";
import History from "@/features/review/ui/history";

async function FromParams({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  return <History key={requestId} requestId={requestId} />;
}

export default function Page({ params }: { params: Promise<{ requestId: string }> }) {
  return (
    <Suspense fallback={<p>Ładowanie…</p>}>
      <FromParams params={params} />
    </Suspense>
  );
}
