# Look, sound and speed

## Look

- Golden hour is the only light.
- The Japanese pagoda keeps its three tiers, four open approaches and central spawn. Each tier defines its bays and repeated bracket stacks, with painted joists under the eaves and hip rafters meeting at the corners. The structural detail is merged by material on every level. High adds small bracket crests and painted joist ends without changing the temple’s shadow on the paving.
- A Chinese-style park with cherry blossom, in carved stone, glazed tile, lacquer and grained wood. The direction, palette and always and never rules are in the [creative brief](../BRIEF.md).
- Players are jointed plastic army men in foam-dart vests. In a match the plastic shows the team: yellow Foxes and blue Herons. In the hub, every soldier is green, your own included. The vest is always the player's own colour, and the helmet matches it. Blue and yellow vests cannot be worn in matches, where the helmet above cover would look like the other side's plastic: a player who picked one wears orange there and has their pick back in the hub. The colours are in the [creative brief](../BRIEF.md#palette).
- The left hand holds the blaster by a vertical grip under the barrel, in a closed fist with the thumb round the far side. The player's own view and every other soldier use the same hold.
- Arms move as a person's do, in the player's own view and on every other soldier: a wrist bends at most 55 degrees back or in and 35 sideways, a forearm rolls at most 85, and an elbow folds at most 145. The trigger wrist bends at most 48 degrees in all while aiming level, and 60 in any move.
- A side has one colour, its plastic's. The score, the tag messages, the dart counter, darts, trails and magazines use it, all from `game/teams.js`. Marks and text on dark panels use a lighter shade of it, and dart foam is brighter than the plastic so it can be seen in shade.
- Darts are toys: they stay where they land.
- `character.html` and `blaster.html` are the source of the models.
- In a match the players, cover, blasters and bell hold the strongest colours. What lies beyond the nets loses a third of its colour on every level.
- Each piece of cover has one strong colour or one large marking that can be read from across the field.

### Courtyard cherries

- Two courtyard cherries stand in full bloom: wide, rounded crowns where flowers hide most twigs and the main limbs show below. The lowest flowers hang about three metres up, clear of players and of the store and range fronts. Limbs reach out to ten boughs, and twigs grow from them toward seeded attraction points. The trees keep their existing trunk positions and physical posts. Trees beyond the courtyard keep their leaf cards, including the distant ring.
- Each flower is drawn on its own, with five petals, a rose heart and pollen, in round sprays along every twig. Low and Medium draw 13,000 across both cherries, each on a folded face of two triangles. High draws 18,000, each on a five-sided cup. The level changes flower detail and number, not the branch layout or where players can walk.
- Each tree's flowers are one instanced batch of their own, so a tree out of view is not drawn. The crowns cast shade in the hub's still shadow map.

### Movement

- One gait, in `game/player/gait.js`, moves every soldier: in matches, replays, online play and the hub. It holds no drawing code and reads only where a body is, its speed, facing and stance, with time passed in.
- A boot that is down stays where it is. In a steady move it slides at most 8 cm for each metre covered.
- The speed that ends a walk is lower than the speed that starts it. At a slow pace, the soldier keeps taking low steps instead of repeatedly restarting a stride before putting either boot down.
- In a steady move, and in a start, stop, reversal, tap, turn, jump or crouch, no foot moves more than 35 cm against the body in a 60th of a second, and one calf passes at most 3 cm into the other. Fast random changes of move and turn together can rarely exceed both.
- Strides follow recorded human strides (Quaternius, Universal Animation Library, CC0). The hips turn toward the move and the spine turns back to the aim. The body leans into starts and stops and sinks on a landing.
- 30, 60 and 120 pictures a second put the same boots in the same places, within 5 cm.
- A footstep sounds as its boot comes down. A crawl sounds, and sways your view, about once a metre.
- A replay walks the recorded path again, so its strides are the ones that were walked.
- Soldiers beyond the full-detail distance skip the roll of the boot from heel to toe.
- `game/player/soldier-state.js` names what a soldier is doing from the fields the game already keeps: standing, moving, crouched, kneeling, prone, sliding, diving, vaulting, in the air, climbing, reloading or knocked out.
- When that state changes, or a reload or an emote starts or ends, `game/player/soldier-fade.js` lets the last drawn pose go on at the speed each part already had and coast to a stop, while the new pose takes over on a curve that starts and ends without a jolt. It takes 1.35 times the time set for each pair of states, which makes 0.16 to 0.34 seconds. A change that would throw the body round or swing a limb too hard in that takes longer, up to 0.5 seconds for a limb and 0.7 for the hips, the chest and the head. The hips of a dive drop in the time set for the pair, without the 1.35, because a dive has to take the head down in time.
- Standing, moving, crouched, kneeling, prone and reloading go on into each other without such a fade. All are worked out from the same numbers, which a soldier eases, and a fade would hold the boots back from where the stride has them and the server judges darts. A walk or a run that starts from or ends in lying down, a reload that is broken off and getting up while a dive still fades do fade.
- The hips, the chest and the head have weight, inside a state as well, such as at the start of a crouch. They change their speed of turning by at most 105 radians a second in each second. Where a pose asks for more they stay behind it, slow down as they catch up, and carry with them everything that hangs on them. Looking up or down and the kick of a shot are not held back, and neither are the hips as a soldier turns round and steps after them.
- No change of state makes the hips, the chest or the head change their speed of turning by more than 110 degrees a second from one picture to the next, at 60 pictures a second and eight points of the stride. No joint turns more than 35 degrees against the body in a 60th of a second, at 30, 60 or 120 pictures a second.
- While a pose fades, an elbow, a forearm, a wrist or a knee goes at most 3 cm deeper into the capsules darts hit on the waist and the chest than in the two poses it joins, and a boot at most 1 cm deeper into the ground. An elbow that a passing thigh pushed aside comes back at its own pace.
- The hips and the boots fade by their height over the ground, so a body that rises or falls does not carry them with it. A boot that turns rests on its heel, its ball, the tip of its toe or a corner of its toe cap.
- While a pose fades, both hands stay on the blaster and a boot the stride holds down stays where it is. On the ladder and when knocked out, a hand that lets go moves with its arm.
- A soldier put somewhere else, more than 1.2 m from one picture to the next, stands in the new pose at once. A replay fades by itself and starts without a fade.
- `BODY_MOVE`, 100 percent today, scales the bounce, sway, pelvis turn, list and lean.

### Your own view

- In a sprint the blaster comes across the chest, muzzle up and to the left, with the front hand and its forearm in view.
- The blaster sways from side to side with the steps you hear. A start, a stop, a sidestep, a jump and a landing leave it behind by 5 to 30 mm for a moment, and it settles without swinging past its place.
- In the scope nothing but the kick of a shot and a change of blaster or magazine moves the blaster.
- The eye rests at 1.6 m standing, 1.04 crouched or walking on a knee, 1.14 kneeling still, 0.8 sliding and 0.42 prone. It goes from one to the next on one curve, and the view moves at most 3 cm against the body in a 60th of a second. Lying down takes about a second and crouching half of one. A dive takes the eye straight down.
- A landing dips the view by about 5 cm.
- The blaster never reaches the near plane.
- 30, 60 and 120 pictures a second show the same movement.
- In a jump and over cover the view moves with the body, which is faster.

### Effects by graphics level

| Effect | Low | Medium | High |
| --- | --- | --- | --- |
| Light on the edges of players and blasters, the same for both teams | Yes | Yes | Yes |
| Wear on wood, stone and paving: rubbed parts shine, the rest stays dull | Yes | Yes | Yes |
| Hub: glaze, wood grain, plaster and paving vary in roughness using their existing baked samples | Yes | Yes | Yes |
| Hub: stone relief and sculpted tile ends on the lowest temple eave | No | No | Yes |
| Shade under roofs and at the foot of cover, painted once at load | Yes | Yes | Yes |
| Wear on paint and lacquer | No | Yes | Yes |
| Sun through grass and lantern paper in matches | No | Yes | Yes |
| Warm interior gradient in hub lantern paper, with baked lamp light nearby | Yes | Yes | Yes |
| Sun through hub lantern paper and a single batch of up to eight warm floor pools | No | No | Yes |
| Light on the bed of shallow water | No | Still | Moves with the waves |
| In a match: glow round bright things, sun streaks, tone, colour and a darker rim | Yes | Yes | Yes |
| In the hub: golden-hour exposure and warm courtyard air | Yes | Yes | Yes |
| In the hub: soft glow round highlights, a colour grade and a faint darker rim | No | No | Yes |
| Smoother edges | A filter | 2 samples a pixel and the filter | 4 samples a pixel |
| Strong sharpening | Yes | No | No |
| Soft temple sun shadows and baked shade at column feet | Yes | Yes | Yes |
| Shade in corners, worked out each frame at half size | No | No | Yes |
| Light shafts read from the shadow map at quarter size | No | No | Yes |

- The hub keeps one time of day and the same view on every level. Low and Medium use the existing exposure and fog and draw straight to the screen. High draws the world once into a shared colour and depth buffer. The match’s highlight filter picks up bright colours, including red lanterns, at a quarter of the drawing width and height. The final pass adds their glow, warms the light, cools the shade and darkens the edges slightly. It reads the full-size colour directly, so the view stays sharp and fills the window.
- The still sun map has a softer filter, and the runtime light bake shades the podium immediately around the fixed column feet in the floor’s existing vertex light. It does not bake moving soldiers. Low and Medium add no shadow pass or target. High samples corners near the temple at half the drawing width and height from the world draw’s resolved depth, without drawing the world again. The final pass uses depth to keep that shade from bleeding across edges or lettering.
- Keep the sheen of green plastic, lantern shadows on roofs and paving, the red gate, green spots, names and signs clear. The range blaster and the on-screen controls are drawn outside the grade.
- Hub lantern caps and tassels stay opaque and do not glow. The pools use existing paper lamp anchors and add no shadowed point lights. The red gate and name tags stay readable.
- Falling petals have a switch in Settings, under Picture, for the hub and matches alike. Until the player uses it, High has them and Low and Medium do not. The player's choice then holds on every level, until Restore defaults. Petals lying on the ground in a match always stay.
- In the hub courtyard, falling petals are seeded, time-driven and drawn in one draw, round the two courtyard cherries, in the temple hall and over the east pond: 40 on Low and Medium and 120 on High. Every level warms the existing fog without adding a pass. High also marches the existing sun shadow map at a quarter of the drawing width and height for short, low sunbeams and distant mist.
- The volume starts behind the local walking soldier and fades below navigation and name tags. It does not run on the map, in the store, at the range with a blaster out or on the approach to the arena. The match uses no courtyard mist.
- The hub applies High surface detail the next time it loads with High explicitly selected. Auto keeps the same hub surface geometry as Low. The detailed caps replace the lowest tier’s flat ends; the rounded roof courses, other tiers and collision shape stay the same.
- Compare a new Low effect with the current game on Low: the same replay must run no slower and add no late frames. If it fails, reduce the effect or move it to a higher level. A steady 60 FPS on Low remains the target.
- The effects of a match run as passes of the postprocessing library, in `game/world/effects.js`: the world, the glow, the sun streaks, then one last pass for edges, sharpening, tone and colour. The shaders are the game's own on every level.
- The library's own effects were tried on Medium and High, on an M1, and none is used. One replaces ours only if its pictures look as good and its frames are no slower:

| Library effect | Picture | Time against ours |
| --- | --- | --- |
| Bloom, from half size | Red lanterns lose their glow at each of 80 settings tried on Medium: it picks what glows by perceived brightness | 0.15 ms less on Medium, 0.3 ms less on High |
| Bloom, as supplied | The same | 0.4 ms more on Medium, 1.1 ms more on High |
| Corner shade (SSAO) | Darkens open grass as well as corners | 0.4 ms more on High: it draws the world a second time |
| Vignette | Not judged, as it was slower | 0.4 ms more on Medium, 0.8 ms more on High |
| FXAA with our samples | Not judged, as it was slower | 0.7 ms more on Medium, 2.8 ms more on High |
| SMAA or FXAA in place of our samples | A fifth farther from a picture of four times the pixels, and flickers more as the view turns | About 30% less a frame on Medium |

- No effect may hide a player on one level who shows on another. During a match, shafts are drawn only behind the field, never in front of a player.

## Sound

Blasters, magazines, darts, footsteps (other players' too, muffled by cover), the park's wind, water and birds, match signals and music. Each group has its own volume.

- Shots, footsteps, magazines, landing darts and the bell are heard from where they happen, all round and above or below, and stay there as you turn. Headphones show it best.
- A footstep or a shot is muffled when cover stands between it and you.
- At most 20 sounds play at once. When there are more, the farthest stops first, and your own sounds and the signals count as nearest.

## Screens

Title, pause, result and settings screens work by keyboard and mouse. Settings has a Raw mouse switch, on by default, and a Controls tab that rebinds keys, mouse buttons and the wheel. A match shows only the score at the top, ammunition at the bottom and short tag messages; the replay of your tag adds its own caption. The score and ammunition panels together cover at most 2% of the window, down to 1280 x 600.

When the computer takes the graphics chip away, a screen says the graphics stopped. An offline match loads again by itself once the chip is back, or from a button, and waits paused at its score with the point to play over; a finished one returns to its result. An online match cannot be rejoined from the page, so the button leads to the hub.

The hub and match report startup stages while they load assets, build the scene and prepare the first view. In production, the hub asks the browser to prefetch match-only scripts and styles after the first draw, at idle priority. The match still loads normally when prefetch is skipped or unavailable.

### Hub pond life

The east maple planter keeps its tree, stone kerb and collision footprint. Koi follow seeded paths around the trunk in spaced lanes, never through the bank or one another, face along their swim direction and flex their tails with visual time. They are scenery, not part of the walk or match simulation. Low and Medium draw five koi over the rippled water and drifting caustics in the world draw, with no offscreen target. High draws twelve and, when the pond is near and in view, uses one half-resolution color and depth target for the school and the lit bed. Its only water surface samples that capture, fades distortion at the bank and uses depth to tint the water. The world still occludes the pond behind the kerb, maple and players. The underwater pass leaves the pending world sun shadow update for the full scene, including the lantern shadows on the roof and paving.

## Speed

- The reference computer is an Apple M1 laptop: Low graphics, always, at 60 FPS.
- The graphics choice is Auto, Low, Medium or High. The three levels differ in cost and detail but show the same players, cover and view distance.
- Auto starts from the graphics chip's name. Apple M1 and M2, and Safari's unnamed Apple chip, stay on Low. When frames run late it lowers sharpness, then aims for 60 FPS, then drops a level between points. Only an unrecognised or entry-level chip moves up, after two calm minutes.
- The frame rate limit is Auto, 60 or 120. Auto is 60 on Low and up to 120 on Medium and High where the screen can show it.
- The frame rate reading shows the frames drawn a second and how many came late over roughly five seconds. A gap above 1.23 times the expected time between draws counts as late.
- A soldier wholly outside the view is not sent to the screen draw, in a match and in the hub. One with any part in view is drawn in that same frame, and every soldier in the match still casts a shadow.
- `node tools/measure-frames.mjs` measures speed the same way every time. It can include a point reset or record browser CPU stacks. Use an unprofiled run with drawing enabled to measure frame pacing on the reference computer. `ci/budget.json` limits Low draw calls and triangles in the hub and on each field; GitHub checks them on every pull request.
- Match rooms run at 60 steps a second, the hub at 15.
