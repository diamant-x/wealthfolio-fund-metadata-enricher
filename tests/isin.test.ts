import { describe, expect, it } from 'vitest';
import { extractIsin, isValidIsin, normalizeIsin } from '../src/isin';

describe('ISIN helpers', () => {
  it('normalizes uppercase ISIN values', () => {
    expect(normalizeIsin('  ie00b4l5y983 ')).toBe('IE00B4L5Y983');
  });

  it('accepts a known valid ISIN', () => {
    expect(isValidIsin('IE00B4L5Y983')).toBe(true);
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
});
