import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

// Q11, as revised: an empty Journal folder builds the site WITHOUT the
// Journal. The data file's half of that is in journal.test.js; this is the
// templates' half, which no other test can see — the fixture build always has
// posts. Nothing here fails loudly if a template forgets the empty case: a
// nav link to a 404, an empty feed or a sitemap entry would all build green.
//
// It builds a copy of the site whose fixture listing is empty, rather than
// adding a test-only switch to src/_data/journal.js. The copy sits inside the
// repo (under the git-ignored .cache/) so its imports still resolve against
// this checkout's node_modules.

const run = promisify(execFile);
const ROOT = new URL("../../", import.meta.url);
const COPY = new URL(".cache/empty-journal-build/", ROOT);

async function htmlFiles(dir) {
	const out = [];
	for (const entry of await readdir(dir, {
		withFileTypes: true,
		recursive: true,
	})) {
		if (entry.isFile() && entry.name.endsWith(".html")) {
			out.push(`${entry.parentPath}/${entry.name}`);
		}
	}
	return out;
}

test(
	"an empty Journal folder builds the site with no trace of the Journal",
	{ timeout: 120_000 },
	async () => {
		await rm(COPY, { recursive: true, force: true });
		await mkdir(COPY, { recursive: true });
		for (const path of [
			"src",
			"assets",
			"tests/fixtures",
			"eleventy.config.js",
			"package.json",
		]) {
			await cp(new URL(path, ROOT), new URL(path, COPY), { recursive: true });
		}
		const listing = new URL("tests/fixtures/drive-docs.json", COPY);
		const docs = JSON.parse(await readFile(listing, "utf8"));
		await writeFile(listing, JSON.stringify({ ...docs, files: [] }));

		try {
			await run("npx", ["@11ty/eleventy", "--output=out"], {
				cwd: COPY,
				env: { ...process.env, FIXTURE_DATA: "1" },
			});
			const out = new URL("out/", COPY).pathname;

			assert.ok(
				existsSync(`${out}index.html`),
				"the rest of the site is built",
			);
			assert.ok(!existsSync(`${out}journal`), "no /journal/ pages and no feed");

			const pages = await htmlFiles(out);
			assert.ok(
				pages.length >= 7,
				`expected every other page, got ${pages.length}`,
			);
			for (const page of pages) {
				const html = await readFile(page, "utf8");
				assert.doesNotMatch(
					html,
					/\/journal\//,
					`${page} mentions the Journal`,
				);
			}
			assert.doesNotMatch(
				await readFile(`${out}sitemap.xml`, "utf8"),
				/journal/,
			);
		} finally {
			await rm(COPY, { recursive: true, force: true });
		}
	},
);
