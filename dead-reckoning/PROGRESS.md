# DEAD RECKONING: progress log

A container-ship simulator in Three.js. Lives in `dead-reckoning/`; nothing else in the repository was changed.

    npm install
    npm run dev            # http://localhost:5199
    ?shot=1 … ?shot=8      # the eight reference shots, frozen
    ?go=sea|entry|berth|storm|walk

## How the shots are judged

`node tools/shoot.mjs` takes real 1920x1080 screenshots. A separate reviewer agent, which sees only the
reference and the screenshot, scores nine categories out of 10. 9 means a stranger would struggle to tell
the two apart. Scores are never raised without a new screenshot.

## Scores

<!-- SCORES -->

## Where the game differs from the images on purpose

| Shot | Difference | Reason |
|---|---|---|
| 3 | Mirrored | Red marks belong on the left entering port |
| 3, 4, 5, 7, 8 | Thrusters read STBY | The images show thrust above 5 knots; the brief says it only works below 5 |
| 6 | Speed 4.8 kts, image says 5.2 | The thrusters are running, so the ship has to be below 5 knots |
| 4 | Containers behind the bridge | Image 5 decides the layout; image 4 shows none |
| 6 | Labelled starboard wing | Image says port |
| All | Compass numbers rebuilt | Several images repeat or skip headings |
| 1, 8 | One bridge for both | The images show two different window and console layouts, so the wheelhouse has a wide centre window, narrow side windows and a second port-side console |

## Checks

- `node tools/check.mjs`: walks every deck with the real collision code, then drives all cameras, commands, storm
  levels and hand controls.
- `node tools/touch.mjs OUTDIR`: phone layout and touch controls.

## Blockers

- **Frame rate is not measured.** The machine used to build this has no graphics card, so every frame is drawn in
  software. Open `?bench` on a real computer and phone to get the numbers. The game lowers its resolution by itself
  to hold 60 fps on desktop and 30 fps in phone mode.
- **Poly Haven and ambientCG are blocked** by the network settings here, so every texture and model is generated in code.
- **No 3D models were attached.**

## Log

<!-- LOG -->
