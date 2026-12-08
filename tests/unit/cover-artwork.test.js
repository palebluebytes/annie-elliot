import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

import site from "../../src/_data/site.js";

/**
 * The cover is four artefacts now, where it used to be two, and nothing in the
 * build compares any of them:
 *
 *   assets/images/book-cover.jpg   the master, fed to eleventy-img for the
 *                                  reduced-motion still on /
 *   src/static/images/book-cover.jpg   the share card, passthrough-copied, and
 *                                  the only one `og:image` and the Book schema
 *                                  point at
 *   src/static/video/cover-animation.mp4   the hero
 *   src/static/video/cover-poster.jpg      its poster frame
 *
 * The first two are crops of the publisher's InDesign wrap; the last two come
 * from the designer's clip. AGENTS.md used to warn that changing the inline SVG
 * cover left its raster twin stale in silence — the same trap, with twice as
 * many things to forget. Re-crop one and the site shows one cover while every
 * share card shows another, with a green build either way.
 *
 * These assertions are geometry and freshness, not pixels: a visual diff of
 * artwork belongs in the Playwright baselines, and a byte comparison would fail
 * on a re-encode that changed nothing anybody can see.
 */

const MASTER = "assets/images/book-cover.jpg";
const SHARE_CARD = "src/static/images/book-cover.jpg";
const ANIMATION = "src/static/video/cover-animation.mp4";
const POSTER = "src/static/video/cover-poster.jpg";

/** JPEG SOF marker walk: width and height without pulling in an image library. */
function jpegSize(path) {
	const b = readFileSync(path);
	let i = 2;
	while (i < b.length) {
		if (b[i] !== 0xff) {
			i += 1;
			continue;
		}
		const marker = b[i + 1];
		// SOF0..SOF15, excluding the non-frame markers DHT (c4), JPG (c8), DAC (cc)
		if (
			marker >= 0xc0 &&
			marker <= 0xcf &&
			marker !== 0xc4 &&
			marker !== 0xc8 &&
			marker !== 0xcc
		) {
			return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
		}
		i += 2 + b.readUInt16BE(i + 2);
	}
	throw new Error(`no JPEG frame header in ${path}`);
}

test("every cover artefact is present", () => {
	for (const path of [MASTER, SHARE_CARD, ANIMATION, POSTER]) {
		assert.ok(existsSync(path), `${path} is missing`);
	}
});

test("the share card is the master's 2:3 crop, not a differently framed one", () => {
	const master = jpegSize(MASTER);
	const card = jpegSize(SHARE_CARD);

	// 2:3 is the book's trim, 6x9in. Both must hold it, or one of them is a
	// re-crop of something else.
	assert.equal(master.width * 3, master.height * 2, "master is not 2:3");
	assert.equal(card.width * 3, card.height * 2, "share card is not 2:3");

	// The share card is what crawlers fetch; 1000x1500 is what the Book schema
	// and og:image have always promised.
	assert.deepEqual(card, { width: 1000, height: 1500 });

	// The master has to be the larger of the two, or eleventy-img is upscaling.
	assert.ok(
		master.width >= card.width,
		"the master is smaller than the share card it is supposed to produce",
	);
});

test("the share card is no older than the master it is cropped from", () => {
	assert.ok(
		statSync(SHARE_CARD).mtimeMs >= statSync(MASTER).mtimeMs - 1000,
		"assets/images/book-cover.jpg is newer than the share card derived from it — re-render src/static/images/book-cover.jpg",
	);
});

test("the poster is no older than the animation", () => {
	assert.ok(
		statSync(POSTER).mtimeMs >= statSync(ANIMATION).mtimeMs - 1000,
		"the animation is newer than its poster — re-grab src/static/video/cover-poster.jpg",
	);
});

/*
 * Not asserted here, and deliberately: the clip's duration (which must stay
 * under the five seconds WCAG 2.2.2 makes the threshold for auto-starting
 * motion, because the hero carries no pause control) and the absence of an
 * audio track. Both need ffprobe, and flake.nix does not put ffmpeg in the dev
 * shell — a test that shells out to a binary the project does not provide fails
 * for whoever runs it next rather than catching anything. Re-encoding the clip
 * is the moment to re-check both by hand:
 *
 *   ffprobe -v error -show_entries format=duration:stream=codec_type \
 *     -of json src/static/video/cover-animation.mp4
 *
 * The exemption comment in src/index.webc states both as facts; they are only
 * true of the file that is committed now.
 */

test("the share card is the path og:image and the Book schema point at", () => {
	// site.coverImage is the single declaration of that path; this is the one
	// assertion tying it to a file that actually exists on disk.
	assert.equal(site.coverImage, "/images/book-cover.jpg");
	assert.ok(
		existsSync(`src/static${site.coverImage}`),
		"site.coverImage names a file that is not in src/static/images/",
	);
});
