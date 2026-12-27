import type { HostAPI } from '@wealthfolio/addon-sdk';
import { fetchFundFacts, FundFactsError } from '../fundfacts/client';
import { normalizeFundFacts } from '../fundfacts/normalize';
import type { NormalizedFundFactsRecord } from '../fundfacts/types';
import { fetchEodhdFund } from './eodhd/client';
import { normalizeEodhd } from './eodhd/normalize';
import type { RawEodhdCacheRecord } from './eodhd/types';

export interface ProviderFetchResult {
  record: NormalizedFundFactsRecord;
  fallbackReason: string | null;
  fundFactsRawJson: string | null;
  eodhdCache: RawEodhdCacheRecord | null;
}

export async function fetchFundMetadataWithFallback(
  api: HostAPI,
  isin: string,
  assetId: string,
  fetchedAt = new Date().toISOString(),
): Promise<ProviderFetchResult> {
  try {
    const fundFacts = await fetchFundFacts(api, isin);
    return {
      record: normalizeFundFacts(fundFacts.envelope, assetId, fetchedAt),
      fallbackReason: null,
      fundFactsRawJson: fundFacts.rawJson,
      eodhdCache: null,
    };
  } catch (error) {
    if (!(error instanceof FundFactsError) || error.code !== 'not_found') {
      throw error;
    }
    const eodhd = await fetchEodhdFund(api, isin);
    return {
      record: normalizeEodhd(eodhd.fundamentals, eodhd.cache, assetId),
      fallbackReason: 'FundFacts had no coverage for this ISIN',
      fundFactsRawJson: null,
      eodhdCache: eodhd.cache,
    };
  }
}
