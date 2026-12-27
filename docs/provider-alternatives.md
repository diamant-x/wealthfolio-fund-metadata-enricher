# Fund metadata provider alternatives

Research date: 2026-12-27

FundFacts remains the first implemented provider. The alternatives below were
researched as supplements for fund houses it does not cover, including Polar
Capital share class `IE00B52VLZ70`.

## Recommended evaluation priority

## EODHD assessment

EODHD should be considered an optional supplementary or fallback provider, not
a replacement for FundFacts.

### Why it is useful

- Search accepts an ISIN and returns matching listings with code, exchange,
  name, type, currency and sometimes ISIN.
- ETFs and US mutual funds have documented fundamentals data.
- It can provide identity, listing, profile, expense data, holdings and asset,
  sector or regional allocations for some instruments.
- Paid plans provide materially higher request allowances than FundFacts.

### Why it is not parity

- A search plus fundamentals lookup costs 11 API calls.
- The exact Polar Capital share class `IE00B52VLZ70` has not been verified.
- EODHD publicly exposes a different Global Insurance share class, but that does
  not prove coverage of the requested ISIN.
- Its documentation describes mutual-fund fundamentals coverage primarily for
  US mutual funds. European `EUFUND` quote pages do not prove fundamentals
  coverage.
- The reviewed documentation does not establish:
  - SRI/SRRI,
  - SFDR Article,
  - regulatory issuer-document links,
  - share-class domicile as a separate reliable field,
  - per-allocation FundFacts-style `dataAsOf`,
  - complete PRIIPs/KID cost lines.
- EODHD’s logo marketplace is a company-logo API and is not verified for funds
  or managers.

### Request economics

- ISIN search: 1 call.
- Fundamentals: 10 calls.
- Combined lookup: 11 calls before retries.
- Personal-use pricing is not equivalent to commercial distribution rights.

### Suggested implementation approach

Use FundFacts first for European funds. Add EODHD only behind a separate provider
adapter and invoke it as a fallback when FundFacts returns no coverage. Before
doing so, validate a licensed sample response for:

- `IE00B52VLZ70`
- one ETF
- one US mutual fund
- one other European UCITS fund

Map only fields EODHD actually returns and retain provider provenance per field.
Do not label EODHD volatility or generic expense ratio as SRI/SRRI or KID cost
data. Confirm commercial caching, display, attribution and redistribution rights
in writing.

Sources:

- https://eodhd.com/financial-apis/api-limits
- https://eodhd.com/financial-apis/search-api-for-stocks-etfs-mutual-funds
- https://eodhd.com/financial-apis/stock-etfs-fundamental-data-feeds
- https://eodhd.com/pricing
- https://eodhd.com/financial-apis/terms-conditions
- https://eodhd.com/help/commercial
- https://eodhd.com/marketplace/unicornbay/logo/docs

### 1. Morningstar Direct / Investment Details

- Most directly promising documented option.
- Its API accepts an ISIN through `idType=isin`.
- The exact Polar Capital share class is publicly listed by Morningstar.
- A licensed entitlement and a sample response for `IE00B52VLZ70` are still
  required before integration.
- Objective, portfolio, sustainability, risk and document fields depend on the
  contracted package.
- Authentication uses OAuth 2.0 bearer tokens.
- No verified fund or manager-logo endpoint.

Sources:

- https://developer-beta.morningstar.com/investment-details-api
- https://developer-beta.morningstar.com/investment-details-api/request-managed-investments
- https://global.morningstar.com/en-eu/investments/funds/0P0000XZOI/quote?investments=ie

### 2. FE fundinfo

- Advertises secure APIs and file feeds for fund reference data, documents,
  EMT/EPT/EET and SFDR reporting.
- Fundsquare identifies the exact Polar Capital share class and issuer, but a
  public listing does not prove contracted API coverage.
- ISIN lookup syntax, field schema, authentication and redistribution limits
  must be confirmed in a sandbox.
- Licensed and modular; pricing requires a quote.
- No verified logo endpoint.

Sources:

- https://www.fefundinfo.com/products/institutions/data-feeds
- https://www.fefundinfo.com/products/institutions/document-feeds
- https://www.fefundinfo.com/products/institutions/data-feeds/technology-providers
- https://www.fundsquare.net/security/summary?idInstr=435181

### 3. Finnhub

- Documents mutual-fund profile and EET APIs with ISIN-capable lookup in its
  client reference.
- Coverage for `IE00B52VLZ70` is not verified.
- Objective, domicile, costs, risk, SFDR and as-of field completeness require a
  response sample.
- International-fund access and redistribution rights require confirmation.
- Uses API-key authentication.
- No verified fund-logo endpoint.

Sources:

- https://finnhub.io/docs/api/mutual-fund-profile
- https://finnhub.io/docs/api/mutual-fund-eet
- https://docs.rs/finnhub/latest/finnhub/endpoints/mutual_fund/struct.MutualFundEndpoints.html

### 4. LSEG Lipper

- Licensed institutional provider with funds profiles, allocations, risk,
  TER and fee datasets.
- ISIN appears in Lipper search capabilities, but direct ISIN lookup for this
  share class through the Funds API was not verified.
- API field coverage, SFDR, dated values and licensing require confirmation.
- No verified fund-logo endpoint.

Sources:

- https://developers.lseg.com/en/api-catalog/refinitiv-data-platform/lipper-funds-API
- https://www.lseg.com/content/dam/data-analytics/en_us/documents/fact-sheets/lseg-lipper-global-data-feed-factsheet.pdf

## Polar Capital validation references

- The official Polar Capital Global Insurance Fund page describes the strategy
  and reports SFDR Article 8.
- A February 2026 KIID for `IE00B52VLZ70` reports 1.32% ongoing charges.
- These values are share-class and date-specific and must not be treated as a
  generic Polar Capital fund record.

Sources:

- https://www.polarcapital.co.uk/gg/professional/Our-Funds/Global-Insurance/
- https://www.polarcapital.co.uk/static//documents/Global_Insurance_Fund_Overview_-_Q1_2025.pdf
- https://dl.avl-investmentfonds.de/fds/IE00B52VLZ70-KID-EN-20260218.pdf

## Integration gate

Do not add scraping adapters. Before integrating another provider:

1. Obtain a sample response for `IE00B52VLZ70`.
2. Verify ISIN lookup syntax and coverage.
3. Confirm objective, manager, domicile, category, risk, SFDR, costs and data
   as-of fields.
4. Confirm caching, display, attribution and redistribution rights.
5. Confirm API host allowlisting and secret authentication compatibility.
6. Implement it as a separate provider adapter behind the normalized record.
7. Keep provider selection explicit and do not overwrite populated profile data
   without review.
