export interface FundFactsProfile {
  kind?: string;
  category?: string;
  riskBand?: string;
  concentration?: string;
  regionFocus?: string;
  regionTilt?: string;
  sectorTilt?: string;
  rules?: Record<string, unknown>;
}

export interface FundFactsAllocation {
  label: string;
  weight?: number | string;
}

export interface FundFactsEnvelope {
  isin: string;
  name?: string | null;
  issuer?: string | null;
  domicile?: string | null;
  cached?: boolean;
  generatedAt?: string | null;
  expiresAt?: string | null;
  data?: {
    name?: string | null;
    issuer?: string | null;
    domicile?: string | null;
    dataAsOf?: string;
    investmentObjective?: string;
    profile?: FundFactsProfile;
    riskRating?: number | string;
    sfdrArticle?: string;
    sector?: FundFactsAllocation[];
    geography?: FundFactsAllocation[];
    region?: FundFactsAllocation[];
    assetAllocation?: FundFactsAllocation[];
  };
}

export interface ProposedTag {
  key: string;
  label: string;
  weight?: number;
  source: 'fundfacts';
  nativeWriteSupported: false;
}

export interface NormalizedFundFactsRecord {
  schemaVersion: 1;
  isin: string;
  assetId: string | null;
  provider: 'FundFacts';
  sourceUrl: string;
  fetchedAt: string;
  appliedAt: string | null;
  dataAsOf: string | null;
  name: string | null;
  issuer: string | null;
  domicile: string | null;
  investmentObjective: string | null;
  profile: FundFactsProfile | null;
  riskRating: number | string | null;
  sfdrArticle: string | null;
  sectors: FundFactsAllocation[];
  regions: FundFactsAllocation[];
  geography: FundFactsAllocation[];
  assetClasses: FundFactsAllocation[];
  proposedTags: {
    instrument_type: ProposedTag[];
    asset_classes: ProposedTag[];
    regions: ProposedTag[];
    industries_gics: ProposedTag[];
    custom_groups: ProposedTag[];
  };
  appliedFields: string[];
}
