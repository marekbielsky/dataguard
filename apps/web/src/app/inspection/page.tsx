import { Suspense } from "react";
import Inspection from "./inspection";
import styles from "./inspection.module.css";

type InspectionPageProps = {
  searchParams: Promise<{ demo?: string }>;
};

async function InspectionView({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const params = await searchParams;
  return <Inspection initialDemo={params.demo === "1"} />;
}

export default function InspectionPage({ searchParams }: InspectionPageProps) {
  return (
    <Suspense
      fallback={
        <main className={styles.frame} data-testid="screen-inspection">
          <p role="status">Ładowanie widoku inspekcji…</p>
        </main>
      }
    >
      <InspectionView searchParams={searchParams} />
    </Suspense>
  );
}
