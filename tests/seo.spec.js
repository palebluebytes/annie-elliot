import { test, expect } from "@playwright/test";
import { SITE_PAGES } from "./helpers/pages.js";

/** Every JSON-LD node on the page, flattened out of its `<script>` arrays. */
async function readJsonLd(page) {
	const blocks = await page.$$eval(
		'script[type="application/ld+json"]',
		(scripts) =>
			scripts
				.map((s) => {
					try {
						return JSON.parse(s.innerText);
					} catch (e) {
						return null;
					}
				})
				.filter((s) => s !== null),
	);
	return blocks.flat();
}

test.describe("SEO Checks", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/");
	});

	test("should have correct title", async ({ page }) => {
		await expect(page).toHaveTitle(
			"Mr & Mrs Charles Dickens: Her Story | A Novel by Annie Elliot",
		);
	});

	test("should have correct meta description", async ({ page }) => {
		const metaDescription = page.locator('meta[name="description"]');
		await expect(metaDescription).toHaveAttribute(
			"content",
			/Discover the untold story of Mrs Dickens\. Annie Elliot['’]s historical novel reveals the life of Catherine Dickens, the woman behind the famous author\./,
		);
	});

	test("should have viewport meta tag", async ({ page }) => {
		const viewport = page.locator('meta[name="viewport"]');
		await expect(viewport).toHaveCount(1);
	});

	test("should have correct Open Graph tags", async ({ page }) => {
		await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
			"content",
			"Mr & Mrs Charles Dickens: Her Story | A Novel by Annie Elliot",
		);

		await expect(
			page.locator('meta[property="og:description"]'),
		).toHaveAttribute(
			"content",
			/Discover the untold story of Mrs Dickens\. Annie Elliot['’]s historical novel reveals the life of Catherine Dickens, the woman behind the famous author\./,
		);

		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			"content",
			"https://annieelliot.co.uk/images/book-cover.jpg",
		);

		await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
			"content",
			"https://annieelliot.co.uk/",
		);
	});

	test("should include Book JSON-LD schema", async ({ page }) => {
		const schemas = await readJsonLd(page);
		const bookSchema = schemas.find((s) => s["@type"] === "Book");

		expect(bookSchema).toBeDefined();
		expect(bookSchema.name).toBe("Mr & Mrs Charles Dickens: Her Story");
		expect(bookSchema.author.name).toBe("Annie Elliot");
		expect(bookSchema.image).toContain("/images/book-cover.jpg");
		expect(bookSchema.publisher.name).toBe("Silver Crow");

		// One workExample per format Annie sells. This used to be a single node
		// carrying "978-1784650961" — the superseded Envelope Books edition, and
		// not a valid ISBN either: its check digit should have been 4.
		const formats = bookSchema.workExample.map((w) => w.bookFormat);
		expect(formats).toEqual([
			"https://schema.org/Hardcover",
			"https://schema.org/Paperback",
			"https://schema.org/EBook",
		]);

		// Every ISBN present must be well-formed, which is the check the old
		// value would have failed. The ebook declares none, by design: it is sold
		// under an ASIN and a fabricated number would be worse than an absent one.
		const isbns = bookSchema.workExample.map((w) => w.isbn).filter(Boolean);
		expect(isbns).toHaveLength(2);
		for (const isbn of isbns) {
			const digits = isbn.replace(/-/g, "");
			expect(digits).toMatch(/^97[89]\d{10}$/);
			const sum = [...digits]
				.slice(0, 12)
				.reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0);
			expect((10 - (sum % 10)) % 10, `${isbn} check digit`).toBe(
				Number(digits[12]),
			);
		}

		// Each edition links to the listing it describes, so the schema and the
		// home page's buy button cannot drift apart: both read site.editions.
		for (const work of bookSchema.workExample) {
			expect(work.url).toMatch(/^https:\/\/www\.amazon\.co\.uk\/dp\/\w+\/$/);
		}
	});

	test("should not carry Event schema on the home page", async ({ page }) => {
		const schemas = await readJsonLd(page);
		expect(schemas.filter((s) => s["@type"] === "Event")).toHaveLength(0);
	});
});

