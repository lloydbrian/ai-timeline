# ADR-001: A public repository with a static Astro site, one Svelte board rendered at build time, and a page per view and per milestone

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator), approving the revised build plan (`docs/build/PLAN.md`, decisions D1, D2, D4, D5, D9 to D15)

## Context

The AI Timeline moves out of a single prototype HTML file into its own site at `ai.lloydbriantech.cloud`. The hand-off package (kept in the gitignored `tmp/`) frames the choice:

- **D-07:** its own repository, public.
- **D-33:** Astro and TypeScript on the showcase's Astro version line, the interactive board as one Svelte component, and a real URL per milestone (`/m/<slug>/`).
- **D-42:** version 1 ships all four views (Swimlane, Year by year, Catalog, Lineage), the Lineage panel with evidence links, Story, the Ctrl/⌘K palette, the Focus effect and deep links.
- **The design addendum** (`06-DESIGN-ADDENDUM.md`) sets an order of truth: the decisions; then the approved screenshots (how it must look); then the spec and tokens (exact values); then the reference pages and `lineage-hero.js` (behaviour); then the prototype (behaviour only). The reference pages use inline scripts and styles and load fonts from Google; they are not production code.

**The security rule.** The family's sites send a Content Security Policy that allows no inline script or style (`script-src 'self'; style-src 'self'`; showcase ADR-002). An Astro `client:*` island in Astro 7.4.11 renders an inline `<script>` and `<style>` into the page, so under that policy the board would show but not respond. The prototype also puts a `style` attribute on every card.

**The tool chain.** The showcase pins TypeScript 7.0.2 at its root. But `@astrojs/svelte` 9.1.6, `svelte-check` 4.7.9 and `@astrojs/check` 0.9.12 accept only TypeScript 5 or 6, and the showcase's own `astro check` runs a nested 6.0.3.

**The licence.** With no licence file, the public repository would be "all rights reserved". Open item O5 asks for a licence before the first code push. The family's licence is MIT OR Apache-2.0.

## Decision

1. **The repository.**
   - It is public, at `github.com/lloydbrian/ai-timeline`.
   - The code and the data files are dual-licensed MIT OR Apache-2.0 (`LICENSE`, `LICENSE-MIT`, `LICENSE-APACHE`), which closes O5.
   - Quoted evidence stays the property of its owners, third-party names belong to their owners, and the lloydbriantech brand is not licensed.
2. **The stack.**
   - Astro 7.4.11, exact pin, with `output: 'static'`, `build.format: 'directory'`, `build.inlineStylesheets: 'never'` and `vite.build.assetsInlineLimit: 0`.
   - TypeScript 6.0.3, until every check tool accepts 7.
   - Node 22, the showcase's line.
3. **The board** is one Svelte 5 component:
   - Astro renders it to HTML at build time, so every page reads without JavaScript;
   - a bundled module script, loaded from this site, makes it interactive by hydrating it;
   - no page uses a `client:*` directive, no element carries a `style` attribute (colours come from generated classes), and data reaches the page as a same-origin file or a JSON data block, which the browser never runs.
4. **A spike starts Phase 2.** It proves this wiring in Chromium, Firefox and WebKit under the production headers. If it fails, work stops, and the operator chooses between a plain TypeScript port of the reference script and CSP hashes. Either is recorded as a new ADR.
5. **The lineage thread** is its own TypeScript module, a port of `reference/design/lineage-hero.js`. Its behaviour is identical (contract T1 to T12), and its chains are generated at build time (ADR-003).
6. **The pages:**
   - `/` (Swimlane), `/year-by-year/`, `/catalog/`, `/lineage/`;
   - `/m/<slug>/`, the Lineage view with that milestone selected;
   - `/privacy/` and a 404 page;
   - `/-/health`, a static JSON file with the build stamp.

   Old prototype links (`#swimlane`, `#m-<slug>` and the like) redirect to the matching page.
7. **The look.** The approved screenshots are the acceptance target:
   - a parity gate in CI checks the position, size, font and colours of each key element against measurements of the reference pages;
   - the operator signs off side-by-side images of the 24 approved states (D9);
   - the reference PNGs and the side-by-side images stay out of the repository.
8. **Theme.**
   - The theme is stored per browser as `lbt-theme`.
   - Every page of this site opens dark, including the 404 and privacy pages (D-20, D15).
   - The page's HTML carries that default, so the site is dark without JavaScript too. The theme button stays hidden until its script runs (D13).
9. **Approved differences from the reference pages** (2026-12-01):
   - **D10:** the card tooltip also opens on keyboard focus and closes with Esc.
   - **D11:** only the "AI Dev & Coding Tools" lane label background is darkened, to reach 4.5:1 (ADR-005).
   - **D12:** `?chain=<n>` accepts only a whole number 0 or above; any other value picks a random chain.
   - **D14:** in "New lately", a year-only date sorts after the dated milestones of the same year.

## Alternatives considered

1. **Keep the prototype as one HTML file.** Turned down: its inline script and styles break the security rule, it has no URL per milestone, and nothing checks it in CI.
2. **Port the reference page's plain script (about 420 lines) to TypeScript modules, with no Svelte.** It meets the security rule by design and stays close to the reference. Turned down as the first choice because it overrides D-33, and the board's markup would be written twice, once for the built page and once for redrawing on search and filter. It is the named fallback if the spike fails.
3. **An Astro `client:load` island, with the hashes of its inline script and style listed in the CloudFront security header.** Turned down: the hashes change with every Astro upgrade and must be updated in CloudFront each time, a mismatch silently breaks the board on the live site, and it weakens the family standard.
4. **Live inside the private showcase repository.** Turned down by D-07: the timeline's data and code are public, and a separate repository keeps the deploys apart.

## Consequences

- **Easier:**
  - every page is a plain file that reads without JavaScript and is cached at CloudFront;
  - the strict security rule holds with no exceptions;
  - the board's markup has one source, used for the built page and for redrawing;
  - a milestone has a link that can be shared, and the hub's "Trace it →" lands on a real page.
- **Harder:**
  - building with server rendering plus hydration and no `client:*` is less common, so it needs the spike and its own browser tests;
  - Astro and Svelte upgrades are this repository's to absorb;
  - TypeScript stays at 6 while the showcase's root moves to 7;
  - the parity gate must be kept in step with the approved design.
- **Shifts:**
  - correctness moves to build time: the data is checked and baked into about 200 pages, so a change shows only after a rebuild and a deploy;
  - "done" for any page now includes the parity sign-off.

## Cost implications

- **Time:** the Phase 2 spike; the parity measurements and side-by-side images for 24 states; keyboard, no-JavaScript and security-rule tests in three browser engines.
- **Complexity:** one framework runtime (Svelte 5), held to a 70 KB gzipped board budget; one hydration entry script; generated colour classes.
- **Future flexibility:** the board can move to the plain-TypeScript fallback without changing a page's URL or look. A new UI framework would need a new ADR and a security-rule review.
- **Money:** no direct cost. Hosting is covered in ADR-002.
