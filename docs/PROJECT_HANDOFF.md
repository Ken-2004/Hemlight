# Hemlight · Technical notes

**December 11, 2026 · Browser game for a software portfolio**

The player moves a winter village across a mountain pass. Each crossing combines heat, weight and space constraints on the two wings of a moth. All 15 crossings are playable from a single file.

## Engineering decisions

- A six-character board makes every combination cheap to enumerate. The independent test calculates adjacency and weight with explicit neighbors and compares the results with the game. Each crossing has at least one winning arrangement.
- The game renders SVG shapes beneath ordinary HTML buttons. Each position exposes its weight and heat status in text. Keyboard input and pointer clicks call the same move functions.
- The current board, number of moves, completed crossings and hint use fit in a single versioned progress record. Invalid saves fall back to a fresh journey. Review mode preserves the finished score.
- Keeping the illustration in the HTML gives players one offline file. It also makes the source larger. The second script contains the cover. The first contains the levels and rules.

## Reproduce the checks

Run these commands from the project directory with Node.js 20 or newer.

```sh
node test-hemlight.cjs
node verify-privacy.cjs
```

The test accepts a path to another copy of the game, including the HTML extracted from a player package. It covers 61,440 board and level combinations, 22 winning arrangements, two simulated campaigns, replay, save recovery and simulated audio. The development checks used Node.js 24.19.0 on Windows.

For a visual check, open the game, select a cottage and try two different empty spots. Check that the wing total, tilt and heat labels agree. Try Undo and Reset, open the route and choose a later crossing. Reload to check local progress. At the ending, dismiss the dialog and inspect another board. Returning to the ending should preserve the score.

## Asset provenance

| Asset | Origin and use |
| --- | --- |
| Cover inside Hemlight.html | AI-generated concept art created for this project. Its original signed image metadata is preserved. |
| Board, landscapes and buildings | Project-specific inline vector drawing and CSS with AI assistance. No external fonts or game assets. |
| Sound | Sine tones synthesized by the game with Web Audio. No recorded music or samples. |
| hemlight.png | Unedited capture of the running game at 1440 × 900 in a local Windows WebView2 player on December 11, 2026. It shows the thirteenth crossing in progress. |

## Limits

The Windows test player is a development tool. Only the browser game is distributed. Phone-sized layouts are checked in an embedded renderer. Those checks cannot verify physical touch, speaker output or every browser’s handling of local files. Save availability depends on browser settings. The game works in memory if saving is blocked.
