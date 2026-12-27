export const GENERATED_NOTES_START = '[Wealthfolio FundFacts enrichment]';
export const GENERATED_NOTES_END = '[/Wealthfolio FundFacts enrichment]';

export function mergeGeneratedNotes(existing: string | null, generated: string): string {
  const startIndex = existing?.indexOf(GENERATED_NOTES_START) ?? -1;
  const endIndex =
    startIndex >= 0 && existing
      ? existing.indexOf(GENERATED_NOTES_END, startIndex + GENERATED_NOTES_START.length)
      : -1;

  const userText =
    startIndex >= 0 && endIndex >= 0 && existing
      ? `${existing.slice(0, startIndex)}${existing.slice(endIndex + GENERATED_NOTES_END.length)}`
          .trim()
      : (existing ?? '').trim();

  const block = `${GENERATED_NOTES_START}\n${generated.trim()}\n${GENERATED_NOTES_END}`;
  return userText ? `${userText}\n\n${block}` : block;
}

export function buildGeneratedNotes(input: {
  objective: string | null;
  issuer: string | null;
  domicile: string | null;
  profileCategory: string | null;
  riskBand: string | null;
  regionFocus: string | null;
  sectorTilt: string | null;
  sfdrArticle: string | number | null;
  dataAsOf: string | null;
  isin: string;
  enrichedAt: string;
}): string {
  const lines = [
    `ISIN: ${input.isin}`,
    input.objective ? `Investment objective: ${input.objective}` : null,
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
    `Enrichment date: ${input.enrichedAt}`,
    'Source: generated from FundFacts',
  ];
  return lines.filter((line): line is string => Boolean(line)).join('\n');
}
