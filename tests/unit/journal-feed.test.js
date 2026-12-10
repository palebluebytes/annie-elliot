import test from "node:test";
import assert from "node:assert/strict";

import { atomFeed, FEED_LIMIT } from "../../src/_lib/journal-feed.js";

const site = {
	url: "https://example.test",
	name: "Test Site",
	author: { name: "Test Author" },
};

const post = (n, extra = {}) => ({
	id: `doc-${n}`,
	slug: `post-${n}`,
	title: `Post ${n}`,
	date: "2019-01-07",
	modified: `2019-02-${String(n).padStart(2, "0")}T10:00:00.000Z`,
	excerpt: "Excerpt",
	blocks: [{ type: "html", html: `<p>Body ${n}</p>` }],
	...extra,
});

const imageUrl = async (src) =>
	`https://example.test/img/${src.split("/").pop()}-1200.jpeg`;

/** Parse the feed with the platform's own XML parser by way of a crude check:
 * every entry is well formed enough to split on, and nothing unescaped leaks. */
const entries = (xml) => xml.split("<entry>").slice(1);

test("the feed is Atom with the site's identity and a self link", async () => {
	const xml = await atomFeed([post(1)], { site, imageUrl });
	assert.match(
		xml,
		/^<\?xml version="1.0" encoding="utf-8"\?>\n<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/,
	);
	assert.match(xml, /<id>https:\/\/example.test\/journal\/<\/id>/);
	assert.match(
		xml,
		/<link rel="self" href="https:\/\/example.test\/journal\/feed.xml"\/>/,
	);
	assert.match(
		xml,
		/<link rel="alternate" type="text\/html" href="https:\/\/example.test\/journal\/"\/>/,
	);
	assert.match(xml, /<author><name>Test Author<\/name><\/author>/);
});

test("an entry's id is the Doc id, so renaming a post does not re-announce it", async () => {
	const [entry] = entries(await atomFeed([post(1)], { site, imageUrl }));
	assert.match(entry, /<id>tag:example.test,2026:journal:doc-1<\/id>/);
	assert.match(
		entry,
		/<link rel="alternate" type="text\/html" href="https:\/\/example.test\/journal\/post-1\/"\/>/,
	);
	assert.match(entry, /<published>2019-01-07T00:00:00Z<\/published>/);
	assert.match(entry, /<updated>2019-02-01T10:00:00.000Z<\/updated>/);
});

test("the feed's updated is the latest edit of any post in it", async () => {
	const xml = await atomFeed([post(1), post(9), post(3)], { site, imageUrl });
	assert.match(
		xml.split("<entry>")[0],
		/<updated>2019-02-09T10:00:00.000Z<\/updated>/,
	);
});

test(`only the first ${FEED_LIMIT} posts are carried`, async () => {
	const posts = Array.from({ length: FEED_LIMIT + 5 }, (_, i) => post(i + 1));
	const xml = await atomFeed(posts, { site, imageUrl });
	assert.equal(entries(xml).length, FEED_LIMIT);
	assert.match(entries(xml)[0], /doc-1</);
});

test("the full content is carried, with images at absolute URLs", async () => {
	const p = post(1, {
		blocks: [
			{ type: "html", html: "<p>Before</p>" },
			{
				type: "image",
				src: "./.cache/journal/abc.png",
				alt: 'A "quoted" & <odd> alt',
			},
		],
	});
	const [entry] = entries(await atomFeed([p], { site, imageUrl }));
	const content = entry.match(/<content type="html">([^<]*)<\/content>/)[1];
	const html = content
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&amp;/g, "&");
	assert.equal(
		html,
		'<p>Before</p><figure><img src="https://example.test/img/abc.png-1200.jpeg" alt="A &quot;quoted&quot; &amp; &lt;odd&gt; alt"></figure>',
	);
});

test("hostile titles and text are escaped, and characters XML forbids are dropped", async () => {
	const p = post(1, {
		title: "Quotes & </title><script>alert(1)</script>\u0007",
		blocks: [{ type: "html", html: "<p>]]&gt; &amp; </content></p>" }],
	});
	const xml = await atomFeed([p], { site, imageUrl });
	assert.doesNotMatch(xml, /<script>|<\/content><\/p>|\u0007/);
	assert.match(
		xml,
		/<title type="text">Quotes &amp; &lt;\/title&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/,
	);
});
