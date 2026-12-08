/**
 * The site's identity — the one module that knows where this site lives, what
 * the book is called and who wrote it. Nothing else may hold a second copy.
 *
 * It used to be held twice: `_data/metadata.js` carried a global `canonical`
 * and `_lib/structuredData.js` a module-level `siteUrl` plus a read of
 * `package.json`. Two modules claiming the same fact is a leaky seam, and the
 * wrong canonicals on three pages were its symptom — the global `canonical` was
 * always truthy, so the layout's `|| host + page.url` fallback could never fire.
 * A page's canonical is now derived in exactly one place,
 * `eleventyComputed.canonical` in `src/src.11tydata.js`.
 *
 * `default` only: an Eleventy `_data/*.js` module with any other export is
 * handed to templates as the whole module namespace, and `$data.site` silently
 * becomes `{ default, … }`. See AGENTS.md.
 */
export default {
	/** The host, no trailing slash — every canonical is this plus `page.url`. */
	url: "https://annieelliot.co.uk",

	/** `og:site_name`, and the display name in the `WebSite` schema. */
	name: "Annie Elliot",

	/**
	 * The `WebSite` schema's description, and only that. The `<meta
	 * name="description">` in `_layouts/html.webc` reads `metadata.description`
	 * with no fallback, so a page that declared none would simply ship without
	 * one — all seven declare theirs. `_lib/structuredData.js` is the single
	 * reader that falls back here.
	 */
	description:
		"A website for the novel Mr & Mrs Charles Dickens: Her Story by the author Annie Elliot",

	keywords: [
		"annie elliot",
		"charles dickens",
		"book",
		"novel",
		"author website",
		"literary fiction",
	],

	/** The book's full title, as it is printed and as the `Book` schema names it. */
	bookTitle: "Mr & Mrs Charles Dickens: Her Story",

	/**
	 * Site-root-relative path to the share card. No page renders it — the cover
	 * on the home page is inline SVG — so this is purely what `og:image`,
	 * `twitter:image` and the `Book` schema point at. See AGENTS.md: change the
	 * SVG and this raster twin goes stale silently.
	 */
	coverImage: "/images/book-cover.jpg",

	/**
	 * The Silver Crow edition, published 24 Nov 2026. Three formats on one
	 * retailer, which is why this is a map and not a list: the home page names
	 * two of them directly — the buy button goes to the hardback, the rating line
	 * to the paperback, because that is the listing the rating belongs to — and a
	 * positional index would have made those two call sites unreadable.
	 *
	 * Here rather than in the templates because `_lib/structuredData.js` needs
	 * the same URLs and ISBNs for the `Book` node's `workExample` entries. Two
	 * modules holding the same identifier is the leak this file exists to stop.
	 *
	 * The ISBNs are the editions' own. The one that used to be hardcoded in
	 * `structuredData.js`, 978-1784650961, described the superseded Envelope
	 * Books edition and was not even a well-formed ISBN — its check digit should
	 * have been 4.
	 *
	 * `ebook` carries no ISBN: it is sold under an Amazon ASIN, and inventing a
	 * number to fill the field would be worse than omitting it.
	 */
	editions: {
		hardback: {
			name: "Hardback",
			bookFormat: "https://schema.org/Hardcover",
			isbn: "978-1739838843",
			url: "https://www.amazon.co.uk/dp/173983884X/",
		},
		paperback: {
			name: "Paperback",
			bookFormat: "https://schema.org/Paperback",
			isbn: "978-1739838850",
			url: "https://www.amazon.co.uk/dp/1739838858/",
		},
		ebook: {
			name: "Ebook",
			bookFormat: "https://schema.org/EBook",
			url: "https://www.amazon.co.uk/dp/B0H459Y1FS/",
		},
	},

	/** The imprint. Not a retailer: the book cannot be bought from them. */
	publisher: {
		name: "Silver Crow",
		url: "https://silvercrowbooks.co.uk/",
	},

	/** As the Amazon listing states them. */
	datePublished: "2026-11-24",
	numberOfPages: 224,

	author: {
		name: "Annie Elliot",
		bio: "Annie Elliot is the author of Mr & Mrs Charles Dickens, Her Story. She has an MA in Creative Writing and a BA (Hons) in Literary Studies.",
	},
};
