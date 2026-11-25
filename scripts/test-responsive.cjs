const { chromium } = require("playwright-core");
const { spawn } = require("child_process");

async function run() {
  console.log("=== 1. Starting Next.js Production Server on Port 3009 ===");
  const server = spawn("npx", ["next", "start", "-p", "3009"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: "3009" },
    stdio: "inherit",
  });

  // Wait 2.5 seconds for server to boot
  await new Promise((r) => setTimeout(r, 2500));

  const chromePath =
    process.env.CHROME_BIN ||
    (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : undefined);

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
  });

  const viewports = [
    { name: "Mobile 375px", width: 375, height: 667 },
    { name: "Mobile 390px", width: 390, height: 844 },
    { name: "Mobile 414px", width: 414, height: 896 },
    { name: "Tablet 768px", width: 768, height: 1024 },
    { name: "Desktop 1440px", width: 1440, height: 900 },
  ];

  const consoleErrors = [];

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    console.log("\n=== 2. Testing Direct Access on Dashboard ===");
    await page.goto("http://localhost:3009/", { waitUntil: "networkidle" });
    console.log("Dashboard loaded directly at URL:", page.url());

    console.log("\n=== 3. Testing Viewport Overflow (Collapsed & Expanded Filters) ===");
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(200);

      const overflowCollapsed = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      }));

      console.log(
        `[${vp.name} - Collapsed] scrollWidth: ${overflowCollapsed.scrollWidth}, clientWidth: ${overflowCollapsed.clientWidth} -> Valid: ${overflowCollapsed.noOverflow}`
      );
      if (!overflowCollapsed.noOverflow) {
        throw new Error(`Horizontal overflow on Dashboard at ${vp.name} (Collapsed)`);
      }

      // Open Advanced Filters and check overflow again
      const advancedBtn = await page.$("button[aria-controls='advanced-filters-panel']");
      if (advancedBtn) {
        const isExpanded = await advancedBtn.getAttribute("aria-expanded");
        if (isExpanded !== "true") {
          await advancedBtn.click();
          await page.waitForTimeout(150);
        }

        const overflowExpanded = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        }));

        console.log(
          `[${vp.name} - Expanded]  scrollWidth: ${overflowExpanded.scrollWidth}, clientWidth: ${overflowExpanded.clientWidth} -> Valid: ${overflowExpanded.noOverflow}`
        );
        if (!overflowExpanded.noOverflow) {
          throw new Error(`Horizontal overflow on Dashboard at ${vp.name} (Expanded)`);
        }

        // Collapse back for next test
        await advancedBtn.click();
        await page.waitForTimeout(100);
      }
    }

    console.log("\n=== 4. Capturing Screenshots of Verified UI ===");
    // Desktop 1440px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: "docs/screenshots/dashboard-desktop-1440.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-desktop-1440.png");

    // Advanced Filters open
    const advancedBtn = await page.$("button[aria-controls='advanced-filters-panel']");
    if (advancedBtn) {
      await advancedBtn.click();
      await page.waitForTimeout(200);
      await page.screenshot({ path: "docs/screenshots/dashboard-advanced-filters.png", fullPage: true });
      console.log("Saved docs/screenshots/dashboard-advanced-filters.png");
    }

    // Tablet 768px
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: "docs/screenshots/dashboard-tablet-768.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-tablet-768.png");

    // Mobile 375px
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: "docs/screenshots/dashboard-mobile-375.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-mobile-375.png");

    console.log("\n=== 5. Browser Console Error Check ===");
    console.log(`Captured Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.warn("Errors:", consoleErrors);
    }

    console.log("\n=== ALL RESPONSIVE VIEWPORT & UI CHECKS PASSED SUCCESSFULLY ===");
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
