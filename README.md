# Nomo's Corner

A small, whimsical portfolio for Soumik Ghose's browser games and experiments. Built as a dependency-free static site with original animated SVG thumbnails, responsive layouts, keyboard-accessible interactions, reduced-motion support, and a persistent day/night theme.

**Live site:** https://nomoshkar.github.io/hosting-project/

## Included projects

- **Ironhold — The Last Bastion**: https://nomoshkar.github.io/island-tower-defense-web/
- **Little Web Hero**: https://nomoshkar.github.io/little-web-hero-web/
- **Super Wonder Bros**: https://nomoshkar.github.io/wonder-bros-web/
- **Neon Kart Racer**: https://nomoshkar.github.io/kart-track-racing-web/
- **Godot Kart Racing**: https://nomoshkar.github.io/kart-racing-gadot-web/
- **Meridian (NLP hackathon)**: https://nomoshkar.github.io/NLP_hackathon/
- **ABYSS**: ./abyss/ (embedded world, built from the [sim-abyss](https://github.com/Nomoshkar/sim-abyss) repo; also live standalone at https://nomoshkar.github.io/sim-abyss-web/)

## Supabase interactions

Game likes and the feedback/request forms are backed by Supabase. Visitors use a silent anonymous sign-in — there is no login screen. The publishable key in `supabase-config.js` is public-safe; service-role or secret keys must never be committed. See [supabase/README.md](supabase/README.md) for setup, security, and operations.

## Run locally

No build step or package installation is required. Serve this directory with any static server:

```powershell
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy to GitHub Pages

The included workflow at `.github/workflows/pages.yml` deploys the repository root whenever `main` changes. In the repository's **Settings → Pages**, select **GitHub Actions** as the source. The `.nojekyll` file is included for branch-based hosting as an alternative.

Once deployed, the site is live at **https://nomoshkar.github.io/hosting-project/**.

## Files

- `index.html` — page content and hand-drawn animated project scenes
- `styles.css` — visual system, responsive layouts, themes, and animations
- `script.js` — filters, parallax, card tilt, sparkles, theme switching, and mascot interactions
- `supabase-config.js` — public project URL and publishable key
- `supabase-app.js` — anonymous auth, game likes, per-game feedback, request tabs, and submission forms
- `supabase/` — SQL migrations, seed data, and setup documentation
- `assets/` — local favicon and social preview artwork

Google Fonts are loaded for Bricolage Grotesque and DM Sans, with local system-font fallbacks.
