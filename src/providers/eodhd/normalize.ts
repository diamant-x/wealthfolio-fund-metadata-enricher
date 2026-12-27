import type { NormalizedFundFactsRecord } from '../../fundfacts/types';
import {
  mapAssetClasses,
  mapIndustries,
  mapInstrumentType,
  mapRegions,
  mapRiskCategory,
} from '../../taxonomy/map';
import type { EodhdAllocation, EodhdFundamentals, RawEodhdCacheRecord } from './types';

function flattenAllocations(
  groups: Record<string, Record<string, EodhdAllocation>> | undefined,
  weightKey: keyof EodhdAllocation,
): Array<{ label: string; weight?: number | string | null }> {
  const values: Array<{ label: string; weight?: number | string | null }> = [];
  for (const group of Object.values(groups ?? {})) {
    for (const item of Object.values(group)) {
      if (item.Name) values.push({ label: item.Name, weight: item[weightKey] });
    }
  }
  return values;
}

function flattenAssetAllocation(
  values: Record<string, EodhdAllocation> | undefined,
): Array<{ label: string; weight?: number | string | null }> {
  return Object.values(values ?? {})
    .filter((item): item is EodhdAllocation & { Type: string } => Boolean(item.Type))
    .map((item) => ({ label: item.Type, weight: item['Net_%'] }));
}

export function normalizeEodhd(
  fundamentals: EodhdFundamentals,
  cache: RawEodhdCacheRecord,
  assetId: string | null,
): NormalizedFundFactsRecord {
  const general = fundamentals.General;
  const fund = fundamentals.MutualFund_Data;
  const assetClasses = flattenAssetAllocation(fund?.Asset_Allocation);
  const industries = flattenAllocations(fund?.Sector_Weights, 'Amount_%');
  const regions = flattenAllocations(fund?.World_Regions, 'Stocks_%');
  const instrument = mapInstrumentType(general.Type);
  const withProvider = <T extends { source: string }>(proposal: T): T => ({
    ...proposal,
    source: 'eodhd',
  });

  return {
    schemaVersion: 1,
    isin: cache.isin,
    assetId,
    provider: 'EODHD',
    sourceUrl: `https://eodhd.com/api/fundamentals/${cache.symbol}.${cache.exchange}`,
    fetchedAt: cache.fetchedAt,
    appliedAt: null,
    dataAsOf: fund?.Update_Date ?? null,
    name: general.Name,
    issuer: null,
    manager: general.Fund_Family ?? null,
    domicile: fund?.Domicile ?? null,
    structure: general.Type ?? null,
    securityType: general.Type ?? null,
    investmentObjective: general.Fund_Summary ?? null,
    profile: null,
    riskRating: null,
    sfdrArticle: null,
    assetClass: null,
    subAsset: null,
    fundCurrency: general.CurrencyCode ?? fund?.Currency ?? null,
    holdingsCount: null,
    generatedAt: null,
    expiresAt: null,
    assetClasses,
    sectors: industries,
    regions,
    geography: regions,
    proposedTags: {
      instrument_type: instrument ? [withProvider(instrument)] : [],
      risk_category: [withProvider(mapRiskCategory(null, null))],
      asset_classes: mapAssetClasses(assetClasses).map(withProvider),
      industries_gics: mapIndustries(industries).map(withProvider),
      regions: mapRegions(regions).map(withProvider),
      custom_groups: [],
    },
    appliedFields: [],
  };
}
