import { describe, expect, it } from 'vitest';
import { classifyInstrumentType } from '../src/classification';

describe('native instrument classification', () => {
  it.each([
    ['FUND', 'Fund'],
    ['FUND_MUTUAL', 'Mutual Fund'],
    ['ETF', 'ETF'],
    ['ETP', 'Exchange Traded Product'],
  ])('keeps %s eligible', (key, name) => {
    expect(classifyInstrumentType({
      key,
      name,
      taxonomyId: 'instrument_type',
    })).toBe('fund');
  });

  it.each([
    ['STOCK', 'Stock'],
    ['EQUITY', 'Equity'],
    ['BOND', 'Bond'],
    ['CRYPTO', 'Crypto'],
  ])('excludes explicit non-fund type %s', (key, name) => {
    expect(classifyInstrumentType({
      key,
      name,
      taxonomyId: 'instrument_type',
    })).toBe('non-fund');
  });

  it('keeps missing classifications as review candidates', () => {
    expect(classifyInstrumentType(null)).toBe('unknown');
  });
});
