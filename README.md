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

The homepage is laid out by `_layouts/home.html` and the other pages by `_layouts/subpage.html`. Their style and scripts are `assets/css/home.css` and `assets/js/home.js`.

## Credits

The site started from the [Academic Pages](https://github.com/academicpages/academicpages.github.io) template, a fork of [Minimal Mistakes](https://mmistakes.github.io/minimal-mistakes/) by Michael Rose. Both are under the MIT License (see `LICENSE`).
