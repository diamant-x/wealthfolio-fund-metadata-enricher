import type { ProposedTag } from './fundfacts/types';

export const GENERATED_NOTES_START = '[Wealthfolio fund metadata enrichment]';
export const GENERATED_NOTES_END = '[/Wealthfolio fund metadata enrichment]';
const LEGACY_NOTES_START = '[Wealthfolio FundFacts enrichment]';
const LEGACY_NOTES_END = '[/Wealthfolio FundFacts enrichment]';

export function mergeGeneratedNotes(existing: string | null, generated: string): string {
  const startToken = existing?.includes(GENERATED_NOTES_START)
    ? GENERATED_NOTES_START
    : LEGACY_NOTES_START;
  const endToken = startToken === GENERATED_NOTES_START
    ? GENERATED_NOTES_END
    : LEGACY_NOTES_END;
  const startIndex = existing?.indexOf(startToken) ?? -1;
  const endIndex =
    startIndex >= 0 && existing
      ? existing.indexOf(endToken, startIndex + startToken.length)
      : -1;

  const userText =
    startIndex >= 0 && endIndex >= 0 && existing
      ? `${existing.slice(0, startIndex)}${existing.slice(endIndex + endToken.length)}`
          .trim()
      : (existing ?? '').trim();

  const block = `${GENERATED_NOTES_START}\n${generated.trim()}\n${GENERATED_NOTES_END}`;
  return userText ? `${userText}\n\n${block}` : block;
}

export function buildGeneratedNotes(input: {
  objective: string | null;
  issuer: string | null;
  manager?: string | null;
  domicile: string | null;
  profileCategory: string | null;
  riskBand: string | null;
  regionFocus: string | null;
  sectorTilt: string | null;
  sfdrArticle: string | number | null;
  dataAsOf: string | null;
  isin: string;
  enrichedAt: string;
  provider: 'FundFacts' | 'EODHD';
  proposedTags?: {
    instrument_type: ProposedTag[];
    risk_category?: ProposedTag[];
    asset_classes: ProposedTag[];
    industries_gics: ProposedTag[];
    regions: ProposedTag[];
  };
}): string {
  const formatTag = (tag: ProposedTag): string =>
    `- ${tag.label} [${tag.key ?? 'unmapped'}]${tag.weight == null ? '' : ` — ${tag.weight}%`}`
      + (tag.mappingStatus === 'unmapped' ? ` (raw: ${tag.rawLabel})` : '');
  const tagSection = (title: string, tags: ProposedTag[] | undefined): string[] =>
    tags?.length
      ? [`${title}:`, ...tags.map(formatTag)]
      : [];
  const lines = [
    `ISIN: ${input.isin}`,
    input.objective ? `Investment objective: ${input.objective}` : null,
    input.manager
      ? `Manager: ${input.manager}`
      : null,
    input.issuer || input.domicile
      ? `Issuer/domicile: ${[input.issuer, input.domicile].filter(Boolean).join(' / ')}`
      : null,
    [
      input.profileCategory ? `category ${input.profileCategory}` : null,
      input.riskBand ? `risk ${input.riskBand}` : null,
      input.regionFocus ? `region ${input.regionFocus}` : null,
      input.sectorTilt ? `sector tilt ${input.sectorTilt}` : null,
      input.sfdrArticle ? `SFDR ${input.sfdrArticle}` : null,
    ].filter(Boolean).join(' | ') || null,
    input.dataAsOf ? `Provider data as of: ${input.dataAsOf}` : null,
    'Wealthfolio classification proposals (manual):',
    ...tagSection(
      'Instrument Type',
      input.proposedTags?.instrument_type,
    ),
    ...tagSection(
      'Risk Category',
      input.proposedTags?.risk_category,
    ),
    ...tagSection(
      'Asset Classes',
      input.proposedTags?.asset_classes,
    ),
    ...tagSection(
      'Industries (GICS)',
      input.proposedTags?.industries_gics,
    ),
    ...tagSection(
      'Regions',
      input.proposedTags?.regions,
    ),
    `Enrichment date: ${input.enrichedAt}`,
    `Source: generated from ${input.provider}`,
  ];
  return lines.filter((line): line is string => Boolean(line)).join('\n');
}
