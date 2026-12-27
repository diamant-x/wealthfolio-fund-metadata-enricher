import { describe, expect, it } from 'vitest';
import type { HostAPI } from '@wealthfolio/addon-sdk';
import {
  getCachedRecord,
  getEodhdCachedRecord,
  persistAssetEnrichmentMarker,
  persistRawCachedRecord,
  persistEodhdCachedRecord,
  setRawCachedRecord,
  loadOrMigrateAssetEnrichmentMarker,
  setAssetEnrichmentMarker,
  setCachedRecord,
} from '../src/cache';
import type { Asset } from '@wealthfolio/addon-sdk';
import type { RawFundFactsCacheRecord } from '../src/fundfacts/types';
import type { RawEodhdCacheRecord } from '../src/providers/eodhd/types';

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
  it('keeps EODHD raw cache separate and reloadable after addon storage clears', async () => {
    const values = new Map<string, string>();
    let profile: Asset = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Polar fund',
      notes: null,
      quoteMode: 'MANUAL',
      quoteCcy: 'EUR',
      providerConfig: {},
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const api = {
      storage: {
        get: async (key: string) => values.get(key) ?? null,
        set: async (key: string, value: string) => {
          values.set(key, value);
        },
        delete: async (key: string) => {
          values.delete(key);
        },
      },
      assets: {
        getProfile: async () => profile,
        updateProfile: async (payload: Asset) => {
          profile = { ...profile, ...payload };
          return profile;
        },
      },
    } as unknown as HostAPI;
    const record: RawEodhdCacheRecord = {
      schemaVersion: 1,
      provider: 'EODHD',
      isin: 'IE00B52VLZ70',
      symbol: 'POLAR',
      exchange: 'EUFUND',
      fetchedAt: '2026-12-27T22:00:00.000Z',
      searchRawJson: JSON.stringify([{ ISIN: 'IE00B52VLZ70' }]),
      fundamentalsRawJson: JSON.stringify({
        General: {
          Code: 'POLAR',
          Type: 'FUND',
          Name: 'Polar Capital Global Insurance Fund',
          ISIN: 'IE00B52VLZ70',
          Fund_Summary: 'Global insurance strategy.',
          Fund_Family: 'Polar Capital',
        },
        MutualFund_Data: {
          Update_Date: '2026-12-24',
          Domicile: 'Ireland',
          Asset_Allocation: {},
          Sector_Weights: {},
          World_Regions: {},
        },
      }),
    };

    await persistEodhdCachedRecord(api, 'asset-a', record);
    values.clear();

    expect(await getEodhdCachedRecord(api, record.isin, 'asset-a'))
      .toMatchObject({
        provider: 'EODHD',
        name: 'Polar Capital Global Insurance Fund',
        manager: 'Polar Capital',
        domicile: 'Ireland',
        fetchedAt: record.fetchedAt,
      });
    expect(profile.providerConfig).toMatchObject({
      wealthfolioFundMetadataEnricher: {
        eodhdCache: {
          provider: 'EODHD',
          searchRawJson: expect.anything(),
        },
      },
    });
  });

  it('loads a durable application marker after addon storage is cleared', async () => {
    const values = new Map<string, string>();
    let profile: Asset = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Example fund',
      notes: 'Enriched notes',
      quoteMode: 'MARKET',
      quoteCcy: 'EUR',
      providerConfig: {},
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const api = {
      storage: {
        get: async (key: string) => values.get(key) ?? null,
        set: async (key: string, value: string) => {
          values.set(key, value);
        },
        delete: async (key: string) => {
          values.delete(key);
        },
      },
      assets: {
        getProfile: async () => profile,
        updateProfile: async (payload: Asset) => {
          expect(payload.notes).toBeTypeOf('string');
          profile = { ...profile, ...payload };
          return profile;
        },
      },
    } as unknown as HostAPI;

    await persistAssetEnrichmentMarker(api, {
      schemaVersion: 1,
      assetId: 'asset-a',
      isin: 'IE00B4L5Y983',
      appliedAt: '2026-02-01T00:00:00Z',
      appliedFields: ['notes'],
      profileSnapshot: { notes: 'Enriched notes' },
    });
    values.clear();

    expect(await loadOrMigrateAssetEnrichmentMarker(
      api,
      'asset-a',
      'IE00B4L5Y983',
    )).toMatchObject({
      appliedAt: '2026-02-01T00:00:00Z',
      appliedFields: ['notes'],
    });
  });

  it('does not reuse raw application state for another asset with the same ISIN', async () => {
    const values = new Map<string, string>();
    const profile: Asset = {
      id: 'asset-b',
      kind: 'INVESTMENT',
      name: 'Other fund',
      quoteMode: 'MARKET',
      quoteCcy: 'EUR',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const api = {
      storage: {
        get: async (key: string) => values.get(key) ?? null,
        set: async (key: string, value: string) => {
          values.set(key, value);
        },
        delete: async (key: string) => {
          values.delete(key);
        },
      },
      assets: {
        getProfile: async () => profile,
      },
    } as unknown as HostAPI;
    const rawCache: RawFundFactsCacheRecord = {
      schemaVersion: 2,
      provider: 'FundFacts',
      isin: 'IE00B4L5Y983',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      rawJson: JSON.stringify({
        isin: 'IE00B4L5Y983',
        name: 'Fund',
        data: { sector: [], geography: [], region: [], assetAllocation: [] },
      }),
      appliedAssetId: 'asset-a',
      appliedAt: '2026-01-02T00:00:00Z',
      appliedFields: ['notes'],
    };
    await setRawCachedRecord(api, rawCache);

    expect(await getCachedRecord(api, rawCache.isin, 'asset-b'))
      .toMatchObject({ assetId: 'asset-b', appliedAt: null, appliedFields: [] });
  });

  it('loads a raw cache from provider config after addon storage is cleared', async () => {
    const values = new Map<string, string>();
    let profile: Asset = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Example fund',
      displayCode: 'IE00B4L5Y983',
      notes: 'User note',
      quoteMode: 'MARKET',
      quoteCcy: 'EUR',
      providerConfig: { yahooFinance: { symbol: 'example' } },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const api = {
      storage: {
        get: async (key: string) => values.get(key) ?? null,
        set: async (key: string, value: string) => {
          values.set(key, value);
        },
        delete: async (key: string) => {
          values.delete(key);
        },
      },
      assets: {
        getProfile: async () => profile,
        updateProfile: async (payload: Asset) => {
          profile = { ...profile, ...payload };
          return profile;
        },
      },
    } as unknown as HostAPI;
    const rawCache: RawFundFactsCacheRecord = {
      schemaVersion: 2,
      provider: 'FundFacts',
      isin: 'IE00B4L5Y983',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-12-27T10:00:00.000Z',
      rawJson: JSON.stringify({
        isin: 'IE00B4L5Y983',
        name: 'iShares Core MSCI World UCITS ETF',
        data: {
          dataAsOf: '2026-12-24',
          securityType: 'ETF',
          keyFacts: {
            assetClass: 'Equities',
            subAsset: 'Global Growth Equity',
            manager: 'ETF',
          },
          sector: [],
          region: [],
          geography: [],
          assetAllocation: [],
        },
      }),
      appliedAssetId: null,
      appliedAt: null,
      appliedFields: [],
    };

    await persistRawCachedRecord(api, 'asset-a', rawCache);
    values.clear();

    expect(await getCachedRecord(api, 'IE00B4L5Y983', 'asset-a'))
      .toMatchObject({
        name: 'iShares Core MSCI World UCITS ETF',
        manager: 'ETF',
        fetchedAt: '2026-12-27T10:00:00.000Z',
      });
    expect(profile.providerConfig).toMatchObject({
      yahooFinance: { symbol: 'example' },
      wealthfolioFundMetadataEnricher: {
        fundFactsCache: { schemaVersion: 2 },
      },
    });
    const namespace = profile.providerConfig?.wealthfolioFundMetadataEnricher as
      | { fundFactsCache?: RawFundFactsCacheRecord }
      | undefined;
    expect(namespace?.fundFactsCache?.rawJson).toBe(rawCache.rawJson);
    expect(profile.notes).toBe('User note');
    expect(profile.displayCode).toBe('IE00B4L5Y983');
  });

  it('prefers the newer durable raw cache over older local storage', async () => {
    const values = new Map<string, string>();
    const oldRaw: RawFundFactsCacheRecord = {
      schemaVersion: 2,
      provider: 'FundFacts',
      isin: 'IE00B4L5Y983',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      rawJson: JSON.stringify({
        isin: 'IE00B4L5Y983',
        name: 'Old fund name',
        data: { sector: [], geography: [], region: [], assetAllocation: [] },
      }),
      appliedAssetId: null,
      appliedAt: null,
      appliedFields: [],
    };
    const newRaw = {
      ...oldRaw,
      fetchedAt: '2026-02-01T00:00:00.000Z',
      rawJson: JSON.stringify({
        isin: 'IE00B4L5Y983',
        name: 'New fund name',
        data: { sector: [], geography: [], region: [], assetAllocation: [] },
      }),
    };
    const profile = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Fund',
      quoteMode: 'MARKET',
      quoteCcy: 'EUR',
      providerConfig: {
        wealthfolioFundMetadataEnricher: {
          fundFactsCache: newRaw,
        },
      },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-02-01T00:00:00Z',
    } as Asset;
    const api = {
      storage: {
        get: async (key: string) => values.get(key) ?? null,
        set: async (key: string, value: string) => {
          values.set(key, value);
        },
        delete: async (key: string) => {
          values.delete(key);
        },
      },
      assets: { getProfile: async () => profile },
    } as unknown as HostAPI;
    await setRawCachedRecord(api, oldRaw);

    expect(await getCachedRecord(api, oldRaw.isin, profile.id))
      .toMatchObject({
        name: 'New fund name',
        fetchedAt: '2026-02-01T00:00:00.000Z',
      });
  });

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
