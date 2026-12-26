# Look, sound and speed

## Look

- Golden hour is the only light.
- A Chinese-style park with cherry blossom, in carved stone, glazed tile, lacquer and grained wood.
- Players are jointed plastic army men in foam-dart vests. **Target:** green army men whose vest shows the team. **Today:** yellow or blue plastic by team, with a vest colour each player picks. The difference is an [open question](../PRD.md#7-open-questions).
- Darts take the team's colour and are toys: they stay where they land.
- `character.html` and `blaster.html` are the source of the models.

## Sound

Blasters, magazines, darts, footsteps (other players' too, muffled by cover), the park's wind, water and birds, and match signals. Each group has its own volume.

## Screens

Title, pause, result and settings screens work by keyboard and mouse. Settings has a Raw mouse switch, on by default, and a Controls tab that rebinds keys, mouse buttons and the wheel. A match shows only the score at the top, ammunition at the bottom and short tag messages.

## Speed

- The reference computer is an Apple M1 laptop: Low graphics, always, at 60 FPS.
- The graphics choice is Auto, Low, Medium or High. The three levels differ in cost and detail but show the same players, cover and view distance.
- Auto starts from the graphics chip's name. Apple M1 and M2, and Safari's unnamed Apple chip, stay on Low. When frames run late it lowers sharpness, then aims for 60 FPS, then drops a level between points. Only an unrecognised or entry-level chip moves up, after two calm minutes.
- The frame rate limit is Auto, 60 or 120. Auto is 60 on Low and up to 120 on Medium and High where the screen can show it.
- Match rooms run at 60 steps a second, the hub at 15.
