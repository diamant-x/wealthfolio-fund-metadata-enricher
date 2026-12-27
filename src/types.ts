export interface InventoryAsset {
  assetId: string;
  profileAvailable: boolean;
  name: string;
  displayCode: string | null;
  isin: string | null;
  isinStatus: 'valid' | 'invalid' | 'missing';
  currency: string;
  quoteMode: string;
  kind: string;
  notes: string | null;
  positionStatus: 'open' | 'closed';
  hasNotes: boolean;
  sourceHint: 'activity';
  providerStatus: 'none' | 'cached' | 'fetched' | 'failed';
  lastFetchedAt: string | null;
  lastAppliedAt: string | null;
}
