import type { HostAPI } from '@wealthfolio/addon-sdk';
import type { NormalizedFundFactsRecord } from './fundfacts/types';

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
