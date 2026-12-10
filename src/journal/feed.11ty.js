import { atomFeed } from "../_lib/journal-feed.js";
import { shareImageUrl } from "../_lib/share-image.js";

/**
 * /journal/feed.xml — the Journal's Atom feed. The XML itself is built and
 * escaped by `src/_lib/journal-feed.js`; this file only places it.
 *
 * A JavaScript template, not WebC: a WebC page's permalink is the trap in
 * AGENTS.md, and `false` here is what keeps an empty Journal from publishing
 * an empty feed. Images reuse the post's 1200px share-card JPEG, which the
 * post page has already asked eleventy-img for, so the feed adds no files.
 */
export default class {
	data() {
		return {
			layout: false,
			eleventyExcludeFromCollections: true,
			permalink: (data) =>
				data.journal.posts.length ? "/journal/feed.xml" : false,
		};
	}

	render(data) {
		return atomFeed(data.journal.posts, {
			site: data.site,
			imageUrl: (src) =>
				shareImageUrl(src, {
					outputDir: data.eleventy.directories.output,
					siteUrl: data.site.url,
				}),
		});
	}
}
