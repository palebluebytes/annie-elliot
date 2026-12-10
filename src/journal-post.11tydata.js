import { shareImageUrl } from "./_lib/share-image.js";

export default {
	eleventyComputed: {
		/**
		 * Overrides the book cover that src/src.11tydata.js gives every other
		 * page: a post's share card is its first image. A post with no image
		 * keeps the cover. Here rather than in the page's front matter because
		 * it needs an import, and front matter cannot resolve one relative to
		 * the template.
		 */
		ogImage: async (data) => {
			if (!data.post.shareImageSrc) {
				return data.site.url + data.site.coverImage;
			}
			return shareImageUrl(data.post.shareImageSrc, {
				outputDir: data.eleventy.directories.output,
				siteUrl: data.site.url,
			});
		},
	},
};
