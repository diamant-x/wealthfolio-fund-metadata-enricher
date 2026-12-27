export const TAXONOMY_IDS = {
  instrumentType: 'instrument_type',
  riskCategory: 'risk_category',
  assetClasses: 'asset_classes',
  industriesGics: 'industries_gics',
  regions: 'regions',
} as const;

export const INSTRUMENT_TYPES = {
  stock: { key: 'EQUITY_SECURITY', label: 'Stocks' },
  bond: { key: 'DEBT_SECURITY', label: 'Bonds' },
  fund: { key: 'FUND', label: 'Funds' },
  mutualFund: { key: 'FUND_MUTUAL', label: 'Mutual Fund' },
  etf: { key: 'ETF', label: 'ETF' },
  other: { key: 'OTHER_UNKNOWN', label: 'Unknown Instrument' },
} as const;

export const RISK_CATEGORIES = {
  unknown: { key: 'UNKNOWN', label: 'Unknown' },
  low: { key: 'LOW', label: 'Low' },
  medium: { key: 'MEDIUM', label: 'Medium' },
  high: { key: 'HIGH', label: 'High' },
} as const;

export const ASSET_CLASSES = {
  CASH: { key: 'CASH', label: 'Cash' },
  EQUITY: { key: 'EQUITY', label: 'Equity' },
  FIXED_INCOME: { key: 'FIXED_INCOME', label: 'Fixed Income' },
  REAL_ESTATE: { key: 'REAL_ESTATE', label: 'Real Estate' },
  COMMODITIES: { key: 'COMMODITIES', label: 'Commodities' },
  ALTERNATIVES: { key: 'ALTERNATIVES', label: 'Alternatives' },
  DIGITAL_ASSETS: { key: 'DIGITAL_ASSETS', label: 'Digital Assets' },
} as const;

export const GICS_SECTORS = {
  '10': { key: '10', label: 'Energy' },
  '15': { key: '15', label: 'Materials' },
  '20': { key: '20', label: 'Industrials' },
  '25': { key: '25', label: 'Consumer Discretionary' },
  '30': { key: '30', label: 'Consumer Staples' },
  '35': { key: '35', label: 'Health Care' },
  '40': { key: '40', label: 'Financials' },
  '45': { key: '45', label: 'Information Technology' },
  '50': { key: '50', label: 'Communication Services' },
  '55': { key: '55', label: 'Utilities' },
  '60': { key: '60', label: 'Real Estate' },
} as const;

export const REGIONS = {
  europe: { key: 'R10', label: 'Europe' },
  americas: { key: 'R20', label: 'Americas' },
  asia: { key: 'R30', label: 'Asia' },
  africa: { key: 'R40', label: 'Africa' },
  oceania: { key: 'R50', label: 'Oceania' },
} as const;

export type StableCategory = { key: string; label: string };
