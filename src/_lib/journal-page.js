/**
 * What this site makes of a folder of Google Docs: one Journal post per Doc.
 *
 * Each Doc arrives exported TWICE (.scratch/journal, Q23). The `text/markdown`
 * export carries the words; the `text/html` export is read for one thing only,
 * the full-resolution image bytes, because the markdown export shrinks every
 * image to the size it happens to be displayed at in the Doc (a 2048px photo
 * came back 602px wide). The two are matched by order, and a disagreement in
 * how many images they hold fails the build rather than putting the wrong
 * picture under the wrong caption.
 *
 * Doc text is UNTRUSTED, like calendar text. The formatting whitelist is
 * markdown-it with `html: false`: raw HTML in a Doc is escaped, never passed
 * through, and markdown-it's link validation refuses `javascript:`, `vbscript:`,
 * `file:` and non-image `data:` URLs. Turning `html` on would quietly make a
 * Doc able to write markup into the page — tests/unit/journal-page.test.js
 * holds the hostile cases.
 *
 * Pure: no network, no clock, no environment, no filesystem. Image bytes come
 * back as data for `src/_data/journal.js` to write.
 */

import { createHash } from "node:crypto";
import MarkdownIt from "markdown-it";

const EXCERPT_MAX = 200;
const IMAGE_TYPES = new Set(["png", "jpeg", "gif", "webp"]);

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

/**
 * @param {Array<{id: string, name: string, createdTime: string,
 *   modifiedTime: string, markdown: string, html: string}>} docs
 * @returns {{posts: object[], images: Array<{file: string, bytes: Buffer}>}}
 *   `posts` newest first; `images` every distinct image file any post uses.
 */
export function buildJournal(docs) {
	const images = new Map();
	const posts = docs.map((d) => buildPost(d, images));

	const bySlug = new Map();
	for (const post of posts) {
		const other = bySlug.get(post.slug);
		if (other) {
			throw new Error(
				`Journal: two Docs make the URL /journal/${post.slug}/ — "${other._name}" and "${post._name}". Rename one of them.`,
			);
		}
		bySlug.set(post.slug, post);
	}

	posts.sort(
		(a, b) =>
			b.date.localeCompare(a.date) || b.modified.localeCompare(a.modified),
	);

	return {
		posts: posts.map(({ _name, ...post }) => post),
		images: [...images.values()],
	};
}

function buildPost(doc, images) {
	const { title, date } = parseName(doc.name, doc.createdTime);
	const slug = slugify(title);
	if (!slug) {
		throw new Error(
			`Journal: "${doc.name}" has no letters or digits to make a URL slug from.`,
		);
	}

	const tokens = md.parse(doc.markdown ?? "", {});
	dropRepeatedTitle(tokens, title);
	demoteHeadings(tokens);

	const sources = imagesFromHtml(doc.html ?? "", doc.name);
	const wanted = countImages(tokens);
	if (wanted !== sources.length) {
		throw new Error(
			`Journal: "${doc.name}" has ${wanted} image(s) in its markdown export but ${sources.length} in its HTML export; cannot tell which picture is which.`,
		);
	}

	const { blocks, excerpt } = toBlocks(tokens, sources, images, doc.name);
	if (!excerpt) {
		throw new Error(`Journal: "${doc.name}" has no text.`);
	}

	const firstImage = blocks.find((b) => b.type === "image");
	return {
		id: doc.id,
		slug,
		title,
		date,
		displayDate: displayDate(date),
		pageTitle: pageTitle(title),
		modified: doc.modifiedTime,
		excerpt,
		blocks,
		shareImage: firstImage ? firstImage.file : null,
		_name: doc.name,
	};
}

// ------------------------------------------------------------ name → title

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(.*))?$/s;

function parseName(name, createdTime) {
	const m = DATE_PREFIX.exec(name.trim());
	if (!m) {
		return { title: name.trim(), date: createdTime.slice(0, 10) };
	}
	const [, y, mo, d, rest = ""] = m;
	const when = new Date(Date.UTC(+y, +mo - 1, +d));
	if (
		when.getUTCFullYear() !== +y ||
		when.getUTCMonth() !== +mo - 1 ||
		when.getUTCDate() !== +d
	) {
		throw new Error(
			`Journal: "${name}" starts with ${y}-${mo}-${d}, which is not a real date.`,
		);
	}
	const title = rest.trim();
	if (!title) {
		throw new Error(`Journal: "${name}" has a date but no title after it.`);
	}
	return { title, date: `${y}-${mo}-${d}` };
}

const TITLE_MAX = 70;

/**
 * The <title>: as much of "<post> | Journal | Annie Elliot" as fits in 70
 * characters (html-validate's long-title, and roughly where search results
 * cut off). The Doc name is Annie's and can be any length, so the suffix gives
 * way first and the name is clipped at a word only as a last resort.
 */
function pageTitle(title) {
	for (const candidate of [
		`${title} | Journal | Annie Elliot`,
		`${title} | Annie Elliot`,
		title,
	]) {
		if (htmlLength(candidate) <= TITLE_MAX) return candidate;
	}
	// Drop whole words from the end until it fits; a single word longer than
	// the limit is cut mid-word as the only option left.
	const words = title.split(/\s+/);
	while (words.length > 1 && htmlLength(`${words.join(" ")}…`) > TITLE_MAX) {
		words.pop();
	}
	let cut = words.join(" ");
	while (htmlLength(`${cut}…`) > TITLE_MAX) cut = cut.slice(0, -1);
	return `${cut}…`;
}

