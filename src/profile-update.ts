import type { Asset, UpdateAssetProfile } from '@wealthfolio/addon-sdk';

export function mergeAssetProfileUpdate(
  profile: Asset,
  changes: Partial<Omit<UpdateAssetProfile, 'id'>>,
): UpdateAssetProfile {
  return {
    id: profile.id,
    displayCode: 'displayCode' in changes
      ? changes.displayCode
      : profile.displayCode ?? null,
    name: 'name' in changes ? changes.name : profile.name ?? null,
    notes: 'notes' in changes
      ? changes.notes ?? ''
      : profile.notes ?? '',
    kind: 'kind' in changes ? changes.kind : profile.kind ?? null,
    quoteMode: 'quoteMode' in changes
      ? changes.quoteMode
      : profile.quoteMode ?? null,
    providerConfig: 'providerConfig' in changes
      ? changes.providerConfig
      : profile.providerConfig ?? null,
  };
}
