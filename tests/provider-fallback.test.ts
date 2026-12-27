import { describe, expect, it, vi } from 'vitest';
import type { HostAPI } from '@wealthfolio/addon-sdk';
import { FundFactsError } from '../src/fundfacts/client';
import { fetchFundMetadataWithFallback } from '../src/providers/fallback';

describe('provider fallback', () => {
  it('uses EODHD after FundFacts returns no coverage', async () => {
    const request = vi.fn(async (request: { url: string }) => {
      const url = new URL(request.url);
      if (url.hostname === 'fundfactsapi.com') {
        return { status: 404, headers: {}, body: '{}' };
      }
      if (url.pathname.includes('/search/')) {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify([{
            Code: 'POLAR',
            Exchange: 'EUFUND',
            Name: 'Polar Capital Global Insurance Fund',
            Type: 'FUND',
            ISIN: 'IE00B52VLZ70',
          }]),
        };
      }
      return {
        status: 200,
        headers: {},
        body: JSON.stringify({
          General: {
            Code: 'POLAR',
            Name: 'Polar Capital Global Insurance Fund',
            Type: 'FUND',
            Exchange: 'EUFUND',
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
    });
    const api = {
      network: { request },
      secrets: { get: async () => 'test-eodhd-token' },
    } as unknown as HostAPI;

    const result = await fetchFundMetadataWithFallback(
      api,
      'IE00B52VLZ70',
      'asset-1',
      '2026-12-27T22:00:00.000Z',
    );

    expect(result.record).toMatchObject({
      provider: 'EODHD',
      name: 'Polar Capital Global Insurance Fund',
      investmentObjective: 'Global insurance strategy.',
      manager: 'Polar Capital',
    });
    expect(result.fallbackReason).toContain('FundFacts had no coverage');
    expect(request).toHaveBeenCalledTimes(3);
    expect(result.eodhdCache?.symbol).toBe('POLAR');
  });

  it('does not fall back after FundFacts authorization failure', async () => {
    const request = vi.fn(async () => ({
      status: 401,
      headers: {},
      body: '{}',
    }));
    const api = {
      network: { request },
      secrets: { get: async () => 'unused' },
    } as unknown as HostAPI;

    await expect(fetchFundMetadataWithFallback(
      api,
      'IE00B52VLZ70',
      'asset-1',
    )).rejects.toMatchObject<Partial<FundFactsError>>({
      code: 'unauthorized',
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects ambiguous exact EODHD listings', async () => {
    const request = vi.fn(async (request: { url: string }) => {
      if (new URL(request.url).hostname === 'fundfactsapi.com') {
        return { status: 404, headers: {}, body: '{}' };
      }
      return {
        status: 200,
        headers: {},
        body: JSON.stringify([
          {
            Code: 'A',
            Exchange: 'EUFUND',
            Name: 'Fund A',
            Type: 'FUND',
            ISIN: 'IE00B52VLZ70',
          },
          {
            Code: 'B',
            Exchange: 'EUFUND',
            Name: 'Fund B',
            Type: 'Common Stock',
            ISIN: 'IE00B52VLZ70',
          },
        ]),
      };
    });
    const api = {
      network: { request },
      secrets: { get: async () => 'test-eodhd-token' },
    } as unknown as HostAPI;

    await expect(fetchFundMetadataWithFallback(
      api,
      'IE00B52VLZ70',
      'asset-1',
    )).rejects.toMatchObject({ code: 'ambiguous' });
  });

  it('rejects fundamentals with a different valid ISIN', async () => {
    const request = vi.fn(async (request: { url: string }) => {
      const url = new URL(request.url);
      if (url.hostname === 'fundfactsapi.com') {
        return { status: 404, headers: {}, body: '{}' };
      }
      if (url.pathname.includes('/search/')) {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify([{
            Code: 'POLAR',
            Exchange: 'EUFUND',
            Name: 'Polar Fund',
            Type: 'FUND',
            ISIN: 'IE00B52VLZ70',
          }]),
        };
      }
      return {
        status: 200,
        headers: {},
        body: JSON.stringify({
          General: {
            Code: 'OTHER',
            Name: 'Other fund',
            Type: 'FUND',
            ISIN: 'IE00B4L5Y983',
          },
        }),
      };
    });
    const api = {
      network: { request },
      secrets: { get: async () => 'test-eodhd-token' },
    } as unknown as HostAPI;

    await expect(fetchFundMetadataWithFallback(
      api,
      'IE00B52VLZ70',
      'asset-1',
    )).rejects.toMatchObject({ code: 'provider' });
  });

  it('accepts n/a fundamentals ISIN after exact search', async () => {
    const request = vi.fn(async (request: { url: string }) => {
      const url = new URL(request.url);
      if (url.hostname === 'fundfactsapi.com') {
        return { status: 404, headers: {}, body: '{}' };
      }
      if (url.pathname.includes('/search/')) {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify([{
            Code: 'POLAR',
            Exchange: 'EUFUND',
            Name: 'Polar Fund',
            Type: 'FUND',
            ISIN: 'IE00B52VLZ70',
          }]),
        };
      }
      return {
        status: 200,
        headers: {},
        body: JSON.stringify({
          General: {
            Code: 'POLAR',
            Name: 'Polar Fund',
            Type: 'FUND',
            ISIN: 'n/a',
          },
        }),
      };
    });
    const api = {
      network: { request },
      secrets: { get: async () => 'test-eodhd-token' },
    } as unknown as HostAPI;

    await expect(fetchFundMetadataWithFallback(
      api,
      'IE00B52VLZ70',
      'asset-1',
    )).resolves.toMatchObject({
      record: { isin: 'IE00B52VLZ70', provider: 'EODHD' },
    });
  });
});
