# Google Rich Results and structured-data validation

## Purpose and validation boundaries

MetaRang uses six distinct validation layers. They answer different questions and must not be reported as interchangeable:

1. **Registry and contract unit tests** validate the project's templates, required fields, types, URL/date constraints, route declarations, and Google feature-policy mappings.
2. **Browser E2E preflight** reads the server-rendered HTML for every configured active locale and indexable route, parses each JSON-LD block, applies the project registry rules, and classifies Google-supported feature types. It also writes a candidate inventory to `schema-validation/google-rich-results-candidates.json` and `.md`.
3. **Offline Schema.org vocabulary validation** extracts the distinct JSON-LD payloads captured by E2E and checks them against the Schema.org vocabulary bundled with `@schemaorg-rs/wasm`. This is a local baseline validator, not the official Schema.org Validator.
4. **Schema Beacon** applies a separate third-party set of Google-oriented structured-data checks to the generated HTML inputs. It is not Google's own validator.
5. **Official live-page validation** is performed after deployment with Google's Rich Results Test and the official Schema.org Validator against publicly accessible URLs or their extracted JSON-LD.
6. **Optional Google Search Console URL Inspection** reports Google's indexed snapshot for selected URLs. It is not a live test of the latest deployment and may reflect an older crawl.

Google's official help documents URL and code entry in the Rich Results Test web interface; it does not document a supported public API for invoking that validator as a deterministic CI service. The automated preflight in this repository is therefore deliberately **not** called Google's Rich Results Test and must not be presented as an official Google validation result.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run test:schema` | Run registry/SSR contracts and the Google feature eligibility policy tests |
| `npm run test:schema:google` | Run only the Google feature classification and deprecation policy tests |
| `npm run test:schema:e2e` | Build/run the standalone Next.js app locally, then validate rendered JSON-LD across every active mock locale and indexable route |
| `npm run test:schema:offline` | Validate the distinct JSON-LD payloads captured by the E2E run against the bundled Schema.org vocabulary |
| `npm run test:schema:all` | Run the complete sequence: unit/contract tests, browser E2E, then offline Schema.org validation |

The E2E run produces:

- `schema-validation/google-rich-results-candidates.json`
- `schema-validation/google-rich-results-candidates.md`

The CI locale matrix is explicitly pinned to the seven active production locales (`fa,en,ar,ru,zh,ja,tr`). The mock translation API is started with the same list, and the E2E test asserts that its discovered locales exactly match `SCHEMA_EXPECTED_ACTIVE_LOCALES`. This prevents a reduced mock locale list from silently skipping real production locales. If the production active-locale list changes, update the workflow value and keep the mock and expected lists aligned.

For a full local run in Windows PowerShell, set the same locale matrix before invoking the aggregate command:

```powershell
$env:MOCK_ACTIVE_LANGUAGES = "fa,en,ar,ru,zh,ja,tr"
$env:SCHEMA_EXPECTED_ACTIVE_LOCALES = "fa,en,ar,ru,zh,ja,tr"
npm run test:schema:all
```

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

## Automated pre-merge Schema.org vocabulary validation

The PR CI workflow validates the distinct JSON-LD payloads captured from every active mock locale and every indexable route with the local `@schemaorg-rs/wasm` package, using its **`baseline` Schema.org vocabulary profile**. It does not use the package's Google profile because that profile currently treats some recommended or illustrative nested properties as mandatory and therefore does not faithfully match Google's published requirements.

- Local command: `npm run test:schema:offline` (requires the schema E2E artifact first); or run the entire sequence with `npm run test:schema:all`.
- Input artifact: `schema-validation/schemaorg-input.json`
- Reports: `schema-validation/schemaorg-validation-report.json` and `schema-validation/schemaorg-validation-report.md`
- Validation mode: `baseline`; runs Schema.org vocabulary/graph checks only. Google rich-result eligibility is not evaluated in this step.
- Package: `@schemaorg-rs/wasm@0.3.0` (MIT; zero declared runtime dependencies); it currently bundles Schema.org 30.0.
- Network/API credentials: none; validation runs locally through WebAssembly.

The E2E test deduplicates identical rendered JSON-LD objects while retaining the locale/route locations that emitted each payload. The validator processes every distinct object, reports extraction errors, Schema.org vocabulary errors, and vocabulary warnings. Extraction errors and Schema.org vocabulary errors fail this step. Google eligibility is explicitly marked as not evaluated here; it is checked separately by schema-beacon and by the post-deployment official tools described below.

**Why the Google profile is not used as a CI gate:** Google's current Article documentation says there are no required properties for Article markup; `headline`, `image`, `datePublished`, `author`, `dateModified`, and `author.url` are recommended where applicable. Google's LocalBusiness documentation requires the business `name` and `address`; it asks publishers to include as many PostalAddress properties as possible, but does not list `postalCode` as a separate required property. The current `schemaorg-rs` Google profile incorrectly elevates several of these recommendations/example fields to required checks. We therefore do not use that profile to fail CI. `schema-beacon` remains a separate third-party rule check, not an official Google verdict.

**Vocabulary version limitation:** package 0.3.0 reports bundled Schema.org vocabulary 30.0. The upstream release reviewed for this change is 30.1. The report records the bundled version; this check must not be described as validating against the latest upstream vocabulary until the package updates its bundled data or the dependency is upgraded.

**Trust boundary:** this is an independent offline implementation, not the official Schema.org Validator and not Google's Rich Results Test. Its baseline mode checks vocabulary/graph validity only; it does not certify Google rich-result eligibility, replace schema-beacon, or replace post-deployment manual validation of live page content.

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


## Automated post-deploy Google Search Console inspection

The repository also provides a real Google API check for URLs already known to Google's index. This is separate from the mock-backed PR preflight above.

- Command: `npm run test:schema:google:inspection`
- Workflow: `.github/workflows/google-rich-results-inspection.yml`
- Trigger: manual `workflow_dispatch` or weekly schedule (after this workflow is merged into the repository's default branch).
- API: Google Search Console URL Inspection API, read-only scope.
- Reports: `playwright-report/google-search-console-rich-results.json` and `.md`.

### One-time Google and GitHub setup

1. In Google Cloud Console, enable the **Google Search Console API** for a project and create a service account key.
2. Add the service account email as a user with sufficient read access to the exact Search Console property being inspected.
3. In GitHub repository **Settings → Secrets and variables → Actions**, add:
   - Secret `GSC_SERVICE_ACCOUNT_JSON`: the complete service-account JSON key contents.
   - Variable `GSC_SITE_URL`: the exact Search Console property, either an HTTPS URL-prefix property (for example `https://www.example.com/`) or a Domain property (for example `sc-domain:example.com`).
   - Variable `GOOGLE_INSPECTION_URLS`: a JSON array of canonical URLs in that property, for example `["https://www.example.com/en/about","https://www.example.com/fa/news/example"]`.
