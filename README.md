# Wealthfolio Fund Metadata Enricher

Standalone Wealthfolio addon for reviewing and applying FundFacts metadata to
assets found in activity history, including fully closed positions.

Provider alternatives and evaluation criteria for FundFacts coverage gaps are
documented in [`docs/provider-alternatives.md`](docs/provider-alternatives.md).

## Phase 1

- Discovers assets referenced by all activities.
- Includes closed positions.
- Hides holdings explicitly classified as non-funds while keeping unclassified
  assets as review candidates.
- Prioritizes assets that have not been successfully enriched.
- Stores asset-scoped successful-application markers separately from the
  provider response cache.
- Requires explicit opt-in before selecting previously enriched assets.
- Loads the current profile for each asset.
- Shows valid, invalid, and missing ISIN states.
- Limits provider selection to five unique valid ISIN assets.
- Uses brokered FundFacts network requests and secret storage.
- Caches normalized successful responses by ISIN.
- Supports explicit name replacement and Notes merge.
- Reports provider and profile updates per asset.
- Uses EODHD as a fallback only when FundFacts confirms no coverage.
- Maps provider values to Wealthfolio taxonomy proposals for manual application.
- Shows exact key, label, and weight in preview and generated Notes.
- Stores the exact FundFacts JSON in addon storage and a namespaced copy in
  Wealthfolio asset `providerConfig`, so cached data remains available after
  the addon is uninstalled and reinstalled.
- Shows cache availability, last fetch time, and expiry for every fund.
- Uses cached JSON by default and provides an explicit force-download action.

## Development

```bash
npm install
npm test
npm run build
npm run bundle
```

The bundle command creates
`wealthfolio-fund-metadata-enricher.zip`. The ZIP has `manifest.json`,
`addon.js`, and `README.md` at its root, matching Wealthfolio addon installation
requirements.

Use the asset named `wealthfolio-fund-metadata-enricher.zip` from the
[latest GitHub Release](https://github.com/diamant-x/wealthfolio-fund-metadata-enricher/releases).
Do not download or upload the outer ZIP produced by GitHub Actions. GitHub
Actions artifacts are build diagnostics and are always wrapped in an additional
artifact ZIP.

## Provider Security

- Store the FundFacts API key with `ctx.api.secrets.set`.
- Store the optional EODHD key with `eodhd-api-key`.
- Inject it with the brokered network API.
- Do not store the key in addon storage, logs, cache, Notes, or source.
- Do not retry 401, 429, host approval, quota, or offline failures.
- Never silently replace populated names or Notes.

EODHD uses a query-token API. Its token is read from addon-scoped secret storage
immediately before constructing the brokered request and is never persisted in
the cache, logs, or Notes.

Wealthfolio addon-scoped storage is cleared on uninstall. The durable raw cache
is therefore stored as:

```text
providerConfig.wealthfolioFundMetadataEnricher.fundFactsCache
```

Updates merge this namespace into the existing provider configuration and
preserve the rest of the asset profile.

## Scope

This addon does not change Renta 4 or DeGiro import behavior. It does not claim
or write native Wealthfolio taxonomy assignments. FundFacts factsheet branding
is not treated as a fund or issuer logo.
