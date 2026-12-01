# Ultimate-Guide Series — Consolidation Plan (P0-1)

**Date:** 1 December 2026
**Status:** PLAN ONLY — no pages were deleted, merged, or redirected in the P0 PR.
This file is internal planning (blocked from crawling by `Disallow: /docs/` in
`robots.txt`). Do not treat it as a change to the live site.

## Problem (from the 1 Dec 2026 audit, §3.6)

- **100 `blog/ultimate-guide-*` pages** share one template. Word-set similarity
  (Jaccard) between pages is **0.66–0.78**, vs **0.42** between two unrelated
  blog guides — roughly 70% shared vocabulary with keywords swapped.
- **82 of 100** pages share the identical numbered H2 sections 1–5
  ("Understanding the Core Science" → "Summary and Final Thoughts").
  **100 of 100** have an FAQ section.
- Part numbers are non-sequential (part-11, part-42, part-74…) — the "100-part
  guide" framing looks auto-generated, not a real series.
- Titles and H1s are unique and word counts look healthy (738–1,122 words,
  median 797), so the pages are not thin — they are **near-duplicates**.

## Pages per category (10 merge targets)

| # | Category guide to build | UG pages | Existing category page |
|---|---|---|---|
| 1 | Mindset | 14 | `blog/category-mindset.html` |
| 2 | Fat Loss | 13 | `blog/category-fat-loss.html` |
| 3 | Flexibility | 11 | `blog/category-flexibility.html` |
| 4 | Muscle Gain | 11 | `blog/category-muscle-gain.html` |
| 5 | Recovery | 11 | `blog/category-recovery.html` |
| 6 | Strength Training | 11 | `blog/category-strength-training.html` |
| 7 | Nutrition | 10 | `blog/category-nutrition.html` |
| 8 | Home Workouts | 8 | `blog/category-home-workouts.html` |
| 9 | Cardio | 6 | `blog/category-cardio.html` |
| 10 | Supplements | 5 | `blog/category-supplements.html` |
| | **Total** | **100** | |

## Recommended approach (do NOT delete first)

1. **One strong guide per category (10 pages).** Rewrite each as a genuinely
   unique, comprehensive guide using the best material from its parts —
   real examples, numbers, and advice that differs from the other nine.
   Keep the existing category page URL where possible, or create
   `blog/ultimate-guide-<category>.html`.
2. **Keep the best standalone parts.** A small number of parts that already
   rank or have unique content (check Search Console clicks/impressions
   first) stay live and link to the category guide.
3. **Redirect the rest.** Remaining part pages → 301 redirect to their
   category guide. On GitHub Pages there is no server config, so use a
   `<meta http-equiv="refresh">` + canonical to the category guide, or
   remove the file and let the 404 page link to the guide. Decide per page
   after checking Search Console data — never bulk-delete without it.
4. **Fix the template for anything that stays.** Different H2s per page,
   no shared numbered sections 1–5, no boilerplate FAQ copied across pages.
5. **Update the sitemap** (remove redirected URLs, set the 10 guides'
   `lastmod` to the rewrite date) and resubmit in Search Console.

## Next step (needs the site owner)

- Get Search Console numbers per UG URL (clicks + impressions, last 28 days)
  and mark keep / merge / redirect for each of the 100 pages.
- Do **one category first** (e.g. Fat Loss, 13 pages) as a test, wait 3–4
  weeks, check whether the new guide ranks — then repeat for the other nine.
- Estimated effort: 1 category guide rewrite ≈ 1–2 days of writing;
  10 categories ≈ 2–3 weeks. Do not attempt all 100 pages at once.

## Supplements test — DONE (1 December 2026, PR #2)
- Consolidated guide created: `blog/ultimate-guide-supplements.html` (protein, creatine, caffeine, omega-3, hierarchy — with links to the 5 part pages).
- 5 part pages (part-1, part-61, part-8, part-85, part-92) now canonical + meta-refresh to the guide; removed from sitemap.
- Wait 3-4 weeks, check Search Console for the new guide, then repeat for the next category (Fat Loss, 13 pages).
