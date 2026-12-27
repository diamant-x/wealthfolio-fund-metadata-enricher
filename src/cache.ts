import type { HostAPI } from '@wealthfolio/addon-sdk';
import type { NormalizedFundFactsRecord } from './fundfacts/types';
import type {
  AssetEnrichmentMarker,
  NativeClassificationSnapshot,
} from './types';

function key(isin: string): string {
  return `fundfacts-cache:${isin}`;
}

export async function getCachedRecord(
  api: HostAPI,
  isin: string,
): Promise<NormalizedFundFactsRecord | null> {
  const raw = await api.storage.get(key(isin));
  if (!raw) return null;
  try {
    const record = JSON.parse(raw) as NormalizedFundFactsRecord;
    return record.schemaVersion === 1 ? record : null;
  } catch {
    return null;
  }
}

export async function setCachedRecord(
  api: HostAPI,
  record: NormalizedFundFactsRecord,
): Promise<void> {
  await api.storage.set(key(record.isin), JSON.stringify(record));
}

function classificationKey(assetId: string): string {
  return `asset-classification:${assetId}`;
}

function enrichmentKey(assetId: string): string {
  return `asset-enrichment:${assetId}`;
}

export async function getClassificationSnapshot(
  api: HostAPI,
  assetId: string,
): Promise<NativeClassificationSnapshot | null> {
  const raw = await api.storage.get(classificationKey(assetId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as NativeClassificationSnapshot;
    return parsed.key && parsed.name && parsed.taxonomyId ? parsed : null;
  } catch {
    return null;
  }
}

export async function setClassificationSnapshot(
  api: HostAPI,
  assetId: string,
  snapshot: NativeClassificationSnapshot,
): Promise<void> {
  await api.storage.set(classificationKey(assetId), JSON.stringify(snapshot));
}

export async function deleteClassificationSnapshot(
  api: HostAPI,
  assetId: string,
): Promise<void> {
  await api.storage.delete(classificationKey(assetId));
}

export async function getAssetEnrichmentMarker(
  api: HostAPI,
  assetId: string,
): Promise<AssetEnrichmentMarker | null> {
  const raw = await api.storage.get(enrichmentKey(assetId));
  if (!raw) return null;
  try {
    const marker = JSON.parse(raw) as AssetEnrichmentMarker;
    return marker.schemaVersion === 1
      && marker.assetId === assetId
      && Boolean(marker.appliedAt)
      ? marker
      : null;
  } catch {
    return null;
  }
}

export async function setAssetEnrichmentMarker(
  api: HostAPI,
  marker: AssetEnrichmentMarker,
): Promise<void> {
  await api.storage.set(enrichmentKey(marker.assetId), JSON.stringify(marker));
}

export async function loadOrMigrateAssetEnrichmentMarker(
  api: HostAPI,
  assetId: string,
  isin: string | null,
): Promise<AssetEnrichmentMarker | null> {
  const current = await getAssetEnrichmentMarker(api, assetId);
  if (current || !isin) return current;

  const cached = await getCachedRecord(api, isin);
  if (!cached?.appliedAt || cached.assetId !== assetId) return null;

  const migrated: AssetEnrichmentMarker = {
    schemaVersion: 1,
    assetId,
    isin,
    appliedAt: cached.appliedAt,
    appliedFields: [...cached.appliedFields],
    profileSnapshot: {},
  };
  try {
    await setAssetEnrichmentMarker(api, migrated);
  } catch {
    // The valid legacy cache record still represents successful application.
    // Keep inventory loading usable if only marker-key writes are unavailable.
  }
  return migrated;
}
