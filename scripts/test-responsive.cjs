const { chromium } = require("playwright-core");
const { spawn } = require("child_process");

const TEST_SECRET = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
const TEST_USER = "testadmin";
const TEST_PASS = "TestPassword123!";

async function run() {
  console.log("=== 1. Starting Next.js Production Server on Port 3009 ===");
  const server = spawn("npx", ["next", "start", "-p", "3009"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: "3009",
      DASHBOARD_USERNAME: TEST_USER,
      DASHBOARD_PASSWORD: TEST_PASS,
      DASHBOARD_SESSION_SECRET: TEST_SECRET,
    },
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

    page.on("response", (res) => {
      if (res.status() === 404) {
        console.log("404 response URL:", res.url());
      }
    });

    console.log("\n=== 2. Testing Unauthenticated Access -> Redirect to /login ===");
    await page.goto("http://localhost:3009/", { waitUntil: "networkidle" });
    const currentUrl = page.url();
    console.log("URL after navigation to /:", currentUrl);
    if (!currentUrl.includes("/login")) {
      throw new Error(`Expected redirect to /login, received: ${currentUrl}`);
    }

    console.log("\n=== 3. Testing Responsive Layout on /login (Condition 9: 375px, 390px, 414px) ===");
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(100);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      }));

      console.log(`[Login - ${vp.name}] scrollWidth: ${overflow.scrollWidth}, clientWidth: ${overflow.clientWidth} -> Valid: ${overflow.noOverflow}`);
      if (!overflow.noOverflow) {
        throw new Error(`Horizontal overflow on /login at ${vp.name}`);
      }
    }

    // Capture screenshot of login page
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: "docs/screenshots/dashboard-login.png" });
    console.log("Saved docs/screenshots/dashboard-login.png");

    console.log("\n=== 4. Performing Login on /login ===");
    await page.fill("input#username", TEST_USER);
    await page.fill("input#password", TEST_PASS);
    await page.click("button[type='submit']");
    await page.waitForNavigation({ waitUntil: "networkidle" });

    const authUrl = page.url();
    console.log("URL after successful login:", authUrl);
    if (authUrl.includes("/login")) {
      throw new Error(`Expected navigation to dashboard, still at: ${authUrl}`);
    }

    console.log("\n=== 5. Testing Dashboard Viewport Overflow (Collapsed & Expanded Filters) ===");
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      const overflowCollapsed = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      }));

      console.log(
        `[Dashboard - ${vp.name} - Collapsed] scrollWidth: ${overflowCollapsed.scrollWidth}, clientWidth: ${overflowCollapsed.clientWidth} -> Valid: ${overflowCollapsed.noOverflow}`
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
          `[Dashboard - ${vp.name} - Expanded]  scrollWidth: ${overflowExpanded.scrollWidth}, clientWidth: ${overflowExpanded.clientWidth} -> Valid: ${overflowExpanded.noOverflow}`
        );
        if (!overflowExpanded.noOverflow) {
          throw new Error(`Horizontal overflow on Dashboard at ${vp.name} (Expanded)`);
        }

        // Collapse back for next test
        await advancedBtn.click();
        await page.waitForTimeout(100);
      }
    }

    console.log("\n=== 6. Capturing Screenshots of Authenticated Dashboard ===");
    // Desktop 1440px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: "docs/screenshots/dashboard-desktop-1440.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-desktop-1440.png");

    // Tablet 768px
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: "docs/screenshots/dashboard-tablet-768.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-tablet-768.png");

    // Mobile 375px
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: "docs/screenshots/dashboard-mobile-375.png", fullPage: true });
    console.log("Saved docs/screenshots/dashboard-mobile-375.png");

    console.log("\n=== 7. Testing Logout Functionality ===");
    await page.setViewportSize({ width: 1440, height: 900 });
    const logoutBtn = await page.$("button[aria-label='Log out of dashboard']");
    if (!logoutBtn) {
      throw new Error("Logout button not found in header");
    }
    await logoutBtn.click();
    await page.waitForNavigation({ waitUntil: "networkidle" });

    const postLogoutUrl = page.url();
    console.log("URL after logout:", postLogoutUrl);
    if (!postLogoutUrl.includes("/login")) {
      throw new Error(`Expected redirect to /login after logout, received: ${postLogoutUrl}`);
    }

    console.log("\n=== 8. Browser Console Error Check ===");
    console.log(`Captured Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.warn("Errors:", consoleErrors);
    }

    console.log("\n=== ALL RESPONSIVE, AUTHENTICATION, AND UI CHECKS PASSED SUCCESSFULLY ===");
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
