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

### Round 1 (first full set, average 5.2)

| Shot | Wave shape | Water colour | Foam, spray | Sky, light | Ship detail | Materials | Port | Scale | Interface |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 5 | 4.5 | 5.5 | 4.5 | 4.5 | n/a | 6 | 7.5 |
| 2 | 5 | 5 | 4 | 4.5 | 5.5 | 4.5 | n/a | 6 | 8 |
| 3 | 4.5 | 5.5 | 3.5 | 5 | 5.5 | 4 | 5 | 6 | 8 |
| 4 | 4.5 | 5 | 5 | 5.5 | 5.5 | 5 | 5 | 6.5 | 8 |
| 5 | 4 | 5 | 4 | 4.5 | 6 | 5.5 | 5 | 6.5 | 7 |
| 6 | 4.5 | 4.5 | 4.5 | 5.5 | 5 | 5 | 5.5 | 6 | 6.5 |
| 7 | 5 | 5 | 4 | 5.5 | 5.5 | 4.5 | 5 | 6 | 8 |
| 8 | 4 | 4.5 | 3.5 | 5.5 | 4.5 | 4.5 | 5 | 6 | 6.5 |

### Round 2 (average 5.8; 5.5 without the interface)

| Shot | Wave shape | Water colour | Foam, spray | Sky, light | Ship detail | Materials | Port | Scale | Interface |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 5.5 | 5.5 | 5.5 | 6 | 6 | 5.5 | n/a | 6.5 | 8.5 |
| 2 | 5.5 | 6 | 4 | 5 | 6 | 5.5 | n/a | 7 | 8.5 |
| 3 | 5 | 5 | 5 | 6 | 6 | 5 | 5.5 | 6.5 | 8.5 |
| 4 | 4.5 | 4 | 3.5 | 5 | 5 | 5.5 | 4.5 | 5.5 | 8.5 |
| 5 | 5.5 | 5.5 | 4.5 | 5 | 6.5 | 5.5 | 5 | 6.5 | 8.5 |
| 6 | 5.5 | 5.5 | 5 | 6 | 6 | 5.5 | 6 | 6 | 8 |
| 7 | 5.5 | 5.5 | 5 | 6 | 6.5 | 5.5 | 5 | 7 | 8 |
| 8 | 5 | 5 | 4.5 | 6 | 5.5 | 5 | 5.5 | 6 | 7.5 |

The target of 9 is not met in any category. An earlier set in the same round scored 5.7. Shots 1, 2 and 8 were
taken again after this scoring, for the window seals and the floating anchor, and have not been rescored.
The side-by-side pictures are in `shots/`.

### Round 3, first full set (average 6.8; 6.6 without the interface)

| Shot | Wave shape | Water colour | Foam, spray | Sky, light | Ship detail | Materials | Port | Scale | Interface |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 7 | 6.5 | 6.5 | 6 | 6.5 | 6 | n/a | 7.5 | 8.5 |
| 2 | 7 | 7 | 5.5 | 6 | 6.5 | 6 | n/a | 7.5 | 8.5 |
| 3 | 6.5 | 6 | 6 | 6 | 7 | 6.5 | 6.5 | 7 | 8.5 |
| 4 | 6 | 5.5 | 6 | 7 | 6.5 | 6 | 6.5 | 7.5 | 8.5 |
| 5 | 7 | 6.5 | 6 | 7 | 7.5 | 7 | 7 | 7.5 | 8.5 |
| 6 | 6.5 | 6.5 | 6.5 | 7 | 7 | 6.5 | 7 | 7.5 | 8.5 |
| 7 | 7 | 6.5 | 6.5 | 6.5 | 7 | 6.5 | 6.5 | 7.5 | 8.5 |
| 8 | 6.5 | 6 | 6 | 7 | 6 | 6 | 6.5 | 7.5 | 8 |

Scored by a new reviewer who saw only the pictures. A different reviewer gave an earlier, smaller set of the same round 5.8,
so part of the gain may be the reviewer. The target of 9 is not met in any category.

