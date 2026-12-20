import { test, expect } from "@playwright/test";
import path from "node:path";

const fixture = path.join(process.cwd(), "tests/fixtures/sprint3.csv");

async function fillIfPresent(
  page: import("@playwright/test").Page,
  selector: string,
  value: string,
) {
  const loc = page.locator(selector).first();
  if ((await loc.count()) > 0) await loc.fill(value);
}

test.describe("Sprint 3 E2E UI flow", () => {
  test("inspection panels + reload + nav", async ({ page }) => {
    await page.goto("/inspection");
    await page.getByTestId("csv-file").setInputFiles(fixture);
    await page.getByTestId("run-analysis").click();
    await expect(page.getByTestId("inspection-report")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("profiles-table")).toBeVisible();
    await expect(page.getByTestId("contacts-table")).toBeVisible();
    await expect(page.getByTestId("iqr-table")).toBeVisible();
    await expect.poll(() => page.url()).toMatch(/id=/);
    await page.reload();
    await expect(page.getByTestId("inspection-report")).toBeVisible({ timeout: 45_000 });
  });

  test("catalog → risk assessment → request submit with assessment", async ({ page }) => {
    // 1. Register CATALOG dataset
    await page.goto("/catalog");
    const fileInput = page.locator('input[type="file"]').first();
    await expect(fileInput).toBeVisible({ timeout: 15_000 });
    await fileInput.setInputFiles(fixture);
    await fillIfPresent(page, 'input[name="name"], #name', `E2E R004 ${Date.now()}`);
    await fillIfPresent(page, 'input[name="ownerId"], #ownerId', "U-02");
    await fillIfPresent(page, 'input[name="stewardId"], #stewardId', "U-03");
    await fillIfPresent(
      page,
      'input[name="declaredOrigin"], #declaredOrigin, textarea[name="declaredOrigin"]',
      "fixture",
    );
    await fillIfPresent(
      page,
      'textarea[name="processingDescription"], #processingDescription',
      "e2e",
    );
    const vis = page.locator('select[name="visibility"], #visibility').first();
    if ((await vis.count()) > 0) await vis.selectOption("CATALOG");
    await page.getByTestId("catalog-submit").click();
    await expect(page.getByTestId("catalog-form-ok")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("catalog-form-ok")).toContainText(/Zapisano zbiór/i);
    // BUG-001: po sukcesie nie może być komunikatu błędu rejestracji
    await expect(page.getByTestId("catalog-form-error")).toHaveCount(0);
    await expect(page.getByTestId("catalog-list-table")).toBeVisible({ timeout: 15_000 });

    // 2. Risk assessment
    await page.goto("/risk");
    await page.getByTestId("risk-subject").selectOption({ index: 1 });
    await page.locator("#intendedUse").fill("Prognoza obciążenia E2E R004");
    await page.locator("#assessedBy").fill("U-01");
    // set answers to NO/YES where needed via radios if present
    const radios = page.locator('input[type="radio"]');
    const count = await radios.count();
    for (let i = 0; i < count; i++) {
      const r = radios.nth(i);
      const val = await r.getAttribute("value");
      if (val === "NO" || val === "YES") {
        // prefer NO for application, YES for readiness - just click first of each group
      }
    }
    // fill all question groups: pick first radio in each name group
    const names = await page.locator('input[type="radio"]').evaluateAll((els) => {
      const s = new Set<string>();
      for (const e of els) {
        const n = (e as HTMLInputElement).name;
        if (n) s.add(n);
      }
      return [...s];
    });
    for (const name of names) {
      const yes = page.locator(`input[type="radio"][name="${name}"][value="YES"]`);
      const no = page.locator(`input[type="radio"][name="${name}"][value="NO"]`);
      if (
        [
          "REPRESENTATIVENESS",
          "BIAS_REVIEW",
          "DOCUMENTATION",
          "HUMAN_OVERSIGHT",
          "LEGAL_BASIS",
          "MINIMISATION",
        ].includes(name)
      ) {
        if ((await yes.count()) > 0) await yes.first().check();
      } else if ((await no.count()) > 0) {
        await no.first().check();
      }
    }
    await page.getByTestId("risk-submit").click();
    await expect(page.getByTestId("risk-ok")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("risk-to-request")).toBeVisible();
    await page.getByTestId("risk-to-request").click();

    // 3. Create request draft (preselected version + assessment)
    await expect(page.getByTestId("request-list")).toBeVisible({ timeout: 15_000 });
    const subject = page.getByTestId("request-subject");
    await expect(subject).toBeVisible();
    // if not preselected, pick first
    const val = await subject.inputValue();
    if (!val) await subject.selectOption({ index: 1 });
    await page
      .locator('button[type="submit"]')
      .filter({ hasText: /DRAFT|Utwórz/i })
      .click();

    // 4. Detail: najpierw zapis pól BEZ oceny (rev 2)
    await expect(page.getByTestId("request-detail")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("field-intendedUse").fill("Prognoza obciążenia E2E R004");
    await page.getByTestId("field-usageScope").fill("Zespół demo; agregaty; 30 dni");
    await page.getByTestId("field-justification").fill("Test E2E R004");
    await page.getByTestId("field-riskNotes").fill("Dane syntetyczne");
    const insp = page.getByTestId("select-inspection");
    await expect(insp.locator("option")).not.toHaveCount(1, { timeout: 15_000 });
    await insp.selectOption({ index: 1 });
    // odłącz ocenę z deep-linku i zapisz pola + raport (bez assessment)
    const asel = page.getByTestId("select-assessment");
    await expect(asel.locator("option")).not.toHaveCount(1, { timeout: 15_000 });
    await asel.selectOption({ index: 0 }); // — brak —
    await page.getByTestId("request-save").click();
    await expect(page.getByTestId("request-status")).toContainText(/rev [2-9]/, {
      timeout: 20_000,
    });
    await expect(page.getByTestId("request-risk-empty")).toBeVisible({ timeout: 10_000 });

    // 5. Ponowny wybór oceny w UI (dirty) — bez Zapisz, od razu T03 (auto-save T02)
    await asel.selectOption({ index: 1 });
    await page.getByTestId("request-submit").click();
    await expect(page.getByTestId("request-status")).toContainText("SUBMITTED", {
      timeout: 30_000,
    });
    await expect(page.getByTestId("request-submitted-risk")).toContainText(
      /LOW_SCREENING|HIGH_RISK|UNDETERMINED|POTENTIAL/i,
    );
    await expect(page.getByTestId("request-submitted-risk")).not.toContainText(
      "Nie dołączono oceny ryzyka",
    );

    // 6. Reload — migawka zachowuje ocenę
    await page.reload();
    await expect(page.getByTestId("request-status")).toContainText("SUBMITTED", {
      timeout: 30_000,
    });
    await expect(page.getByTestId("request-submitted-risk")).not.toContainText(
      "Nie dołączono oceny ryzyka",
    );
    await expect(page.getByTestId("request-history")).toBeVisible();
  });
});
