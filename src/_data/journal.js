import dotenv from "dotenv";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { apiKey } from "@palebluebytes/cms/auth";
import {
	exportFile,
	fetchDocs,
	normaliseDocs,
} from "@palebluebytes/cms/files/google";
import { buildJournal } from "../_lib/journal-page.js";

dotenv.config();

// Exports ONLY `default`, by construction, for the reason gallery.js gives
// (AGENTS.md): a second export hands templates the whole module namespace.
//
// What is here is SOURCE RESOLUTION only: which payload the Docs come from,
// which credential reaches Google, which folder, when an answer is not
// believable, and where each image's bytes are put for eleventy-img.
// Everything the site decides about a post is `buildJournal`, which is pure.

// Public folder id — not secret (it's in every share URL). "website journal"
// in Annie's My Drive, shared "Anyone with the link" (.scratch/journal, 01).
const FOLDER_ID = "1i_O4Klmb7LVJUJXVsPfpqNqgaJWoLLRm";

// Where image bytes lifted from the HTML exports are written. CWD-relative for
// the same reason as gallery.js's fixtureSrc: eleventy-img resolves a local
// `src` from the process CWD (AGENTS.md). `.cache/` is git-ignored and is where
// eleventy-img keeps its own remote-image cache. File names are content hashes,
// so a re-export of an unchanged picture is the same file and the same
// renditions.
const IMAGE_DIR = "./.cache/journal";

const fixture = (name) =>
	readFile(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");

/**
 * Every Doc in the folder with both of its exports. Under fixtures only the
 * fetches are swapped: the listing still goes through the package's own
 * normaliser, and the exports are real-shaped files on disk.
 *
 * The GOOGLE_KEY guard stays BELOW the fixture branch, as in gallery.js: the
 * fixture build and the Playwright suite run with no key at all.
 */
async function load(fixtures) {
	if (fixtures) {
		const docs = normaliseDocs(JSON.parse(await fixture("drive-docs.json")));
		return Promise.all(
			docs.map(async (doc) => ({
				...doc,
				markdown: await fixture(`journal/${doc.id}.md`),
				html: await fixture(`journal/${doc.id}.html`),
			})),
		);
	}

	if (!process.env.GOOGLE_KEY) {
		throw new Error("GOOGLE_KEY not found in environment variables");
	}
	const auth = apiKey(process.env.GOOGLE_KEY);

	const docs = await fetchDocs({ folderId: FOLDER_ID, auth });

	// An empty folder is allowed: the Journal simply does not appear (no
	// pages, no nav link, no sitemap entries) until Annie puts a post in it.
	// The cost, decided on 2026-12-10 against the gallery's precedent: a folder
	// that stopped being shared ALSO answers 200 with no files, so a sharing
	// change makes the Journal vanish rather than failing the build. The
	// warning is the only trace of that in a deploy log, so it names both
	// readings.
	if (!docs.length) {
		console.warn(
			`[journal] Drive listing came back empty (HTTP 200): folder ` +
				`${FOLDER_ID} is either empty or no longer shared with "Anyone with ` +
				`the link". Building without the Journal.`,
		);
		return [];
	}

	// Two exports per Doc (Q23): the markdown for the words, the HTML for
	// full-resolution image bytes, which the markdown export shrinks.
	return Promise.all(
		docs.map(async (doc) => {
			const [markdown, html] = await Promise.all([
				exportFile(doc, { auth, mimeType: "text/markdown" }),
				exportFile(doc, { auth, mimeType: "text/html" }),
			]);
			return { ...doc, markdown, html };
		}),
	);
}

export default async function () {
	// The one read of the environment, so the live/fixture seam is decided once.
	const fixtures = Boolean(process.env.FIXTURE_DATA);

	const { posts, images } = buildJournal(await load(fixtures));

	await mkdir(IMAGE_DIR, { recursive: true });
	await Promise.all(
		images.map(({ file, bytes }) => writeFile(`${IMAGE_DIR}/${file}`, bytes)),
	);

	const src = (file) => `${IMAGE_DIR}/${file}`;
	return {
		posts: posts.map(({ shareImage, ...post }) => ({
			...post,
			blocks: post.blocks.map((b) =>
				b.type === "image" ? { ...b, src: src(b.file) } : b,
			),
			shareImageSrc: shareImage ? src(shareImage) : null,
		})),
	};
}