### Round 3, final set (average 7.1; 6.9 without the interface)

| Shot | Wave shape | Water colour | Foam, spray | Sky, light | Ship detail | Materials | Port | Scale | Interface |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 6 | 6.5 | 6 | 6.5 | 7 | 6.5 | n/a | 7.5 | 8.5 |
| 2 | 6 | 6 | 5.5 | 6.5 | 7 | 6.5 | n/a | 6.5 | 9 |
| 3 | 7 | 7.5 | 6.5 | 7 | 7.5 | 7 | 7.5 | 7.5 | 9 |
| 4 | 6.5 | 6 | 6 | 7.5 | 7 | 6.5 | 7 | 7 | 9 |
| 5 | 7 | 7 | 6.5 | 7.5 | 7.5 | 7 | 7 | 7.5 | 8.5 |
| 6 | 7 | 7 | 6.5 | 7.5 | 7 | 6.5 | 7 | 7.5 | 8.5 |
| 7 | 7 | 7 | 6.5 | 6.5 | 7.5 | 7 | 7 | 7.5 | 8.5 |
| 8 | 7 | 7 | 6.5 | 7.5 | 7 | 6.5 | 7 | 7.5 | 8.5 |

Scored by a third reviewer on new screenshots; `shots/` holds these pictures. Only the interface reaches 9, in shots 2, 3 and 4.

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
- `node tools/motion.mjs OUTDIR`: records waves, bow spray, wake, walking and storm frame by frame.
- `?bench`: frame rate on the machine it is opened on.

Results on 25 December, on the final version of round 3: 38 of 38 pass in `check.mjs` (25 walking and hand controls, 10 ship
handling and storm levels, 3 camera and command runs), with no console errors. Phone layout: no small, overlapping or
off-screen buttons. Motion: bow and wake clips recorded and viewed; the ship and camera move smoothly in the bow clip. They
showed black dashes in rain, which are now fixed (53 black pixels in the test frame before, 1 after, none at force 12). The
rain fix came after the 38 checks; the camera and storm part was run again after it. Sea, walk and storm clips were not recorded again in this round.

## Blockers

- **Frame rate is not measured.** The machine used to build this has no graphics card, so every frame is drawn in
  software. Open `?bench` on a real computer and phone to get the numbers. The game lowers its resolution by itself
  to hold 60 fps on desktop and 30 fps in phone mode.
- **Poly Haven works from here since 25 December** (one sky file downloaded and checked); ambientCG is still blocked. Up to round 3 every
  texture and model is generated in code. Next: real rust, paint, concrete and deck textures, and real skies.
- **No 3D models were attached.**

## Log

### Round 1
- Worst five, from the reviewer: bow wave reads as fog, water surface reads as horizontal streaks, foam is one
  uniform net, sky and light are flat, hull and container surfaces look procedural.
- Worked: wave-following bow roller, foam lace that stays crisp with distance, golden sun track, gust patches.
- Did not work: a purely volumetric bow wave. It has no surface, so it cannot show a green face or a curl.
- Next: put the bow wave into the sea surface itself, widen the short-wave directions, stretch wake foam along
  the track, fix the hull's tiled highlight, dark container seams.

### Round 2 (time-boxed to two hours)
- Rebuilt with a different technique: foam. `tools/bakefoam.c` drifts 24 million specks on turbulent water and
  `tools/packfoam.py` ranks the result into three ages of lace. The sea shader then covers exactly the fraction of
  water the simulation asks for. This replaced a cell pattern that always looked like a net.
- Worked: baked foam lace, tug wakes with rolled bow arms and a ribbed propeller fan, white bow roller, thinner spray
  volume, glow round a low sun, funnel smoke, raised bridge, wider wings, darker consoles, warm grade set per scene.
- Did not work: one warm grade for every sunrise shot (turned the wing and bridge views yellow, so it was split per
  scene); a dense spray volume low on the hull (reads as a grey veil, now thinned below 17 m).
