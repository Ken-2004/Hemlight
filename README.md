# Hemlight

A village has one winter night to cross the pass on the wings of a giant moth. Place cottages beside kilns, hang bells on the wingtips and balance the load across five puzzles.

## Play offline

Open **Hemlight.html** in a modern desktop or mobile browser. Everything needed to play is in this file. Sound starts off. Returning to the title keeps the current board until you close or reload the page.

Choose a building, then an empty spot. Select a placed building and a second spot to move or swap it. Choose the same spot twice to return the building to the tray. The wind counts toward the right wing.

| Control | Action |
| --- | --- |
| Tab, Enter or Space | Navigate and activate controls |
| C, K, B | Choose a cottage, kiln or bell |
| 1–6 | Choose a spot from left to right |
| Z | Undo a move |
| Escape | Clear the selection or close a dialog |

## Check a build

Use Node.js 20 or newer. No packages or network connection are needed.

```sh
node test-hemlight.cjs
node verify-privacy.cjs
```

The first command checks every board configuration and simulates player actions. The second checks the approved source files and the embedded cover. Run `node verify-privacy.cjs --staged` before committing. Review the staged diff as well. Automated checks cannot recognize every personal detail.

The game has no accounts, telemetry or persistent saves. Its sound is synthesized locally. The title illustration is AI-generated concept art with its signed provenance preserved. The playable board uses inline vector graphics.

This is a development prototype. The only player file is **Hemlight.html**.
