import { Suspense } from "react";
import AssessmentDetail from "./assessment-detail";

async function FromParams({ params }: { params: Promise<{ assessmentId: string }> }) {
  const { assessmentId } = await params;
  return <AssessmentDetail assessmentId={assessmentId} />;
}

export default function Page({
  params,
}: {
  params: Promise<{ assessmentId: string }>;
}) {
  return (
    <Suspense fallback={<p role="status">Ładowanie…</p>}>
      <FromParams params={params} />
    </Suspense>
  );
}
