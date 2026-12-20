import { Suspense } from "react";
import DatasetDetailPage from "./dataset-detail";

async function DatasetDetailFromParams({
  params,
}: {
  params: Promise<{ datasetId: string }>;
}) {
  const { datasetId } = await params;
  return <DatasetDetailPage datasetId={datasetId} />;
}

export default function Page({
  params,
}: {
  params: Promise<{ datasetId: string }>;
}) {
  return (
    <Suspense fallback={<p role="status">Ładowanie…</p>}>
      <DatasetDetailFromParams params={params} />
    </Suspense>
  );
}