/**
 * This assertion used to sit in the home-page block above, its whole body
 * wrapped in `if ((await reviewsSection.count()) > 0)` — and the home page has
 * carried no `#reviews` since that section moved to its own page, so the test
 * passed without asserting anything. (It also looked for an `h3` reading
 * "Reviews", which exists nowhere in the repo.) Re-pointed at the page the
 * markup is actually on, with the guard removed so an absent section fails.
 */
test.describe("Reviews page markup", () => {
	test("quotes are semantic figure/blockquote/figcaption", async ({ page }) => {
		await page.goto("/reviews/");

		await expect(page.locator("h1")).toHaveText("Reader Reviews");

		const reviewsSection = page.locator("#reviews");
		await expect(reviewsSection).toBeVisible();

		const cards = reviewsSection.locator("figure.review-card");
		expect(await cards.count()).toBeGreaterThan(0);

		const first = cards.first();
		await expect(first.locator("blockquote.quote")).toBeVisible();
		await expect(first.locator("figcaption.reviewer")).toBeVisible();
	});
});

/**
 * A page's canonical, `og:url` and `twitter:url` must each name that page's own
 * URL. They were resolved three times in the layout as
 * `metadata.canonical || host + page.url`, and a global `metadata.canonical`
 * made the fallback unreachable: Eleventy deep-merges data, so a page's own
 * front-matter `metadata:` block merged *over* the global rather than replacing
 * it, and every page without its own canonical shipped the bare host. `/reviews/`,
 * `/email-success/` and `/email-failure/` all told Google they were duplicates of
 * the home page.
 *
 * The host literal below is deliberately *not* imported from `src/_data/site.js`
 * — that is the fact under test, so this spec restates it as an independent
 * oracle, like the geometry in `tests/gallery.spec.js`. The *list of pages* is
 * not under test here, so it comes from `tests/helpers/pages.js` with the rest
 * of the suite: a page added there must get a canonical too.
 */
test.describe("Per-page canonical", () => {
	for (const { url } of SITE_PAGES) {
		test(`${url} names itself, not another page`, async ({ page }) => {
			await page.goto(url);
			const own = `https://annieelliot.co.uk${url}`;

			await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
				"href",
				own,
			);
			await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
				"content",
				own,
			);
			await expect(
				page.locator('meta[property="twitter:url"]'),
			).toHaveAttribute("content", own);
		});
	}
});

/**
 * Structured data is computed per page (`src/src.11tydata.js`), so each page gets
 * a different set of schemas. It used to be computed once per build from empty
 * inputs, which put Book on all seven pages and Event on none — a green build
 * that silently published the wrong schema. These assertions are the guard.
 */
test.describe("Per-page structured data", () => {
	test("Book schema appears only on the home page", async ({ page }) => {
		for (const url of ["/author/", "/reviews/", "/contact/", "/events/"]) {
			await page.goto(url);
			const schemas = await readJsonLd(page);
			expect(
				schemas.filter((s) => s["@type"] === "Book"),
				`Book schema should not appear on ${url}`,
			).toHaveLength(0);
			// Person and WebSite are on every page.
			expect(schemas.map((s) => s["@type"])).toEqual(
				expect.arrayContaining(["Person", "WebSite"]),
			);
		}
	});

	test("events page carries an Event schema per upcoming event", async ({
		page,
	}) => {
		await page.goto("/events/");
		const events = (await readJsonLd(page)).filter(
			(s) => s["@type"] === "Event",
		);

		// The three 2099 fixture events; the 2019 ones are past and the cancelled
		// one is filtered out in calendar.js.
		expect(events.map((e) => e.name)).toEqual([
			"Bookshop Reading",
			"Literary Festival Weekend",
			"Library Talk",
		]);

		// Google's all-day `end.date` is EXCLUSIVE — the festival arrives ending on
		// the 17th — and the calendar layer steps it back, so the schema's endDate
		// is the same last day the page prints ("Tuesday, 16 June 2099").
		const festival = events[1];
		expect(festival.startDate).toBe("2099-06-13");
		expect(festival.endDate).toBe("2099-06-16");

		const reading = events[0];
		expect(reading.startDate).toBe("2099-03-04T19:00:00+00:00");
		expect(reading.location["@type"]).toBe("Place");
		expect(reading.location.name).toContain("The Assembly Rooms");
		expect(reading.organizer.name).toBe("Annie Elliot");
	});

	test("a journal post carries a BlogPosting, the index a Blog", async ({
		page,
	}) => {
		await page.goto("/journal/a-visit-to-the-dickens-museum/");
		const posting = (await readJsonLd(page)).find(
			(s) => s["@type"] === "BlogPosting",
		);
		expect(posting.headline).toBe("A visit to the Dickens Museum");
		expect(posting.datePublished).toBe("2019-05-14");
		expect(posting.author.name).toBe("Annie Elliot");
		// The share card, an absolute URL the page's og:image also names.
		const ogImage = await page
			.locator('meta[property="og:image"]')
			.getAttribute("content");
		expect(posting.image).toBe(ogImage);

		await page.goto("/journal/");
		const blog = (await readJsonLd(page)).find((s) => s["@type"] === "Blog");
		expect(blog.blogPost.map((p) => p.headline)).toEqual([
			"A visit to the Dickens Museum",
			"Notes from the reading tour",
			"Quotes & <script>alert(1)</script> in a title",
		]);
	});

	test("page description reaches the WebSite schema", async ({ page }) => {
		await page.goto("/events/");
		const website = (await readJsonLd(page)).find(
			(s) => s["@type"] === "WebSite",
		);
		expect(website.description).toContain("Find upcoming book events");
	});
});

