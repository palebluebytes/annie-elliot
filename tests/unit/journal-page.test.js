import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { buildJournal } from "../../src/_lib/journal-page.js";

// What this SITE makes of a folder of Google Docs, once both exports are in
// hand: titles, dates and slugs from the Doc name, the body as blocks, the
// excerpt, the share image, and the full-size image bytes lifted from the HTML
// export. Plain objects in, plain objects out — the Drive calls live in
// `src/_data/journal.js`.
//
// The markdown below is shaped like Drive's real `text/markdown` export (see
// .scratch/journal/assets/spike-export.md): Title and Heading 1 both come out
// as `#`, images are reference-style with the data URI in angle brackets, and
// Docs leaves two-space hard breaks before them.

// Two distinct, tiny, real images. The markdown side carries a DIFFERENT
// (downsampled) payload, as Drive's does — the module must never use it.
const PNG_A =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PNG_B =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const DOWNSAMPLED = "iVBORw0KGgoDOWNSAMPLED";

const sha = (b64) =>
	createHash("sha256")
		.update(Buffer.from(b64, "base64"))
		.digest("hex")
		.slice(0, 16);

function doc(name, markdown, extra = {}) {
	return {
		id: extra.id ?? `id-${name}`,
		name,
		createdTime: "2026-03-04T10:00:00.000Z",
		modifiedTime: "2026-03-05T09:00:00.000Z",
		markdown,
		html: extra.html ?? "<html><body><p>text</p></body></html>",
		...extra,
	};
}

const one = (d) => buildJournal([d]).posts[0];
const htmlOf = (post) =>
	post.blocks
		.filter((b) => b.type === "html")
		.map((b) => b.html)
		.join("");

// ------------------------------------------------------------- title & date

test("the Doc name is the title, and createdTime gives the date", () => {
	const post = one(doc("Tea with readers", "Hello."));
	assert.equal(post.title, "Tea with readers");
	assert.equal(post.date, "2026-03-04");
	assert.equal(post.modified, "2026-03-05T09:00:00.000Z");
});

test("a YYYY-MM-DD prefix on the name overrides createdTime and leaves the title", () => {
	const post = one(doc("2025-11-30   Tea with readers", "Hello."));
	assert.equal(post.title, "Tea with readers");
	assert.equal(post.date, "2025-11-30");
	assert.equal(post.slug, "tea-with-readers");
});

test("the date is also given for display, as the site writes dates", () => {
	assert.equal(
		one(doc("2025-11-03 T", "Hello.")).displayDate,
		"3 November 2025",
	);
});

test("the page title keeps as much of the site suffix as fits in 70 characters", () => {
	assert.equal(one(doc("Tea", "a")).pageTitle, "Tea | Journal | Annie Elliot");
	const mid = "A title that is forty-five characters long, ok";
	assert.equal(one(doc(mid, "a")).pageTitle, `${mid} | Annie Elliot`);
	const long = Array.from({ length: 20 }, (_, i) => `word${i}`).join(" ");
	const t = one(doc(long, "a")).pageTitle;
	assert.ok(t.length <= 70, t);
	assert.match(t, /word\d+…$/);
});

test("the 70 counts the title as written in HTML, where & < > become entities", () => {
	const t = one(
		doc("Quotes & <script>alert(1)</script> in a title", "a"),
	).pageTitle;
	// 60 characters as text, but 76 as HTML: the suffix cannot fit.
	assert.equal(t, "Quotes & <script>alert(1)</script> in a title");
});

test("an impossible date prefix fails the build rather than being guessed at", () => {
	assert.throws(
		() => one(doc("2025-02-30 Tea", "Hello.")),
		/2025-02-30.*Tea|Tea.*2025-02-30/,
	);
});

test("a name that is only a date has no title, and fails", () => {
	assert.throws(() => one(doc("2025-11-30", "Hello.")), /title/i);
});

// --------------------------------------------------------------------- slugs

test("slugs are lowercase ASCII words joined by hyphens", () => {
	const slugs = buildJournal([
		doc("Mr & Mrs Dickens: Her Story", "a", { id: "1" }),
		doc("Don’t Panic — it's fine!", "b", { id: "2" }),
		doc("Café Société at Brontë's", "c", { id: "3" }),
	]).posts.map((p) => p.slug);
	assert.deepEqual(slugs.sort(), [
		"cafe-societe-at-brontes",
		"dont-panic-its-fine",
		"mr-and-mrs-dickens-her-story",
	]);
});

