// Smoke-test the packaged static release. Chromium is supplied by the runner.
import assert from "node:assert/strict";
import {fixture} from "./kingdom-fixture.mjs";
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const root = "http://127.0.0.1:8419/HIGHGROUND/";
// The slower software-rendered fields and the launcher can be checked independently.
const launcher = !process.argv.includes("--fields");
const fields = !process.argv.includes("--launcher");
const browser = await chromium.launch({channel:"chrome", args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const testGame=await fixture();
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  await page.route(/\/(auth|kingdoms)\//,async route=>{
    const u=new URL(route.request().url());
    const res=await route.fetch({url:testGame.origin+u.pathname.replace(/^\/HIGHGROUND/,"")});
    await route.fulfill({response:res});
  });
  async function signIn(name) {
    await visible("#signin");
    await page.locator("#inName").fill(name);
    await page.locator("#inPass").fill("fixture-only");
    await page.locator("#signin button").click();
    await visible(".council");
    assert.ok((await page.locator(".k-head h2").innerText()).toLowerCase().includes(name.toLowerCase()));
  }
  const errors = [];
  page.on("pageerror", err => { errors.push(err.message); console.error(err); });
  page.on("console", msg => {
    if (msg.type() === "error" && msg.text().includes("boot failed")) console.error(msg.text());
  });
  page.setDefaultTimeout(launcher && !fields ? 15000 : 240000);
  await mkdir("screens", {recursive:true});
  const capture = async name => {
    console.log("Checking", name);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const effects = document.getAnimations().filter(a => a.effect.getTiming().iterations === 1);
      await Promise.allSettled(effects.map(a => a.finished));
    });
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
  if (launcher) {
    await page.goto(root+"get/");
    await page.getByRole("link",{name:"play in the browser"}).click();
    await visible("#kingdoms");
    assert.equal(page.url(),root+"play.html");
    await capture("menu");
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const [width,height] of [[390,844],[320,568],[1024,768],[1512,982]]) {
      await page.setViewportSize({width,height});
      await fits();
      await capture("menu-" + width);
    }
    await page.setViewportSize({width:1280,height:720});
    await page.locator("[data-dialog=settings]").click();
    await page.selectOption("#quality","low");
    await page.check("#muted");
    await capture("settings");
    await page.keyboard.press("Escape");
    await page.reload();
    await page.locator("[data-dialog=settings]").click();
    assert.equal(await page.inputValue("#quality"),"low");
    assert.ok(await page.isChecked("#muted"));
    await page.selectOption("#quality","medium");
    await page.uncheck("#muted");
    await page.locator("#settings .close").click();
    await page.keyboard.press("?");
    await visible("#controls");
    await page.keyboard.press("Escape");
    await page.locator("#viewArt").click();
    assert.ok(await page.locator("#menu").isHidden());
    await page.keyboard.press("Escape");
    await visible("#menu");
    await page.locator("[data-war=march]").click();
    assert.equal(await page.locator("#warModes button").count(),2);
    await visible("#scenery.ready[data-land=march]");
    await capture("march");
    await page.keyboard.press("Escape");
    await visible("#menu");
    await page.locator("[data-war=ardennes]").click();
    await visible("#scenery.ready[data-land=ardennes]");
    await capture("winter");
    await page.goBack();
    await visible("#menu");
    assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).page),"menu");
    await page.locator("[data-war=vale]").click();
    await page.locator("[data-mode=battle]").click();
    await visible(".banners");
    await capture("banner");
    await page.locator(".war-link").click();
    await visible("#warModes");
    await page.locator("#back").click();
    await visible("#menu");
    await page.locator("#learn").click();
    await visible("#path");
    await capture("quest");
    assert.equal(await page.locator("[data-trial]:disabled").count(),5);
    assert.ok(await page.locator("[data-commit]").isDisabled());
    const play = async (post,order) => {
      await page.locator(`[data-post="${post}"]`).click();
      await page.locator(`[data-tactic="${order}"]`).click();
      await page.locator("[data-commit]").click();
      return page.evaluate(()=>JSON.parse(window.render_game_to_text()).puzzle);
    };
    assert.equal((await play(0,"fire")).result.ok,false);
    assert.equal(await page.locator(".ridge-hit").count(),1);
    await page.locator("[data-hint]").click();
    await visible(".clue");
    await page.locator("[data-next]").click();
    assert.equal((await play(1,"fire")).stars[0],1);
    await page.reload();
    await visible("[data-post]");
    await capture("ash-road");
    assert.equal(await page.locator("[data-trial]:disabled").count(),4);
    await page.setViewportSize({width:360,height:740});
    await fits();
    await capture("quest-mobile");
    for(const [p,m] of [[2,"ambush"],[0,"prone"],[1,"ambush"],[2,"prone"],[1,"fire"],[1,"ambush"],[2,"fire"]]) {
      const snap=await play(p,m);
      assert.equal(snap.result.ok,true,snap.field);
      await fits();
      if (snap.field==="Below the Skyline") await capture("skyline");
      if (snap.stage===2) assert.equal(await page.locator("[data-post]").count(),2);
      await page.locator("[data-next]").click();
    }
    await visible(".finish");
    await page.locator(".finish button").click();
    assert.deepEqual((await play(1,"fire")).stars,[3,3,3,3,3,3]);
    await page.keyboard.press("Escape");
    await visible("#menu");
    await page.setViewportSize({width:1280,height:720});
    await page.locator("#kingdoms").click();
    await visible("#signin");
    await capture("kingdoms");
    assert.equal(await page.locator("[data-join]").count(),0);
    await signIn("Rowan");
    assert.equal(await page.locator(".k-key>span").count(),6);
    assert.equal(await page.locator(".k-towns article").count(),2);
    await page.locator("[data-mission]").first().hover();
    await capture("council");
    await page.locator(".council summary").click();
    await visible(".k-towns");
    await page.locator("#back").click();
    await visible("#resume");
    await page.waitForFunction(()=>document.querySelector("#resume").textContent.includes("Rowan"));
    await page.locator("#kingdoms").click();

    await page.setViewportSize({width:390,height:844});
    await visible(".council");
    await fits();
    await capture("council-mobile");
    await page.locator("[data-signout]").click();
    await signIn("Alex Northwind");
    await fits();
    await page.setViewportSize({width:1280,height:720});
    await page.goto(root+"?mode=siege&banner=1");
    await visible(".sg-card");
    await capture("siege");
    await page.goto(root+"?mode=campaign&banner=0");
    await visible(".start-pick");
    await capture("campaign-setup");
    await page.goto(root+"?mode=battle&banner=0");
    await visible(".bs-lines");
    await separate(".bs-map",".bs-foot");
    await capture("battle-setup");
  }
  if (fields) {
    await page.goto(root+"play.html?kingdom");
    // Exercise the built-in low graphics preset on software WebGL runners.
    await page.evaluate(()=>localStorage.setItem("hg.quality","low"));
    if (!launcher) await signIn("Rowan");
    await visible("[data-mission]");
    await page.locator("[data-mission]").first().click();
    await visible("#loading");
    await capture("loading");
    await loaded();
    await capture("campaign");
    await page.locator(".field-home").click();
    await visible("[data-mission]");
    assert.match(await page.locator("[data-mission]").innerText(), /Resume/);
    await page.goto(root);
    await page.locator("#learn").click();
    await page.locator(".trial-foot a").click();
    await loaded();
    await separate("#deploypanel","#deploybar");
    await separate("#deploypanel","#scoutpanel");
    await separate("#wmapbtn","#scoutpanel");
    // The lesson has no powers. Check the actual powers bar during a custom battle below.
    assert.equal(await page.locator(".pw-bar").count(),0);
    await page.locator(".preferences summary").click();
    await visible("[data-quality=low]");
    await page.locator(".preferences summary").click();
    await page.locator("[data-lesson]").click();
    await page.locator("[data-lesson]").click();
    await visible("[data-advance]");
    await capture("ford");
    const prone = page.locator('[data-deploy-stance="prone"]');
    await prone.click();
    const selected = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).companies.find(c=>c.selected));
    assert.equal((await selected()).stance,"prone");
    await page.evaluate(() => {
      const {camera}=window.HG;
      camera.zoomTo(18);
      camera.goal.pitch=camera.st.pitch=0.42;
      const u=JSON.parse(window.render_game_to_text()).companies.find(c=>c.selected);
      camera.focus(u.x,u.y);
    });
    await page.waitForFunction(()=>document.querySelector('[data-deploy-stance="prone"]')?.getAttribute("aria-pressed")==="true");
    await page.evaluate(async()=>{for(let f=0;f<10;f++) await new Promise(requestAnimationFrame);});
    await capture("cover-close");
    await prone.click();
    assert.equal((await selected()).stance,"standing");
    await page.evaluate(()=>{window.HG.camera.setView(1);window.HG.camera.zoomTo(405);});
    await page.locator("[data-advance]").click();
    await page.locator("#deploybar").waitFor({state:"detached"});
    await page.locator("[data-ov=defensible]").click();
    await separate("#overlays","#chron");
    await separate("#selbar","#selinfo");
    await separate("#selbar","#chron");
    await capture("strong-ground");
    await page.locator('[data-stance="prone"]').click();
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).companies.some(c=>c.selected && c.stance==="prone"));
    await visible(".glab .field-stance");
    await capture("lie-low");
    await page.locator('[data-stance="hold"]').click();
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).companies.some(c=>c.selected && c.stance==="standing"));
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
  }
  assert.deepEqual(errors,[]);
} finally {
  testGame.close();
  await browser.close();
}
