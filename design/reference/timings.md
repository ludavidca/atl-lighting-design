# Timings

Source: canvas `XehbnFVQJYLcRjQqi4PJvu`, page "Site", version `1797198086-3cb2`, frozen 2026-12-13.

Durations: answer 160 ms, change 320 ms, travel 640 ms.
Easing: out `cubic-bezier(.2,.7,.2,1)`, soft `cubic-bezier(.4,0,.2,1)`.

| Transition | Timing | Frames |
|---|---|---|
| Page change | New page dissolves over the held old page, 320 ms (out). Header stays | `page-change-nav-*` |
| Page change carrying a photo | New page fades in over the old, 320 ms (out). Photo moves 640 ms (out). Names out 160 ms, in 240 ms after 400 ms. Header stays | `tile-to-project-1440`, `project-back-1440` |
| Language switch | Same dissolve as a page change. Photos and layout stay | `language-switch-*` |
| Category switch | Still of the old grid dissolves over the new, 320 ms (soft). Old names out 120 ms; new names in 160 ms after 160 ms. Tiles stay | `category-switch-1440` |
| Phone menu open | Backdrop in 320 ms (soft); links and language in 320 ms (out) after 160 ms | `menu-open-390` |
| Phone menu close | Out 160 ms | `menu-close-390` |
| Reveal (News, Awards; first screen only) | Text opacity 0.2 → 1 over 640 ms (out), 80 ms after its entry. Photos 0.22 → 1 over 960 ms (soft); a loading photo waits low. Entries start at 80, 160, 240, 320 ms. None on scroll, language switch or return with a carried photo | `reveal-news-arrival-1440`, `reveal-awards-arrival-390` |
| Header on scroll | Leaves after 24 px down; returns after 16 px up or above 80 px; fade 320 ms. Darker shade (`.over`) below 80 px | `states/state-header-*` |
| Home first load | First slide brightness 0.15 → 1, opacity 1 at 45%, 1280 ms (out) | `first-load-home-1440` |
| Hover | Text colour 200 ms (soft); nav words 160 ms in. Words never move | `states/state-nav-hover-*` |
| Reduce motion | All transitions and animations off | |

Folders: `screens/` (`{screen}-{width}-{en,zh}.jpg`, `-full.jpg` whole page), `states/`, `transitions/` (frames labelled in ms since the click, about 35 ms apart).
