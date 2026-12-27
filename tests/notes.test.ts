import { describe, expect, it } from 'vitest';
import {
  buildGeneratedNotes,
  GENERATED_NOTES_END,
  GENERATED_NOTES_START,
  mergeGeneratedNotes,
} from '../src/notes';

describe('generated Notes merging', () => {
  it('includes exact Wealthfolio taxonomy keys and weights', () => {
    const notes = buildGeneratedNotes({
      objective: 'Track an index',
      issuer: 'Example manager',
      domicile: 'Ireland',
      profileCategory: 'Global Equity',
      riskBand: 'high',
      regionFocus: 'Global',
      sectorTilt: 'Broad',
      sfdrArticle: null,
      dataAsOf: '2026-01-01',
      isin: 'IE00B4L5Y983',
      enrichedAt: '2026-01-02T00:00:00Z',
      provider: 'EODHD',
      proposedTags: {
        instrument_type: [{
          taxonomyId: 'instrument_type',
          key: 'FUND_MUTUAL',
          label: 'Mutual Fund',
          rawLabel: 'FUND',
          mappingStatus: 'mapped',
          source: 'eodhd',
          nativeWriteSupported: false,
        }],
        risk_category: [{
          taxonomyId: 'risk_category',
          key: 'HIGH',
          label: 'High',
          rawLabel: '7',
          mappingStatus: 'mapped',
          source: 'fundfacts',
          nativeWriteSupported: false,
        }],
        asset_classes: [{
          taxonomyId: 'asset_classes',
          key: 'EQUITY',
          label: 'Equity',
          rawLabel: 'Stock',
          weight: 99,
          mappingStatus: 'mapped',
          source: 'eodhd',
          nativeWriteSupported: false,
        }],
        industries_gics: [],
        regions: [],
      },
    });

    expect(notes).toContain('Instrument Type:');
    expect(notes).toContain('Mutual Fund [FUND_MUTUAL]');
    expect(notes).toContain('Risk Category:');
    expect(notes).toContain('High [HIGH]');
    expect(notes).toContain('Equity [EQUITY] — 99%');
    expect(notes).toContain('Source: generated from EODHD');
  });
  it('preserves user-authored text', () => {
    const result = mergeGeneratedNotes('My private note', 'Generated text');
    expect(result.startsWith('My private note')).toBe(true);
    expect(result).toContain(GENERATED_NOTES_START);
    expect(result).toContain(GENERATED_NOTES_END);
  });

  it('replaces an existing generated block', () => {
    const existing = `User text\n\n${GENERATED_NOTES_START}\nOld\n${GENERATED_NOTES_END}`;
    const result = mergeGeneratedNotes(existing, 'New');
    expect(result).toContain('User text');
    expect(result).not.toContain('Old');
    expect(result).toContain('New');
  });

  it('migrates a legacy FundFacts-generated block', () => {
    const existing = 'User text\n\n[Wealthfolio FundFacts enrichment]\nOld\n[/Wealthfolio FundFacts enrichment]';
    const result = mergeGeneratedNotes(existing, 'New provider data');
    expect(result).toContain('User text');
    expect(result).not.toContain('[Wealthfolio FundFacts enrichment]');
    expect(result).toContain(GENERATED_NOTES_START);
    expect(result).toContain('New provider data');
  });

  it('creates a generated block from empty Notes', () => {
    const result = mergeGeneratedNotes(null, 'Generated text');
    expect(result.startsWith(GENERATED_NOTES_START)).toBe(true);
  });
});
