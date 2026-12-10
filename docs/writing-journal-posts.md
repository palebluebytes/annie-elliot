# How Annie writes Journal posts

The **Journal** on the website is built from one Google Drive folder you own:
**"website journal"**. Each Google Doc in that folder is one post. You write,
edit and remove posts entirely in Google Docs — no developer and no code change
needed.

The website reads that folder each time it is rebuilt, so a change you make
appears on the live site only **after the next rebuild** (see _Publish your
changes_ below).

---

## Write a post

Create a **Google Doc** inside the "website journal" folder and write as you
normally would.

- **Everything in the folder is published.** Keep drafts somewhere else — in
  your own My Drive, say — and move the Doc into the folder when it is ready.
- Only Google Docs are read. A Word file, a PDF or a photo dropped into the
  folder is ignored.
- Comments and suggested edits are never published, so you can leave notes for
  yourself in a post without them showing.

## The title and the date

**The Doc's name is the post's title.** Name it the way you want it to appear:
`A visit to the Dickens Museum`.

**To choose the date shown on the post, start the name with it**, as
year-month-day, then a space:

```
2026-12-14 A visit to the Dickens Museum
```

The date is not part of the title — the post above is titled "A visit to the
Dickens Museum" and dated 14 December 2026. Without a date at the start, the
post is dated the day you created the Doc. Posts are listed newest first, by
this date.

You can repeat the title as a heading at the top of the Doc (the **Title** style
or **Heading 1**). The site notices it matches the name and doesn't show it
twice.

> **Renaming a post changes its web address.** The address comes from the title,
> so `A visit to the Dickens Museum` lives at
> `annieelliot.co.uk/journal/a-visit-to-the-dickens-museum/`. Rename the Doc and
> the old address stops working, so anyone who shared the old link will find
> nothing there. Fixing a typo before you share it is fine; renaming an old post
> that people have linked to is best avoided.

Two posts can't have the same title, because they would need the same address.

## Formatting

The ordinary Google Docs formatting comes through:

- **Headings** (Heading 1, 2 and 3) for sections within the post
- **Bold**, _italic_ and links
- Bulleted and numbered lists

Fonts, colours, text sizes and highlighting are **not** carried over. The
website sets those itself, so every post matches the rest of the site.

**The first paragraph is the post's summary.** It appears under the title on
the Journal page, in search results and when the post is shared, cut to about
two lines. So make the opening paragraph one that works on its own.

## Pictures

Insert pictures with **Insert → Image**, the usual way.

- **Give each picture alt text**, which is the description a screen reader reads
  out to someone who can't see it: right-click the picture → **Alt text**. Write
  it as a normal sentence about what the picture shows.
- **Put each picture on its own line**, between paragraphs. A picture inside a
  bulleted list, a heading or a quote stops the site from updating (see _If a post
  doesn't appear_ below).
- Pictures are shown whole in the post, across the width of the text; nothing is
  cropped.
- **The first picture in a post is its thumbnail.** It appears beside the post
  on the Journal page, trimmed to a landscape shape, and is the picture shown
  when someone shares the post.
  A post with no pictures shows the book cover when shared.

## Edit or remove a post

Edit the Doc. The change appears after the next rebuild.

To take a post down, move its Doc out of the folder (or delete it). It
disappears at the next rebuild. If you take every post out, the Journal leaves
the website entirely, including its link in the menu. It comes back when you
put a post in the folder again.

## Publish your changes

The site rebuilds itself **every night at midnight (UK winter time)**, so a new
or edited post appears by the next morning without you doing anything.

To publish sooner:

1. Sign in to the Cloudflare dashboard (<https://dash.cloudflare.com>) and open
   **Workers &amp; Pages**.
2. Open the **annie-elliot** project, then the **Deployments** tab.
3. On the most recent deployment, open the **⋯** menu and choose **Retry
   deployment**.
4. Wait for the build to finish — a minute or two, until its status shows
   **Success**.
5. Open the Journal page; your post is now live.

## If a post doesn't appear

If a rebuild has run and your change isn't there, open **Deployments** as above
and look at the newest one. A **Failed** build means the site found something in
a post it can't publish. It refuses to publish rather than publishing something
broken, so the live site simply stays as it was.

The usual causes, all quick to fix in the Doc:

- **A date at the start of the name that doesn't exist**, such as `2026-02-30`.
- **A name that is only a date**, with no title after it.
- **Two Docs with the same title.**
- **A picture inside a list, heading or quote.** Move it onto its own line.
- **A Doc with no text at all**, only pictures. Every post needs a paragraph.

Fix the Doc, then retry the deployment. If it still fails, ask your developer:
the build log names the Doc and what is wrong with it.

## Keep the folder shared

The folder must stay shared **"Anyone with the link – Viewer"** — that's how the
website is able to read it. If the sharing is changed, the website can no longer
see the posts, and **the Journal disappears from the site at the next rebuild**
rather than showing an error. If the Journal ever vanishes and you didn't empty
the folder, check the sharing first.
