import type {
  FundFactsEnvelope,
  NormalizedFundFactsRecord,
  ProposedTag,
} from './types';
import {
  mapAssetClasses,
  mapIndustries,
  mapInstrumentType,
  mapRegions,
  mapRiskCategory,
} from '../taxonomy/map';

export function normalizeFundFacts(
  envelope: FundFactsEnvelope,
  assetId: string | null,
  fetchedAt = new Date().toISOString(),
): NormalizedFundFactsRecord {
  const data = envelope.data;
  const profile = data?.profile ?? null;
  const instrumentTypeLabel = data?.securityType ?? data?.structure ?? profile?.kind;
  const instrumentType = mapInstrumentType(instrumentTypeLabel);
  const withProvider = (proposal: ProposedTag): ProposedTag => ({
    ...proposal,
    source: 'fundfacts',
  });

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
      instrument_type: instrumentType ? [withProvider(instrumentType)] : [],
      risk_category: [withProvider(mapRiskCategory(profile?.riskBand, data?.riskRating))],
      asset_classes: mapAssetClasses(data?.assetAllocation ?? []).map(withProvider),
      regions: mapRegions([...(data?.region ?? []), ...(data?.geography ?? [])]).map(withProvider),
      industries_gics: mapIndustries(data?.sector ?? []).map(withProvider),
      custom_groups: [],
    },
    appliedFields: [],
  };
}
