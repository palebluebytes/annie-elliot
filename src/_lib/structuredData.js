/**
 * Deliberately not in `src/_data/`. Every `.js` there is a data file, and one
 * exporting no `default` is handed to templates as the whole module namespace —
 * this file used to leak a `structuredData` global equal to its own exports. It
 * is a helper, so it lives outside the cascade and is imported explicitly by
 * `src/src.11tydata.js`.
 */

/**
 * The page's JSON-LD schema nodes, as DATA — an array of plain objects. It is
 * the caller that serialises, exactly once, with `jsonForScriptElement` below.
 *
 * Called per page from `src/src.11tydata.js`, so `metadata` and `calendar` are
 * the values from that page's data cascade — `metadata` is the page's own front
 * matter, `calendar` is the global `_data/calendar.js` export
 * (`{ futureEvents, pastEvents }`). The site's identity arrives as `site`
 * (`_data/site.js`), which is the only module that holds it.
 *
 * It takes no `page`: which schemas a page gets is decided by the `pageType` it
 * declares. The URL used to be a second, disagreeing source for that decision.
 *
 * `journal` carries what the two Journal page types need and nothing else does:
 * `url` (the page's canonical), and `post` plus `image` (its `ogImage`) on a
 * post, or `posts` on the index. A Journal post's title and excerpt are
 * Annie's Doc text, as untrusted as an event's summary, which is fine for the
 * same reason: they only ever leave here through `jsonForScriptElement`.
 */
export function structuredDataFor(metadata, calendar, site, journal = {}) {
	/**
	 * The page's own declaration, or `"website"`. Four pages declare a `pageType`
	 * in front matter; `/reviews/`, `/email-success/` and `/email-failure/`
	 * declare none, and nothing defaults it in the cascade — `_data/metadata.js`
	 * used to carry `pageType: "website"` and was deleted with the site-identity
	 * split, so this is now the one place the default lives.
	 *
	 * Only `"book"` and `"events"` change the result. `"author"`, `"contact"` and
	 * `"website"` are indistinguishable to this module and to every other reader
	 * of the value.
	 */
	const pageType = metadata?.pageType ?? "website";

	const structuredData = [];

	// Person schema (Author) - for all pages
	const authorSchema = {
		"@context": "https://schema.org",
		"@type": "Person",
		name: site.author.name,
		url: site.url,
		jobTitle: "Author",
		description: site.author.bio,
		sameAs: site.url,
	};
	structuredData.push(authorSchema);

	// Book schema - the home page only, which is the page that declares
	// `pageType: "book"`. This used to re-derive the same fact from `page.url`
	// in five more clauses, one of which — `!page?.url` — gave a page with no
	// URL at all a `Book` schema.
	if (pageType === "book") {
		const bookSchema = {
			"@context": "https://schema.org",
			"@type": "Book",
			name: site.bookTitle,
			author: {
				"@type": "Person",
				name: site.author.name,
				url: site.url,
			},
			publisher: {
				"@type": "Organization",
				name: site.publisher.name,
				url: site.publisher.url,
			},
			datePublished: site.datePublished,
			numberOfPages: site.numberOfPages,
			// One entry per format Annie actually sells, read from `site` so the
			// identifiers here and the links on the home page cannot drift apart.
			// `isbn` is omitted rather than faked for the ebook, which has none.
			workExample: Object.values(site.editions).map((edition) => ({
				"@type": "Book",
				...(edition.isbn ? { isbn: edition.isbn } : {}),
				bookFormat: edition.bookFormat,
				url: edition.url,
			})),
			image: site.url + site.coverImage,
			description:
				"The untold story of Catherine Dickens, wife of Charles Dickens, reimagining her life and marriage.",
		};
		structuredData.push(bookSchema);
	}

	// WebSite schema - for all pages
	const websiteSchema = {
		"@context": "https://schema.org",
		"@type": "WebSite",
		// Composed from `site`, which is the only module that holds either half.
		// This was the module's last hardcoded identity string, and it named the
		// book by an abbreviation — "Mr & Mrs Charles Dickens" — that agreed with
		// neither `site.name` nor `site.bookTitle`.
		name: `${site.name} - ${site.bookTitle}`,
		url: site.url,
		author: {
			"@type": "Person",
			name: site.author.name,
		},
		creator: {
			"@type": "Organization",
			name: "Pale Blue Bytes",
			url: "https://palebluebytes.space",
		},
		description: metadata?.description || site.description,
		...(site.keywords?.length > 0 && {
			keywords: site.keywords.join(", "),
		}),
	};
	structuredData.push(websiteSchema);

	// Event schemas - for events page
	if (pageType === "events") {
		const futureEvents = calendar?.futureEvents;

		if (Array.isArray(futureEvents)) {
			futureEvents.forEach((event) => {
				if (event.startDateTime) {
					const eventSchema = {
						"@context": "https://schema.org",
						"@type": "Event",
						name: event.summary || "Book Event",
						description:
							event.description ||
							`Book event with ${site.author.name}, author of ${site.bookTitle}`,
						startDate: event.startDateTime,
						...(event.endDateTime && { endDate: event.endDateTime }),
						location: {
							"@type": "Place",
							name: event.location || "TBA",
							...(event.location &&
								event.location !== "TBA" && {
									address: {
										"@type": "PostalAddress",
										addressLocality: event.location,
									},
								}),
						},
						organizer: {
							"@type": "Person",
							name: site.author.name,
							url: site.url + "/author/",
						},
						eventAttendanceMode:
							"https://schema.org/OfflineEventAttendanceMode",
						eventStatus: "https://schema.org/EventScheduled",
					};
					structuredData.push(eventSchema);
				}
			});
		}
	}

	// Journal: a BlogPosting on each post, a Blog listing them on the index.
	// The author is the same Person every page carries, by name and URL.
	if (pageType === "journal-post" && journal.post) {
		structuredData.push({
			"@context": "https://schema.org",
			...blogPosting(journal.post, site),
			description: journal.post.excerpt,
			dateModified: journal.post.modified,
			mainEntityOfPage: journal.url,
			...(journal.image && { image: journal.image }),
			author: { "@type": "Person", name: site.author.name, url: site.url },
			isPartOf: { "@type": "Blog", url: site.url + "/journal/" },
		});
	}

	if (pageType === "journal" && Array.isArray(journal.posts)) {
		structuredData.push({
			"@context": "https://schema.org",
			"@type": "Blog",
			name: `Journal | ${site.name}`,
			url: journal.url,
			author: { "@type": "Person", name: site.author.name, url: site.url },
			blogPost: journal.posts.map((post) => blogPosting(post, site)),
		});
	}

	return structuredData;
}