test("two Docs with the same slug fail the build, naming both", () => {
	assert.throws(
		() =>
			buildJournal([
				doc("Tea with Readers", "a", { id: "1" }),
				doc("2024-01-01 tea with readers!", "b", { id: "2" }),
			]),
		(err) =>
			/tea-with-readers/.test(err.message) &&
			/Tea with Readers/.test(err.message) &&
			/tea with readers!/.test(err.message),
	);
});

test("a name with nothing sluggable fails the build", () => {
	assert.throws(() => one(doc("!!!", "Hello.")), /slug/i);
});

// ---------------------------------------------------------------- ordering

test("posts are newest first; same date falls back to most recently modified", () => {
	const titles = buildJournal([
		doc("2024-01-01 Old", "a"),
		doc("2025-06-01 Same day earlier edit", "b", {
			modifiedTime: "2025-06-01T08:00:00.000Z",
		}),
		doc("2025-06-01 Same day later edit", "c", {
			modifiedTime: "2025-06-02T08:00:00.000Z",
		}),
		doc("2024-12-31 Middle", "d"),
	]).posts.map((p) => p.title);
	assert.deepEqual(titles, [
		"Same day later edit",
		"Same day earlier edit",
		"Middle",
		"Old",
	]);
});

// ----------------------------------------------------------------- headings

test("a leading heading that repeats the title is dropped", () => {
	const post = one(
		doc("2026-12-10 Spike test post", "# Spike  Test Post\n\nFirst para."),
	);
	assert.doesNotMatch(htmlOf(post), /Spike/);
	assert.match(htmlOf(post), /<p>First para\.<\/p>/);
});

test("a leading heading that differs from the title is kept (demoted)", () => {
	const post = one(doc("Spike", "# Something else\n\nBody."));
	assert.match(htmlOf(post), /<h2>Something else<\/h2>/);
});

test("body headings move down one level and stop at h4, so the page keeps the only h1", () => {
	const html = htmlOf(
		one(
			doc(
				"T",
				"# One\n\n## Two\n\n### Three\n\n#### Four\n\n###### Six\n\nBody.",
			),
		),
	);
	assert.match(html, /<h2>One<\/h2>/);
	assert.match(html, /<h3>Two<\/h3>/);
	assert.match(html, /<h4>Three<\/h4>/);
	assert.match(html, /<h4>Four<\/h4>/);
	assert.match(html, /<h4>Six<\/h4>/);
	assert.doesNotMatch(html, /<h1|<h5|<h6/);
});

// ------------------------------------------------------------ the whitelist

test("formatting Docs exports survives: emphasis, links, lists", () => {
	const html = htmlOf(
		one(
			doc(
				"T",
				"Some **bold** and *italic*, a [link](https://silvercrowbooks.co.uk/).\n\n* First  \n* Second\n\n> quoted",
			),
		),
	);
	assert.match(html, /<strong>bold<\/strong>/);
	assert.match(html, /<em>italic<\/em>/);
	assert.match(html, /<a href="https:\/\/silvercrowbooks\.co\.uk\/">link<\/a>/);
	assert.match(html, /<ul>\s*<li>First<\/li>\s*<li>Second<\/li>\s*<\/ul>/);
	assert.match(html, /<blockquote>/);
});

test("raw HTML in a Doc is escaped, never passed through", () => {
	const html = htmlOf(
		one(
			doc(
				"T",
				"<script>alert(1)</script>\n\nText <img src=x onerror=alert(1)> and <b>bold</b> and </script>.",
			),
		),
	);
	assert.doesNotMatch(html, /<script|<img|<b>|<\/script>/);
	assert.match(html, /&lt;script&gt;/);
});

test("javascript:, vbscript: and data: links are not rendered as links", () => {
	const html = htmlOf(
		one(
			doc(
				"T",
				"[a](javascript:alert(1)) [b](JAVASCRIPT:alert(1)) [c](vbscript:x) [d](data:text/html;base64,PHNjcmlwdD4=)",
			),
		),
	);
	assert.doesNotMatch(html, /href/);
});

test("bare URLs are not auto-linked (only what Annie linked is a link)", () => {
	assert.doesNotMatch(
		htmlOf(one(doc("T", "See https://example.com today."))),
		/href/,
	);
});

// ------------------------------------------------------------------ images

const twoImageMarkdown = [
	"Intro paragraph.",
	"",
	"Here is an image:  ",
	"![Readers at the book club][image1]",
	"",
	"Between.",
	"",
	"![][image2]",
	"",
	`[image1]: <data:image/png;base64,${DOWNSAMPLED}>`,
	"",
	`[image2]: <data:image/png;base64,${DOWNSAMPLED}>`,
].join("\n");

