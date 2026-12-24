# HIGHGROUND

[Play the public build](https://maxlirio.github.io/HIGHGROUND/play.html) · [Download launchers](https://maxlirio.github.io/HIGHGROUND/get/)

Command an army from above, then press **Tab** to join the fight on the ground. Elevation, cover and the distance an order has to travel all matter. Open the handbook with **F1** or **?**.

## Start here

**Quest Path** starts with six short map puzzles across the three wars. Choose a position and an order, then watch the result. Earn one star for solving, one for avoiding mistakes and one for playing without hints. Replaying can improve your best score. Progress is saved in this browser and is separate from Kingdoms.

In a solo battle, select infantry and choose **Lie low** to reduce their profile and hold fire. A nearby enemy makes them rise. Choose **Rise** or issue a new movement order to move again. **Ambush** requires the banner and at least 60% of the company in thick vegetation. Hidden companies wait until an enemy comes within 24 metres for melee troops or 55 metres for shooters. Use the Cover overlay to find promising ground. You can also select either order at a destination.

Choose **Practise in 3D** on the path to play the full ford battle. In **Hold the Ford**, select the longbows. Drag them to a spot where they can see the crossing or use **Move to the rise**. Keep the spears in front and sound the advance. Relief arrives in three minutes. You lose the crossing if twelve enemy soldiers hold your bank for fifteen seconds.

**Kingdoms** uses the original HIGHGROUND accounts on the private game server. Sign in with your existing name and password to open your own council. Each of the six players starts with a protected capital and a frontier town. Your original name and banner identify your forces. The six kingdoms share 36 towns, including 24 independent towns guarded by local troops at the start.

The treasury shows your stock and five-minute income. Each town adds a local bonus of 30 gold, 30 grain, 25 timber, 6 iron or 4 horses. Only mines produce iron and only pastures raise horses. A successful siege gives the first shipment immediately. Independent towns can be taken but have no royal treasury to raid.

Use **Battles → Sieges → Plan for** to see the supplies missing for an order. Select a resource or use **Find** in the recruitment list to highlight the closest source. Pick another destination to compare roads. Follow the route one siege at a time. You can always raise spearmen, longbowmen and covered rams without iron or horses.

- **Cities** is a management screen with a rotatable 3D model of the selected town. The viewer uses only the existing town assets. There are no units to command. The separate Solo campaign has no effect on this shared map.
- Choose Merchant guilds, River farms or Royal foundry and a defence path for each city. The builders alternate between the two plans, handle town hall prerequisites and save partial work. Each five-minute shift also delivers resources according to the production policy. Reinvest uses 10 gold and 10 timber from each shift while work remains, doubling building speed. Progress continues offline.
- **Army & siege** takes up to four paid orders per town. A Royal foundry speeds training and unlocks the barracks and siege yard upgrades. A level II siege yard can build trebuchets and siege towers.
- **Battles** is the only place to launch or resume a Kingdoms expedition. You can raid or besiege only across a single road from one of your towns. Capitals can be raided but never captured. If a border changes and the route is lost, the expedition and supplies return. Every third turn offers a defence against an adjacent ruler.
- Send 20 to 600 troops and up to five engines. One grain feeds every five soldiers or crew after the first 40. Survivors and intact engines return. A resumed battle restarts with the reserved expedition.
- Take a keep, force a surrender, blockade the garrison or hold the courtyard for 10 seconds with at least eight fighters and more troops inside than the defenders. A captured city keeps completed buildings and refunds queued army orders to its former ruler.
- Battles run locally against AI commanders. The server checks ownership, resources, orders, casualty bounds and competing claims to a town. It trusts the device to report the result.

| War | Local play |
| --- | --- |
| The Vale | Quest Path, Hold the Ford, Campaign, Pitched Battle, Siege |
| The Riven Marches | Pitched Battle, Siege |
| The Ardennes | Pitched Battle |

Ranked and Kingdoms use the same game account. GitHub Pages and the local preview offer the local modes. The former Realm menu and attack alerts have been retired. Old Realm links lead to Kingdoms. Existing server data is separate.

## Run and test

Use a complete checkout with the maps, models and vendored Three.js files. From its root, run `python3 -m http.server 8419 --bind 127.0.0.1` and open [the local menu](http://127.0.0.1:8419/play.html). To play Kingdoms, open the installed app. A static server has no account service.

With Node.js 24, run `npm test`. The simulation tests use the actual Vale map. They cover setup, field geometry, army budgets, terrain recovery, campaign saves, mission outcomes and the Ranked retry flow with a simulated server.

## Release source and checks

This update was prepared on 21 December 2026 against the public `gh-pages` snapshot `a7f3618184549e0ef530fb65c157e4cc1d6e3cd4`. The public `main` branch is an older development snapshot. For changes to this playable build, branch from `gh-pages` and target it for review. Carry the same fixes into any separate development repository before replacing the public tree from there.

1. Run `npm test`. Commit the game changes and their matching assets on the review branch.
2. Run `npm run stage` to export the committed files to a new `dist/HIGHGROUND` folder. Use `node scripts/stage.mjs path/to/new/folder` for another destination. The generated `release.json` records the source commit, tree and date. Uncommitted changes are excluded.
3. The release check workflow runs the simulations, stages the tree, then opens the packaged game in Chrome. Check its screenshots and verify the tutorial, council, deployment panels and Ardennes after switching maps. To run the same browser checks locally, install `playwright-core@1.56.1` with `npm install --no-save --no-package-lock`, serve `dist` at `127.0.0.1:8419` and run `node tests/browser.mjs` with Chrome installed.
4. Review the exact tested commit before publishing. The check workflow has read-only access and does not deploy. Game server changes and desktop launcher builds are separate.
