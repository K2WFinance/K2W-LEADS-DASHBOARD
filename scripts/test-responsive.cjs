const { chromium } = require("/Users/Ishant/Downloads/Dev-Clapingo/K2wFinance Main/node_modules/playwright-core");

async function run() {
  const browser = await chromium.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });

  const viewports = [
    { name: "Mobile 375px", width: 375, height: 667 },
    { name: "Mobile 390px", width: 390, height: 844 },
    { name: "Mobile 414px", width: 414, height: 896 },
    { name: "Tablet 768px", width: 768, height: 1024 },
    { name: "Desktop 1280px", width: 1280, height: 800 },
  ];

  console.log("=== 1. Testing Direct Access on Dashboard ===");
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto("http://localhost:3009/", { waitUntil: "networkidle" });
  console.log("Dashboard loaded directly at URL:", page.url());

  console.log("\n=== 2. Testing Viewport Overflow on Direct-Access Dashboard ===");
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    }));
    console.log(
      `[${vp.name}] Dashboard scrollWidth: ${overflow.scrollWidth}, clientWidth: ${overflow.clientWidth} -> Valid: ${overflow.noOverflow}`
    );
    if (!overflow.noOverflow) {
      throw new Error(`Horizontal overflow on Dashboard at ${vp.name}`);
    }
  }

  console.log("\n=== All responsive viewports verified without horizontal overflow! ===");
  await browser.close();
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
