# Requirements

**Built** works on main. **Partly** has a piece on main. **Planned** has none.

## Hub ([spec](specs/hub.md))

| ID | Requirement | Status |
|---|---|---|
| HUB-01 | A hub holds about 10-15 players; arrivals go to the fullest one with room, per region | Partly: the server fills the fullest hub, limit 15; one region, run locally only |
| HUB-02 | Players see each other move, join and leave; hubs share no live state | Built: signing in or continuing as a guest joins a hub, shown with name and vest; navigating away removes the soldier from the hub; the server runs locally only |
| HUB-03 | The game spawns you in the hub, in third person | Built: starts in the hub under the title screen; the view goes to first person while the blaster is out on the range |
| HUB-04 | Preset quick chat and emotes; no free text or voice | Built: nine lines and six emotes, passed on by the hub's server; the server runs locally only |
| HUB-05 | View, equip and keep your soldier and vest; looks change no stats | Partly: the vest and name are saved to the profile or account and shown to others; blue and yellow are worn in the hub only; nothing else can be chosen yet |
| HUB-06 | Store layout: items, prices, ownership; buying adds to your inventory | Partly: shelves and price signs |
| HUB-07 | A retried purchase never charges twice | Planned |
| HUB-08 | Coins are earned by playing and can be bought with real money | Planned |
| HUB-09 | The range gives hit feedback and a 30-second timed drill with all three match blasters, whose score is shown and then forgotten; blasters fire only there or in a match | Built in `hub.html`; a completed offline match can suggest a drill distance on this browser |
| HUB-10 | Layout: store left, temple in the middle, range right, arena at the top | Built: three-tier spawn pagoda with four open approaches; the red gate leads to a walkway all around the netted field, where live private matches and their scores are visible through the net |
| HUB-11 | Explain when the hub loses its graphics context and offer to reload | Built in `hub.html` |
| HUB-12 | See koi and moving light in one shallow pond inside the east maple planter, without changing its paths or colliders ([spec](specs/look-and-performance.md#hub-pond-life)) | Built: five koi on Low and Medium; twelve and depth-aware refraction on High |
| HUB-13 | Two courtyard cherries stand in full bloom, with real branches and thousands of separate five-petal flowers, and more of them on High ([spec](specs/look-and-performance.md#courtyard-cherries)) | Built |
| HUB-14 | Hub lantern paper glows from within; High adds sunlight through the paper and warm light on nearby paving ([spec](specs/look-and-performance.md#effects-by-graphics-level)) | Built in `hub.html` |
| HUB-15 | Falling petals in the golden-hour courtyard, behind a setting that also covers matches, off by default on Low and Medium and on by default on High; low sunbeams and distant mist on High only; keep navigation and match sightlines clear ([spec](specs/look-and-performance.md#effects-by-graphics-level)) | Built in `hub.html` |
| HUB-16 | Watch the hub’s private match from outside the net and read its score at the field, without a spectator mode | Built for the hub’s own online private match; public queue and offline matches are not attached to a hub field |
| HUB-17 | Temple glaze, wood, plaster and stone show material wear without changing the park’s layout ([spec](specs/look-and-performance.md#effects-by-graphics-level)) | Built: shared baked roughness on all levels; High adds stone relief and replaces the lowest roof’s flat tile ends with sculpted caps |
| HUB-18 | Keep golden-hour light and clear routes on every level; High adds soft highlight glow, a gentle colour grade and a faint darker rim without changing the view or tinting the controls ([spec](specs/look-and-performance.md#effects-by-graphics-level)) | Built in `hub.html`; Low and Medium draw directly, High uses one shared world picture |
| HUB-19 | Soften temple shadows without hiding soldiers, baking their shadows into the floor or changing the walking routes ([spec](specs/look-and-performance.md#effects-by-graphics-level)) | Built: wider sun filtering and baked shade at column feet on all levels; High adds half-size corner shade from the shared world depth |

## Matchmaking ([spec](specs/hub.md))

| ID | Requirement | Status |
|---|---|---|
| MM-01 | Spots beside the field offer online matchmaking; walking through the red gate starts nothing | Built: the gate opens onto the field; in an online hub the spots open a menu with the public queue for six |
| MM-02 | Waiting, matched and connecting are shown; you can leave before a match is made; one queue or match at a time | Built |
| MM-03 | Bots fill empty places after 15-30 seconds | Built: the oldest active queue entry waits 20 seconds before filling empty places |
| MM-04 | Each match has its own room; only its players join; matches do not affect each other | Built (server) |
| MM-05 | A missing player never leaves the others waiting | Built (server): starts 30 s after with those present |
| MM-06 | Six green spots, three each side of the net's mid-court opening, open a menu to ready up or add bots, any size such as 1v1 or 2v2 | Built: players ready up on their chosen sides online, with up to three players or bots per side; offline matches use bots |
| MM-07 | One private game room per hub | Built: only players on spots in the same hub can claim seats; public matchmaking does not fill them |
| MM-08 | After a match, see the result and return to the same hub | Built: private court games hold places in their hub through the result; public matches prefer the previous hub if it has room |
| MM-09 | On a hub court, the winners stay and only one Next team slot opens | Built for private online games: the same side and field are held for the winners, and the opposing spots admit one challenger lineup |

## Match ([spec](specs/match.md))

| ID | Requirement | Status |
|---|---|---|
| GAME-01 | First person, 3v3, first to 4 points | Built offline and online |
| GAME-02 | One hit puts you out until the next point; no respawn inside it | Built offline and online; tagged offline bots leave by the nearer sideline |
| GAME-03 | A point is won by ringing the bell at the other side's start, after a climb | Built offline and online |
| GAME-04 | A cleared field gives 20 seconds to ring, then the game rings it | Built offline and online |
| GAME-05 | After 3 minutes the side with more players standing wins; level means no point | Built offline and online |
| GAME-06 | Reset, spawn, countdown, play, record, next point or end | Built offline and online; playtest recording remains offline |
| GAME-07 | Out players watch a living teammate and can switch; they cannot act | Built offline and online |
| GAME-08 | Offline matches against bots at three skill levels, with four readable opening plans | Built; outside-test recognition not yet verified |
| GAME-09 | Four fields in the same cover, flats and pop-up tents of fabric on white pipe (tournament, Shoot House, Shipment, PSP Dallas), one chosen at match start | Built: offline picked on the hub's title screen; new online matches rotate fields, while a held court keeps its field |
| GAME-10 | Raw mouse on by default, with a fallback lock if the browser refuses it, and rebindable keys, mouse buttons and the wheel in the park and the offline match. Hip look matches between a match and the hub range with the pointer held or dragged | Built |
| GAME-11 | Run-and-gun hip fire that follows the dot and clears your own cover, an optional scope, and faster darts | Built offline and online; the server uses the same speeds and spread |
| GAME-12 | A tagged player sees the last four seconds again from behind the shooter, can skip it and can turn it off | Built offline |
| GAME-13 | Dive from a sprint into prone and vault cover up to 1.1 m, with no shots during either; bots use both | Built: offline player and online movement use shared dive and vault rules; only the tournament field has cover that low |
| GAME-14 | If both sides ring their bell at the same moment, nobody scores and the point is replayed | Built online |
| GAME-15 | A player who leaves a match is replaced by a bot at the next point; leaving costs no penalty | Built |
| GAME-16 | Every soldier moves as one body: planted boots, hips turned into the move, and natural starts, stops, turns, jumps and landings, with each part carrying its speed from one pose into the next and no snap ([spec](specs/look-and-performance.md#movement)) | Built for matches, replays, online soldiers and hub soldiers |
| GAME-17 | Your own view moves like a person carrying a blaster: a sprint carry with the front hand in view, sway with your steps, a still scope, and one smooth curve between stances ([spec](specs/look-and-performance.md#your-own-view)) | Built for matches; the hub's range has the carry and the shift |
| GAME-18 | Playtests can be measured: one file owns every tuned number, a tester can record rounds and save them as a file, a recorded match round replays step by step, and seeded bot rounds can check side win rates by field ([spec](specs/match.md#playtests)) | Built offline; a firing-range round is recorded but has no replay |
| GAME-19 | A player, bot or not, fires at most 60 darts in a point across all three blasters; the screen shows what is left; the hub's range has no limit ([spec](specs/match.md#blasters)) | Built offline and online |

## Server and data

| ID | Requirement | Status |
|---|---|---|
| NET-01 | The server decides movement, shots, hits, objectives, time and score | Built: a dart is judged against a close copy of the soldier others see, within 5 cm in the settled poses and the walks, stops and turns tests sample. The upper body follows stance and sprint easing and the carry in a cover-stopped slide. Whole-body fades and drawing past a late position are followed less closely |
| NET-02 | Predict your own movement; show others slightly in the past | Built: one physics engine puts page and server in identical places, and standing players block each other. Late players are drawn moving on for at most 0.1 s, never through cover |
| NET-03 | A dropped player can return within 20 seconds, still out if they return to the same point and were out, with the darts and magazines they had | Built; if a bot holds their place, the handoff is between points |
| NET-04 | Matchmaking and match rooms in US East; delay, tick rate and ping measured on Cloudflare | Partly: placement hint in place; nothing measured on Cloudflare yet |
| DATA-01 | Keep accounts, owned and equipped items, matches, players, scores and completion | Built for profiles, the equipped vest and online results; ownership beyond the free vests is planned |
| ACC-01 | Guests get everything except the store; signed-in players get everything ([spec](specs/hub.md#accounts)) | Built, enforced by the server; the store is planned |
| ACC-02 | Sign in with Google; the server keeps the Google subject, never the email | Built; the registration at Google lists local addresses only, so the site's address must be added before it opens |
| ACC-03 | Guest device profile: a searchable name#1234, saved stats and a one-time link code (10 minutes) to add another device; identified by a key in the browser, never by IP address | Built; profiles show completed online matches and wins |

## Filed ideas, not yet approved to build here

Invite links for private games, which come after the first release, and automatic checks on changes.
