export interface EodhdSearchResult {
  Code: string;
  Exchange: string;
  Name: string;
  Type?: string;
  Country?: string;
  Currency?: string;
  ISIN?: string | null;
}

export interface EodhdAllocation {
  Type?: string;
  Name?: string;
  'Net_%'?: number | null;
  'Amount_%'?: number | null;
  'Stocks_%'?: number | null;
  Weight?: number | string | null;
}

export interface EodhdFundamentals {
  General: {
    Code: string;
    Type?: string;
    Name: string;
    Exchange?: string;
    CurrencyCode?: string;
    CurrencyName?: string;
    CountryName?: string;
    ISIN?: string | null;
    Fund_Summary?: string | null;
    Fund_Family?: string | null;
  };
  MutualFund_Data?: {
    Nav?: number | null;
    Update_Date?: string | null;
    Inception_Date?: string | null;
    Domicile?: string | null;
    Currency?: string | null;
    Expense_Ratio?: number | null;
    Expense_Ratio_Date?: string | null;
    Asset_Allocation?: Record<string, EodhdAllocation>;
    Sector_Weights?: Record<string, Record<string, EodhdAllocation>>;
    World_Regions?: Record<string, Record<string, EodhdAllocation>>;
    Top_Countries?: Record<string, EodhdAllocation>;
  };
}

export interface RawEodhdCacheRecord {
  schemaVersion: 1;
  provider: 'EODHD';
  isin: string;
  symbol: string;
  exchange: string;
  fetchedAt: string;
  searchRawJson: string;
  fundamentalsRawJson: string;
}
