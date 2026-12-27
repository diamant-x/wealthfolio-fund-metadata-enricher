import { describe, expect, it } from 'vitest';
import { normalizeEodhd } from '../src/providers/eodhd/normalize';
import type {
  EodhdFundamentals,
  RawEodhdCacheRecord,
} from '../src/providers/eodhd/types';

const cache: RawEodhdCacheRecord = {
  schemaVersion: 1,
  provider: 'EODHD',
  isin: 'IE00B52VLZ70',
  symbol: 'POLAR',
  exchange: 'EUFUND',
  fetchedAt: '2026-12-27T22:00:00.000Z',
  searchRawJson: '[]',
  fundamentalsRawJson: '{}',
};

describe('EODHD normalization', () => {
  it('maps the posted mutual-fund response into Wealthfolio proposals', () => {
    const fundamentals: EodhdFundamentals = {
      General: {
        Code: 'SWPPX',
        Type: 'FUND',
        Name: 'Schwab S&P 500 Index Fund',
        Exchange: 'NMFQS',
        CurrencyCode: 'USD',
        ISIN: 'IE00B52VLZ70',
        Fund_Summary: 'Tracks a broad US equity index.',
        Fund_Family: 'Charles Schwab',
      },
      MutualFund_Data: {
        Update_Date: '2026-06-30',
        Domicile: 'United States',
        Asset_Allocation: {
          0: { Type: 'Cash', 'Net_%': 0.38104 },
          1: { Type: 'Stock', 'Net_%': 99.6 },
        },
        Sector_Weights: {
          Cyclical: {
            0: { Name: 'Basic Materials', 'Amount_%': 1.78084 },
            1: { Name: 'Financials', 'Amount_%': 20 },
          },
        },
        World_Regions: {
          Americas: {
            0: { Name: 'North America', 'Stocks_%': 99.578 },
          },
        },
      },
    };
    const normalized = normalizeEodhd(fundamentals, cache, 'asset-1');

    expect(normalized).toMatchObject({
      isin: 'IE00B52VLZ70',
      provider: 'EODHD',
      name: 'Schwab S&P 500 Index Fund',
      investmentObjective: 'Tracks a broad US equity index.',
      manager: 'Charles Schwab',
      domicile: 'United States',
      dataAsOf: '2026-06-30',
    });
    expect(normalized.proposedTags.instrument_type[0]).toMatchObject({
      key: 'FUND_MUTUAL',
      label: 'Mutual Fund',
    });
    expect(normalized.proposedTags.risk_category?.[0]).toMatchObject({
      key: 'UNKNOWN',
    });
    expect(normalized.proposedTags.asset_classes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'CASH', weight: 0.38104 }),
        expect.objectContaining({ key: 'EQUITY', weight: 99.6 }),
      ]),
    );
    expect(normalized.proposedTags.industries_gics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: '15', label: 'Materials' }),
        expect.objectContaining({ key: '40', label: 'Financials' }),
      ]),
    );
    expect(normalized.proposedTags.regions[0]).toMatchObject({
      key: 'R20',
      label: 'Americas',
    });
  });
});
