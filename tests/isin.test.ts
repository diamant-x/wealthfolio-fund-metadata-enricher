import { describe, expect, it } from 'vitest';
import { extractIsin, isValidIsin, normalizeIsin } from '../src/isin';

describe('ISIN helpers', () => {
  it('normalizes uppercase ISIN values', () => {
    expect(normalizeIsin('  ie00b4l5y983 ')).toBe('IE00B4L5Y983');
  });

  it('accepts a known valid ISIN', () => {
    expect(isValidIsin('IE00B4L5Y983')).toBe(true);
  });

  it.each([
    'LU0823414635',
    'IE00B52VLZ70',
    'IE00B4ZJ4188',
  ])('accepts valid ISIN %s regardless of expanded digit length', (isin) => {
    expect(isValidIsin(isin)).toBe(true);
  });

  it('rejects an invalid checksum', () => {
    expect(isValidIsin('IE00B4L5Y984')).toBe(false);
  });

  it('prefers explicit profile metadata', () => {
    expect(extractIsin({ isin: 'IE00B4L5Y983' }, 'VWCE')).toEqual({
      isin: 'IE00B4L5Y983',
      status: 'valid',
    });
  });

  it('falls back to display code', () => {
    expect(extractIsin({ displayCode: 'IE00B4L5Y983' }, null)).toEqual({
      isin: 'IE00B4L5Y983',
      status: 'valid',
    });
  });

  it('reports missing ISIN data', () => {
    expect(extractIsin({}, null)).toEqual({
      isin: null,
      status: 'missing',
    });
  });

  it('extracts an ISIN from activity metadata', () => {
    expect(extractIsin({}, {
      symbol: 'FUND-TICKER',
      metadata: {
        resolvedFund: {
          isin: 'IE00B4L5Y983',
          name: 'Example fund',
        },
      },
    })).toEqual({
      isin: 'IE00B4L5Y983',
      status: 'valid',
    });
  });

  it('extracts an ISIN from nested profile provider config', () => {
    expect(extractIsin({
      providerConfig: {
        manual: {
          identifier: 'IE00B4L5Y983',
        },
      },
    }, null)).toEqual({
      isin: 'IE00B4L5Y983',
      status: 'valid',
    });
  });

  it('prefers a valid resolved ISIN over an invalid symbol', () => {
    expect(extractIsin({
      instrumentSymbol: 'IE00B4L5Y984',
    }, {
      metadata: {
        resolvedFund: {
          isin: 'IE00B4L5Y983',
        },
      },
    })).toEqual({
      isin: 'IE00B4L5Y983',
      status: 'valid',
    });
  });
});
