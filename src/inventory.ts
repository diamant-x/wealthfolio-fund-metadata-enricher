import type { ActivityDetails, Asset, Holding, HostAPI } from '@wealthfolio/addon-sdk';
import {
  classifyInstrumentType,
  snapshotClassification,
} from './classification';
import {
  deleteClassificationSnapshot,
  getCachedRecordFromProfile,
  getEodhdCacheFromProfile,
  getClassificationSnapshot,
  getRawCacheFromProfile,
  loadOrMigrateAssetEnrichmentMarker,
  setClassificationSnapshot,
} from './cache';
import { extractIsin } from './isin';
import type { InventoryAsset } from './types';

interface ActivityHints {
  symbol: string;
  name: string | null;
  metadata: Array<Record<string, unknown>>;
}

export async function buildInventory(api: HostAPI): Promise<InventoryAsset[]> {
  const [activities, holdings] = await Promise.all([
    api.activities.getAll(),
    api.portfolio.getHoldings({ type: 'all' }),
  ]);

  const hints = new Map<string, ActivityHints>();
  const assetIds = new Set<string>();
  for (const activity of activities as ActivityDetails[]) {
    if (!activity.assetId) continue;
    assetIds.add(activity.assetId);
    const existing = hints.get(activity.assetId);
    if (!existing) {
      hints.set(activity.assetId, {
        symbol: activity.assetSymbol,
        name: activity.assetName ?? null,
        metadata: activity.metadata ? [activity.metadata] : [],
      });
    } else if (activity.metadata) {
      existing.metadata.push(activity.metadata);
    }
  }

  const holdingsByAssetId = new Map<string, Holding[]>();
  for (const holding of holdings as Holding[]) {
    const assetId = holding.instrument?.id;
    if (!assetId) continue;
    const existing = holdingsByAssetId.get(assetId) ?? [];
    existing.push(holding);
    holdingsByAssetId.set(assetId, existing);
  }
  const openAssetIds = new Set(
    [...holdingsByAssetId]
      .filter(([, assetHoldings]) =>
        assetHoldings.some((holding) => Number(holding.quantity) !== 0),
      )
      .map(([assetId]) => assetId),
  );

  const rows = await Promise.all(
    [...assetIds].map(async (assetId): Promise<InventoryAsset> => {
      const hint = hints.get(assetId);
      let profile: Asset | null = null;
      try {
        profile = await api.assets.getProfile(assetId);
      } catch {
        profile = null;
      }

      const profileRecord = (profile ?? {}) as unknown as Record<string, unknown>;
      const isinResult = extractIsin(profileRecord, {
        symbol: hint?.symbol,
        metadata: hint?.metadata,
      });
      const assetHoldings = holdingsByAssetId.get(assetId);
      const liveClassification = snapshotClassification(
        assetHoldings
          ?.map((holding) => holding.instrument?.classifications?.assetType)
          .find(Boolean),
      );
      const storedClassification = await getClassificationSnapshot(api, assetId);
      if (liveClassification) {
        await setClassificationSnapshot(api, assetId, liveClassification);
      } else if (assetHoldings) {
        await deleteClassificationSnapshot(api, assetId);
      }
      const nativeClassification = liveClassification
        ?? (assetHoldings ? null : storedClassification);
      const candidateKind = classifyInstrumentType(nativeClassification);
      const enrichmentMarker = await loadOrMigrateAssetEnrichmentMarker(
        api,
        assetId,
        isinResult.isin,
      );
      const appliedProfileChanged = enrichmentMarker
        ? Object.entries(enrichmentMarker.profileSnapshot).some(
            ([field, value]) => profile?.[field as keyof Asset] !== value,
          )
        : false;
      const enrichmentState = !enrichmentMarker
        ? 'not-enriched'
        : enrichmentMarker.isin !== isinResult.isin || appliedProfileChanged
          ? 'needs-review'
          : 'enriched';
      const cachedRecord = profile
        ? getCachedRecordFromProfile(profile, isinResult.isin ?? '')
        : null;
      const eodhdCached = profile && isinResult.isin
        ? getEodhdCacheFromProfile(profile, isinResult.isin)
        : null;
      const newestCache = cachedRecord && eodhdCached
        ? Date.parse(cachedRecord.fetchedAt) >= Date.parse(eodhdCached.fetchedAt)
          ? cachedRecord
          : null
        : cachedRecord ?? null;
      let cacheExpiresAt: string | null = null;
      if (cachedRecord && profile) {
        try {
          const rawCache = getRawCacheFromProfile(profile, isinResult.isin ?? '');
          if (rawCache) {
            const envelope = JSON.parse(rawCache.rawJson) as { expiresAt?: unknown };
            cacheExpiresAt = typeof envelope.expiresAt === 'string'
              ? envelope.expiresAt
              : null;
          }
        } catch {
          cacheExpiresAt = null;
        }
      }

      return {
        assetId,
        profileAvailable: profile !== null,
        name: profile?.name ?? hint?.name ?? hint?.symbol ?? assetId,
        displayCode: profile?.displayCode ?? profile?.instrumentSymbol ?? hint?.symbol ?? null,
        isin: isinResult.isin,
        isinStatus: isinResult.status,
        currency: profile?.quoteCcy ?? '',
        quoteMode: profile?.quoteMode ?? 'MARKET',
        kind: profile?.kind ?? 'INVESTMENT',
        notes: profile?.notes ?? null,
        positionStatus: openAssetIds.has(assetId) ? 'open' : 'closed',
        hasNotes: Boolean(profile?.notes?.trim()),
        candidateKind,
        nativeClassification,
        excludedReason: candidateKind === 'non-fund'
          ? `Classified as ${nativeClassification?.name ?? 'a non-fund'}`
          : null,
        enrichmentState,
        enrichmentAppliedAt: enrichmentMarker?.appliedAt ?? null,
        enrichmentAppliedFields: enrichmentMarker?.appliedFields ?? [],
        sourceHint: 'activity',
        providerStatus: cachedRecord || eodhdCached ? 'cached' : 'none',
        cacheProvider: newestCache ? 'FundFacts' : eodhdCached ? 'EODHD' : null,
        lastFetchedAt: newestCache?.fetchedAt ?? eodhdCached?.fetchedAt ?? null,
        cacheExpiresAt: newestCache ? cacheExpiresAt : null,
        lastAppliedAt: enrichmentMarker?.appliedAt ?? null,
      };
    }),
  );

  return rows.sort((a, b) => a.name.localeCompare(b.name));
}
