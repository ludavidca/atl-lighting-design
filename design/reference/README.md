# Design reference

Frozen from the live canvas on 2026-12-13, as decision 0012 asks. Every ticket that changes the screen compares its screenshots with these at 390 and 1440 wide, in English and Chinese.

## Source

- Public canvas `XehbnFVQJYLcRjQqi4PJvu`, page "Site", version `1797198086-3cb2`. David's clean copy `M4JUsHs1YdqCjNHD3Kn8NN`, version `1797198071-bca7`.
- Both were published from the design master `atl-lighting-design-docs/research/overnight-design/copy/`, and the canvas boards are that master with a different start screen. The pictures here were taken from the master in headless Chromium, so they show the published design.
- The canvas loads Marcellus and Commissioner from Google, and Noto Serif SC and Noto Sans SC for Chinese. The real site uses its own copies of Marcellus and Commissioner and the system fonts for Chinese, so Chinese glyphs will differ.
- Canvas and browser render differently, so compare by eye. These are not pixel snapshots.

## Files

| Folder | What is in it |
|---|---|
| `screens/` | `{screen}-{width}-{en,zh}.jpg` is the first screen; `-full.jpg` is the whole page. The screens are home, projects, project, news, story, awards and contact |
| `states/` | Open phone menu, open category list, header hidden and back while scrolling, nav hover and keyboard focus, search open and with results, thumbnails over the photo, full screen, home scrolled to the company section |
| `transitions/` | Rows of frames, each labelled with milliseconds since the click. Frames are about 35 ms apart, as fast as headless screenshots go |

## Motion (read from the canvas code)

Durations: 160 ms for answers, 320 ms for changes, 640 ms for travel.
Easing: out is `cubic-bezier(.2,.7,.2,1)`; soft is `cubic-bezier(.4,0,.2,1)`.

| Transition | Timing | Frames |
|---|---|---|
| Page change from the menu | Page and footer fade out 160 ms (soft), page swaps, 60 ms later fade in 320 ms (out). Header stays. Frames 190–250 ms are background only | `page-change-nav-*` |
| Page change carrying a photo (tile to project, back) | View transition: the new page fades in over the old one, 320 ms (out). The photo moves 640 ms (out). Names fade out 160 ms and in 240 ms after a 400 ms delay. Header stays | `tile-to-project-1440`, `project-back-1440` |
| Language switch | Words fade to transparent 160 ms, swap, 60 ms later fade in 320 ms (out). Photos and layout stay | `language-switch-*` |
| Category switch | A still picture of the old grid lies over the new one and dissolves 320 ms (soft). Old names fade out 120 ms; new names fade in 160 ms after 160 ms. Tiles do not move | `category-switch-1440` |
| Phone menu open | Backdrop fades in 320 ms (soft); links and language fade in 320 ms (out) after 160 ms | `menu-open-390` |
| Phone menu close | Menu fades out 160 ms | `menu-close-390` |
| Reveal (News and Awards, first screen only) | Each entry on the first screen comes up from low light. Text goes from 0.2 to 1 opacity over 640 ms (out), 80 ms after its entry. Photos go from 0.22 to 1 over 960 ms (soft), and a photo still loading waits low until it arrives. Entries start 80, 160, 240, 320 ms after the page shows (no later than the fourth). Nothing animates on scroll, on a language switch or on returning with a carried photo | `reveal-news-arrival-1440`, `reveal-awards-arrival-390` |
| Header on scroll | Leaves after 24 px of scrolling down, returns after 16 px up or above 80 px; fade 320 ms. Below 80 px it gets a darker shade (`.over`) | `states/state-header-*` |
| Home first load | First slide comes up from black: brightness 0.15 to 1, opacity reaches 1 at 45%, 1280 ms (out) | `first-load-home-1440` |
| Hover | Text colour 200 ms (soft); nav words 160 ms in. Words never move | `states/state-nav-hover-*` |
| Reduce motion | Every transition and animation is off | |

The page-change dip (first row) leaves background-only frames. This is open with the Orchestrator because ticket 3 requires "no black frame".
