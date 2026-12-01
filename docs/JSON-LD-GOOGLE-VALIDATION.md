# Google Rich Results and structured-data validation

## Purpose and validation boundaries

MetaRang uses three distinct validation layers. They must not be reported as interchangeable:

1. **Registry and contract tests** validate the project's templates, required fields, types, URL/date constraints, and route declarations.
2. **Browser E2E preflight** reads the actual server-rendered HTML for every active locale and indexable route, parses each JSON-LD block, applies the project registry rules, and classifies Google-supported feature types. It also writes a candidate inventory to `playwright-report/google-rich-results-candidates.json` and `.md`.
3. **Official external validation** is performed with Google's Rich Results Test against publicly accessible deployed URLs, and with Schema.org Validator for general Schema.org vocabulary/graph validation.

Google's official help documents URL and code entry in the Rich Results Test web interface; it does not document a supported public API for invoking that validator as a deterministic CI service. The automated preflight in this repository is therefore deliberately **not** called Google's Rich Results Test and must not be presented as an official Google validation result.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run test:schema` | Run registry/SSR contracts and the Google feature eligibility policy tests |
| `npm run test:schema:google` | Run only the Google feature classification and deprecation policy tests |
| `npm run test:schema:e2e` | Build/run the standalone Next.js app locally, then validate rendered JSON-LD across every active mock locale and indexable route |

The E2E run produces:

- `playwright-report/google-rich-results-candidates.json`
- `playwright-report/google-rich-results-candidates.md`

These files are test artifacts and are not source-of-truth data. The inventory contains local mock-backed route paths, detected Google feature candidates, the policy source, and an explicit pending status for external validation.

## Google-supported feature mapping

The policy file `src/schemas/json-ld/google-rich-results.ts` is reviewed against Google's [structured data gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery). It intentionally lists only features relevant to registered MetaRang templates.

| Google feature | Schema.org type(s) | Registered template(s) |
| --- | --- | --- |
| Article | `Article`, `NewsArticle`, `BlogPosting` | `article`, `article-news` |
| Breadcrumb | `BreadcrumbList` | `breadcrumb`, nested graphs in `citizen-workspace-page` and `whitepaper-page` |
| Event | `Event` | `event` |
| Local business | `LocalBusiness` | `local-business` |
| Organization | `Organization` | `organization`, nested graph in `whitepaper-page` |
| Profile page | `ProfilePage` | `profile-page` |
| Software app | `SoftwareApplication` | `software-application` |
| Video | `VideoObject` | `video-object` |

The presence of a template in the registry does not mean a live route currently emits it. Event and SoftwareApplication are registered templates but are not currently declared by an indexable route in the manifest. The E2E candidate report makes this distinction visible by reporting zero detected pages where applicable.

### Types that are not standalone Google rich-result features

Types such as `AboutPage`, `CollectionPage`, `ContactPage`, `FinancialProduct`, `ItemList`, `Person`, `RealEstateListing`, `Thing`, `WebPage`, and `WebSite` remain useful Schema.org vocabulary, but are not independently listed as rich-result features in Google's current structured-data gallery.

An `ItemList` does not independently create a Google carousel. Google's carousel feature is restricted to supported content types (for example Recipe, Course list, Restaurant, or Movie) and must follow that feature's specific requirements. Do not infer carousel eligibility from an ordinary article/video/list page.

**FAQPage:** Google stopped showing FAQ rich results from May 7, 2026. The Schema.org type remains valid vocabulary, but it must not be counted as a current Google rich-result opportunity. Do not add FAQ markup solely to seek a Google FAQ rich result.

## Official manual validation procedure

Perform this stage after deploying the exact tested commit to a publicly reachable staging or production environment.

1. Open [Google Rich Results Test](https://search.google.com/test/rich-results).
2. Enter a deployed, publicly accessible canonical URL. Prefer URL testing over pasted-code testing because URL testing also exercises Google's fetch/render path. Google's tool accesses the page anonymously and uses the smartphone crawler by default. A page blocked by `robots.txt`, marked `noindex`, behind authentication/firewall, or with inaccessible required resources cannot receive a meaningful URL test. For a local-only build, use the code input with the extracted JSON-LD or expose a temporary test tunnel; code input does not verify Google's ability to fetch the page and its resources.
3. For each detected feature, record the test result and all errors/warnings. Use the generated candidate inventory to choose representative pages.
4. Open [Schema.org Validator](https://validator.schema.org/) and validate the same page or its JSON-LD graph. This checks Schema.org syntax/graph interpretation; it does not determine Google rich-result eligibility.
5. Save the exact tested URL, locale, commit SHA, test date, detected feature, error count, warning count, and evidence (report export or screenshot) in the release/issue record.
6. Re-run after changes to templates, route mappings, canonical URLs, locale handling, or Google policy.

### Minimum representative route set

Use real content IDs that exist in the deployed environment; the following are route patterns, not guaranteed live records:

| Feature | Representative route pattern |
| --- | --- |
| Local business | `/{locale}/` |
| Article | `/{locale}/articles/categories/{category}/{slug}` |
| NewsArticle | `/{locale}/news/categories/{category}/{slug}` |
| Breadcrumb | Any deployed page whose manifest entry declares `breadcrumb`; also inspect nested graph output on whitepaper/workspace pages |
| Profile page | `/{locale}/citizens/{id}` |
| Video | `/{locale}/education/category/{category}/{subcategory}/{videoId}` |
| Organization | `/{locale}/news` or `/{locale}/whitepaper` |

Event and SoftwareApplication should be manually tested only when a real indexable route actually emits those types. Do not use fabricated fixture values as evidence of live eligibility.

### Acceptance criteria

- Registry tests and locale-aware browser preflight pass.
- No invalid JSON-LD, duplicate/undeclared schema output, or missing project-required properties.
- Every detected Google feature candidate is traceable to a documented supported type.
- The official Rich Results Test has no blocking errors for the feature types being targeted. Warnings are reviewed individually and recorded; they are not blindly suppressed.
- Schema.org Validator reports no structural/graph errors.
- The external validation record identifies the exact deployed commit and URL.
- Structured data accurately represents visible page content; no placeholder/fabricated prices, ratings, reviews, people, events, or business details are used.
- The tested page and its essential resources are anonymously accessible to Google's inspection crawler; robots/noindex restrictions are checked separately.
- A successful Rich Results Test means the markup is eligible for consideration; it does not guarantee that Google will display a rich result.

## Policy maintenance

- Re-check the [Google structured data gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery) before releases that modify structured data.
- Re-check Google's [Search documentation updates](https://developers.google.com/search/updates) for feature deprecations and policy changes.
- Update the policy review date and tests when the supported gallery changes.
- Do not automate against undocumented/private Google endpoints or scrape the Rich Results Test UI in CI; those approaches are brittle and are not a supported API contract.
