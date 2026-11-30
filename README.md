# fitzypopper.github.io

Personal portfolio + blog landing page, served by GitHub Pages at
<https://fitzypopper.dpdns.org>.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Main page markup (hero, about, featured, blog, skills, projects, repo web, stats, contact) |
| `style.css` | All styling, responsive layout, reduced-motion rules |
| `script.js` | GitHub/blog fetching, repo web (D3), easter eggs, music, cube spin |
| `404.html` | Custom not-found page |
| `aria-math.mp3` | Optional background soundtrack |
| `profile.jpg` | Avatar used by the 3D cube |
| `rickroll.vtt` | Captions/descriptions for the rickroll video |
| `robots.txt`, `sitemap.xml` | SEO |
| `.nojekyll` | Tells GitHub Pages to skip Jekyll processing |

## Live data

- **Projects / Featured / Repo Web** call the public GitHub API. Responses are
  cached in `localStorage` for 1 hour to stay well under the unauthenticated
  rate limit. If the API is rate-limited, the UI shows a graceful fallback link.
- **Blog posts** are read from the Atom feed at
  `https://fitzypopper.dpdns.org/blog/feed.xml` (no API limit), with a GitHub
  contents fallback if the feed is unavailable.

## Cube spin easter egg

The hero cube spins on three axes with a random-but-stable orientation and
direction. Each reload multiplies the speed by **1.5x** (stored in
`localStorage` under `cube_spin_speed`), with no cap.

Reset it any of these ways:

1. Visit `https://fitzypopper.dpdns.org/?reset`
2. **Double-click the cube**
3. In the browser console: `localStorage.removeItem('cube_spin_speed')`

`cube_spin_dir` and `cube_spin_start` store the direction and starting angles;
remove those too (or use `?reset`) for a fresh random orientation.

## Other easter eggs

Type `cool`, `sudo`, `hello there`, `42`, `party`, `rm -rf`, or `help`; try the
Konami code; click the footer 10x; scroll very fast. The theme (sun) button is a
rickroll. All of these are intentional.

## Local preview

```sh
python3 -m http.server 8000 --directory .
# then open http://127.0.0.1:8000/
```

## Deploy

Push to `main` on GitHub; Pages publishes automatically.
