# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-03 · Never put CJK or any non-English text in lib/site-config.json brandName (or any attribute-only string such as manifest name/short_name): it replicates invisibly site-wide into SiteChrome aria-label, og:site_name, JSON-LD — why: Owner request orq_rw6afzq167 / QA qa-11uxhxd: 261 CJK chars in 45 hidden-attribute runs came from one bilingual brandName; fixed by making brandName plain "Citation Generator (APA/MLA)" (shortBrand cuts at " — ", so the visible wordmark stayed byte-identical). (from run_522c3921-cc2)

## Product decisions
- 2026-12-03 · Maker chose build: On the citation tool (route-1 /): (1) the browser-storage reference list is keyed by source identity (DOI/ISBN/URL); regenerating the same source in another sty — why: QA run run_b0122637-f10 blocked with one defect that sits entirely in the built tool component's list logic: QA replayed it on the preview (generate 'Reading in public' in APA 7, regenerate in MLA 9 → 4 [data-ref-entry] elements instead of (from run_b0122637-f10)
- 2026-12-03 · The reference list is keyed by source identity (DOI/ISBN/URL): regenerating the same source in another style updates the existing entry's style fields in place, never appends; exported BibTeX must carry unique entry keys — why: QA run_b0122637-f10 blocked launch: regenerating 'Reading in public' in MLA after APA produced a doubled list entry and a .bib with duplicate @article{smith2020} keys, which BibTeX rejects; the delivered-vs-promised check marked the paste-ready promise and the (from run_b0122637-f10)
- 2026-12-03 · Maker chose build: On the citation generator tool (route-1 / home), a first-time visitor can paste a URL, DOI, ISBN or partial title alone, press the one generate button, and get — why: QA blocked ver_3a23430b-c7c with 9 blockers that all sit in the built tool component, not in any plan or copy decision: the generate gate checks title before running the lookup the PRD promises (P23, D01, D07(1)); Export has no Blob/anchor (from run_3a23430b-c7c-infra-qa)
- 2026-12-03 · Every route renders "Content last updated <time>" in the footer smallprint from the route's lastModified (strategy commits show_last_updated). — why: The build check's content-freshness key blocked the version until this rendered on /, /contact/, /privacy/ and /terms/. (from run_3a23430b-c7c)
- 2026-12-03 · Backend policy: /api/_site/events answers 204 even when D1 storage fails; /api/_site/contact answers 503 storage_unavailable. Two separate D1 databases, one bound as DB per environment in wrangler.toml. — why: Analytics must never fail a page; contact honesty does. Separate DBs keep QA's test rows out of visitor data. (from run_3a23430b-c7c)
- 2026-12-03 · Tool reality (long copy rewritten to this): paste URL/DOI/ISBN/title → Crossref (DOI + title search) / Open Library (ISBN) lookup; fields labelled found / assumed / "you typed" in a "Where each field came from" panel; ti — why: QA's copy-fact check reads the page copy against what the tool actually does; the draft was written before the engine existed. (from run_3a23430b-c7c)

## Open issues
_(none yet)_

## Lessons
- 2026-12-03 · Production release precondition: worker.mjs must redirect its own *.workers.dev host to the site's domain in production — workersDevRedirectFor(requestUrl, env) sits beside httpsRedirectFor and is checked FIRST in fetch( — why: Release run_ecceb537-1d1 refused go-live because worker.mjs only upgraded http→https and nothing redirected workers.dev hosts; a later refactor that drops the function or reorders the checks (https check first) re-breaks the precondition, and a redirect added  (from run_faf438fe-cc6)
- 2026-12-03 · Adding a content page on this site: (1) every route needs a native component registered in components/native/registry.tsx — PageRenderer throws native_route_missing otherwise; (2) guide layout classes (hero/styles-sectio — why: The /how-to-cite/website/ build (run_522c3921) hit all three: copy agent's second CTA href was /apa-citation-generator/ (would 404 and fail page-links), and the guide needed a new registry entry plus its own site.css additions to reuse the home section system. (from run_c570e891-eb4)
- 2026-12-03 · Leftover CJK in source is dead code, not a defect: lib/content.ts comments + evidence-marker regexes, lib/site-config.ts LANGUAGE_LABELS (only read for locales entries; locales is []), not-found.tsx zh/ja dicts (language — why: Grep-level source sweeps flag these every round; translating them would touch visible copy and template logic the site never renders. (from run_522c3921-cc2)
- 2026-12-03 · CitationWorkbench.onGenerate must run the identifier lookup before any field validation: a pasted DOI/URL/ISBN alone starts the Crossref/Open Library lookup, and a title is required only when the lookup returns none. Als — why: QA run_3a23430b-c7c blocked the version: the title-first gate refused every pasted identifier before lookup (zero network requests), and Export saved no file in Chromium or WebKit. Both were build defects, not plan gaps. (from run_3a23430b-c7c-infra-qa)
- 2026-12-03 · Hydration takes ~1.5s after networkidle before programmatic fills stick in Playwright; scripts must wait, then fill, then press (see .cache/shot7.mjs pattern). — why: Early clicks on the generate button timed out with "element is not enabled" in several turns before this was measured. (from run_3a23430b-c7c)
- 2026-12-03 · The generate button carries readiness as data-ready="true|false", never aria-disabled. — why: The acceptance driver treats an aria-disabled button as not enabled and the press times out; data-ready keeps it pressable while the not-ready look and label still show. (from run_3a23430b-c7c)
