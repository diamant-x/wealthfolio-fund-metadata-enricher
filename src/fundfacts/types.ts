export interface FundFactsProfile {
  kind?: string;
  category?: string;
  riskBand?: string;
  concentration?: string;
  regionFocus?: string;
  regionTilt?: string;
  sectorTilt?: string;
  rules?: string | Record<string, unknown> | null;
}

export interface FundFactsAllocation {
  label: string;
  weight?: number | string | null;
}

export interface FundFactsKeyFacts {
  assetClass?: string | null;
  subAsset?: string | null;
  currency?: string | null;
  aum?: string | null;
  inception?: string | null;
  distribution?: string | null;
  holdings?: number | null;
  manager?: string | null;
}

export interface FundFactsEnvelope {
  isin: string;
  name?: string | null;
  demo?: boolean;
  issuer?: string | null;
  domicile?: string | null;
  cached?: boolean;
  generatedAt?: string | null;
  expiresAt?: string | null;
  data?: {
    name?: string | null;
    issuer?: string | null;
    domicile?: string | null;
    dataAsOf?: string | null;
    investmentObjective?: string | null;
    keyFacts?: FundFactsKeyFacts | null;
    profile?: FundFactsProfile;
    structure?: string | null;
    securityType?: string | null;
    shareClass?: string | null;
    replication?: string | null;
    benchmarkName?: string | null;
    generatedAt?: string | null;
    riskRating?: number | string | null;
    sfdrArticle?: number | string | null;
    sector?: FundFactsAllocation[];
    geography?: FundFactsAllocation[];
    region?: FundFactsAllocation[];
    assetAllocation?: FundFactsAllocation[];
  };
}

export interface RawFundFactsCacheRecord {
  schemaVersion: 2;
  provider: 'FundFacts';
  isin: string;
  sourceUrl: string;
  fetchedAt: string;
  rawJson: string;
  appliedAssetId: string | null;
  appliedAt: string | null;
  appliedFields: string[];
}

export interface ProposedTag {
  taxonomyId: string;
  key: string | null;
  label: string;
  rawLabel: string;
  weight?: number;
  mappingStatus: 'mapped' | 'unmapped';
  source: 'fundfacts' | 'eodhd' | 'provider';
  nativeWriteSupported: false;
}

export interface NormalizedFundFactsRecord {
  schemaVersion: 1;
  isin: string;
  assetId: string | null;
  provider: 'FundFacts' | 'EODHD';
  sourceUrl: string;
  fetchedAt: string;
  demo?: boolean;
  cached?: boolean;
  generatedAt?: string | null;
  keyFacts?: FundFactsKeyFacts | null;
  appliedAt: string | null;
  dataAsOf: string | null;
  name: string | null;
  issuer: string | null;
  manager?: string | null;
  domicile: string | null;
  structure?: string | null;
  securityType?: string | null;
  shareClass?: string | null;
  replication?: string | null;
  assetClass?: string | null;
  subAsset?: string | null;
  benchmarkName?: string | null;
  fundCurrency?: string | null;
  holdingsCount?: number | null;
  expiresAt?: string | null;
  investmentObjective: string | null;
  profile: FundFactsProfile | null;
  riskRating: number | string | null;
  sfdrArticle: number | string | null;
  sectors: FundFactsAllocation[];
  regions: FundFactsAllocation[];
  geography: FundFactsAllocation[];
  assetClasses: FundFactsAllocation[];
  proposedTags: {
    instrument_type: ProposedTag[];
    risk_category?: ProposedTag[];
    asset_classes: ProposedTag[];
    regions: ProposedTag[];
    industries_gics: ProposedTag[];
    custom_groups: ProposedTag[];
  };
  appliedFields: string[];
}
