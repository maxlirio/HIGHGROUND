// Smoke-test the packaged static release. Chromium is supplied by the runner.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const root = "http://127.0.0.1:8419/HIGHGROUND/";
const browser = await chromium.launch({channel:"chrome", args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on("pageerror", err => { errors.push(err.message); console.error(err); });
  page.on("console", msg => {
    if (msg.type() === "error" && msg.text().includes("boot failed")) console.error(msg.text());
  });
  page.setDefaultTimeout(120000);
  await mkdir("screens", {recursive:true});
  const capture = async name => {
    console.log("Checking", name);
    await page.screenshot({path:"screens/"+name+".png",fullPage:true});
  };
  const visible = sel => page.locator(sel).first().waitFor({state:"visible"});
  const loaded = async () => {
    await visible("#deploybar");
    await page.locator("#loading").waitFor({state:"hidden"});
  };
  async function separate(a,b) {
    const x=await page.locator(a).boundingBox(), y=await page.locator(b).boundingBox();
    assert.ok(!x || !y || x.x+x.width<=y.x || x.y+x.height<=y.y || y.x+y.width<=x.x || y.y+y.height<=x.y, a+" overlaps "+b);
  }
  await page.goto(root+"get/");
  await page.getByRole("link",{name:"play in the browser"}).click();
  await visible("#kingdoms");
  assert.equal(page.url(),root+"play.html");
  await capture("menu");
  await page.locator("#kingdoms").click();
  await page.locator("[data-join='0']").click();
  assert.equal(await page.locator(".k-towns article").count(),6);
  await capture("council");
  await page.locator("[data-mission]").first().click();
  await loaded();
  await capture("campaign");
  await page.locator(".field-home").click();
  await visible("[data-mission]");
  assert.match(await page.locator("[data-mission]").innerText(), /Resume/);
  await page.goto(root);
  await page.locator("#learn").click();
  await loaded();
  await separate("#deploypanel","#deploybar");
  await separate("#deploypanel","#scoutpanel");
  // The lesson has no powers. Check the actual powers bar during a custom battle below.
  assert.equal(await page.locator(".pw-bar").count(),0);
  await page.locator("[data-lesson]").click();
  await page.locator("[data-lesson]").click();
  await visible("[data-advance]");
  await capture("ford");
  await page.locator("[data-advance]").click();
  await page.locator("#deploybar").waitFor({state:"detached"});
  await page.locator("[data-ov=defensible]").click();
  await separate("#overlays","#chron");
  await capture("strong-ground");
  await page.keyboard.press("Tab");
  await visible("body.lordview");
  assert.equal(await page.locator("#cmdtip").isVisible(),false);
  await capture("lord");
  await page.goto(root+"?mode=battle&era=ardennes&banner=1");
  await visible(".bs-lines");
  assert.match(await page.locator(".bs-lines").innerText(), /7 m above/i);
  await capture("ardennes");
  await page.locator("[data-mapsel]").selectOption("grimetdale");
  await page.waitForURL(/map=grimetdale/);
  await visible(".bs-card");
  assert.match(await page.locator(".bs-card").innerText(), /Ardennes/i);
  await page.locator("[data-random]").click();
  await loaded();
  const state = JSON.parse(await page.evaluate(()=>window.render_game_to_text()));
  assert.equal(state.war,"ardennes");
  assert.equal(state.map,"grimetdale");
  await visible("#scoutpanel");
  assert.equal(await page.locator(".pw-bar").count(),1);
  assert.equal(await page.locator(".pw-bar").isVisible(),false);
  await capture("random-ardennes");
  await page.locator("[data-advance]").click();
  await visible(".pw-bar");
  await separate("#chron",".pw-bar");
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
