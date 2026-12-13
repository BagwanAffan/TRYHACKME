import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/screenshots");

test.describe("BriefReady end-to-end review flow", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("desktop workflow, progressive AI enrichment, tabs, copy, download, keyboard nav, and axe scan", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Empty input validation
    await page.getByRole("button", { name: "Analyze" }).click();
    await expect(
      page.getByRole("alert").filter({
        hasText: "Please paste a client project request before analyzing.",
      }),
    ).toBeVisible();

    // Example dropdown fills box
    await page.getByLabel("Try an example").selectOption("bakery");
    const textarea = page.locator("#project-request");
    await expect(textarea).toHaveValue(/bakery with online ordering/i);

    // Keyboard Tab reaches Analyze button directly from textarea
    const analyzeButton = page.getByRole("button", { name: "Analyze" });
    await textarea.focus();
    await page.keyboard.press("Tab");
    await expect(analyzeButton).toBeFocused();

    // Instant rules findings appear within 2 seconds
    await analyzeButton.click();
    await expect(page.getByRole("heading", { name: /Review findings/i })).toBeVisible({
      timeout: 2000,
    });
    await expect(page.locator("#highlight-rule-1")).toBeVisible({ timeout: 2000 });

    // Wait for AI enrichment to settle (either AI-assisted or real Rules-only reason)
    await expect(page.getByText(/AI is adding more findings/i)).toBeHidden({ timeout: 45_000 });
    const modeText = await page.locator("header").innerText();
    expect(/AI-assisted \((primary|fallback)\)|Rules only/.test(modeText)).toBe(true);

    // Accessibility audit on review screen (no serious or critical violations)
    const axeResults = await new AxeBuilder({ page }).analyze();
    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(seriousOrCritical).toEqual([]);

    // Capture desktop review screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "review-desktop.png"),
      fullPage: true,
    });

    // Clicking a finding card highlights & activates its matching span
    const firstHighlight = page.locator('[id^="highlight-"]').first();
    const highlightId = await firstHighlight.getAttribute("id");
    const findingId = highlightId!.replace("highlight-", "");
    await page.locator(`#finding-${findingId} button`).click();
    await expect(firstHighlight).toHaveAttribute("aria-pressed", "true");

    // Draft brief tab: contains "To be confirmed", editable, survives tab switches
    const briefEditor = page.locator("#draft-brief-editor");
    await expect(briefEditor).toBeVisible();
    await expect(briefEditor).toHaveValue(/To be confirmed/);

    const customMarker = "\n\nCustom note preserved across tabs.";
    const originalBrief = await briefEditor.inputValue();
    await briefEditor.fill(originalBrief + customMarker);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "brief-desktop.png"),
      fullPage: false,
    });

    // Switch to Deliverables checklist tab
    const checklistTab = page.getByRole("tab", { name: /Deliverables checklist/i });
    await checklistTab.click();
    await expect(
      page.getByRole("heading", { name: /Deliverables & decisions checklist/i }),
    ).toBeVisible();

    // Switch to Questions for client tab via keyboard ArrowRight
    await checklistTab.focus();
    await page.keyboard.press("ArrowRight");
    const questionsTab = page.getByRole("tab", { name: /Questions for client/i });
    await expect(questionsTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(/Why it matters:/i).first()).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "questions-desktop.png"),
      fullPage: false,
    });

    // Copy button shows "Copied"
    const copyAllButton = page.getByRole("button", { name: "Copy all" });
    await copyAllButton.click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();

    // Download as .md produces a file
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download as .md" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("client-questions.md");

    // Switch back to Draft brief and verify edit survived
    await page.getByRole("tab", { name: /Draft brief/i }).click();
    await expect(briefEditor).toHaveValue(originalBrief + customMarker);
  });

  test("mobile 375px layout has no horizontal overflow and captures mobile screenshots", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    await page.getByLabel("Try an example").selectOption("bakery");
    await page.getByRole("button", { name: "Analyze" }).click();
    await expect(page.getByRole("heading", { name: /Review findings/i })).toBeVisible({
      timeout: 2000,
    });
    await expect(page.getByText(/AI is adding more findings/i)).toBeHidden({ timeout: 45_000 });

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "review-mobile.png"),
      fullPage: true,
    });

    await page.getByRole("tab", { name: /Draft brief/i }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "brief-mobile.png"),
      fullPage: false,
    });

    await page.getByRole("tab", { name: /Questions for client/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "questions-mobile.png"),
      fullPage: false,
    });
  });
});
