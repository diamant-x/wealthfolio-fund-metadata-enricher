import type { HostAPI } from '@wealthfolio/addon-sdk';
import { normalizeIsin } from '../../isin';
import type {
  EodhdFundamentals,
  EodhdSearchResult,
  RawEodhdCacheRecord,
} from './types';

export class EodhdError extends Error {
  constructor(
    public readonly code:
      | 'unauthorized'
      | 'quota'
      | 'not_found'
      | 'ambiguous'
      | 'host_not_approved'
      | 'offline'
      | 'provider',
    message: string,
  ) {
    super(message);
  }
}

async function request(
  api: HostAPI,
  url: URL,
): Promise<{ status: number; body: string }> {
  const token = await api.secrets.get('eodhd-api-key');
  if (!token) throw new EodhdError('unauthorized', 'EODHD API key is not configured.');
  url.searchParams.set('api_token', token);
  url.searchParams.set('fmt', 'json');
  try {
    return await api.network.request({
      url: url.toString(),
      method: 'GET',
      timeoutSecs: 30,
    });
  } catch (error) {
    if (
      error instanceof Error
      && 'code' in error
      && error.code === 'ADDON_HOST_NOT_APPROVED'
    ) {
      throw new EodhdError(
        'host_not_approved',
        'EODHD host approval is missing.',
      );
    }
    throw new EodhdError('offline', 'EODHD could not be reached.');
  }
}

function classifyResponse(status: number): void {
  if (status === 401 || status === 403) {
    throw new EodhdError('unauthorized', 'EODHD rejected the API key.');
  }
  if (status === 429) {
    throw new EodhdError('quota', 'EODHD rate limit reached.');
  }
  if (status === 404) {
    throw new EodhdError('not_found', 'EODHD has no coverage for this ISIN.');
  }
  if (status < 200 || status >= 300) {
    throw new EodhdError('provider', `EODHD returned HTTP ${status}.`);
  }
}

export async function fetchEodhdFund(
  api: HostAPI,
  isin: string,
): Promise<{
  cache: RawEodhdCacheRecord;
  fundamentals: EodhdFundamentals;
}> {
  const canonicalIsin = normalizeIsin(isin);
  if (!canonicalIsin) throw new EodhdError('not_found', 'Invalid ISIN.');

  const searchUrl = new URL(
    `https://eodhd.com/api/search/${encodeURIComponent(canonicalIsin)}`,
  );
  searchUrl.searchParams.set('limit', '20');
  const searchResponse = await request(api, searchUrl);
  classifyResponse(searchResponse.status);

  let searchResults: EodhdSearchResult[];
  try {
    const parsed = JSON.parse(searchResponse.body);
    if (!Array.isArray(parsed)) throw new Error('not-array');
    searchResults = parsed as EodhdSearchResult[];
  } catch {
    throw new EodhdError('provider', 'EODHD returned malformed search JSON.');
  }

  const exact = searchResults.filter(
    (result) => normalizeIsin(result.ISIN) === canonicalIsin,
  );
  if (exact.length > 1) {
    throw new EodhdError(
      'ambiguous',
      `EODHD returned ${exact.length} exact ISIN listings; review the source result.`,
    );
  }
  const fundLike = exact.filter((result) =>
    ['FUND', 'ETF', 'MUTUAL FUND', 'MUTUALFUND']
      .includes(result.Type?.trim().toUpperCase() ?? ''),
  );
  const candidates = fundLike.length > 0 ? fundLike : exact;
  if (candidates.length === 0) {
    throw new EodhdError('not_found', 'EODHD search found no exact ISIN match.');
  }
  const candidate = candidates[0];
  const symbol = `${candidate.Code}.${candidate.Exchange}`;
  const fundamentalsUrl = new URL(
    `https://eodhd.com/api/fundamentals/${encodeURIComponent(symbol)}`,
  );
  const fundamentalsResponse = await request(api, fundamentalsUrl);
  classifyResponse(fundamentalsResponse.status);

  let fundamentals: EodhdFundamentals;
  try {
    fundamentals = JSON.parse(fundamentalsResponse.body) as EodhdFundamentals;
    if (!fundamentals?.General?.Name) throw new Error('missing-general');
    const rawReturnedIsin = fundamentals.General.ISIN?.trim();
    const returnedIsin = normalizeIsin(rawReturnedIsin);
    if (
      rawReturnedIsin
      && rawReturnedIsin.toUpperCase() !== 'N/A'
      && returnedIsin !== canonicalIsin
    ) {
      throw new Error('mismatched-isin');
    }
  } catch {
    throw new EodhdError('provider', 'EODHD returned malformed fundamentals JSON.');
  }

  return {
    cache: {
      schemaVersion: 1,
      provider: 'EODHD',
      isin: canonicalIsin,
      symbol: candidate.Code,
      exchange: candidate.Exchange,
      fetchedAt: new Date().toISOString(),
      searchRawJson: searchResponse.body,
      fundamentalsRawJson: fundamentalsResponse.body,
    },
    fundamentals,
  };
}