- Found by the checks and fixed: phone buttons overlapped and some were under 30 px; the walking test had old deck
  heights typed in and now reads them from the ship model; spray had a straight seam on the centre line.
- Also fixed at the end: cable reels hanging in mid-air, foam smeared round the bulb, an anchor that seemed to float
  in the spray, and pale one-pixel lines in the live sky where strip widths were rounded.
- Known and not fixed: sun patch in shot 6 ends in a straight edge; faint vertical streaks in shot 2's dark cloud;
  dither pattern on some cloud edges.
- Next, worst first: wake foam in shot 4 (blotches, no clear V), bow spray that joins a breaking crest, water reflections
  that break into stripes, flat materials and light, repeated cranes.
- Next: lighthouse and breakwater shapes, sharper hull and container textures, wider white water either side in shot 1,
  fewer identical cranes, softer horizon in shot 5.

### Round 3 (time-boxed to two and a half hours)
- Three systems were rebuilt side by side and then merged: water, sky and light, port and ship materials. The
  interface was redone at the same time against crops of the images.
- Water: filled V-shaped wake arms with a stern race, one wide bow burst joined to a breaking crest, foam that ends in a
  torn edge, no more black holes or glare patches in rough water, a broken sun path in place of a solid column.
- Sky: soft flat-based cloud sheets in place of ribbed lumps, storm layers with relief, exposure, contrast and haze set
  for each scene, and no seam when the camera cuts.
- Ship and port: near-black navy hull with thin rust, matt sun-faded containers, lit mooring deck, dark neutral consoles,
  container yards with lanes and sheds, anchored ships, stone pier with rocks.
- Interface: compact panels, chart colours per view, a real docking plan in the wing view, tabbed docks on the bridge.
- Storm: greyer water and foam from force 9 up.
- Fixed: walkers could fall overboard beside the forecastle stairs (27 falls in 200 walks before, none in 300 after).
- Did not work: a saturated blue tint on hull reflections (made the hull look like plastic); strong fill light in the
  sunrise chase view (lit the port as if from the front).
- Last pass, on the reviewer's worst faults: three separate wakes with dark water between them in the aerial view; wake
  foam joined into a net in the chase view; a torn bow splash; a low bow roll at the breakwater; dark storm cloud with a
  bright break and sun rays; a sun disc over the port; fewer and thicker cranes with larger container blocks; solid stair
  towers aft; draught marks on the bow; more of the console and a larger tug from the harbour bridge.
- Known and not fixed: stern churn too white and sea too dark in shot 4; a faint horizon line and no old wake trails in
  shot 5; far-side water too white in shot 2; sunlit containers too tan in shot 3; faint sun rays in shot 1; tug nearly
  side-on with a weak wake in shot 8.
- After the first full set of the round: finer spray drops, brighter sea and wider sun path in shot 4, visible hull plating,
  mouse and keyboard moved off the switch panels, shot 5 moved 20 m up the channel so no buoy lines up with the funnel.
- Next, worst first: shot 2's bow spray is one opaque patch and should be thin sheets; shot 2's whitecaps are spread too
  evenly; shot 1's bow splash is grainy columns; shot 4's water is too grey-brown; clouds in shots 3 and 7 smear sideways.
- Smaller defects: the waterline steps along the hull near the stern in shot 2; stiff far-side bow wave and loose spray
  puffs in shot 7; compass dome shows no card in shot 8; a green buoy touches the far anchor in shot 3.
- Found in motion, not in stills: raindrops thinner than a pixel had negative opacity and painted black. Clamped.
- Known: a sudden jump in wind shows a straight seam in the sky while the clouds are redrawn.
- Opened the public address in a browser with no login, on desktop and phone screens: it loads and shows no errors. The start
  menu was cut off on a phone held sideways; it now goes in two columns and fits on seven screen sizes from 320 to 1280 wide.

<!-- LOG -->
