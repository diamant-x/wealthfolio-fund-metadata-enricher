import type {
  CandidateKind,
  NativeClassificationSnapshot,
} from './types';

const FUND_KEYS = new Set([
  'ETF',
  'ETP',
  'FUND',
  'FUND_MUTUAL',
  'MUTUAL_FUND',
]);

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

function matchesFund(value: string): boolean {
  const normalized = normalize(value);
  if (FUND_KEYS.has(normalized)) return true;
  return normalized.endsWith('_FUND')
    || normalized.includes('MUTUAL_FUND')
    || normalized.includes('EXCHANGE_TRADED_FUND')
    || normalized === 'ETF';
}

export function classifyInstrumentType(
  classification: NativeClassificationSnapshot | null,
): CandidateKind {
  if (!classification) return 'unknown';
  if (
    matchesFund(classification.key)
    || matchesFund(classification.name)
  ) {
    return 'fund';
  }
  return 'non-fund';
}

export function snapshotClassification(
  classification:
    | {
        key: string;
        name: string;
        taxonomyId: string;
      }
    | null
    | undefined,
): NativeClassificationSnapshot | null {
  if (!classification) return null;
  return {
    key: classification.key,
    name: classification.name,
    taxonomyId: classification.taxonomyId,
  };
}
