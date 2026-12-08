# AGENTS.md

Constraints for this repo. Everything here shares one property: **break it and
nothing errors** — the build succeeds, the page renders, and the result is wrong.

Orientation, commands and deployment live in [`README.md`](README.md). Design
rationale lives in comments next to the code it explains; this file is only the
traps.

## The site ships no JavaScript

Every built page has a **0-byte JS bundle**. The lightbox, the navigation and the
gallery layout are CSS — `:target`, `:hover`, flexbox. This is the defining
property of the project, not an optimisation.

**Never add client-side JavaScript.** If a change seems to need it, it needs a
different design. Adding a script breaks nothing visible; it just quietly ends
the thing the site is.

## `src/_data/gallery.js` must export only `default`

An Eleventy `_data/*.js` module with any export besides `default` is handed to
templates as the **whole module namespace**. Add a second named export and
`$data.gallery` silently becomes `{ default, packRows }`, rendering
`[object Object]` instead of the gallery.

Both `_data` modules satisfy this **by construction**: everything worth naming
lives somewhere else and is imported — the Drive and Calendar transports and
their normalisers in `@palebluebytes/cms`, and in `src/_lib/` the row packer
(`gallery-layout.js`), the date formatting (`event-display.js`) and the two
pipelines that hold this site's policy (`gallery-page.js`, `event-page.js`) — so
each `_data/*.js` file is one default export over imports and there is nothing
to accidentally name. Add code to `src/_lib/` rather than a second export here.

`src/_data/site.js` is a plain object rather than a function, but the same rule
binds it. It also holds the three Amazon editions and their ISBNs, because
`src/index.webc` and `src/_lib/structuredData.js` both need them and two modules
holding the same identifier is how the old, malformed `978-1784650961` survived
in the JSON-LD.

## A `_data/*.js` function is called once per build, not once per page

Eleventy calls a function-exported global data file **once for the whole build**
and passes it the config-API global data (`eleventyConfig.addGlobalData()`), not
a page's data cascade. This project registers none, so the argument arrives as
`{ eleventy }` — `page`, `metadata` and `calendar` are all absent.

Anything that varies per page belongs in `eleventyComputed` in a `*.11tydata.js`
file: `src/src.11tydata.js` computes `structuredDataJson` this way.

Get this wrong and every page silently receives the same value. The JSON-LD did
exactly that — Book on all seven pages, Event on none — and nothing failed:
the build was green, the pages rendered, and the schema was wrong everywhere.
`tests/seo.spec.js` "Per-page structured data" is the guard.

## The JSON-LD must be serialised by `jsonForScriptElement`

`src/_lib/structuredData.js` returns schema **nodes**; `jsonForScriptElement`
turns them into the text the `<script type="application/ld+json">` carries, and
it escapes `<`, `>` and `&` as JSON `\uXXXX`.

All three matter, for two different reasons. `&` because WebC's `@raw` escapes a
literal ampersand to `&amp;` on its way into the document — and the book's title
contains one, so **every page** ships broken JSON-LD if the serialisation is
plain `JSON.stringify`. `<` and `>` because an event's `summary`, `description`
and `location` come from a Google Calendar: a `</script>` in an event
description would otherwise terminate the element and put calendar text into the
document as markup.

This used to be a transform in `eleventy.config.js` that regex-rewrote five
entity classes inside every `ld+json` block of every built page, after the fact.
It is gone. Serialise the nodes any other way and nothing errors: the build is
green, the page renders, and a crawler reads `&amp;` where an ampersand belongs.
`tests/unit/structured-data.test.js` is the guard, including the hostile-summary
case.

## The cover is four artefacts and nothing in the build compares them

The hero on `src/index.webc` is the designer's animation, with the real cover as
a static fallback. Four files, from **two** sources:

| file                                   | source                        | what it is                                                                                   |
| -------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------- |
| `assets/images/book-cover.jpg`         | the publisher's InDesign wrap | master, fed to `eleventy-img`                                                                |
| `src/static/images/book-cover.jpg`     | that master, resized          | the share card — the **only** one `og:image`, `twitter:image` and the `Book` schema point at |
| `src/static/video/cover-animation.mp4` | the designer's clip           | the hero                                                                                     |
| `src/static/video/cover-poster.jpg`    | that clip's first frame       | its `poster`                                                                                 |

The wrap is `back | spine | front`; the front panel is the right-hand 432pt of a
922.309×666pt page, 9pt bleed, 40.309pt spine — which is exactly the 1.42cm the
Amazon listing states, and is how you know the crop is right. Re-crop one of the
pair and forget the other and the site shows one cover while every share card
shows another, with a green build either way. That is the same trap the inline
SVG and its raster twin used to set, with twice as many things to forget.

`tests/unit/cover-artwork.test.js` is the guard: both stills are 2:3, the share
card is 1000×1500, the master is no smaller, and neither derivative is older
than what it came from.

