# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static Bulgarian-language site, "Прием след 7-ми клас във Варна": schools in Varna that admit after 7th grade, their minimum admission scores (бал), and an approximate score calculator. No framework, no build step, no runtime dependencies.

`ANALIZ.md` is the review (in Bulgarian) that drove the current version: bug list, the legal formula (Наредба № 10, чл. 57–59), and improvement proposals.

## Hosting

GitHub repo `vladimirborisov83/varna-priem-7-klas` (public), live at https://varna.gimnazii.eu/ (custom domain set in the repo's Pages settings; DNS at SuperHosting.bg: CNAME `varna` → `vladimirborisov83.github.io`; the old github.io URL redirects there). `gh` lives at `C:\Program Files\GitHub CLI\gh.exe` (not on the bash PATH).

Two branches, two sites. Both run the tests first and assemble files with `site/tools/build.mjs` (only the public parts of `site/`; it adds `?v=<version>` to the CSS, JS and module imports so browsers never mix cached files from two versions).
- `staging` → https://staging.gimnazii.eu/ (`.github/workflows/staging.yml`). Force-pushes the build to branch `gh-pages` of the separate repo `varna-priem-7-klas-staging` (Pages allows one site per repo) using the deploy key in secret `STAGING_DEPLOY_KEY`, which can write only there. The build drops GoatCounter and adds noindex, robots.txt, a "Тестова версия" banner and the CNAME. DNS: CNAME `staging` → `vladimirborisov83.github.io`.
- `main` → the live site (`.github/workflows/pages.yml`). Each deploy gets a date version (`v2026.12.15`, a second one that day `v2026.12.15.2`), shown in the footer, and becomes a git tag + GitHub Release with generated notes.
- Contributors other than the owner (vladimirborisov83) work only on `staging` (or a branch merged into it): `git pull` before starting, push to `staging`, check https://staging.gimnazii.eu/, then open a PR to `main`. Never push to or merge into `main` yourself, and never change workflows, secrets or Pages settings – only the owner releases.
- Workflow: commit to `staging`, push, check staging, then merge into `main` (a PR runs `.github/workflows/test.yml`). Pushing either branch publishes – treat both as outward-facing; pushing `main` releases to users. Roll back with `git revert` on `main`.

## Layout

- `site/` – **the current version**. Work here unless told otherwise. See `site/README.md` for the data-update workflow.
- `archive/` – the older single-file versions (`index.html`, `index.2.html`, `index_reordered.html`) and the original full-size photos they use. Kept for reference and as the image source; don't edit the old pages.

## Commands (run in `site/`)

- `npm test` – `node --test`, no packages to install. Single file: `node --test tests/calc.test.js`. Single test: `node --test --test-name-pattern="ВТГ"`.
- `npm start` – serves on :8000 via `npx serve`. The page `fetch()`es `data/schools.json` and uses ES modules, so it **does not work from `file://`**; use a server (or VS Code Live Server).
- `pwsh tools/optimize-images.ps1 -Source ../archive -Destination images -Quality 72` – regenerates `images/<name>-600.jpg` / `-1200.jpg` from originals (System.Drawing; no Python/ImageMagick on this machine).

## Architecture (`site/`)

