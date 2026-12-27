import type { ActivityDetails, Asset, Holding, HostAPI } from '@wealthfolio/addon-sdk';
import { extractIsin } from './isin';
import type { InventoryAsset } from './types';

interface ActivityHints {
  symbol: string;
  name: string | null;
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
      });
    }
  }

  const openAssetIds = new Set(
    (holdings as Holding[])
      .filter((holding) => Number(holding.quantity) !== 0)
      .map((holding) => holding.instrument?.id)
      .filter((assetId): assetId is string => Boolean(assetId)),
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
      const isinResult = extractIsin(profileRecord, hint?.symbol);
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
        sourceHint: 'activity',
        providerStatus: 'none',
        lastFetchedAt: null,
        lastAppliedAt: null,
      };
    }),
  );

  return rows.sort((a, b) => a.name.localeCompare(b.name));
}
