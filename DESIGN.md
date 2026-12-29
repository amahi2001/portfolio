# A dive from New York Harbor

Abrar’s name sits above the harbor waterline. A yellow survey sub follows the reader down through the sunlit zone, the twilight zone and the midnight zone to a lit berth beside the home lab. The original portfolio’s underwater parallax informed the journey. So did Krillion, a game that turns depth into a scoreboard with diegetic instruments.

## Instruments

The header is a dive console: notched panels, a live depth readout, one pip per zone and the zone name. A ruler on the right edge marks where each zone begins and moves a `you ◀` marker as the reader descends. True ocean facts are pinned to the margins at their depths, on the side opposite the reading column. They only appear on wide screens.

## Travel and shortcuts

Scrolling carries the waterline overhead. Near the first reef, kelp crosses in front of the hull. The sub then parks in its own lane between the text and the ruler until the station comes into view. At the bottom the hull settles onto the berth, the signal light changes, and the sub sends one sonar ping. Visitors can ping again by clicking or tapping the sub, or by pressing P.

The sub is a solid object. It leaves the harbor facing right, swings round past the reader to face the text, tips its nose with the scroll and squares up to land. Dragging it sideways spins it without sending a ping. It then drifts back to its heading. While a mouse is on the page the sub watches the minnow that follows the cursor, left, right, up and down, without leaving its lane. With the fish in front of the hull it faces the reader. It looks away to land. On touch screens it watches while the page moves and for a few seconds after, then settles on its heading. Bubbles, porthole glow and lamp follow the way it points.

Where the Sonar button is hidden, a single ripple around the hull invites a tap. On the way down the sub pings each animal once. The turtle tucks its head at 40 m, the whale flicks its tail at 400 m and the anglerfish answers at 1,500 m with an amber ring from its lure. On the way up, or after a jump, the sub pings any animal it has not met as soon as that animal is in view. Animals passed at speed stay unmet. Visitors can repeat any reaction with the sonar controls. The small lights beside the Lab services come on in reading order. They are decorative and carry no information about server health.

Links to other pages and files open in a new tab so readers keep their depth. Section jumps stay in this tab and email uses the visitor’s mail app.

Small fish swim in the harbor and over the reef. They scatter around a pointer or a sonar hit, then regroup. A wake rises from the whale’s tail as nearby jellyfish light up in turn. In the dark the lure pulls blue plankton into a spiral and releases them in gold. On phones each animal comes out of the shade in the sub’s lane for its reply.

Work, Career, Lab and Contact in the navigation jump to the reading position. Phones have room for three links, so Lab gives way to Contact there. Contact also counts as reached at the end of the page. The underline follows the chapter below the header, independently of the depth gauge. View work and Contact sit between the headline and the one paragraph below it. Screen readers skip the scenery, the instruments and the depth facts. They hear the same headings and links.

The meter starts at zero and reaches 3,800 m at the bottom. Both the deck and hull use the visible viewport height for their final position. Moving away cancels queued effects. Pause changes to Resume and disables sonar until motion resumes. With reduced motion, the harbor and deck each have a stationary sub.

## Reading under water

The opening text sits on one dark console panel, so it reads under every sky. The catch comes in three parts: shipped agents, search at scale, then demos. Each agent opens with one figure and its unit, in the instrument face; the line beside it says how the agent works. The search deployments share one panel, where each number and its label form one link. A fact appears once: the opening makes the claim, the catch gives the figures, and Career adds only what the catch leaves out. Clients appear by sector, never by name. The ocean blends between zones behind the text. The dashed chronology belongs to Career, where each employer carries a small pixel-art mark. A lit line runs down the dashes as the reader scrolls, its amber tip two thirds of the way down the screen, and each job’s dot lights as the tip gets there; the text never waits for it. The same marks sit beside the employers’ names in the opening. The Lab introduction links to the server configuration. A glossary of services follows, and the contact links sit beside the berth. On phones the depth facts and zone pips are hidden, passing animals recede while text is on screen, and the intro column leaves room for the sub’s lane.

The silver oarfish sends a wave down its dorsal fin at 810 m. At 2,750 m a Dumbo octopus closes its skirt and hops upward. On the approach to the Lab a helmeted crab scuttles left to clear the hull. Each touchdown shakes the deck and sends the crab into the air. The crab waves a claw in reply to the docking ping. The oarfish and the crab are drawn on a pixel grid in `wildlife.ts`.

The turtle, whale, anglerfish and octopus are paintings, and `puppet.ts` moves them. Each has a few limbs, and the pixels along a limb shift by whole art pixels, so the painting bends without blurring. The turtle rows around a rigid shell, the whale beats its flukes, the anglerfish flutters its fins under a swaying lure, and the octopus closes its skirt arm by arm. Every animal, painted or drawn, moves at ten frames a second and has a dark edge, so they read as one cast. A new animal needs a painting in the same style and a rig of the same kind. Codex painted the octopus. Without motion the still paintings stay, except the octopus, which has none.

## The cursor

The cursor is a chunky white pixel arrow with a black edge. Links and buttons get a diver’s glove with an amber cuff, prose gets a pixel caret, and the sub gets an open hand that closes while it is dragged. These are native CSS cursors, so they move with the mouse even when the page is busy, and they need no script. `scripts/cursors.py` draws them at 16×16 art pixels, which is the 32×32 size browsers handle best. Touch screens need none, so they never fetch them. Readers who ask for more contrast keep their system cursor.

