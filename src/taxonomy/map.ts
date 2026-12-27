import type { ProposedTag } from '../fundfacts/types';
import {
  ASSET_CLASSES,
  GICS_SECTORS,
  INSTRUMENT_TYPES,
  REGIONS,
  RISK_CATEGORIES,
  type StableCategory,
} from './keys';

const normalized = (value: string): string =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');

function tag(
  taxonomyId: string,
  category: StableCategory,
  rawLabel: string,
  weight?: number,
): ProposedTag {
  return {
    taxonomyId,
    key: category.key,
    label: category.label,
    rawLabel,
    weight,
    mappingStatus: 'mapped',
    source: 'provider',
    nativeWriteSupported: false,
  };
}

function unmapped(
  taxonomyId: string,
  rawLabel: string,
  weight?: number,
): ProposedTag {
  return {
    taxonomyId,
    key: null,
    label: rawLabel,
    rawLabel,
    weight,
    mappingStatus: 'unmapped',
    source: 'provider',
    nativeWriteSupported: false,
  };
}

export function mapInstrumentType(
  providerType: string | null | undefined,
): ProposedTag | null {
  const value = normalized(providerType ?? '');
  if (!value) return null;
  if (value.includes('etf') || value === 'etp') {
    return tag('instrument_type', INSTRUMENT_TYPES.etf, providerType!);
  }
  if (value.includes('mutual fund') || value === 'fund' || value.includes('open end')) {
    return tag('instrument_type', INSTRUMENT_TYPES.mutualFund, providerType!);
  }
  if (value.includes('bond') || value.includes('debt') || value.includes('fixed income')) {
    return tag('instrument_type', INSTRUMENT_TYPES.bond, providerType!);
  }
  if (value === 'stock' || value.includes('equity security')) {
    return tag('instrument_type', INSTRUMENT_TYPES.stock, providerType!);
  }
  return unmapped('instrument_type', providerType!);
}

export function mapRiskCategory(
  riskBand: string | null | undefined,
  riskRating?: number | string | null,
): ProposedTag {
  const value = normalized(riskBand ?? '');
  const numeric = riskRating == null ? null : Number(riskRating);
  let category: StableCategory = RISK_CATEGORIES.unknown;
  if (value.includes('low') || (numeric !== null && numeric <= 3)) {
    category = RISK_CATEGORIES.low;
  } else if (value.includes('medium') || (numeric !== null && numeric <= 5)) {
    category = RISK_CATEGORIES.medium;
  } else if (value.includes('high') || (numeric !== null && numeric >= 6)) {
    category = RISK_CATEGORIES.high;
  }
  const rawLabel = [riskBand, riskRating].filter((item) => item != null).join(' / ') || 'Unknown';
  return tag('risk_category', category, rawLabel);
}

function mapAssetClass(label: string): StableCategory | null {
  const value = normalized(label);
  if (['cash', 'cash collateral', 'cash and cash equivalents'].some((item) => value.includes(item))) {
    return ASSET_CLASSES.CASH;
  }
  if (value.includes('equity') || value === 'stocks' || value === 'stock') {
    return ASSET_CLASSES.EQUITY;
  }
  if (value.includes('fixed income') || value.includes('bond') || value.includes('debt')) {
    return ASSET_CLASSES.FIXED_INCOME;
  }
  if (value.includes('real estate') || value.includes('reit')) return ASSET_CLASSES.REAL_ESTATE;
  if (value.includes('commodit')) return ASSET_CLASSES.COMMODITIES;
  if (value.includes('alternative')) return ASSET_CLASSES.ALTERNATIVES;
  if (value.includes('digital') || value.includes('crypto')) return ASSET_CLASSES.DIGITAL_ASSETS;
  return null;
}

function percentage(value: number | string | null | undefined): number | undefined {
  if (value == null || value === '') return undefined;
  const parsed = typeof value === 'number'
    ? value
    : Number.parseFloat(value.replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function mapAssetClasses(
  values: Array<{ label: string; weight?: number | string | null }>,
): ProposedTag[] {
  return values.map((value) => {
    const category = mapAssetClass(value.label);
    const weight = percentage(value.weight);
    return category
      ? tag('asset_classes', category, value.label, weight)
      : unmapped('asset_classes', value.label, weight);
  });
}

const gicsAliases = new Map<string, StableCategory>([
  ['energy', GICS_SECTORS['10']],
  ['basic materials', GICS_SECTORS['15']],
  ['materials', GICS_SECTORS['15']],
  ['industrials', GICS_SECTORS['20']],
  ['consumer discretionary', GICS_SECTORS['25']],
  ['consumer cyclicals', GICS_SECTORS['25']],
  ['consumer staples', GICS_SECTORS['30']],
  ['consumer defensive', GICS_SECTORS['30']],
  ['health care', GICS_SECTORS['35']],
  ['financials', GICS_SECTORS['40']],
  ['information technology', GICS_SECTORS['45']],
  ['technology', GICS_SECTORS['45']],
  ['communication services', GICS_SECTORS['50']],
  ['telecommunications', GICS_SECTORS['50']],
  ['utilities', GICS_SECTORS['55']],
  ['real estate', GICS_SECTORS['60']],
]);

export function mapIndustries(
  values: Array<{ label: string; weight?: number | string | null }>,
): ProposedTag[] {
  return values.map((value) => {
    const category = gicsAliases.get(normalized(value.label));
    const weight = percentage(value.weight);
    return category
      ? tag('industries_gics', category, value.label, weight)
      : unmapped('industries_gics', value.label, weight);
  });
}

const regionAliases = new Map<string, StableCategory>([
  ['europe', REGIONS.europe],
  ['greater europe', REGIONS.europe],
  ['european union', REGIONS.europe],
  ['americas', REGIONS.americas],
  ['north america', REGIONS.americas],
  ['south america', REGIONS.americas],
  ['latin america', REGIONS.americas],
  ['asia', REGIONS.asia],
  ['greater asia', REGIONS.asia],
  ['africa', REGIONS.africa],
  ['oceania', REGIONS.oceania],
  ['australasia', REGIONS.oceania],
]);

export function mapRegions(
  values: Array<{ label: string; weight?: number | string | null }>,
): ProposedTag[] {
  return values.map((value) => {
    const category = regionAliases.get(normalized(value.label));
    const weight = percentage(value.weight);
    return category
      ? tag('regions', category, value.label, weight)
      : unmapped('regions', value.label, weight);
  });
}
