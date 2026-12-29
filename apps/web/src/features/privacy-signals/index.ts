import type { CatalogVersion } from "../catalog/contract.ts";
import type { Suggestion } from "../classification/provider/index.ts";

type Signal = {
  source: "LOCAL" | "AI";
  columnId: string;
  code: "EMAIL" | "PHONE" | "PERSONAL" | "SENSITIVE";
};
type Classification = { datasetVersionId: string; columns: Suggestion[] };
export function assessSignals(version: CatalogVersion, classification?: Classification) {
  if (classification && classification.datasetVersionId !== version.datasetVersionId)
    throw Error("VERSION_MISMATCH");
  const signals: Signal[] = [];
  for (const contact of version.contacts) {
    const index = version.headers.indexOf(contact.column);
    if (index >= 0 && contact.matched > 0 && contact.label !== "UNKNOWN")
      signals.push({ source: "LOCAL", columnId: "c" + (index + 1), code: contact.label });
  }
  for (const item of classification?.columns ?? []) {
    for (const code of item.categories)
      if (code === "PERSONAL" || code === "SENSITIVE")
        signals.push({ source: "AI", columnId: item.id, code });
  }
  const requiresExplanation = version.personalDataStatus === "NO" && signals.length > 0;
  return {
    signals,
    requiresExplanation,
    requiresDpo: version.personalDataStatus !== "NO" || requiresExplanation,
  };
}
