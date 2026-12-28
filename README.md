# Hemlight

A winter village travels on the wings of a giant moth. Keep its cottages warm while balancing the two wings through 15 short puzzles. The entire game runs from one HTML file, with no install, account or server.

[Play Hemlight in your browser](https://portfolio-site-orpin-five-52.vercel.app/play/hemlight/)

![The dawn chapter with two bells, one warm cottage and one cottage still waiting for a kiln.](docs/hemlight.png)

## Play offline

Download this repository using **Code → Download ZIP**, extract it and open **Hemlight.html** in a modern browser. Sound starts off. Select **Route** to pick any crossing. Moving to a different crossing resets the unfinished board. Completed crossings stay marked.

At the end, **View the village** lets you revisit boards without changing the saved result. Use **View ending** to return to your score or **Play again** to start a new journey.

Choose a building, then an empty spot. Select a placed building and a second spot to move or swap it. Choose the same spot twice to return the building to the tray. The wind counts toward the right wing.

| Control | Action |
| --- | --- |
| Tab, Enter or Space | Navigate and activate controls |
| C, K, B | Choose a cottage, kiln or bell |
| 1–6 | Choose a spot from left to right |
| Z | Undo a move |
| Escape | Clear the selection or close a dialog |

## Three chapters

| Chapter | What changes |
| --- | --- |
| First light | Learn to place cottages, kilns and bells. Wind adds weight to the right wing. |
| The torn pass | Torn spots stay empty. A gold knot holds a building in place. |
| Dawn convoy | Stronger winds and full wings force multiple constraints to work together. |

Each board has six slots. The outer, middle and inner slots multiply the weight by 3, 2 and 1. A kiln weighs 2. A cottage and bell each weigh 1. Heat reaches adjacent slots on the same wing. Finishing requires all cargo placed, every cottage warm, all bells on tips and equal wing totals.

## Design and implementation

The rules live in a pure JavaScript function called `assess`. It receives a board and a level description and returns the wing totals, conflicts, inventory and win condition. The interface maps these values to the moth’s tilt, numeric readouts and written prompts. Hand-authored levels use the same rules for every input method.

Vector artwork keeps board controls aligned as the window changes size. A single transition lock prevents a second launch during flight. The game respects reduced motion and generates optional sound with Web Audio.

## Check a build

Use Node.js 20 or newer. No packages or network connection are needed.

```sh
node test-hemlight.cjs
node verify-privacy.cjs
```

The test independently calculates legal arrangements using an explicit neighbor table. Four possible states for each of six positions produce 4,096 boards per crossing. The test compares all 61,440 cases against the game, then plays the full journey in order and out of order. It also covers invalid saves, keyboard controls, hints, undo, replay, blocked input during takeoff and simulated sound.

The second command checks the approved files, including the embedded cover and gameplay capture. Run `node verify-privacy.cjs --staged` before committing. Review the staged diff as well. Automated checks cannot recognize every personal detail.

## Local progress and credits

The game remembers the current board, crossing, move count, completed crossings and hint use in a single browser record named `hemlight.v1`. Select **Hemlight** and **Erase progress** to clear it. Saving depends on browser support for local files. If saving is unavailable the game continues in memory. No analytics or network calls are required.

Development used AI assistance for code, artwork and testing. The title illustration is AI-generated concept art with its signed provenance preserved. The playable board uses inline vector graphics.

The only player file is **Hemlight.html**. See the [technical notes](docs/PROJECT_HANDOFF.md) for test scope, design tradeoffs, asset origins and platform limits.