test.describe("Journal feed", () => {
	test("every page advertises the feed, and it is Atom with every post", async ({
		page,
		request,
	}) => {
		await page.goto("/");
		const href = await page
			.locator('link[rel="alternate"][type="application/atom+xml"]')
			.getAttribute("href");
		expect(href).toBe("/journal/feed.xml");

		const response = await request.get(href);
		expect(response.ok()).toBe(true);
		const xml = await response.text();

		// Parse it as XML in the browser: a feed that is not well formed is
		// dropped whole by every reader.
		const parsed = await page.evaluate((text) => {
			const doc = new DOMParser().parseFromString(text, "application/xml");
			if (doc.querySelector("parsererror")) return null;
			return [...doc.querySelectorAll("entry")].map((entry) => ({
				title: entry.querySelector("title").textContent,
				content: entry.querySelector("content").textContent,
			}));
		}, xml);
		expect(parsed).not.toBeNull();
		expect(parsed.map((e) => e.title)).toEqual([
			"A visit to the Dickens Museum",
			"Notes from the reading tour",
			"Quotes & <script>alert(1)</script> in a title",
		]);
		// Images are absolute, so they load in a reader that is not this site.
		expect(parsed[0].content).toMatch(
			/<img src="https:\/\/annieelliot\.co\.uk\/img\/[^"]+\.jpeg"/,
		);
	});
});

/**
 * Cloudflare Pages answers any URL it has no file for with `/404.html` and a 404
 * status, and with the home page and a 200 when there is no such file — which
 * is what the site did until 2026-12-10. Eleventy's dev server behaves the same
 * way, so this checks the real behaviour rather than just the file.
 */
test.describe("Not found", () => {
	test("an unknown URL answers 404 with the not-found page", async ({
		page,
	}) => {
		const response = await page.goto("/no-such-page/deeper/");
		expect(response.status()).toBe(404);
		await expect(page.locator("h1")).toHaveText("Page Not Found");
		// Served at any depth, so a relative URL in it would resolve against
		// the wrong directory: every stylesheet, image and link must be rooted.
		const relative = await page.evaluate(() =>
			[...document.querySelectorAll("[href], [src]")]
				.map((el) => el.getAttribute("href") ?? el.getAttribute("src"))
				.filter((url) => !/^(\/|https?:|mailto:|#)/.test(url)),
		);
		expect(relative).toEqual([]);
	});

	test("it is kept out of search, and every other page is not", async ({
		page,
		request,
	}) => {
		await page.goto("/404.html");
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
			"content",
			"noindex, follow",
		);
		await page.goto("/");
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
			"content",
			"index, follow",
		);
		const sitemap = await (await request.get("/sitemap.xml")).text();
		expect(sitemap).not.toContain("404");
	});
});
