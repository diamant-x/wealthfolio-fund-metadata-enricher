import { describe, expect, it } from 'vitest';
import type { ActivityDetails, Asset, Holding, HostAPI } from '@wealthfolio/addon-sdk';
import { setCachedRecord } from '../src/cache';
import { buildInventory } from '../src/inventory';

function activity(assetId: string, assetSymbol: string, assetName: string): ActivityDetails {
  return {
    id: `activity-${assetId}`,
    activityType: 'BUY',
    date: '2026-01-01T00:00:00Z',
    quantity: '1',
    unitPrice: '1',
    amount: '1',
    fee: '0',
    currency: 'EUR',
    needsReview: false,
    createdAt: '2026-01-01T00:00:00Z',
    assetId,
    updatedAt: '2026-01-01T00:00:00Z',
    accountId: 'account-1',
    accountName: 'Account',
    accountCurrency: 'EUR',
    assetSymbol,
    assetName,
  };
}

function profile(id: string, name: string, displayCode: string): Asset {
  return {
    id,
    kind: 'INVESTMENT',
    name,
    displayCode,
    quoteMode: 'MARKET',
    quoteCcy: 'EUR',
    instrumentSymbol: displayCode,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function holding(
  assetId: string,
  symbol: string,
  key: string | null,
): Holding {
  return {
    id: `holding-${assetId}`,
    holdingType: 'security',
    accountId: 'account-1',
    instrument: {
      id: assetId,
      symbol,
      name: symbol,
      currency: 'EUR',
      quoteMode: 'MARKET',
      classifications: key ? {
        assetType: {
          id: key,
          taxonomyId: 'instrument_type',
          name: key,
          key,
          color: '#000000',
          sortOrder: 0,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
        assetClasses: [],
        sectors: [],
        regions: [],
        customGroups: [],
      } : null,
    },
    assetKind: 'INVESTMENT',
    quantity: 1,
    localCurrency: 'EUR',
    baseCurrency: 'EUR',
    marketValue: { local: 1, base: 1 },
    weight: 1,
    asOfDate: '2026-01-01',
  } as Holding;
}

function mockApi() {
  const storage = new Map<string, string>();
  const state = {
    holdings: [] as Holding[],
  };
  const profiles = new Map<string, Asset>([
    ['stock', profile('stock', 'Stock', 'US0378331005')],
    ['fund', profile('fund', 'Mutual Fund', 'IE00B4L5Y983')],
    ['etf', profile('etf', 'ETF', 'IE00B5BMR087')],
    ['unknown', profile('unknown', 'Unknown Fund', 'LU0274208692')],
    ['closed-stock', profile('closed-stock', 'Closed Stock', 'US5949181045')],
  ]);
  const api = {
    activities: {
      getAll: async () => [
        activity('stock', 'AAPL', 'Stock'),
        activity('fund', 'IE00B4L5Y983', 'Mutual Fund'),
        activity('etf', 'IE00B5BMR087', 'ETF'),
        activity('unknown', 'LU0274208692', 'Unknown Fund'),
        activity('closed-stock', 'MSFT', 'Closed Stock'),
      ],
    },
    portfolio: {
      getHoldings: async () => state.holdings,
    },
    assets: {
      getProfile: async (assetId: string) => profiles.get(assetId) as Asset,
    },
    storage: {
      get: async (key: string) => storage.get(key) ?? null,
      set: async (key: string, value: string) => {
        storage.set(key, value);
      },
      delete: async (key: string) => {
        storage.delete(key);
      },
    },
  } as unknown as HostAPI;
  return { api, storage, state };
}

describe('fund inventory classification and progress', () => {
  it('marks native stocks non-fund, funds eligible, and unclassified eligible', async () => {
    const { api, state } = mockApi();
    state.holdings = [
      holding('stock', 'AAPL', 'STOCK'),
      holding('fund', 'IE00B4L5Y983', 'FUND_MUTUAL'),
      holding('etf', 'IE00B5BMR087', 'ETF'),
      holding('unknown', 'LU0274208692', null),
    ];

    const inventory = await buildInventory(api);
    expect(inventory.find((row) => row.assetId === 'stock')?.candidateKind)
      .toBe('non-fund');
    expect(inventory.find((row) => row.assetId === 'fund')?.candidateKind)
      .toBe('fund');
    expect(inventory.find((row) => row.assetId === 'etf')?.candidateKind)
      .toBe('fund');
    expect(inventory.find((row) => row.assetId === 'unknown')?.candidateKind)
      .toBe('unknown');
  });

  it('retains a native stock classification after the position closes', async () => {
    const { api, state } = mockApi();
    state.holdings = [holding('closed-stock', 'MSFT', 'STOCK')];
    const openInventory = await buildInventory(api);
    expect(openInventory.find((row) => row.assetId === 'closed-stock')?.positionStatus)
      .toBe('open');

    state.holdings = [];
    const closedInventory = await buildInventory(api);
    const closed = closedInventory.find((row) => row.assetId === 'closed-stock');
    expect(closed?.positionStatus).toBe('closed');
    expect(closed?.candidateKind).toBe('non-fund');
    expect(closed?.nativeClassification?.key).toBe('STOCK');
  });

  it('removes a stale snapshot when an open holding becomes unclassified', async () => {
    const { api, state } = mockApi();
    state.holdings = [holding('closed-stock', 'MSFT', 'STOCK')];
    await buildInventory(api);

    state.holdings = [holding('closed-stock', 'MSFT', null)];
    const reopenedUnknown = await buildInventory(api);
    expect(reopenedUnknown.find((row) => row.assetId === 'closed-stock')?.candidateKind)
      .toBe('unknown');

    state.holdings = [];
    const closedUnknown = await buildInventory(api);
    expect(closedUnknown.find((row) => row.assetId === 'closed-stock')?.candidateKind)
      .toBe('unknown');
  });

  it('keeps a fetched-only cache response not enriched', async () => {
    const { api, state } = mockApi();
    state.holdings = [holding('fund', 'IE00B4L5Y983', 'FUND_MUTUAL')];
    await setCachedRecord(api, {
      schemaVersion: 1,
      isin: 'IE00B4L5Y983',
      assetId: 'fund',
      provider: 'FundFacts',
      sourceUrl: 'https://fundfactsapi.com/api/v1/funds/IE00B4L5Y983',
      fetchedAt: '2026-01-01T00:00:00Z',
      appliedAt: null,
      dataAsOf: null,
      name: 'Mutual Fund',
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

    const inventory = await buildInventory(api);
    expect(inventory.find((row) => row.assetId === 'fund')?.enrichmentState)
      .toBe('not-enriched');
  });

  it('finds a valid ISIN in Renta activity metadata when symbols are tickers', async () => {
    const { api } = mockApi();
    const originalGetAll = api.activities.getAll;
    api.activities.getAll = async () => {
      const activities = await originalGetAll();
      const fund = activities.find((item) => item.assetId === 'fund');
      return [
        ...activities.filter((item) => item.assetId !== 'fund'),
        {
          ...fund,
          assetSymbol: 'FUND-TICKER',
          metadata: {
            resolvedFund: {
              isin: 'IE00B4L5Y983',
              name: 'Mutual Fund',
            },
          },
        } as ActivityDetails,
      ];
    };
    const inventory = await buildInventory(api);
    expect(inventory.find((row) => row.assetId === 'fund')).toMatchObject({
      isin: 'IE00B4L5Y983',
      isinStatus: 'valid',
    });
  });
});
