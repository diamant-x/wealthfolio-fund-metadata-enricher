import { describe, expect, it } from 'vitest';
import {
  mapAssetClasses,
  mapIndustries,
  mapInstrumentType,
  mapRegions,
  mapRiskCategory,
} from '../src/taxonomy/map';

describe('Wealthfolio taxonomy mapping', () => {
  it.each([
    ['FUND', 'FUND_MUTUAL'],
    ['ETF', 'ETF'],
    ['BOND', 'DEBT_SECURITY'],
    ['STOCK', 'EQUITY_SECURITY'],
  ])('maps instrument %s to %s', (provider, key) => {
    expect(mapInstrumentType(provider)?.key).toBe(key);
  });

  it('maps risk ratings without inventing EODHD risk', () => {
    expect(mapRiskCategory('low', 2).key).toBe('LOW');
    expect(mapRiskCategory('medium', 4).key).toBe('MEDIUM');
    expect(mapRiskCategory('high', 7).key).toBe('HIGH');
    expect(mapRiskCategory(null, null).key).toBe('UNKNOWN');
  });

  it('maps top-level asset classes and preserves unmapped labels', () => {
    const mapped = mapAssetClasses([
      { label: 'Cash', weight: '0.38%' },
      { label: 'Stock', weight: 99 },
      { label: 'Unclassified Bucket', weight: 1 },
    ]);
    expect(mapped.map((item) => item.key)).toEqual(['CASH', 'EQUITY', null]);
    expect(mapped[0].weight).toBe(0.38);
    expect(mapped[2].mappingStatus).toBe('unmapped');
  });

  it('maps all 11 GICS top-level sectors', () => {
    const names = [
      'Energy',
      'Basic Materials',
      'Industrials',
      'Consumer Discretionary',
      'Consumer Staples',
      'Health Care',
      'Financials',
      'Information Technology',
      'Communication Services',
      'Utilities',
      'Real Estate',
    ];
    expect(mapIndustries(names.map((label) => ({ label, weight: 1 })))
      .map((item) => item.key)).toEqual([
      '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60',
    ]);
  });

  it('maps EODHD region group labels', () => {
    expect(mapRegions([
      { label: 'North America', weight: 99.5 },
      { label: 'Greater Europe', weight: 0.5 },
      { label: 'Global', weight: 100 },
    ]).map((item) => item.key)).toEqual(['R20', 'R10', null]);
  });
});