**There is no `src/index.11tydata.js` and no `<link rel="preload">`, and that is
deliberate.** They existed to pre-run `eleventy-img` on a raster cover that was
the LCP image. The LCP element is now a `<video>`, whose poster the browser
discovers in the markup on the first pass; preloading a resource already in the
initial HTML buys nothing. Restore them only if the hero goes back to being an
image, and then the two `eleventy-img` option sets have to match exactly.

## The hero is a `<video>`, and three things about it are load-bearing

**It plays for 4.83 seconds.** WCAG 2.2.2 requires a pause/stop/hide control for
anything that moves automatically for more than five seconds beside other
content. The hero has no control by design — it is a cover, not a player — so
the duration is the whole of its conformance. The designer's clip is ten
seconds; it is played at 2.1x to get under the threshold. Lengthen it and the
page quietly stops conforming, and the `html-validate-disable-next no-autoplay`
exemption in `src/index.webc` stops being true. `.htmlvalidate.json` is **not**
where that exemption belongs: inline, the justification travels with the
element.

**It carries no audio track.** `muted` would hide one, but a muted track is
still bytes on every visit, and one autoplay-policy change away from audible.

**Its white ground is lifted with a curve before `mix-blend-mode: multiply`.**
The raw clip is a studio render whose backdrop starts at `#FFFFFF` and greys to
`#E6E6E6` as the camera pulls back. Multiply alone leaves that end state as a
visible grey rectangle on the cream page — it looks fine in the first second and
wrong once it settles, which is exactly the kind of thing a still screenshot
misses. `curves=all=0/0 0.72/0.72 0.86/1 1/1` pushes the backdrop to true white
while leaving the cover's own lilac (0.77 at its lightest) untouched, so multiply
lands it on cream and the book keeps its contact shadow.

Re-encode with all three in one command:

```
ffmpeg -i <source> -an \
  -vf "setpts=PTS/2.1,curves=all=0/0 0.72/0.72 0.86/1 1/1,scale=424:480:flags=lanczos" \
  -r 24 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p -movflags +faststart \
  src/static/video/cover-animation.mp4
```

The duration and audio checks are **not** in the test suite: they need `ffprobe`
and `flake.nix` does not put ffmpeg in the dev shell. `cover-artwork.test.js`
says so where the assertions would have gone.

**The still is `loading="lazy"` on purpose.** It is `display: none` until
`prefers-reduced-motion`, and a hidden element has no box, so it never
intersects the viewport and is never fetched. `loading="eager"` would make every
visitor download a cover only reduced-motion visitors are shown.

## Gallery geometry has one home — `src/_lib/gallery-layout.js`

`PACK_WIDTH = 1160`, `ROW_GAP = 8`, `TARGET_ROW_HEIGHT = 352`,
`ROW_HEIGHT_CAP_FACTOR = 1.5` and the two tiers the thumbnails' `sizes` declares
against (`77.5rem`, `40rem`) all live in that module and nowhere else. It emits
each item's **finished** `sizes` string, so no template composes the arithmetic:

| File                                | What it holds now                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/_lib/gallery-layout.js`        | all five constants, both tiers, and `layOutRows()` / `thumbnailSizes()` — the one home                  |
| `src/reviews.webc`                  | `:sizes="item.sizes"` and two CSS lengths only: `--gap: 0.5rem` and `calc(1.5 * 22rem * var(--r))`      |
| `tests/unit/gallery-layout.test.js` | **imports** the constants, and reads those two CSS lengths back out of the template to check them       |
| `tests/gallery.spec.js`             | `PACK_WIDTH = 1160`, `ROW_GAP = 8` — a deliberate independent oracle, asserted against the rendered DOM |
| `tests/helpers/viewport.js`         | `MOSAIC_MIN_WIDTH = 640`, matching the `39.9375rem` CSS tier                                            |

The two CSS lengths exist because CSS cannot import JavaScript: the gap the rows
are actually drawn with, and the degenerate-row cap, which has to be a `calc` the
browser evaluates per item. Both are checked against the module's exports by
`tests/unit/gallery-layout.test.js`, which reads them out of `src/reviews.webc` —
so a drift there reds a unit test instead of quietly making the `sizes` attribute
lie to the browser about how wide the image will be.

`tests/gallery.spec.js` restating the formula is **deliberate and stays**: it
imports nothing and asserts against the DOM, which is the only thing in the suite
that can catch the module and the page agreeing with each other but not with the
browser. A copy inside the unit test of the owning module was not the same thing,
and is gone.

## A component's `<style>` is bundled only when the component renders

Component CSS reaches the page through `getBundle('css')`, which collects the
`<style>` of components that **actually rendered on that page**. So moving a
shared rule into a component silently un-styles anything else that relied on it,
on any page where the component does not appear — and nothing errors, because a
missing rule is not an error.

This is why `.ornate-frame` stayed in `src/events.webc` rather than moving into
`src/_components/event-card.webc`: the testimonial cards on that page use it too,
and a build that rendered no event card would have dropped it from under them.

A rule shared by things that are not all components belongs in
`src/_layouts/page-furniture.css`, which is linked by the layout and therefore
unconditional.

Related: **put a component's documentation in its `<style>` block, which is
emitted once per page however many times the component renders.** A comment in a
component's markup is emitted once per _render_ and nothing in this pipeline
strips comments, so the cost scales with render count: the event card's
rationale above its markup shipped seven copies of itself on `/events/`, one per
event. For a component that renders once a page it is mild — but the `<style>`
block is the right home either way, so there is no case to judge.

## `webc:setup` cannot read a component's attributes

A `webc:setup` block sees the data cascade and nothing else. It **cannot** see
the attributes the call site passed, so the usual default-value dance —
`typeof x !== "undefined" ? x : fallback` — always takes the fallback, whatever
the caller wrote.

`src/_components/nav-links.webc` did exactly this with four parameters, and
`src/_components/header.webc` passed `nav-label="Main navigation"` to one of
them. It resolved to the `"Navigation"` default on every build, for as long as
both files existed. No caller could ever have changed it, and nothing failed.

Attributes _are_ readable from a component's **markup**: a `:`-prefixed
expression receives real values, and an `@`-prefixed one receives the raw
unevaluated string. `src/_components/event-card.webc` and
`src/_components/postcard-panel.webc` both rely on this. If a component needs a
default, give it one there, not in `webc:setup`.

## Fixtures are two-sided

Adding a gallery photo to the fixtures needs **both**:

1. an entry in `tests/fixtures/drive-files.json`, and
2. a real image in `tests/fixtures/gallery-images/` whose **actual pixel
   dimensions match the `imageMediaMetadata` you declared**.

Declare dimensions that don't match the file and the tests pass on geometry the
real pipeline would never produce.

**The fixture events sit in 2019 and 2099 on purpose.** `calendar.js` partitions
future from past against `new Date()` at build time. Move those dates near the
present and events start migrating between sections as time passes, changing the
page under the visual baselines.

## Image `src` is relative to the working directory, not to `src/`

`src/author.webc` uses `src="assets/images/author.jpg"` → the repo-root
`assets/`, and `src/_components/header.webc` and `footer.webc` both use
`src="assets/images/separator.webp"`. All of them resolve from the process CWD.

Site assets that are _not_ fed through `eleventy-img` go in `src/static/`
instead, which is passthrough-copied — that is where the postcard's paper
texture lives, referenced as `/images/paper-fibers.png`.

## Never deploy `dist-test/`

It is a **fixture** build — placeholder photos, events dated 2019 and 2099 — that
looks enough like the real site to be mistaken for it. Playwright writes it on
port 8081; `npm run dev` and `npm run build` use `dist/`.

## `pnpm-lock.yaml` is the only thing pinning production's dependencies

Install with **pnpm**. Cloudflare Pages picks its package manager from whichever
lockfile it finds, so an `npm install` that leaves a `package-lock.json` behind
redirects the production build onto a different resolver and a different set of
versions.

The repo ran with no root lockfile at all until 2026-08-14, and it cost a
deploy: production had been building on Eleventy 3.1.2, and one build silently
resolved 3.1.6, Playwright 1.62.1 and axe-core 4.13.0 instead. The build was
green and the site looked fine — it was simply built by software nobody had
tested against. A stale `package-lock.json` from before the Playwright migration
was also sitting in the repo; the day pnpm detection lapsed, `npm ci` read it
and the build died.

Chromium is pinned by `flake.nix`, not by Playwright, so the visual baselines
survive a Playwright bump. They would not survive a Nix chromium bump.

## `sharp`'s install script is ignored on purpose

`package.json` carries `pnpm.ignoredBuiltDependencies: ["sharp"]`, which is what
stops pnpm 10 warning `Ignored build scripts: sharp` on every install. It is a
decision, not a silencer.

`sharp`'s only lifecycle script is `install: node install/check`, and that script
is a **fallback that compiles from source via node-gyp**. It has nothing to do
here: the prebuilt `@img/sharp-linux-x64` arrives as an optional dependency and
is what actually does the work. Approving the script instead — `pnpm
approve-builds`, or `onlyBuiltDependencies` — would invite a source build on any
machine whose heuristics decide the prebuilt is unsuitable, inside a Nix shell
and a Cloudflare builder that have no business compiling libvips.

If a platform ever genuinely lacks a prebuilt binary, this fails **loudly** at
`require` time with "Could not load the sharp module", not silently. That is the
signal to revisit this, and the fix then is the optional dependency, not the
script.

## There is no CI

`npm run test:all` before pushing is the only gate, and pushing to `main`
deploys. Nothing will catch a regression for you.

If the visual baselines fail, **read the diff before updating them**. Running
`npm run test:update` to make red turn green is how a real regression gets
committed as the new expected appearance.
