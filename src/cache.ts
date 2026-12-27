import type { Asset, HostAPI } from '@wealthfolio/addon-sdk';
import { normalizeFundFacts } from './fundfacts/normalize';
import type {
  NormalizedFundFactsRecord,
  RawFundFactsCacheRecord,
} from './fundfacts/types';
import { mergeAssetProfileUpdate } from './profile-update';
import type {
  AssetEnrichmentMarker,
  NativeClassificationSnapshot,
} from './types';
import { normalizeEodhd } from './providers/eodhd/normalize';
import type {
  EodhdFundamentals,
  RawEodhdCacheRecord,
} from './providers/eodhd/types';

const DURABLE_CACHE_NAMESPACE = 'wealthfolioFundMetadataEnricher';
const DURABLE_CACHE_KEY = 'fundFactsCache';
const DURABLE_APPLICATION_KEY = 'fundFactsApplication';
const DURABLE_EODHD_CACHE_KEY = 'eodhdCache';

function key(isin: string): string {
  return `fundfacts-cache:${isin}`;
}

function parseRawCache(raw: string): RawFundFactsCacheRecord | null {
  try {
    const record = JSON.parse(raw) as RawFundFactsCacheRecord;
    return record.schemaVersion === 2
      && record.provider === 'FundFacts'
      && Boolean(record.isin)
      && Boolean(record.rawJson)
      ? record
      : null;
  } catch {
    return null;
  }
}

function normalizeRawCache(
  rawCache: RawFundFactsCacheRecord,
  assetId: string | null,
): NormalizedFundFactsRecord | null {
  try {
    const envelope = JSON.parse(rawCache.rawJson);
    const normalized = normalizeFundFacts(
      envelope,
      assetId,
      rawCache.fetchedAt,
    );
    if (normalized.isin !== rawCache.isin) return null;
    return {
      ...normalized,
      appliedAt: rawCache.appliedAssetId === assetId
        ? rawCache.appliedAt
        : null,
      appliedFields: rawCache.appliedAssetId === assetId
        ? rawCache.appliedFields
        : [],
    };
  } catch {
    return null;
  }
}

