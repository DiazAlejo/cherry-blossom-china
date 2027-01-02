# Creative brief

This is what the design must do, who it is for and how it should look. What is built on main is in [REQUIREMENTS.md](REQUIREMENTS.md); the rules of play are in [specs/](specs/). Read this before any visual work.

## What the design must accomplish

The first release completes one loop. The design is done when a new player can finish it without help.

| Step | What happens | Test |
|---|---|---|
| 1. Hub | Arrive among up to 15 players and show off your vest | Find the door, store and range on sight |
| 2. Field | Walk through the red gate to the field, then step on a green spot to ready up with your hub or join the public queue | In the public queue, bots fill empty places within 30 seconds |
| 3. Match | Play in first person, 3 against 3 in the public queue or at the chosen size in a private game | Teams are readable at 45.7 m across the longest field |
| 4. Result | See who won | One press returns you to the same hub, where step 1 starts again |

Across all four steps:

- Steady 60 FPS on Low on the reference computer, as [look and performance](specs/look-and-performance.md#speed) defines it.
- On-screen panels cover at most 2% of the match screen.

The 15-player hub, the 30-second wait and the 60 FPS target are decided. The 45.7 m, one-press and 2% tests are proposals and have not been checked by play.

## Audience

- Teens and up.
- Casual and competitive players who like shooters such as Apex Legends and Warzone.
- Desktop browser with keyboard and mouse. Touch and controllers are not in the first release ([PRD](PRD.md#3-scope)).
- First markets: Puerto Rico, Florida and the US East Coast.

## Visual direction

Toy soldiers in a blossom park at golden hour. The place is rich and detailed; the people and blasters are clearly toys.

The setting is a Chinese park. The temple reference is Japanese in style, and stays. Match cover is fabric on white pipe, as foam-dart tournaments play: flats and pop-up tents in lacquer red, ink and cream with large cherry blossoms.

### Palette

Five colours for the world and menus, and three for soldier plastic. Each hex value is the design's reference.

| Role | Name | Hex |
|---|---|---|
| World | Lacquer | `#c8312b` |
| World | Lantern | `#ff6a2b` |
| World | Blossom | `#f3b6c6` |
| World | Gold | `#dca540` |
| World | Stone | `#bdb5a8` |
| Soldier plastic in a match | Foxes | `#d39a12` |
| Soldier plastic in a match | Herons | `#1f4f96` |
| Soldier plastic in the hub | In the hub | `#466030` |

In a match the plastic shows the team: yellow for Foxes, blue for Herons. The score and darts use the same two colours. In the hub, soldiers are green. The vest is always the player's own colour and is not part of the palette. The helmet takes the vest's colour, so blue and yellow vests are not worn in matches: above cover they would look like the other side.

### Always

- Moulded plastic people, with joints and seams.
- Carved stone, glazed tile, lacquer and grained wood.
- The strongest colour on players, cover and blasters.
- One large marking on each piece of cover, readable from across the field.

### Never

- Inflatable paintball cover.
- Skin, blood or real weapons.
- Real brands, logos or other games' art.
- Anything hidden on one graphics level and seen on another.

## References

| Reference | Take | Leave |
|---|---|---|
| Club Penguin | Arriving among people, showing off, wandering into games | Its look for young children |
| 2K My Park | Stepping on a spot to ready up | Its menus and branding |
| Apex Legends, Warzone | Sharp aim and movement | War, gore and huge maps |
| Speedball Legends | One hit and out; hold at the enemy bell to win | Its name, art, sounds, fields and code |
| CATCAR Pit Crew | Bold play objects over a calm background | Its simple shapes |
| Wuhan and Wuxi parks | Blossom trees, lakes and pavilions | Exact copies of real places |
| 7-Eleven | A bright shop that never closes | Its name and stripes |
| Two pictures from the project owner | The hub layout and the temple, which already follow them | Nothing to leave |
