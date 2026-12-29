import type { CatalogVersion } from "../catalog/contract.ts";

export function compareVersions(selected: CatalogVersion, versions: readonly CatalogVersion[]) {
  const history = versions
    .filter((v) => v.datasetId === selected.datasetId)
    .sort((a, b) => a.version - b.version);
  const previous = history.findLast((v) => v.version < selected.version);
  if (!previous) return { history, change: null };
  const fields = ["declaredOrigin", "processingDescription", "ownerId", "stewardId"] as const;
  const metadata = fields
    .filter((field) => previous[field] !== selected[field])
    .map((field) => ({ field, before: previous[field], after: selected[field] }));
  const oldHeaders = new Set(previous.headers);
  const newHeaders = new Set(selected.headers);
  return {
    history,
    change: {
      previous: previous.version,
      added: selected.headers.filter((h) => !oldHeaders.has(h)),
      removed: previous.headers.filter((h) => !newHeaders.has(h)),
      records: selected.rowCount - previous.rowCount,
      metadata,
    },
  };
}
