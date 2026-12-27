import type { InventoryAsset } from './types';

export type InventoryFilter =
  | 'actionable'
  | 'all'
  | 'enriched'
  | 'missing-notes'
  | 'missing-profile'
  | 'closed'
  | 'valid-isin'
  | 'invalid-isin'
  | 'failed';

export function filterInventoryRows(
  rows: InventoryAsset[],
  filter: InventoryFilter,
  includeEnriched: boolean,
  showExcluded: boolean,
): InventoryAsset[] {
  return rows.filter((row) => {
    if (row.candidateKind === 'non-fund' && !showExcluded) return false;
    if (row.candidateKind === 'non-fund' && showExcluded && filter !== 'all') {
      return false;
    }
    if (row.enrichmentState === 'enriched' && !includeEnriched) return false;
    if (filter === 'actionable') {
      return includeEnriched || row.enrichmentState !== 'enriched';
    }
    if (filter === 'enriched') return row.enrichmentState === 'enriched';
    if (filter === 'missing-notes') return !row.hasNotes;
    if (filter === 'missing-profile') return !row.profileAvailable;
    if (filter === 'closed') return row.positionStatus === 'closed';
    if (filter === 'valid-isin') return row.isinStatus === 'valid';
    if (filter === 'invalid-isin') {
      return row.isinStatus === 'invalid' || row.isinStatus === 'missing';
    }
    if (filter === 'failed') return row.providerStatus === 'failed';
    return true;
  });
}

export function isSelectableInventoryAsset(
  row: InventoryAsset,
  includeEnriched: boolean,
): boolean {
  return row.isinStatus === 'valid'
    && Boolean(row.isin)
    && row.candidateKind !== 'non-fund'
    && (includeEnriched || row.enrichmentState !== 'enriched');
}

export function shouldUseCachedFundFacts(
  row: InventoryAsset,
  forceRefresh: boolean,
): boolean {
  return row.providerStatus === 'cached' && !forceRefresh;
}

export function sortInventoryRows(rows: InventoryAsset[]): InventoryAsset[] {
  const stateRank = {
    'not-enriched': 0,
    'needs-review': 1,
    enriched: 2,
  } as const;
  return [...rows].sort((left, right) => {
    const stateDifference = stateRank[left.enrichmentState] - stateRank[right.enrichmentState];
    if (stateDifference !== 0) return stateDifference;
    if (left.positionStatus !== right.positionStatus) {
      return left.positionStatus === 'open' ? -1 : 1;
    }
    return left.name.localeCompare(right.name);
  });
}

export function validateSelection(
  selectedAssetIds: string[],
  rows: InventoryAsset[],
  includeEnriched: boolean,
  limit = 5,
): InventoryAsset[] {
  const uniqueIds = [...new Set(selectedAssetIds)];
  if (uniqueIds.length > limit) {
    throw new Error(`At most ${limit} assets may be selected.`);
  }
  const byId = new Map(rows.map((row) => [row.assetId, row]));
  const selectedRows = uniqueIds.flatMap((assetId) => {
    const row = byId.get(assetId);
    return row && isSelectableInventoryAsset(row, includeEnriched) ? [row] : [];
  });
  if (selectedRows.length !== uniqueIds.length) {
    throw new Error('The selection contains a hidden or ineligible asset. Review the selection.');
  }
  return selectedRows;
}
