import type {
  FundFactsEnvelope,
  NormalizedFundFactsRecord,
  ProposedTag,
} from './types';

function weight(value: number | string | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function tags(
  items: Array<{ label: string; weight?: number | string }> | undefined,
): ProposedTag[] {
  return (items ?? [])
    .filter((item) => item.label?.trim())
    .map((item) => ({
      key: item.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      label: item.label.trim(),
      weight: weight(item.weight),
      source: 'fundfacts' as const,
      nativeWriteSupported: false as const,
    }));
}

export function normalizeFundFacts(
  envelope: FundFactsEnvelope,
  assetId: string | null,
): NormalizedFundFactsRecord {
  const data = envelope.data;
  const profile = data?.profile ?? null;
  const instrumentType = profile?.kind
    ? [{
        key: profile.kind.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        label: profile.kind.trim(),
        source: 'fundfacts' as const,
        nativeWriteSupported: false as const,
      }]
    : [];

  return {
    schemaVersion: 1,
    isin: envelope.isin,
    assetId,
    provider: 'FundFacts',
    sourceUrl: `https://fundfactsapi.com/api/v1/funds/${envelope.isin}`,
    fetchedAt: new Date().toISOString(),
    appliedAt: null,
    dataAsOf: data?.dataAsOf || null,
    name: data?.name ?? envelope.name ?? null,
    issuer: data?.issuer ?? envelope.issuer ?? null,
    domicile: data?.domicile ?? envelope.domicile ?? null,
    investmentObjective: data?.investmentObjective ?? null,
    profile,
    riskRating: data?.riskRating ?? null,
    sfdrArticle: data?.sfdrArticle ?? null,
    sectors: data?.sector ?? [],
    regions: data?.region ?? [],
    geography: data?.geography ?? [],
    assetClasses: data?.assetAllocation ?? [],
    proposedTags: {
      instrument_type: instrumentType,
      asset_classes: tags(data?.assetAllocation),
      regions: tags([...(data?.region ?? []), ...(data?.geography ?? [])]),
      industries_gics: tags(data?.sector),
      custom_groups: tags(profile?.category ? [{ label: profile.category }] : undefined),
    },
    appliedFields: [],
  };
}