/** Length as written in the page, where WebC escapes & < > " to entities —
 * which is what html-validate's long-title counts. */
function htmlLength(text) {
	return text
		.replace(/&/g, "&amp;")
		.replace(/[<>]/g, "&xx;")
		.replace(/"/g, "&quot;").length;
}

/** "2019-05-14" → "14 May 2019", read as a calendar date with no time zone. */
function displayDate(date) {
	return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
}

function slugify(text) {
	return text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/&/g, " and ")
		.replace(/['’‘]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

const normalise = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();

// -------------------------------------------------------------- headings

/** Docs exports both its Title style and Heading 1 as `#`: a Doc that repeats
 * its own name at the top would otherwise print the title twice. */
function dropRepeatedTitle(tokens, title) {
	const [open, inline] = tokens;
	if (
		open?.type === "heading_open" &&
		inline?.type === "inline" &&
		normalise(inline.content) === normalise(title)
	) {
		tokens.splice(0, 3);
	}
}

/** The page owns the only <h1>; body headings start at <h2> and stop at <h4>. */
function demoteHeadings(tokens) {
	for (const t of tokens) {
		if (t.type === "heading_open" || t.type === "heading_close") {
			t.tag = `h${Math.min(Number(t.tag.slice(1)) + 1, 4)}`;
		}
	}
}

// ---------------------------------------------------------------- images

const HTML_IMG =
	/<img\b[^>]*?\bsrc="data:image\/([a-z0-9.+-]+);base64,([^"]+)"/gi;

function imagesFromHtml(html, name) {
	return [...html.matchAll(HTML_IMG)].map(([, type, b64]) => {
		const ext = type.toLowerCase();
		if (!IMAGE_TYPES.has(ext)) {
			throw new Error(
				`Journal: "${name}" contains an image/${type}, which the site does not publish.`,
			);
		}
		const bytes = Buffer.from(b64, "base64");
		const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
		return { file: `${hash}.${ext}`, bytes };
	});
}

function countImages(tokens) {
	let n = 0;
	for (const t of tokens) {
		for (const c of t.children ?? []) if (c.type === "image") n++;
	}
	return n;
}

// ---------------------------------------------------------------- blocks

const isBreak = (t) => t.type === "softbreak" || t.type === "hardbreak";
const isBlank = (t) => t.type === "text" && !t.content.trim();

/** Strip the breaks and whitespace Docs leaves at either end of a run. */
function trimRun(children) {
	const run = [...children];
	while (run.length && (isBreak(run[0]) || isBlank(run[0]))) run.shift();
	while (run.length && (isBreak(run.at(-1)) || isBlank(run.at(-1)))) run.pop();
	return run;
}

function plainText(children) {
	return children
		.map((c) =>
			c.type === "text" || c.type === "code_inline"
				? c.content
				: isBreak(c)
					? " "
					: "",
		)
		.join("")
		.replace(/\s+/g, " ")
		.trim();
}

function clip(text) {
	if (text.length <= EXCERPT_MAX) return text;
	const cut = text.slice(0, EXCERPT_MAX);
	const atWord = cut.slice(0, cut.lastIndexOf(" ")) || cut;
	return `${atWord.replace(/[\s,;:.\-–—]+$/, "")}…`;
}

/**
 * The body as an ordered list of `{type: "html", html}` and
 * `{type: "image", file, alt}` blocks. Images are lifted out of their
 * paragraph so the template can hand each to eleventy-img; any text that
 * shared the paragraph stays a paragraph of its own either side.
 */
function toBlocks(tokens, sources, images, name) {
	const blocks = [];
	let pending = [];
	let excerpt = "";
	let next = 0;

	const flush = () => {
		if (pending.length) {
			blocks.push({
				type: "html",
				html: md.renderer.render(pending, md.options, {}),
			});
			pending = [];
		}
	};

	const paragraph = (open, inline, close, children) => {
		pending.push(open, cloneInline(inline, children), close);
		if (!excerpt) excerpt = clip(plainText(children));
	};

	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i];
		const hasImage = t.children?.some((c) => c.type === "image");

		if (t.type === "paragraph_open" && t.level === 0) {
			const inline = tokens[i + 1];
			const close = tokens[i + 2];
			i += 2;

			let run = [];
			const emitRun = () => {
				const trimmed = trimRun(run);
				if (trimmed.length) paragraph(t, inline, close, trimmed);
				run = [];
			};
			for (const c of inline.children) {
				if (c.type !== "image") {
					run.push(c);
					continue;
				}
				emitRun();
				flush();
				const source = sources[next++];
				images.set(source.file, source);
				blocks.push({
					type: "image",
					file: source.file,
					alt: plainText(c.children ?? []),
				});
			}
			emitRun();
			continue;
		}

		if (hasImage) {
			throw new Error(
				`Journal: "${name}" has an image inside a list, heading or quote. Put each image on a line of its own.`,
			);
		}
		if (
			!excerpt &&
			t.type === "inline" &&
			tokens[i - 1]?.type === "paragraph_open"
		) {
			excerpt = clip(plainText(t.children));
		}
		pending.push(t);
	}
	flush();

	return { blocks, excerpt };
}

function cloneInline(inline, children) {
	const copy = Object.assign(
		Object.create(Object.getPrototypeOf(inline)),
		inline,
	);
	copy.children = children;
	return copy;
}
