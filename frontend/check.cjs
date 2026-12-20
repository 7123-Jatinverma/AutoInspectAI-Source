const { chromium } = require("playwright");
const assert = require("node:assert");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e);
      console.log(e.message);
    });
    p.setDefaultTimeout(20000);
    const click = (s) => p.getByText(s, { exact: true }).first().click();
    await p.goto("http://127.0.0.1:8000", { waitUntil: "networkidle" });
    await p.screenshot({ path: "../docs/overview.png", fullPage: true });
    await click("Predict Car Price");
    async function fill() {
      await p.locator("select").nth(0).selectOption("Maruti");
      await p.locator("select").nth(1).selectOption("Swift Dzire VDI");
      await p.locator("input[type=number]").nth(1).fill("80000");
    }
    await fill();
    await click("Predict Price");
    await p.locator(".result").waitFor();
    console.log(await p.locator(".result").innerText());
    await click("Complete Assessment");
    await fill();
    await click("Continue to photos");
    await p.locator("input[type=file]").setInputFiles("../data/sample.jpg");
    await click("Analyze Damage");
    await p.locator(".line input").first().waitFor({ timeout: 90000 });
    await p.locator(".line input").first().uncheck();
    await p.waitForTimeout(500);
    await click("Calculate valuation");
    await click("Create final report");
    const download = p.waitForEvent("download");
    await click("Download PDF Report");
    assert(!(await (await download).failure()));
    const id = (await p.locator(".result small").innerText())
      .split(" · ")
      .pop();
    await click("Save Inspection");
    await p.getByText("Inspection saved").waitFor();
    await click("Inspection History");
    await p.locator("input[placeholder]").fill(id);
    await click("View");
    await click("Back to history");
    p.once("dialog", (d) => d.accept());
    await click("Delete");
    await p.getByText("No matching saved inspections.").waitFor();
    for (const page of [
      "Dataset Analytics",
      "Model Performance",
      "About Project",
      "Damage Inspection",
      "Overview",
    ]) {
      await click(page);
      await p.waitForTimeout(550);
      console.log(
        page,
        await p
          .locator("article")
          .innerText()
          .then((s) => s.slice(0, 60)),
      );
      assert(await p.locator("article").isVisible());
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: "../data/mobile.png", fullPage: true });
    for (const page of [
      "Dataset Analytics",
      "Model Performance",
      "Complete Assessment",
      "Car Valuation",
      "Inspection History",
      "Damage Inspection",
      "About Project",
      "Overview",
    ]) {
      await p.locator(".mobile").click();
      await click(page);
      await p.waitForTimeout(400);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        page + " overflow",
      );
    }
    await p.route("**/api/status", (route) => route.abort());
    await p.reload();
    await p.getByRole("alert").waitFor();
    assert(!errors.length);
    console.log("Browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
