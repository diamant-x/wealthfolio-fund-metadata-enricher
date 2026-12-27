import { describe, expect, it } from 'vitest';
import { normalizeFundFacts } from '../src/fundfacts/normalize';
import type { FundFactsEnvelope } from '../src/fundfacts/types';

const demoEnvelope: FundFactsEnvelope = {
  isin: 'IE00B4L5Y983',
  name: 'iShares Core MSCI World UCITS ETF',
  demo: true,
  cached: true,
  generatedAt: '2026-12-26T20:32:31.315+00:00',
  expiresAt: '2026-12-27T20:32:31.315Z',
  data: {
    dataAsOf: '2026-12-24',
    structure: 'ETF',
    securityType: 'ETF',
    shareClass: 'Accumulating',
    replication: 'physical',
    benchmarkName: 'MSCI World Index (Net)',
    riskRating: 4,
    sfdrArticle: null,
    investmentObjective: 'The Fund aims to track the MSCI World Index.',
    keyFacts: {
      assetClass: 'Equities',
      subAsset: 'Global Growth Equity',
      currency: 'USD',
      manager: 'ETF',
      holdings: 1,
    },
    sector: [
      { label: 'Information Technology', weight: 28.21 },
    ],
    geography: [
      { label: 'United States', weight: 72.92 },
    ],
    region: [
      { label: 'United States', weight: 72.92 },
    ],
    assetAllocation: [
      { label: 'Equity', weight: 99.83 },
      { label: 'Cash', weight: 0.23 },
    ],
  },
} as FundFactsEnvelope;

describe('FundFacts demo normalization', () => {
  it('maps the published demo payload fields', () => {
    const normalized = normalizeFundFacts(
      demoEnvelope,
      'asset-1',
      '2026-12-27T10:00:00.000Z',
    );

    expect(normalized).toMatchObject({
      isin: 'IE00B4L5Y983',
      assetId: 'asset-1',
      fetchedAt: '2026-12-27T10:00:00.000Z',
      demo: true,
      cached: true,
      dataAsOf: '2026-12-24',
      name: 'iShares Core MSCI World UCITS ETF',
      issuer: null,
      manager: 'ETF',
      fundCurrency: 'USD',
      holdingsCount: 1,
      structure: 'ETF',
      securityType: 'ETF',
      shareClass: 'Accumulating',
      replication: 'physical',
      assetClass: 'Equities',
      subAsset: 'Global Growth Equity',
      benchmarkName: 'MSCI World Index (Net)',
      riskRating: 4,
      sfdrArticle: null,
      generatedAt: '2026-12-26T20:32:31.315+00:00',
      keyFacts: demoEnvelope.data?.keyFacts,
    });
    expect(normalized.proposedTags.instrument_type[0]).toMatchObject({
      key: 'ETF',
      label: 'ETF',
    });
    expect(normalized.proposedTags.asset_classes[0]).toMatchObject({
      key: 'EQUITY',
    });
  });
});
