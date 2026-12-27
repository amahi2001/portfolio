# A dive from New York Harbor

Abrar’s name sits above the harbor waterline. A yellow survey sub follows the reader down through the sunlit zone, the twilight zone and the midnight zone to a lit berth beside the home lab. The original portfolio’s underwater parallax informed the journey. So did Krillion, a game that turns depth into a scoreboard with diegetic instruments.

## Instruments

The header is a dive console: notched panels, a live depth readout, one pip per zone and the zone name. A ruler on the right edge marks where each zone begins and moves a `you ◀` marker as the reader descends. True ocean facts are pinned to the margins at their depths, on the side opposite the reading column. They only appear on wide screens.

## Travel and shortcuts

Scrolling carries the waterline overhead. Near the first reef, kelp crosses in front of the hull. The sub then parks in its own lane between the text and the ruler until the station comes into view. At the bottom the hull settles onto the berth, the signal light changes, and the sub sends one sonar ping. Visitors can ping again by clicking or tapping the sub, or by pressing P.

Work, Career and Lab in the navigation jump to the reading position. The underline follows the chapter below the header, independently of the depth gauge. View work and Contact sit between the opening lines and the bio. Screen readers skip the scenery, the instruments and the depth facts. They hear the same headings and links.

The meter starts at zero and reaches 3,800 m at the bottom. Both the deck and hull use the visible viewport height for their final position. Moving away cancels queued effects. Pause changes to Resume and disables sonar until motion resumes. With reduced motion, the harbor and deck each have a stationary sub.

## Reading under water

Each project opens with a number or short label in the instrument face. Each case-study number and its label form one link. The ocean blends between zones behind the text. The dashed chronology belongs to Career, where each employer carries a small pixel-art mark. The Lab introduction links to the server configuration. A glossary of services follows, and the contact links sit beside the berth. On phones the depth facts and zone pips are hidden, passing animals recede while text is on screen, and the intro column leaves room for the sub’s lane.

## Sky, dark and the opening

The harbor keeps New York time. `dive.js` reads the clock, estimates sunrise and sunset for the date, and fades in another harbor: dawn, day or night with a round moon, a few lit windows and stars. Half the stars and their reflections on the water sit on their own layer and shimmer. Three sets of windows switch off and on, each on its own clock, and a red beacon pulses on the tallest spire. The Statue of Liberty stands left of the city and the Staten Island ferry crosses the whole harbor in every sky, leaves the frame and returns; its position comes from the clock, so it holds across visits. Dusk is the art as drawn and what a reader without JavaScript sees. Codex drew the three variants from the sunset art (`art/harbor-*.png`); `scripts/sky.py` scales them to the grid and splits out the animated layers; `?sky=night` previews one. The line above the name shows the position and the local time.

Below 1,000 m the scenery falls to near black. A banded lamp follows the hull and shows what it passes; text, depth facts and the station stay lit. A sonar ping lights the whole room for a moment.

On load the console powers up left to right, the name flickers on and the hull rises, in under a second. Nothing below the name animates in. The share card (`/assets/card.png`) is the dusk harbor with the name and the lead.

## Implementation

Self-hosted Pixelify Sans sets the big titles with a chromatic red and cyan offset, ligatures off (its fi reads as an A). VT323 drives the instruments and catches, IBM Plex Mono labels, and IBM Plex Sans the prose and small headings. Warm amber marks the numbers and the main buttons; every inline link is seafoam and underlined. The water shifts from teal to indigo. Faint scanlines and a vignette deepen with depth.

Motion follows native scrolling through CSS timelines. `dive.js` adds the instruments, a canvas for light shafts, marine snow, propeller bubbles, bioluminescence and sonar, and a fallback that scrubs the same keyframes in browsers without scroll timelines. Reduced-motion mode drops the canvas and uses stationary poses at sea and at the dock. The page remains readable and navigable without JavaScript.