const twoImageHtml = `<html><body><p><img alt="Readers" src="data:image/png;base64,${PNG_A}" style="width:602px"></p><p>Between.</p><p><img alt="" src="data:image/jpeg;base64,${PNG_B}" title=""></p></body></html>`;

test("image bytes come from the HTML export, matched to the markdown by order", () => {
	const { posts, images } = buildJournal([
		doc("T", twoImageMarkdown, { html: twoImageHtml }),
	]);
	const imgs = posts[0].blocks.filter((b) => b.type === "image");

	assert.deepEqual(
		imgs.map((b) => b.file),
		[`${sha(PNG_A)}.png`, `${sha(PNG_B)}.jpeg`],
	);
	assert.deepEqual(
		images.map((i) => i.file),
		[`${sha(PNG_A)}.png`, `${sha(PNG_B)}.jpeg`],
	);
	assert.deepEqual(images[0].bytes, Buffer.from(PNG_A, "base64"));
	// The downsampled markdown payload is never used for anything.
	assert.ok(
		!images.some((i) => i.bytes.equals(Buffer.from(DOWNSAMPLED, "base64"))),
	);
});

test("alt text comes from the markdown; an image with none gets an empty alt", () => {
	const imgs = one(
		doc("T", twoImageMarkdown, { html: twoImageHtml }),
	).blocks.filter((b) => b.type === "image");
	assert.deepEqual(
		imgs.map((b) => b.alt),
		["Readers at the book club", ""],
	);
});

test("images are lifted out of their paragraph into blocks of their own, in order", () => {
	const { blocks } = one(doc("T", twoImageMarkdown, { html: twoImageHtml }));
	assert.deepEqual(
		blocks.map((b) => b.type),
		["html", "image", "html", "image"],
	);
	assert.match(
		blocks[0].html,
		/<p>Intro paragraph\.<\/p>\s*<p>Here is an image:<\/p>/,
	);
	assert.doesNotMatch(blocks[0].html, /<br/);
	assert.match(blocks[2].html, /^\s*<p>Between\.<\/p>\s*$/);
});

test("the first image is the share image; no image means none", () => {
	assert.equal(
		one(doc("T", twoImageMarkdown, { html: twoImageHtml })).shareImage,
		`${sha(PNG_A)}.png`,
	);
	assert.equal(one(doc("T", "No pictures.")).shareImage, null);
});

test("an image count mismatch between the two exports fails the build", () => {
	const html = `<p><img src="data:image/png;base64,${PNG_A}"></p>`;
	assert.throws(
		() => one(doc("Mismatch", twoImageMarkdown, { html })),
		/Mismatch.*2.*1|Mismatch.*1.*2/s,
	);
});

test("an image anywhere but its own paragraph fails the build, naming the Doc", () => {
	const md = `* a list item ![x][image1]\n\n[image1]: <data:image/png;base64,${DOWNSAMPLED}>`;
	const html = `<p><img src="data:image/png;base64,${PNG_A}"></p>`;
	assert.throws(() => one(doc("Listy", md, { html })), /Listy/);
});

test("the same picture in two posts is one file", () => {
	const html = `<p><img src="data:image/png;base64,${PNG_A}"></p>`;
	const md = `Words.\n\n![][image1]\n\n[image1]: <data:image/png;base64,${DOWNSAMPLED}>`;
	const { images } = buildJournal([
		doc("One", md, { id: "1", html }),
		doc("Two", md, { id: "2", html }),
	]);
	assert.equal(images.length, 1);
});

// ----------------------------------------------------------------- excerpt

test("the excerpt is the first paragraph as plain text", () => {
	const post = one(
		doc(
			"T",
			"# T\n\n## A heading first\n\nShort **first** [para](https://x.y).\n\nSecond.",
		),
	);
	assert.equal(post.excerpt, "Short first para.");
});

test("a long first paragraph is cut at a word boundary, under 200 characters, with an ellipsis", () => {
	const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
	const { excerpt } = one(doc("T", words));
	assert.ok(excerpt.length <= 201, excerpt.length);
	assert.match(excerpt, /word\d+…$/);
	assert.ok(words.startsWith(excerpt.slice(0, -1)));
});

test("an image-only first paragraph is skipped when finding the excerpt", () => {
	const md = `![][image1]\n\nThe real opening.\n\n[image1]: <data:image/png;base64,${DOWNSAMPLED}>`;
	const html = `<p><img src="data:image/png;base64,${PNG_A}"></p>`;
	assert.equal(one(doc("T", md, { html })).excerpt, "The real opening.");
});

test("a Doc with no text at all fails the build, naming it", () => {
	assert.throws(() => one(doc("Empty one", "# Empty one\n\n")), /Empty one/);
});
