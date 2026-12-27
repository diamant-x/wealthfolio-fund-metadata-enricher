export type CandidateKind = 'fund' | 'non-fund' | 'unknown';
export type EnrichmentState = 'not-enriched' | 'enriched' | 'needs-review';

export interface NativeClassificationSnapshot {
  key: string;
  name: string;
  taxonomyId: string;
}

export interface AssetEnrichmentMarker {
  schemaVersion: 1;
  assetId: string;
  isin: string;
  appliedAt: string;
  appliedFields: string[];
  profileSnapshot: {
    name?: string | null;
    notes?: string | null;
  };
}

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
  candidateKind: CandidateKind;
  nativeClassification: NativeClassificationSnapshot | null;
  excludedReason: string | null;
  enrichmentState: EnrichmentState;
  enrichmentAppliedAt: string | null;
  enrichmentAppliedFields: string[];
  sourceHint: 'activity';
  providerStatus: 'none' | 'cached' | 'fetched' | 'failed';
  cacheProvider: 'FundFacts' | 'EODHD' | null;
  lastFetchedAt: string | null;
  cacheExpiresAt: string | null;
  lastAppliedAt: string | null;
}