/** The fields a BlogPosting has wherever it appears, on its page or listed. */
function blogPosting(post, site) {
	return {
		"@type": "BlogPosting",
		headline: post.title,
		url: `${site.url}/journal/${post.slug}/`,
		datePublished: post.date,
	};
}

/**
 * Characters that are inert in JSON but meaningful in HTML — plus the two line
 * separators that are legal in JSON and illegal in a JavaScript string literal.
 * `JSON.stringify` only ever emits them inside a string, never as structure, so
 * rewriting them in the finished text cannot change the shape of the document.
 */
const UNSAFE_IN_HTML = /[<>&\u2028\u2029]/g;

/**
 * Serialise schema nodes for the body of a `<script type="application/ld+json">`
 * element: valid JSON containing no character HTML can read.
 *
 * Each of those characters becomes its JSON `\uXXXX` escape, which denotes the
 * same character to every JSON parser, so Google reads back exactly what went
 * in. What it defends against is everything between here and the parser:
 *
 * - **A `</script>` in the data cannot terminate the element**, because the
 *   output contains no literal `<`. An event's `summary`, `description` and
 *   `location` come from a Google Calendar, so that text is not the site's to
 *   trust, and HTML gives a `<script>` body no other escaping mechanism — a
 *   `</script>` inside it ends the element no matter where it appears.
 * - **Nothing downstream can HTML-escape what is not there.** WebC's `@raw`
 *   turns a literal `&` into `&amp;` inside the block, and the book's title has
 *   an ampersand, so every page's JSON-LD arrived corrupted. `eleventy.config.js`
 *   used to carry an `unescape-json-ld` transform that regex-scanned every
 *   finished `.html` file and reversed five entity classes back out of each
 *   `ld+json` block — repairing the output instead of the injection, and
 *   un-escaping `&lt;`/`&gt;` in calendar text while it was there. Escaping here
 *   makes that transform unnecessary rather than merely unfashionable.
 */
export function jsonForScriptElement(nodes) {
	return JSON.stringify(nodes).replace(
		UNSAFE_IN_HTML,
		(character) =>
			"\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"),
	);
}
