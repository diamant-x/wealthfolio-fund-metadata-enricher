import type { HostAPI } from '@wealthfolio/addon-sdk';
import type { FundFactsEnvelope } from './types';

export type FundFactsTerminalErrorCode =
  | 'unauthorized'
  | 'quota'
  | 'host_not_approved'
  | 'offline';

export class FundFactsError extends Error {
  constructor(
    public readonly code: FundFactsTerminalErrorCode | 'not_found' | 'pending' | 'provider',
    message: string,
  ) {
    super(message);
  }
}

export async function fetchFundFacts(
  api: HostAPI,
  isin: string,
): Promise<{ envelope: FundFactsEnvelope; rawJson: string }> {
  let response;
  try {
    response = await api.network.request({
      url: `https://fundfactsapi.com/api/v1/funds/${isin}`,
      method: 'GET',
      auth: { type: 'bearer', secretKey: 'fundfacts-api-key' },
      timeoutSecs: 30,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'ADDON_HOST_NOT_APPROVED'
    ) {
      throw new FundFactsError('host_not_approved', 'FundFacts host approval is missing.');
    }
    throw new FundFactsError('offline', 'FundFacts could not be reached.');
  }

  if (response.status === 401) {
    throw new FundFactsError('unauthorized', 'FundFacts rejected the API key.');
  }
  if (response.status === 429) {
    throw new FundFactsError('quota', 'FundFacts rate limit or monthly allowance reached.');
  }
  if (response.status === 404) {
    throw new FundFactsError('not_found', 'FundFacts has no factsheet for this ISIN.');
  }

  if (response.status < 200 || response.status >= 300) {
    throw new FundFactsError('provider', `FundFacts returned HTTP ${response.status}.`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.body);
  } catch {
    throw new FundFactsError('provider', 'FundFacts returned malformed JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new FundFactsError('provider', 'FundFacts returned an unexpected response.');
  }
  const envelope = parsed as FundFactsEnvelope;
  if (!envelope.isin || envelope.isin !== isin) {
    throw new FundFactsError('provider', 'FundFacts returned a mismatched ISIN.');
  }
  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new FundFactsError('provider', 'FundFacts returned no data object.');
  }
  return { envelope, rawJson: response.body };
}
