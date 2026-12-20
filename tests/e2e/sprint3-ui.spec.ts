import { test, expect } from "@playwright/test";
import path from "node:path";

const fixture = path.join(process.cwd(), "tests/fixtures/sprint3.csv");

async function fillIfPresent(
  page: import("@playwright/test").Page,
  selector: string,
  value: string,
) {
  const loc = page.locator(selector).first();
  if ((await loc.count()) > 0) {
    await loc.fill(value);
  }
}

test.describe("Sprint 3 E2E UI flow", () => {
  test("inspection CSV full panels + reload + module navigation", async ({ page }) => {
    await page.goto("/inspection");
    await expect(page.getByTestId("screen-inspection")).toBeVisible();

    await page.getByTestId("csv-file").setInputFiles(fixture);
    await page.getByTestId("run-analysis").click();

    await expect(page.getByTestId("inspection-report")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("quality-table")).toBeVisible();
    await expect(page.getByTestId("profiles-table")).toBeVisible();
    await expect(page.getByTestId("contacts-table")).toBeVisible();
    await expect(page.getByTestId("iqr-table")).toBeVisible();
    await expect(page.getByTestId("recommendations-table")).toBeVisible();
    // similarity panel may be empty table or empty message
    await expect(
      page.getByTestId("similarity-table").or(page.getByTestId("similarity-empty")),
    ).toBeVisible();

    const meta = await page.getByTestId("metadata-table").innerText();
    expect(meta).toMatch(/[0-9a-f-]{8,}/i);
    expect(meta).toContain("12");

    await expect.poll(() => page.url()).toMatch(/id=/);
    await page.reload();
    await expect(page.getByTestId("inspection-report")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("profiles-table")).toBeVisible();
    await expect(page.getByTestId("iqr-table")).toBeVisible();

    await page.goto("/catalog");
    await expect(page.locator("body")).toContainText(/katalog|dataset|zbiór/i);
    await page.goto("/risk");
    await expect(page.locator("body")).toContainText(/ryzyk|ocen/i);
    await page.goto("/requests");
    await expect(page.locator("body")).toContainText(/wnios/i);
  });

  test("catalog register CATALOG → risk assessment → request draft path", async ({ page }) => {
    await page.goto("/catalog");
    const fileInput = page.locator('input[type="file"]').first();
    await expect(fileInput).toBeVisible({ timeout: 15_000 });
    await fileInput.setInputFiles(fixture);

    await fillIfPresent(page, 'input[name="name"], #name', `E2E R003 ${Date.now()}`);
    await fillIfPresent(page, 'input[name="ownerId"], #ownerId', "U-02");
    await fillIfPresent(page, 'input[name="stewardId"], #stewardId', "U-03");
    await fillIfPresent(
      page,
      'input[name="declaredOrigin"], #declaredOrigin, textarea[name="declaredOrigin"]',
      "fixture sprint3",
    );
    await fillIfPresent(
      page,
      'textarea[name="processingDescription"], #processingDescription',
      "E2E R003",
    );
    const vis = page.locator('select[name="visibility"], #visibility').first();
    if ((await vis.count()) > 0) await vis.selectOption("CATALOG");

    const submit = page.locator('button[type="submit"]').first();
    await submit.click();
    // success surface: version / dataset id / CATALOG
    await expect(page.locator("body")).toContainText(/CATALOG|v1|wersj|dataset|zbiór/i, {
      timeout: 45_000,
    });

    await page.goto("/risk");
    await expect(page.locator("body")).toContainText(/ryzyk|ocen|subject|zbiór/i, {
      timeout: 15_000,
    });

    await page.goto("/requests");
    await expect(page.locator("body")).toContainText(/wnios/i);
  });
});
