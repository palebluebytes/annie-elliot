/**
 * The Journal's Atom feed, as one string. `src/journal/feed.11ty.js` writes it
 * to /journal/feed.xml, and only when there are posts.
 *
 * Built in JavaScript rather than a Nunjucks template so that every escape is
 * explicit and tested here, not left to whatever a template engine's autoescape
 * setting happens to be. A post's title and body are Annie's Doc text: the
 * body is markdown-it's output with `html: false`, so its markup is the site's,
 * but its text is not, and a feed reader parses this as XML before it renders
 * a word of it.
 */

/** Q20: full content of the newest 20 posts. */
export const FEED_LIMIT = 20;

/**
 * `posts` arrive newest first, as `buildJournal` sorts them. `imageUrl(src)`
 * resolves an image block's local source to an absolute URL — a feed reader
 * fetches from wherever it runs, so a site-relative path would not load.
 */
export async function atomFeed(posts, { site, imageUrl }) {
	const carried = posts.slice(0, FEED_LIMIT);
	const journalUrl = `${site.url}/journal/`;
	const host = new URL(site.url).host;
	const updated = carried
		.map((post) => post.modified)
		.sort()
		.at(-1);

	const entries = [];
	for (const post of carried) {
		const url = `${journalUrl}${post.slug}/`;
		entries.push(
			[
				"<entry>",
				// The Doc's id, not its URL: the slug follows the title, and a
				// renamed post must not show up in readers as a new one.
				`<id>tag:${host},2026:journal:${xml(post.id)}</id>`,
				`<title type="text">${xml(post.title)}</title>`,
				`<link rel="alternate" type="text/html" href="${xml(url)}"/>`,
				`<published>${post.date}T00:00:00Z</published>`,
				`<updated>${xml(post.modified)}</updated>`,
				`<summary type="text">${xml(post.excerpt)}</summary>`,
				`<content type="html">${xml(await contentHtml(post, imageUrl))}</content>`,
				"</entry>",
			].join("\n"),
		);
	}

	return [
		'<?xml version="1.0" encoding="utf-8"?>',
		'<feed xmlns="http://www.w3.org/2005/Atom">',
		`<title type="text">Journal | ${xml(site.name)}</title>`,
		`<id>${xml(journalUrl)}</id>`,
		`<link rel="self" href="${xml(journalUrl)}feed.xml"/>`,
		`<link rel="alternate" type="text/html" href="${xml(journalUrl)}"/>`,
		`<updated>${xml(updated)}</updated>`,
		`<author><name>${xml(site.author.name)}</name></author>`,
		...entries,
		"</feed>",
		"",
	].join("\n");
}

async function contentHtml(post, imageUrl) {
	const parts = [];
	for (const block of post.blocks) {
		if (block.type === "html") parts.push(block.html);
		else if (block.type === "image") {
			const src = await imageUrl(block.src);
			parts.push(
				`<figure><img src="${attr(src)}" alt="${attr(block.alt)}"></figure>`,
			);
		}
	}
	return parts.join("");
}

/** Characters XML 1.0 does not allow at all, even escaped. A Doc can carry
 * them (a pasted control character), and one is enough to make a reader
 * reject the whole feed. */
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

function xml(text) {
	return String(text ?? "")
		.replace(NOT_XML, "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

/** An HTML attribute value inside the content, before the content itself is
 * escaped once more as XML text. */
function attr(text) {
	return String(text ?? "")
		.replace(/&/g, "&amp;")
		.replace(/"/g, "&quot;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}
