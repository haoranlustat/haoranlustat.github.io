# haoranlustat.github.io

Source of Haoran Lu's academic homepage: <https://haoranlustat.github.io>

The site is built with Jekyll and served by GitHub Pages. Every push to `master` rebuilds it.

## Where things are

| Content | File |
| --- | --- |
| Role and research interests | `_pages/about.md` |
| Bio | `_includes/content/bio.md` |
| News | `_data/news.yml` |
| Selected research | `_data/research.yml`, with figures in `images/research/` |
| Awards | `_data/awards.yml` |
| Education | `_data/education.yml` |
| Publications | `_includes/content/publications.md` |
| Talks | `_includes/content/presentations.md` |
| Teaching | `_includes/content/teaching.md` |
| Blog | `_posts/`, one file for each post (see below) |

The homepage is laid out by `_layouts/home.html` and the other pages by `_layouts/subpage.html`. Their style and scripts are `assets/css/home.css` and `assets/js/home.js`. The blog has `_layouts/blog.html`, `_layouts/post.html` and, on top of that style, `assets/css/blog.css`.

## A new blog post

Add a file named like `_posts/2026-12-19-short-name.md`. The date is the date of the post; the rest of the name becomes its address, `/blog/short-name/`. Posts are cited by that address, so a published file should keep its name.

```
---
title: "The title"
description: "One line for the list, for search results and for shared links."
math: true
---
The text, in Markdown.
```

Only `title` is needed. Between its quotation marks, write `\"` for a quotation mark and `\\` for a backslash. `math: true` is for posts with formulas.

- Formulas stand between `$$` and `$$`, within a sentence as well as on lines of their own. Write `\mid` for a bar: a bare `|` in a paragraph makes a table of it.
- Code stands between two lines of three backticks, with the language after the first three.
- A footnote is `[^1]` in the text and `[^1]: The note.` on a line of its own.
- Figures go into `images/blog/`: `<figure><img src="/images/blog/name.png" alt="What it shows"><figcaption>Figure 1. The caption.</figcaption></figure>`. Formulas in a caption stand between `\(` and `\)`.
- A post with co-authors has `authors: ["Haoran Lu", "Second Author"]`; the citation at its end names them as well.
- `published: false` keeps a post off the site, though its file can still be read here on GitHub.

## Credits

The site started from the [Academic Pages](https://github.com/academicpages/academicpages.github.io) template, a fork of [Minimal Mistakes](https://mmistakes.github.io/minimal-mistakes/) by Michael Rose. Both are under the MIT License (see `LICENSE`).