- `data/schools.json` is the single source of truth: `meta` (update date, score year/round, sources), `types` (fixed ids + labels), `schools`. Each school has `classes` (one line each: readable `name`, `code`/`officialName` from the РУО – Варна 1st-ranking report of 14.07.2026, `minScore`, `maxScore`); the school's `minScores` range is derived from them in `prepareData` (a stored `minScores` next to `classes` is an error). Each class also has its 2026/2027 formula with a `source` URL: `weights` + `certificateSubjects`, or `aptitudeExam: true` for arts/dance classes with an aptitude exam (a test requires one of these for every class). They come from the schools' own admission pages, the РУО order, or the ЦКО – Варна guide (cko-varna.bg) – not from the РУО ranking report; recheck them each year. Sports and arts schools have no classes (`aptitudeExam`).
- `places` per class = „Брой ученици“ in the план-прием (ЦКО – Варна guide, `meta.places`; МГ cross-checked with the РУО order). One entry in `classes` is one ranking code, **not** one real class: 52 places are 2 classes, 13 are half a class shared with another specialty (`classGroups`; classes have 26 places, 24 in Четвърта езикова). So never show `classes.length` as the number of паралелки – use places and `schoolGroups`. Pinned in a test; update yearly.
- `specialties` is derived from the class names (`programNames`); store it only for schools without `classes` (both together is an error). `description` is a hand-written sentence naming the school's profiles/specialties – recheck it when classes change; `admission` only for something special (e.g. an aptitude exam), otherwise omit. The glossary (`#glossary`) is static HTML.
- Wording: "1. етап на класиране" (not "1. класиране"), "близо до минимума", and name the year instead of "миналогодишен". Don't call classes "най-силна/най-достъпна" in visible text.
- The ranges are pinned in the test "паралелките отговарят на справката на РУО" – update it with the data for a new year.
- Earlier years: each school's `history` (`[{year, classes}]`, classes with that year's names/codes) shown in the details window as the "Минимален бал по години" chart (`yearChart` in app.js, scale from `chartScale`; a floating bar from the lowest to the highest class minimum, or a dot when they are equal, with the numbers on it and hidden text for screen readers) plus a collapsible table per year; each year needs an entry in `meta.history` (round + report url). 2022–2025 come from Wayback Machine copies of the old ruo-varna.bg reports (the 2022 report has no school codes; they were matched by school name). Vocational specialties were renamed and recoded in 2026, so old classes are deliberately not linked to current ones. Pinned in the test "предходните години отговарят на архивните справки на РУО". For a new year, move the current classes into `history`.
- Addresses: optional `address` + required `addressSource` (page url) per school, taken from the schools' own sites (2026-12); shown on the card and in the dialog with a Google Maps search link (`mapsUrl`: name + address, since some addresses lack a house number). ЕГ „Йоан Екзарх“ publishes none – the dialog says so; a test pins that only `yoan` is missing.
- "Частни училища" (`#private`, `js/private.js`): top-level `privateSchools` in schools.json, data from the schools' own admission pages (`schoolYear` = the year it describes, `checked` = when it was verified). Kept apart from `schools`: no minimum scores or calculator. `image` + `imageCredit` is the school's own logo from its site, on white 16:9 – logos for all, no photos (owner's decision; three of the sites have no photo that surely shows the school). **No fees** (owner's decision; validation rejects a fee field). Neutral: same fields for all, alphabetical. ЧСУ „Монтесори Варна“ is left out on purpose – its published plan admits only to grades 1 and 5. Recheck yearly.
- "Важни дати" (`#dates`, `js/dates.js`): top-level `calendar` in schools.json – `{year, title, sources, events}`, each event `{start, end?|until?, time?, title, group (nvo|aptitude|admission|special), note?, source}`, validated by `prepareCalendar`. 2027 dates come from the MON orders РД09-3339/3340/3341 of 31.08.2026 (РД09-3339 moved NVO to 18 and 21 June, superseding the earlier school-time order). The next event is highlighted, past ones dimmed (local date). Pinned in `tests/dates.test.js`; replace the calendar each year.
- "Добави в календара": `.ics` files (`js/ics.js`, pure) for all dates, each group and each event. They are generated, never committed: `tools/build.mjs` writes `calendar/` on deploy, `npm start` runs `tools/calendar.mjs` first (with another local server run it yourself). Real files rather than blobs, because iPhones open those directly in the calendar. The event `id` (and the UID) is a hash of group + title, so renaming an event creates a new calendar entry.
- "НВО от предишни години" (`#exams`, `js/exams.js`): top-level `exams` in schools.json, validated by `prepareExams`; links to the MON PDFs (test + answers). `minutes` is the first part only. Call these exams НВО, not „матури“ (that is the 12th-grade exam).
- `js/calc.js`, `js/schools.js`, `js/chances.js`, `js/exams.js` and `js/dates.js` are pure (no DOM) so tests import them directly; `js/app.js` is all DOM/UI. Keep that split.
- "Къде да кандидатствам?" (`#chances`, `js/chances.js`): the student enters НВО + diploma grades (13 fixed subjects, `DIPLOMA_SUBJECTS`; a test requires a field for every `certificateSubjects` name) and every class is scored by its own formula against its current `minScore` (±`EDGE_MARGIN` = близо). "Над" drops to "близо" if the same class (matched by code, leading zeros ignored) had a higher minimum in an earlier year. Ticked classes form an orderable "Моите желания" list; inputs and ticks are kept in localStorage (`varna-chances-v1`).
- `prepareData()` validates the JSON (unknown type, duplicate id, min > max, invalid weights) and throws – tests run it against the real file.
- Score text shown to users is generated from `minScores` (`scoreSummary`), never stored as prose – don't reintroduce duplicated text.
- Calculator: total = НВО БЕЛ × w + НВО мат × w + points for two certificate grades (6→50, 5→39, 4→26, 3→15); weights limited to 2+2, 3+1, 1+3 (max 500). Schools with `aptitudeExam` get a notice instead of a number. Weights and certificate-subject labels are set automatically by `formulaDefaults` (schools.js): from the selected class, else the school's common formula, else (mixed) the most common one with a hint listing the variants.
- Theme: `data-theme` on `<html>`, set by the inline script in `<head>` (saved choice `varna-theme`, else the device) and by `setupTheme()`; choosing the device's own theme clears the saved choice. Dark colours live only in `:root[data-theme="dark"]` – no `prefers-color-scheme` in CSS.
- Font: Sofia Sans, self-hosted in `fonts/` (OFL; Cyrillic + Latin subsets) – never load it from Google. Icons: Lucide (ISC) `<symbol>`s at the top of `index.html`, used through `icon(name)`; the symbol of a school type is `i-<type id>`.
- Each school type has a colour (`--math`, `--language` …, class `type-<id>`), always together with icon and label; a new type needs a colour in both themes and an icon.
- Header: two action links and a countdown (`countdown` in dates.js: next compulsory НВО exam, then admission dates, then hidden).
- School filters: search, type chips (`types[].plural` is the chip label) and a "минимален бал до" slider (`filterSchools` `maxScore`: at least one class with a minimum up to it; the rightmost position means no limit; aptitude-exam schools drop out and the results line says so).
- On phones (≤600px) school cards are compact (CSS only): small photo, name, score, type; the whole card is the "Повече информация" button, the rest is in the dialog.
- The main menu (`#site-nav`) is sticky and must stay visible while scrolling; every link must be visible without sideways scrolling (user's request): short labels (`.nav-short`) below 1060px, two rows (4 + 4) below 860px – check from 320px up when adding a link. `trackSection()` marks the current section with `aria-current`; `scroll-padding-top` on `html` keeps headings clear of it.
- Details window is a native `<dialog>`; deep link `#school-<id>`, parsed with `parseSchoolHash` (tolerates malformed URI).
- Analytics: GoatCounter (`vborisov.goatcounter.com`, no cookies, script in `index.html`; it ignores localhost). `track(path, title)` in app.js sends anonymous events only: `school/<id>`, `calc/<school>[/<class>]`, `chances/show`, `wish/<key>`. Never send grades, НВО or scores; the footer promises that input stays in the browser.
- All DOM text goes through `textContent` (the `el()` helper) – no `innerHTML`.

## Conventions

- All user-visible text is Bulgarian; numbers use a decimal comma (`formatPoints`, Intl `bg-BG`). Score inputs are `type="text" inputmode="decimal"` and accept `,` or `.`.
- A test rejects words mixing Latin and Cyrillic letters (an easy typo); keep it passing.
- Keep the disclaimers: unofficial site, scores are approximate, check РУО – Варна.
- Image names: lowercase, referenced in JSON without size/extension. A photo that isn't the user's own needs `imageCredit` (author + source url; license + licenseUrl for Commons photos), shown under it in the dialog. Photos come from Wikimedia Commons or, by the user's choice, from the schools' own websites (credited "сайт на училището" with the page url; remove on request). Never use photos with another site's watermark. Prefer the building over photos where students are recognisable, and a view that shows most of the school rather than only the entrance (crop to about 16:9, the ratio used on the cards and in the dialog).
