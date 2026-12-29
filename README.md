# Crownwinter

**A game by [Drewsaffur14](https://github.com/Drewsaffur14).**

A free medieval real-time strategy game that runs entirely in the browser, on phone and PC. Play solo against up to three computer rivals, or with 2-4 players using a room code.

**[Play it here](https://crownwinter.github.io)** | [Guidebook](https://crownwinter.github.io/guide.html) | [Terms of use](https://crownwinter.github.io/terms.html)

![A village by a river in Crownwinter](img/town.webp)

## Please don't copy it

© 2026 Drewsaffur14. All rights reserved. This is not open source. The code is here so the game can be hosted and played. You may not copy, re-upload, sell or reuse the game, its code or its assets without written permission. Screenshots, videos and streams are welcome. See [LICENSE](LICENSE).

## What is in here

- `sim.js` - the rules and the computer players. Deterministic, no page access.
- `models.js` - every 3D building, person and tree, built in code.
- `view3d.js` - the 3D renderer.
- `art.js` - small button symbols.
- `sound.js` - all sound and music, synthesised.
- `net.js` - multiplayer (lockstep over direct browser links, with a public MQTT relay as fallback).
- `classic/` - the simpler 2D view, for devices without 3D graphics. Plays the same matches.
- `game.js`, `index.html` - drawing, controls and menus.
- `guide.js`, `guide.html` - the guidebook. Prices, troops and ages are read from `sim.js`.
- `terms.js`, `terms.html` - the terms of use and the credit in the menu.
- `three.min.js` - [three.js](https://threejs.org) r160, MIT License.
- `peerjs.min.js` - [PeerJS](https://peerjs.com) 1.5.4, MIT License.

No build step: serve the folder, or open it with GitHub Pages.

<sub>Crownwinter was made from Drewsaffur14's own ideas, with help from Claude. Open-source parts are listed in [THIRD-PARTY.md](THIRD-PARTY.md).</sub>
