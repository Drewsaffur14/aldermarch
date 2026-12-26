# Aldermarch

A free medieval real-time strategy game that runs entirely in the browser. Play solo against up to three computer rivals, or with 2-4 players using a room code.

- `sim.js` - the rules and the computer players. Deterministic, no page access.
- `art.js` - all artwork, drawn in code.
- `sound.js` - all sound and music, synthesised.
- `net.js` - multiplayer (lockstep over direct browser links, with a public MQTT relay as fallback).
- `game.js`, `index.html` - drawing, controls and menus.
- `peerjs.min.js` - [PeerJS](https://peerjs.com) 1.5.4, MIT License.

No build step: serve the folder, or open it with GitHub Pages.
