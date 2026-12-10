/**
 * The absolute URL of a post's share card: one 1200px JPEG rendition of its
 * first image, for `og:image`, `twitter:image` and the BlogPosting schema.
 *
 * A separate eleventy-img call rather than a rendition borrowed from the page:
 * the share card wants a single JPEG (every crawler reads JPEG; not all read
 * WebP), and the in-page image's renditions only exist once the template has
 * rendered. The quality settings match `eleventy.config.js` so the two never
 * look different, and `outputDir` follows the build's own output, so the
 * fixture build writes into dist-test/ rather than dist/.
 */

import Image from "@11ty/eleventy-img";

export async function shareImageUrl(src, { outputDir, siteUrl }) {
	const metadata = await Image(src, {
		widths: [1200],
		formats: ["jpeg"],
		outputDir: `${outputDir.replace(/\/$/, "")}/img/`,
		urlPath: "/img/",
		sharpJpegOptions: { quality: 78, mozjpeg: true },
	});
	return siteUrl + metadata.jpeg[0].url;
}
