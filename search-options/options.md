# Search: three layouts to choose from

These are mockups drawn over the live site (real fonts, photos and results), not built code. All three share the same fixes:

- **Header icon:** 15px with a 1.6px stroke, the same colour as the nav words on each background (it was a fainter 18px outline). It sits on their baseline. You can also choose the word "Search / 搜索" in its place: see the last row.
- **Placeholder:** "Search Projects, News, Awards". The Chinese text now uses the nav words: 搜索**案例**、新闻、**荣誉** (it said 项目 and 奖项 before).
- **Opening:** the dark layer fades in over 320ms, then the field and each group rise 14px into place over 640ms, 80ms apart. This is the motion News, Awards and Our Company already use. Photos come up the way Home's first photo does.
- **Closing:** the layer fades out in 160ms, the same timing as a page change.
- **Moving through results** (arrow keys or hover): the preview photo crossfades in 320ms, like the photo change on a project page.
- **Reduced motion:** search opens and closes at once, with no movement.

Search term: "hotel" / "酒店". Each row shows the empty state, then the results.

## What's live now (for comparison)

| 1440 empty | 1440 results |
|---|---|
| ![](now-1440-en-empty.jpg) | ![](now-1440-en-results.jpg) |

---

## A: Split, with a large photo of the top result

The list keeps the left half, starting where the logo starts. The right half is a full-height photo of the top result (or the one you have highlighted), with its title, place, year and "Open project". The photo fades into the dark on its left edge, so there is no box. Before you type, it shows a featured project, the first one on the Projects page. On a phone the photo becomes a wide picture above the list.

| | Empty | Results |
|---|---|---|
| 1440 EN | ![](A-1440-en-empty.jpg) | ![](A-1440-en-results.jpg) |
| 1440 CN | ![](A-1440-cn-empty.jpg) | ![](A-1440-cn-results.jpg) |

| 390 EN empty | 390 EN results | 390 CN empty | 390 CN results |
|---|---|---|---|
| ![](A-390-en-empty.jpg) | ![](A-390-en-results.jpg) | ![](A-390-cn-empty.jpg) | ![](A-390-cn-results.jpg) |

Opening, at 0 · 120 · 240 · 400 · 640 · 1100 ms:
![](A-open-frames.jpg)

---

## B: Full width, with the top result as a hero row

The field runs the full width, in larger type. Before you type, the four categories become four tall photo tiles across the screen, each showing one of its projects and a project count. In the results, the top result is a wide hero row: a large photo with the title beside it. The other results sit below in two columns (projects on the left, news and awards on the right). On a phone the tiles are 2×2 and the hero sits above the list.

| | Empty | Results |
|---|---|---|
| 1440 EN | ![](B-1440-en-empty.jpg) | ![](B-1440-en-results.jpg) |
| 1440 CN | ![](B-1440-cn-empty.jpg) | ![](B-1440-cn-results.jpg) |

| 390 EN empty | 390 EN results | 390 CN empty | 390 CN results |
|---|---|---|---|
| ![](B-390-en-empty.jpg) | ![](B-390-en-results.jpg) | ![](B-390-cn-empty.jpg) | ![](B-390-cn-results.jpg) |

Opening:
![](B-open-frames.jpg)

---

## C: The top result as the backdrop

The layout stays as it is (field and list in the left column), but the dark layer becomes the top result's photo, full-bleed and shaded from the left so the list stays readable. The photo changes as you move through results, and a small caption in the bottom-right names it. Before you type, the backdrop is the featured project. This is the closest to the Licht Kunst Licht feel and the smallest change, but the photo works as atmosphere rather than as a clear preview.

| | Empty | Results |
|---|---|---|
| 1440 EN | ![](C-1440-en-empty.jpg) | ![](C-1440-en-results.jpg) |
| 1440 CN | ![](C-1440-cn-empty.jpg) | ![](C-1440-cn-results.jpg) |

| 390 EN empty | 390 EN results | 390 CN empty | 390 CN results |
|---|---|---|---|
| ![](C-390-en-empty.jpg) | ![](C-390-en-results.jpg) | ![](C-390-cn-empty.jpg) | ![](C-390-cn-results.jpg) |

Opening:
![](C-open-frames.jpg)

---

## Header icon

Columns: now · new icon (used in A, B and C) · the word instead. Rows: EN Home, EN Projects, CN Home, CN Projects.

![](icon.jpg)