export function getRawCacheFromProfile(
  profile: Asset,
  isin: string,
): RawFundFactsCacheRecord | null {
  const namespace = profile.providerConfig?.[DURABLE_CACHE_NAMESPACE];
  if (!namespace || typeof namespace !== 'object' || Array.isArray(namespace)) {
    return null;
  }
  const raw = (namespace as Record<string, unknown>)[DURABLE_CACHE_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const cache = raw as RawFundFactsCacheRecord;
  return cache.schemaVersion === 2 && cache.isin === isin ? cache : null;
}

export function getCachedRecordFromProfile(
  profile: Asset,
  isin: string,
): NormalizedFundFactsRecord | null {
  const rawCache = getRawCacheFromProfile(profile, isin);
  return rawCache ? normalizeRawCache(rawCache, profile.id) : null;
}

function durableNamespace(profile: Asset): Record<string, unknown> {
  const namespace = profile.providerConfig?.[DURABLE_CACHE_NAMESPACE];
  return namespace && typeof namespace === 'object' && !Array.isArray(namespace)
    ? namespace as Record<string, unknown>
    : {};
}

export function getAssetEnrichmentMarkerFromProfile(
  profile: Asset,
  assetId: string,
): AssetEnrichmentMarker | null {
  const candidate = durableNamespace(profile)[DURABLE_APPLICATION_KEY];
  if (!candidate || typeof candidate !== 'object') return null;
  const marker = candidate as AssetEnrichmentMarker;
  return marker.schemaVersion === 1
    && marker.assetId === assetId
    && Boolean(marker.appliedAt)
    ? marker
    : null;
}

async function getLocalRawCache(
  api: HostAPI,
  isin: string,
): Promise<RawFundFactsCacheRecord | null> {
  const raw = await api.storage.get(key(isin));
  return raw ? parseRawCache(raw) : null;
}

export async function getRawCachedRecord(
  api: HostAPI,
  isin: string,
  assetId?: string,
): Promise<RawFundFactsCacheRecord | null> {
  const local = await getLocalRawCache(api, isin);
  if (!assetId) return local;
  let durable: RawFundFactsCacheRecord | null = null;
  try {
    const profile = await api.assets.getProfile(assetId);
    durable = getRawCacheFromProfile(profile, isin);
  } catch {
    return local;
  }
  if (!local) return durable;
  if (!durable) return local;
  return Date.parse(local.fetchedAt) > Date.parse(durable.fetchedAt)
    ? local
    : durable;
}

export async function getCachedRecord(
  api: HostAPI,
  isin: string,
  assetId?: string,
): Promise<NormalizedFundFactsRecord | null> {
  const selectedRaw = await getRawCachedRecord(api, isin, assetId);
  if (selectedRaw) return normalizeRawCache(selectedRaw, assetId ?? null);

  const raw = await api.storage.get(key(isin));
  if (raw) {
    try {
      const legacy = JSON.parse(raw) as NormalizedFundFactsRecord;
      if (legacy.schemaVersion === 1 && legacy.isin === isin) return legacy;
    } catch {
      // Invalid local cache is ignored in favor of durable profile state.
    }
  }

  return null;
}

export async function setRawCachedRecord(
  api: HostAPI,
  record: RawFundFactsCacheRecord,
): Promise<void> {
  await api.storage.set(key(record.isin), JSON.stringify(record));
}

function eodhdLocalKey(isin: string): string {
  return `eodhd-cache:${isin}`;
}

function parseEodhdCache(
  raw: string | null,
  expectedIsin?: string,
): RawEodhdCacheRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RawEodhdCacheRecord;
    return parsed.schemaVersion === 1
      && parsed.provider === 'EODHD'
      && (!expectedIsin || parsed.isin === expectedIsin)
      && Boolean(parsed.fundamentalsRawJson)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function setEodhdCachedRecord(
  api: HostAPI,
  record: RawEodhdCacheRecord,
): Promise<void> {
  await api.storage.set(eodhdLocalKey(record.isin), JSON.stringify(record));
}

export function getEodhdCacheFromProfile(
  profile: Asset,
  isin: string,
): RawEodhdCacheRecord | null {
  const candidate = durableNamespace(profile)[DURABLE_EODHD_CACHE_KEY];
  if (!candidate || typeof candidate !== 'object') return null;
  const parsed = candidate as RawEodhdCacheRecord;
  return parsed.schemaVersion === 1
    && parsed.provider === 'EODHD'
    && parsed.isin === isin
    ? parsed
    : null;
}

export async function getEodhdCachedRecord(
  api: HostAPI,
  isin: string,
  assetId?: string,
): Promise<NormalizedFundFactsRecord | null> {
  const local = parseEodhdCache(
    await api.storage.get(eodhdLocalKey(isin)),
    isin,
  );
  let durable: RawEodhdCacheRecord | null = null;
  if (assetId) {
    try {
      durable = getEodhdCacheFromProfile(
        await api.assets.getProfile(assetId),
        isin,
      );
    } catch {
      durable = null;
    }
  }
  const selected = local && durable
    ? Date.parse(local.fetchedAt) > Date.parse(durable.fetchedAt) ? local : durable
    : local ?? durable;
  if (!selected) return null;
  try {
    const fundamentals = JSON.parse(
      selected.fundamentalsRawJson,
    ) as EodhdFundamentals;
    return normalizeEodhd(fundamentals, selected, assetId ?? null);
  } catch {
    return null;
  }
}

export async function persistEodhdCachedRecord(
  api: HostAPI,
  assetId: string,
  record: RawEodhdCacheRecord,
): Promise<void> {
  const profile = await api.assets.getProfile(assetId);
  await api.assets.updateProfile(
    mergeAssetProfileUpdate(profile, {
      providerConfig: {
        ...(profile.providerConfig ?? {}),
        [DURABLE_CACHE_NAMESPACE]: {
          ...durableNamespace(profile),
          [DURABLE_EODHD_CACHE_KEY]: record,
        },
      },
    }),
  );
}

export async function persistRawCachedRecord(
  api: HostAPI,
  assetId: string,
  record: RawFundFactsCacheRecord,
): Promise<void> {
  const profile = await api.assets.getProfile(assetId);
  const currentProviderConfig = profile.providerConfig ?? {};
  const namespace = durableNamespace(profile);
  await api.assets.updateProfile(
    mergeAssetProfileUpdate(profile, {
      providerConfig: {
        ...currentProviderConfig,
        [DURABLE_CACHE_NAMESPACE]: {
          ...namespace,
          [DURABLE_CACHE_KEY]: record,
        },
      },
    }),
  );
}

export async function persistAssetEnrichmentMarker(
  api: HostAPI,
  marker: AssetEnrichmentMarker,
): Promise<void> {
  const profile = await api.assets.getProfile(marker.assetId);
  const currentProviderConfig = profile.providerConfig ?? {};
  await api.assets.updateProfile(
    mergeAssetProfileUpdate(profile, {
      providerConfig: {
        ...currentProviderConfig,
        [DURABLE_CACHE_NAMESPACE]: {
          ...durableNamespace(profile),
          [DURABLE_APPLICATION_KEY]: marker,
        },
      },
    }),
  );
}

export async function markCachedRecordApplied(
  api: HostAPI,
  assetId: string,
  isin: string,
  appliedAt: string,
  appliedFields: string[],
): Promise<boolean> {
  const rawCache = await getRawCachedRecord(api, isin, assetId);
  if (!rawCache) return false;
  const updated = {
    ...rawCache,
    appliedAssetId: assetId,
    appliedAt,
    appliedFields,
  };
  await persistRawCachedRecord(api, assetId, updated);
  try {
    await setRawCachedRecord(api, updated);
  } catch {
    // The asset provider-config cache is authoritative across reinstalls.
  }
  return true;
}

export async function setCachedRecord(
  api: HostAPI,
  record: NormalizedFundFactsRecord,
): Promise<void> {
  const existing = await getLocalRawCache(api, record.isin);
  if (existing) {
    await setRawCachedRecord(api, {
      ...existing,
      appliedAssetId: record.assetId,
      appliedAt: record.appliedAt,
      appliedFields: record.appliedFields,
    });
    return;
  }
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
  let durable: AssetEnrichmentMarker | null = null;
  try {
    const profile = await api.assets.getProfile(assetId);
    durable = getAssetEnrichmentMarkerFromProfile(profile, assetId);
  } catch {
    // A session marker or legacy cache can still be used when profile access fails.
  }
  if (current || durable) {
    const newest = current && durable
      ? Date.parse(current.appliedAt) >= Date.parse(durable.appliedAt)
        ? current
        : durable
      : current ?? durable;
    if (newest && newest !== current) {
      try {
        await setAssetEnrichmentMarker(api, newest);
      } catch {
        // The durable provider-config marker is authoritative.
      }
    }
    return newest;
  }
  if (!isin) return null;

  const cached = await getCachedRecord(api, isin, assetId);
  if (!cached?.appliedAt || (cached.assetId && cached.assetId !== assetId)) {
    return null;
  }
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
    // A durable raw-cache marker still represents successful application.
  }
  return migrated;
}
