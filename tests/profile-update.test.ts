import { describe, expect, it } from 'vitest';
import type { Asset } from '@wealthfolio/addon-sdk';
import { mergeAssetProfileUpdate } from '../src/profile-update';

describe('full asset profile updates', () => {
  it('preserves every profile field omitted from a reviewed change', () => {
    const profile: Asset = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Old name',
      displayCode: 'TICKER',
      notes: 'User notes',
      quoteMode: 'MANUAL',
      quoteCcy: 'EUR',
      providerConfig: { existing: { enabled: true } },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    expect(mergeAssetProfileUpdate(profile, { notes: 'New notes' })).toEqual({
      id: 'asset-a',
      displayCode: 'TICKER',
      name: 'Old name',
      notes: 'New notes',
      kind: 'INVESTMENT',
      quoteMode: 'MANUAL',
      providerConfig: { existing: { enabled: true } },
    });
  });

  it('serializes absent host Notes as an empty string', () => {
    const profile: Asset = {
      id: 'asset-a',
      kind: 'INVESTMENT',
      name: 'Fund',
      notes: null,
      quoteMode: 'MANUAL',
      quoteCcy: 'EUR',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    expect(mergeAssetProfileUpdate(profile, {}).notes).toBe('');
  });
});
