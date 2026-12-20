import { test, expect } from "@playwright/test";
import path from "node:path";

const fixture = path.join(process.cwd(), "tests/fixtures/sprint3.csv");

test.describe("Sprint 3 E2E UI flow", () => {
  test("inspection CSV shows quality profiles contacts IQR; modules navigate", async ({ page }) => {
    await page.goto("/inspection");
    await expect(page.getByTestId("screen-inspection")).toBeVisible();

    await page.getByTestId("csv-file").setInputFiles(fixture);
    await page.getByTestId("run-analysis").click();

    await expect(page.getByTestId("inspection-report")).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByTestId("quality-table")).toBeVisible();
    await expect(page.getByTestId("profiles-table")).toBeVisible();
    await expect(page.getByTestId("contacts-table")).toBeVisible();
    await expect(page.getByTestId("iqr-table")).toBeVisible();
    await expect(page.getByTestId("recommendations-table")).toBeVisible();

    const meta = await page.getByTestId("metadata-table").innerText();
    expect(meta).toMatch(/[0-9a-f-]{8,}/i);

    // id w URL po sukcesie
    await expect.poll(() => page.url()).toMatch(/id=/);

    // reload odtwarza raport
    await page.reload();
    await expect(page.getByTestId("inspection-report")).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByTestId("profiles-table")).toBeVisible();

    // nawigacja między modułami
    await page.goto("/catalog");
    await expect(page.locator("body")).toContainText(/katalog|dataset|zbiór/i);

    await page.goto("/risk");
    await expect(page.locator("body")).toContainText(/ryzyk|ocen/i);

    await page.goto("/requests");
    await expect(page.locator("body")).toContainText(/wnios/i);
  });
});