4. Run **Actions → Google Search Console Rich Results Inspection → Run workflow** once to verify access. The workflow then runs weekly when present on the default branch.

Keep the URL list intentionally small and representative. The script caps a run at 100 URLs, calls the API sequentially, retries transient quota/server errors, and fails the job when Google returns a Rich Results `FAIL` verdict or item-level `ERROR`. Warnings are reported but do not fail the job. A URL with no `richResultsResult` is reported as `NO_RICH_RESULTS_DATA`, not silently treated as valid or invalid.

### Critical API limitation

The URL Inspection API currently returns the **indexed URL version**. It does not expose the live-test operation from the Search Console UI and cannot validate the just-deployed HTML before Google recrawls it. A missing Rich Results payload also does not prove that the page's Schema.org graph is invalid. The report records the last crawl time and links to the Search Console inspection result so stale data can be identified. This is a genuine Google API result, but it is not the Rich Results Test tool's live result and does not guarantee that Google will show a rich result.

Official API references:
- [URL Inspection API — inspect method](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect)
- [URL Inspection result fields, including richResultsResult](https://developers.google.com/webmaster-tools/v1/urlInspection.index/UrlInspectionResult)
- [Google's API quota and usage announcement](https://developers.google.com/search/blog/2022/01/url-inspection-api)
