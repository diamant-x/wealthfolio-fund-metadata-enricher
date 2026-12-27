import type {
  FundFactsEnvelope,
  NormalizedFundFactsRecord,
  ProposedTag,
} from './types';

function weight(value: number | string | null | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function tags(
  items: Array<{ label: string; weight?: number | string | null }> | undefined,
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
  fetchedAt = new Date().toISOString(),
): NormalizedFundFactsRecord {
  const data = envelope.data;
  const profile = data?.profile ?? null;
  const instrumentTypeLabel = data?.securityType ?? data?.structure ?? profile?.kind;
  const instrumentType = instrumentTypeLabel
    ? [{
        key: instrumentTypeLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        label: instrumentTypeLabel.trim(),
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
    fetchedAt,
    demo: envelope.demo ?? false,
    cached: envelope.cached ?? false,
    generatedAt: envelope.generatedAt ?? data?.generatedAt ?? null,
    keyFacts: data?.keyFacts ?? null,
    appliedAt: null,
    expiresAt: envelope.expiresAt ?? null,
    dataAsOf: data?.dataAsOf || null,
    name: data?.name ?? envelope.name ?? null,
    issuer: data?.issuer ?? envelope.issuer ?? null,
    manager: data?.keyFacts?.manager ?? null,
    domicile: data?.domicile ?? envelope.domicile ?? null,
    structure: data?.structure ?? null,
    securityType: data?.securityType ?? null,
    shareClass: data?.shareClass ?? null,
    replication: data?.replication ?? null,
    assetClass: data?.keyFacts?.assetClass ?? null,
    subAsset: data?.keyFacts?.subAsset ?? null,
    benchmarkName: data?.benchmarkName ?? null,
    fundCurrency: data?.keyFacts?.currency ?? null,
    holdingsCount: data?.keyFacts?.holdings ?? null,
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
      custom_groups: tags(
        profile?.category
          ? [{ label: profile.category }]
          : data?.keyFacts?.subAsset
            ? [{ label: data.keyFacts.subAsset }]
            : undefined,
      ),
    },
    appliedFields: [],
  };
}
