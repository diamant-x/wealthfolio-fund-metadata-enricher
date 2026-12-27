import { describe, expect, it } from 'vitest';
import type { HostAPI } from '@wealthfolio/addon-sdk';
import {
  getCachedRecord,
  loadOrMigrateAssetEnrichmentMarker,
  setAssetEnrichmentMarker,
  setCachedRecord,
} from '../src/cache';

function storageApi(values = new Map<string, string>()): HostAPI {
  return {
    storage: {
      async get(key: string) {
        return values.get(key) ?? null;
      },
      async set(key: string, value: string) {
        values.set(key, value);
      },
      async delete(key: string) {
        values.delete(key);
      },
    },
  } as unknown as HostAPI;
}

describe('asset enrichment state', () => {
  it('does not mark a fetched cache response as enriched', async () => {
    const values = new Map<string, string>();
    const api = storageApi(values);
    await setCachedRecord(api, {
      schemaVersion: 1,
      isin: 'IE00B4L5Y983',
      assetId: 'asset-a',
      provider: 'FundFacts',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      appliedAt: null,
      dataAsOf: null,
      name: 'Fund',
      issuer: null,
      domicile: null,
      investmentObjective: null,
      profile: null,
      riskRating: null,
      sfdrArticle: null,
      sectors: [],
      regions: [],
      geography: [],
      assetClasses: [],
      proposedTags: {
        instrument_type: [],
        asset_classes: [],
        regions: [],
        industries_gics: [],
        custom_groups: [],
      },
      appliedFields: [],
    });
    expect(await loadOrMigrateAssetEnrichmentMarker(api, 'asset-a', 'IE00B4L5Y983'))
      .toBeNull();
    expect((await getCachedRecord(api, 'IE00B4L5Y983'))?.appliedAt).toBeNull();
  });

  it('migrates a matching legacy applied cache record', async () => {
    const api = storageApi();
    await setCachedRecord(api, {
      schemaVersion: 1,
      isin: 'IE00B4L5Y983',
      assetId: 'asset-a',
      provider: 'FundFacts',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      appliedAt: '2026-01-02T00:00:00Z',
      dataAsOf: null,
      name: 'Fund',
      issuer: null,
      domicile: null,
      investmentObjective: null,
      profile: null,
      riskRating: null,
      sfdrArticle: null,
      sectors: [],
      regions: [],
      geography: [],
      assetClasses: [],
      proposedTags: {
        instrument_type: [],
        asset_classes: [],
        regions: [],
        industries_gics: [],
        custom_groups: [],
      },
      appliedFields: ['notes'],
    });

    const marker = await loadOrMigrateAssetEnrichmentMarker(
      api,
      'asset-a',
      'IE00B4L5Y983',
    );
    expect(marker?.appliedFields).toEqual(['notes']);
    expect(marker?.assetId).toBe('asset-a');
  });

  it('does not migrate another asset with the same ISIN', async () => {
    const api = storageApi();
    await setCachedRecord(api, {
      schemaVersion: 1,
      isin: 'IE00B4L5Y983',
      assetId: 'asset-a',
      provider: 'FundFacts',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      appliedAt: '2026-01-02T00:00:00Z',
      dataAsOf: null,
      name: null,
      issuer: null,
      domicile: null,
      investmentObjective: null,
      profile: null,
      riskRating: null,
      sfdrArticle: null,
      sectors: [],
      regions: [],
      geography: [],
      assetClasses: [],
      proposedTags: {
        instrument_type: [],
        asset_classes: [],
        regions: [],
        industries_gics: [],
        custom_groups: [],
      },
      appliedFields: [],
    });
    expect(await loadOrMigrateAssetEnrichmentMarker(api, 'asset-b', 'IE00B4L5Y983'))
      .toBeNull();
  });

  it('loads a persisted asset marker exactly by asset ID', async () => {
    const api = storageApi();
    await setAssetEnrichmentMarker(api, {
      schemaVersion: 1,
      assetId: 'asset-a',
      isin: 'IE00B4L5Y983',
      appliedAt: '2026-01-03T00:00:00Z',
      appliedFields: ['name', 'notes'],
      profileSnapshot: { name: 'Fund A', notes: 'Generated' },
    });
    expect(await loadOrMigrateAssetEnrichmentMarker(api, 'asset-a', 'IE00B4L5Y983'))
      .toMatchObject({ appliedAt: '2026-01-03T00:00:00Z' });
  });

  it('keeps a legacy applied cache usable when marker writes fail', async () => {
    const values = new Map<string, string>();
    const api = {
      storage: {
        async get(key: string) {
          return values.get(key) ?? null;
        },
        async set(key: string, value: string) {
          if (key.startsWith('asset-enrichment:')) {
            throw new Error('marker writes unavailable');
          }
          values.set(key, value);
        },
        async delete(key: string) {
          values.delete(key);
        },
      },
    } as unknown as HostAPI;
    await setCachedRecord(api, {
      schemaVersion: 1,
      isin: 'IE00B4L5Y983',
      assetId: 'asset-a',
      provider: 'FundFacts',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      appliedAt: '2026-01-02T00:00:00Z',
      dataAsOf: null,
      name: null,
      issuer: null,
      domicile: null,
      investmentObjective: null,
      profile: null,
      riskRating: null,
      sfdrArticle: null,
      sectors: [],
      regions: [],
      geography: [],
      assetClasses: [],
      proposedTags: {
        instrument_type: [],
        asset_classes: [],
        regions: [],
        industries_gics: [],
        custom_groups: [],
      },
      appliedFields: ['notes'],
    });

    await expect(
      loadOrMigrateAssetEnrichmentMarker(api, 'asset-a', 'IE00B4L5Y983'),
    ).resolves.toMatchObject({
      assetId: 'asset-a',
      appliedAt: '2026-01-02T00:00:00Z',
    });
  });
});