Under water the moving cursor leaves small bubbles, which pass behind text. Crossing the surface throws up spray, higher at speed, and a cursor lifted out of the water drips for a moment. A click under water lets out a puff. All of it uses the effects canvas that is already running, and a moving cursor alone does not raise its idle frame rate. Pause and reduced motion stop the bubbles, the fish and the gaze but keep the shapes.

A coral minnow swims after the cursor (`fish.ts`). It enters from the nearer side of the screen, trails the cursor by about a fifth of a second and circles it at rest. Its body is a chain that follows the path of the head, so it bends through turns, and it moves on every frame, unlike the rest of the cast. It has its own small canvas, so that costs no redraw of the large one. It stays under water, except for a leap after a cursor that breaks the surface, and it fades over text. It leaves when the cursor does.

The sub wants a better look at it. The periscope lens lights up and throws a beam that swings slower than the fish swims, so it trails behind a moving cursor. When the cursor slows, the light catches up, the fish brightens for a moment, then bolts and leaves a puff of bubbles. After five seconds without mouse movement the sub gives up and the lamp goes out.

Touch screens have no cursor to follow, so a slightly smaller fish keeps the sub company in its lane. It swims down past the nose and up behind the hull, falls back while the page scrolls, and circles overhead once the sub has docked. A tap on open water lets out a puff and calls the fish over, with the light behind it, and then it goes back. Taps on links, buttons and the sub keep their own meaning.

## What a ping finds

A ping sent by hand looks for evidence. As the ring passes, four amber corners close around each result with its subject, each employer and each Lab service on screen, and hold for under two seconds. The sub’s own pings leave the reading column alone.

The console keeps a contact log with a slot for each of the five animals and one for the dock crab. A slot shows a question mark until the ring first reaches that animal, then its icon, and the zone name gives way to the animal’s name for a moment. The same log sits under the email button with names and a count, which is the only place phones show it. There it sits below the footer text, so it is on screen beside the crab at the end of the dive. The crab joins the log when a ping reaches it, which the docking ping does on every landing. A tap on the crab also sends a ping. It waves one claw at any landing and both once the five animals have been met. The log lasts for the visit and starts again on reload.

Pings sent by hand also sound (`sound.ts`): a soft tone, then an answer from each animal at the moment the ring reaches it. The turtle clicks, the whale calls, the oarfish chimes, the anglerfish growls, the octopus burbles and the crab snaps. Automatic pings are silent, and Pause cuts the sound.

## Sky, dark and the opening

The harbor keeps New York time. `sky.ts` reads the clock, estimates sunrise and sunset for the date, and fades in another harbor: dawn, day or night with a round moon low over the water, clear of the name, a few lit windows and stars. Half the stars and their reflections on the water sit on their own layer and shimmer in two steps a second, counted by `water.ts`. Three sets of windows switch off and on, each on its own clock, and a red beacon pulses on the tallest spire. The Staten Island ferry shuttles between the harbor entrance and the sub. Its position comes from the clock, so it holds across visits. Click, tap or activate it with the keyboard to sound a short horn. The boat rocks, gulls lift off and the wake spreads along the surface. With reduced motion only the horn plays. Dusk is the art as drawn and what a reader without JavaScript sees. Codex drew the three variants from the sunset art (`art/harbor-*.png`) and the ferry (`art/ferry.png`); `scripts/sky.py` scales the harbors to the grid, splits out the animated layers and recolours the ferry for each sky; `?sky=night` previews one. The line above the name shows the position and the local time.

Below 1,000 m the scenery falls to near black. A banded lamp follows the hull and shows what it passes; text, depth facts and the station stay lit. A sonar ping lights the whole room for a moment.

On load the console powers up left to right, the name flickers on and the hull rises, in under a second. Below the name, the key phrases are the only text that moves: four on the whole page, two of them in the lead, chosen so that someone who reads nothing else gets the point. As a phrase comes into view a band of sonar light crosses it and it stays amber. A manual ping flares each phrase as the ring reaches it. The text is never hidden or shifted, and without motion or JavaScript the phrases are simply amber. Copy marks them as `**phrase**`. The share card (`/assets/card.png`) is the dusk harbor with the name and the lead.

## Implementation

Self-hosted Pixelify Sans sets the big titles with a chromatic red and cyan offset, ligatures off (its fi reads as an A). VT323 drives the instruments and catches, IBM Plex Mono labels, and IBM Plex Sans the prose and small headings. Warm amber marks the numbers, the key phrases and the main buttons; every inline link is seafoam and underlined. The water shifts from teal to indigo. Faint scanlines and a vignette deepen with depth.

Motion follows native scrolling through CSS timelines. `water.ts` draws light shafts, marine snow that passes behind the text, propeller bubbles, bioluminescence and sonar on a canvas. `dive.ts` adds the instruments and a fallback that scrubs the same keyframes in browsers without scroll timelines. Reduced-motion mode drops the canvas and uses stationary poses at sea and at the dock.

The sub shares the harbor’s look: art pixels of about the same size, no dark outline, and fifteen flat colors, with hull oranges close to the ferry’s. The solid sub loads once the page is idle and takes over from a still of itself (`sub.webp`) in the same pose, which stays for reduced motion and for readers without JavaScript. `sub-model.ts` sculpts it and paints it from a side view of the original drawing (`art/sub.webp`); `sub-draw.ts` renders any heading with a renderer taken from ply2d (`voxel.ts`, cut down to what the sub needs, MIT); `sub-3d.ts` steers it. `scripts/sub.py` rebuilds the side view and the still. It turns in whole steps, at most 20 frames a second, and redraws only when a step changes. The page remains readable and navigable without JavaScript.
