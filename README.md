# Crownwinter

A free medieval real-time strategy game that runs entirely in the browser. Play solo against up to three computer rivals, or with 2-4 players using a room code.

- `sim.js` - the rules and the computer players. Deterministic, no page access.
- `models.js` - every 3D building, person and tree, built in code.
- `view3d.js` - the 3D renderer.
- `art.js` - small button symbols.
- `sound.js` - all sound and music, synthesised.
- `net.js` - multiplayer (lockstep over direct browser links, with a public MQTT relay as fallback).
- `classic/` - the simpler 2D view, for devices without 3D graphics. Plays the same matches.
- `game.js`, `index.html` - drawing, controls and menus.
- `guide.js`, `guide.html` - the guidebook. Prices, troops and ages are read from `sim.js`.
- `three.min.js` - [three.js](https://threejs.org) r160, MIT License.
- `peerjs.min.js` - [PeerJS](https://peerjs.com) 1.5.4, MIT License.

No build step: serve the folder, or open it with GitHub Pages.
