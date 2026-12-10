import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import journal from "../../src/_data/journal.js";

// The Eleventy data module for the Journal, which is SOURCE RESOLUTION only:
// which payload the Docs come from, which credential reaches Google, which
// listing answers are not believable, and where each image's bytes are put for
// eleventy-img. What the site makes of a Doc is `src/_lib/journal-page.js`,
// tested with plain objects in tests/unit/journal-page.test.js; the transport
// is tested in `@palebluebytes/cms`.

const realFetch = globalThis.fetch;
const realWarn = console.warn;
const realGoogleKey = process.env.GOOGLE_KEY;
const realFixtureData = process.env.FIXTURE_DATA;

function restoreEnv(name, saved) {
	if (saved === undefined) delete process.env[name];
	else process.env[name] = saved;
}

const PNG =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const DOC = {
	id: "doc-1",
	name: "2024-02-03 Tea with readers",
	mimeType: "application/vnd.google-apps.document",
	createdTime: "2024-02-04T10:00:00.000Z",
	modifiedTime: "2024-02-05T10:00:00.000Z",
};
const MARKDOWN =
	"# Tea with readers\n\nWe had tea.  \n![The table][image1]\n\n[image1]: <data:image/png;base64,iVBORw0KGgoSMALL>";
const HTML = `<html><body><p>We had tea.<img alt="The table" src="data:image/png;base64,${PNG}"></p></body></html>`;

/**
 * A fake Drive: `files.list` answers with `files`, and `files/{id}/export`
 * answers with the markdown or HTML export, each with the Content-Type the
 * real API sends (checked live on 2026-12-10). Every URL asked for is kept.
 */
function fakeDrive({ files = [DOC], listStatus = 200 } = {}) {
	const asked = [];
	globalThis.fetch = async (input) => {
		const url = new URL(typeof input === "string" ? input : input.url);
		asked.push(url);
		if (url.pathname.endsWith("/export")) {
			const type = url.searchParams.get("mimeType");
			const body = type === "text/markdown" ? MARKDOWN : HTML;
			return new Response(body, { headers: { "content-type": type } });
		}
		return new Response(JSON.stringify({ files }), {
			status: listStatus,
			statusText: listStatus === 200 ? "OK" : "Forbidden",
			headers: { "content-type": "application/json" },
		});
	};
	return asked;
}

beforeEach(() => {
	process.env.GOOGLE_KEY = "test-key";
	// A stray FIXTURE_DATA would bypass every live-path assertion below.
	delete process.env.FIXTURE_DATA;
});

afterEach(() => {
	globalThis.fetch = realFetch;
	console.warn = realWarn;
	restoreEnv("GOOGLE_KEY", realGoogleKey);
	restoreEnv("FIXTURE_DATA", realFixtureData);
});

// -------------------------------------------------------------- the asks

test("lists the Journal folder's Docs and exports each one as markdown AND html", async () => {
	const asked = fakeDrive();

	await journal();

	const list = asked.find((u) => u.pathname.endsWith("/files"));
	assert.match(
		list.searchParams.get("q"),
		/'1i_O4Klmb7LVJUJXVsPfpqNqgaJWoLLRm' in parents/,
	);
	assert.match(
		list.searchParams.get("q"),
		/application\/vnd\.google-apps\.document/,
	);

	const exports = asked
		.filter((u) => u.pathname.endsWith("/doc-1/export"))
		.map((u) => u.searchParams.get("mimeType"))
		.sort();
	assert.deepEqual(exports, ["text/html", "text/markdown"]);
});

test("each image is written where eleventy-img will read it, with the HTML export's bytes", async () => {
	fakeDrive();

	const { posts } = await journal();
	const image = posts[0].blocks.find((b) => b.type === "image");

	assert.match(image.src, /^\.\/\.cache\/journal\/[0-9a-f]{16}\.png$/);
	assert.equal(image.alt, "The table");
	assert.deepEqual(await readFile(image.src), Buffer.from(PNG, "base64"));
	assert.equal(posts[0].shareImageSrc, image.src);
});

test("a post with no image has no share image of its own", async () => {
	process.env.FIXTURE_DATA = "1";
	const { posts } = await journal();
	assert.equal(
		posts.find((p) => p.slug === "notes-from-the-reading-tour").shareImageSrc,
		null,
	);
});

// ------------------------------------------------------------- failures

test("throws when no API key is set", async () => {
	delete process.env.GOOGLE_KEY;
	fakeDrive();
	await assert.rejects(() => journal(), /GOOGLE_KEY/);
});

test("an empty folder builds without the Journal, and says why in the log", async () => {
	fakeDrive({ files: [] });
	const warnings = [];
	console.warn = (msg) => warnings.push(msg);

	const { posts } = await journal();

	assert.deepEqual(posts, []);
	assert.equal(warnings.length, 1);
	assert.match(warnings[0], /1i_O4Klmb7LVJUJXVsPfpqNqgaJWoLLRm/);
	assert.match(warnings[0], /no longer shared/);
});

test("a failed listing fails the build", async () => {
	fakeDrive({ listStatus: 403 });
	await assert.rejects(() => journal(), /403/);
});

// -------------------------------------------------------------- fixtures

test("FIXTURE_DATA reads the checked-in Docs, with no network and no key", async () => {
	process.env.FIXTURE_DATA = "1";
	delete process.env.GOOGLE_KEY;
	globalThis.fetch = async () => {
		throw new Error("the fixture path must not touch the network");
	};

	const { posts } = await journal();

	assert.deepEqual(
		posts.map((p) => [p.date, p.slug]),
		[
			["2019-05-14", "a-visit-to-the-dickens-museum"],
			["2019-03-02", "notes-from-the-reading-tour"],
			["2019-01-07", "quotes-and-script-alert-1-script-in-a-title"],
		],
	);
	const visit = posts[0];
	assert.equal(visit.blocks.filter((b) => b.type === "image").length, 1);
	assert.deepEqual(
		await readFile(visit.shareImageSrc),
		await readFile("tests/fixtures/gallery-images/01-portrait-one.png"),
	);
});

test("the hostile fixture renders as inert text", async () => {
	process.env.FIXTURE_DATA = "1";
	const { posts } = await journal();
	const hostile = posts.find((p) => p.slug.startsWith("quotes"));
	const html = hostile.blocks.map((b) => b.html ?? "").join("");

	assert.doesNotMatch(html, /<script|<img|href=/);
	assert.match(html, /&lt;script&gt;/);
	assert.equal(hostile.title, "Quotes & <script>alert(1)</script> in a title");
});
