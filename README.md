# HIGHGROUND

[Play the public build](https://maxlirio.github.io/HIGHGROUND/play.html) · [Download launchers](https://maxlirio.github.io/HIGHGROUND/get/)

Command an army from above, then press **Tab** to join the fight on the ground. Elevation, cover and the distance an order has to travel all matter. Open the handbook with **F1** or **?**.

## Start here

**Quest Path** starts with six short map puzzles across the three wars. Choose a position and an order, then watch the result. Earn one star for solving, one for avoiding mistakes and one for playing without hints. Replaying can improve your best score. Progress is saved in this browser and is separate from Kingdoms.

In a solo battle, select infantry and choose **Lie low** to reduce their profile and hold fire. A nearby enemy makes them rise. Choose **Rise** or issue a new movement order to move again. **Ambush** requires the banner and at least 60% of the company in thick vegetation. Hidden companies wait until an enemy comes within 24 metres for melee troops or 55 metres for shooters. Use the Cover overlay to find promising ground. You can also select either order at a destination.

Choose **Practise in 3D** on the path to play the full ford battle. In **Hold the Ford**, select the longbows. Drag them to a spot where they can see the crossing or use **Move to the rise**. Keep the spears in front and sound the advance. Relief arrives in three minutes. You lose the crossing if twelve enemy soldiers hold your bank for fifteen seconds.

**Kingdoms** uses the original HIGHGROUND accounts on the private game server. Sign in with your existing name and password to open your own council. Each of the six players starts with a protected capital and a frontier town. Your original name and banner identify your forces.

- **My towns** lets you switch between your holdings. Set each town to trade, harvest, logging or balanced production. Every five minutes it adds gold, grain and timber to your treasury. Upgrade buildings, strengthen the gate, add watchtowers and archers, stock the granary or build a second wall. Visit in 3D to see the town that will defend itself.
- **Army & siege** lets each town queue four orders. Recruits and siege engines cost resources and take time. Improve the barracks for crossbowmen and knights. A level II siege yard can build trebuchets and siege towers. Orders keep running while you are away.
- **War map** lists sieges and raids. Every third turn adds a defence. Pick exact troop and equipment counts. Send 20 to 600 troops and up to five engines. One grain feeds every five soldiers or crew after the first 40. Survivors and intact engines return.
- Capture frontier towns by taking the keep, forcing surrender or starving the garrison. A raid is a pitched battle for supplies. Capturing a town retains the buildings and refunds any pending orders to its previous owner. Capitals always remain in their original hands.
- Each account may have one expedition. Resume starts the same mission over with the reserved troops. Existing field orders can be finished or cancelled. Local campaign saves are separate.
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
