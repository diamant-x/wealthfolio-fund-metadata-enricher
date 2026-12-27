import { describe, expect, it } from 'vitest';
import {
  filterInventoryRows,
  isSelectableInventoryAsset,
  shouldUseCachedFundFacts,
  sortInventoryRows,
  validateSelection,
} from '../src/inventory-state';
import type { InventoryAsset } from '../src/types';

function row(
  assetId: string,
  overrides: Partial<InventoryAsset> = {},
): InventoryAsset {
  return {
    assetId,
    profileAvailable: true,
    name: assetId,
    displayCode: assetId,
    isin: 'IE00B4L5Y983',
    isinStatus: 'valid',
    currency: 'EUR',
    quoteMode: 'MARKET',
    kind: 'INVESTMENT',
    notes: null,
    positionStatus: 'open',
    hasNotes: false,
    candidateKind: 'fund',
    nativeClassification: {
      key: 'FUND',
      name: 'Fund',
      taxonomyId: 'instrument_type',
    },
    excludedReason: null,
    enrichmentState: 'not-enriched',
    enrichmentAppliedAt: null,
    enrichmentAppliedFields: [],
    sourceHint: 'activity',
    providerStatus: 'none',
    cacheProvider: null,
    lastFetchedAt: null,
    cacheExpiresAt: null,
    lastAppliedAt: null,
    ...overrides,
  };
}

describe('inventory visibility and selection', () => {
  it('uses cache by default and bypasses it for explicit force refresh', () => {
    const cached = row('cached', { providerStatus: 'cached' });
    expect(shouldUseCachedFundFacts(cached, false)).toBe(true);
    expect(shouldUseCachedFundFacts(cached, true)).toBe(false);
  });

  it('hides enriched assets until explicitly included', () => {
    const rows = [
      row('missing'),
      row('enriched', { enrichmentState: 'enriched' }),
    ];
    expect(filterInventoryRows(rows, 'actionable', false, false).map((item) => item.assetId))
      .toEqual(['missing']);
    expect(filterInventoryRows(rows, 'actionable', true, false).map((item) => item.assetId))
      .toEqual(['missing', 'enriched']);
  });

  it('hides classified non-funds from the default list', () => {
    const rows = [
      row('fund'),
      row('stock', {
        candidateKind: 'non-fund',
        nativeClassification: {
          key: 'STOCK',
          name: 'Stock',
          taxonomyId: 'instrument_type',
        },
      }),
    ];
    expect(filterInventoryRows(rows, 'actionable', false, false).map((item) => item.assetId))
      .toEqual(['fund']);
    expect(filterInventoryRows(rows, 'all', false, true).map((item) => item.assetId))
      .toEqual(['fund', 'stock']);
  });

  it('sorts missing, review, and enriched work in priority order', () => {
    const sorted = sortInventoryRows([
      row('enriched', { enrichmentState: 'enriched' }),
      row('review', { enrichmentState: 'needs-review' }),
      row('missing-closed', { positionStatus: 'closed' }),
      row('missing-open'),
    ]);
    expect(sorted.map((item) => item.assetId)).toEqual([
      'missing-open',
      'missing-closed',
      'review',
      'enriched',
    ]);
  });

  it('does not select enriched assets by default', () => {
    const enriched = row('enriched', { enrichmentState: 'enriched' });
    expect(isSelectableInventoryAsset(enriched, false)).toBe(false);
    expect(isSelectableInventoryAsset(enriched, true)).toBe(true);
  });

  it('never selects classified non-funds even with enriched opt-in', () => {
    const stock = row('stock', { candidateKind: 'non-fund' });
    expect(isSelectableInventoryAsset(stock, true)).toBe(false);
  });

  it('validates deduplicated selected IDs against current eligibility', () => {
    const rows = [row('a'), row('b')];
    expect(validateSelection(['a', 'a', 'b'], rows, false).map((item) => item.assetId))
      .toEqual(['a', 'b']);
  });

  it('rejects hidden or ineligible selections', () => {
    const rows = [row('a'), row('stock', { candidateKind: 'non-fund' })];
    expect(() => validateSelection(['stock'], rows, true))
      .toThrow('hidden or ineligible');
  });

  it('rejects more than five unique assets', () => {
    const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => row(id));
    expect(() => validateSelection(rows.map((item) => item.assetId), rows, false))
      .toThrow('At most 5');
  });
});
