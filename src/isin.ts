export function normalizeIsin(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toUpperCase();
  return /^([A-Z]{2}[A-Z0-9]{9}[0-9])$/.test(normalized) ? normalized : null;
}

export function isValidIsin(value: unknown): value is string {
  const isin = normalizeIsin(value);
  if (!isin) return false;

  let digits = '';
  for (const char of isin) {
    digits += /^[A-Z]$/.test(char) ? String(char.charCodeAt(0) - 55) : char;
  }

  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    const digitChar = digits[index];
    let digit = Number(digitChar);
    if ((digits.length - index) % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function extractIsin(profile: Record<string, unknown>, hint: unknown): {
  isin: string | null;
  status: 'valid' | 'invalid' | 'missing';
} {
  const explicitCandidates = [
    profile.isin,
    profile.ISIN,
    profile.instrumentIsin,
    profile.instrumentISIN,
  ];
  let invalidCandidate: string | null = null;
  const candidates = [...explicitCandidates];

  candidates.push(
    profile.displayCode,
    profile.instrumentSymbol,
    profile.metadata,
    profile.providerConfig,
    hint,
  );
  const scanStrings = (value: unknown, depth = 0): string[] => {
    if (depth > 4 || value === null || value === undefined) return [];
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) {
      return value.flatMap((item) => scanStrings(item, depth + 1));
    }
    if (typeof value === 'object') {
      return Object.values(value).flatMap((item) => scanStrings(item, depth + 1));
    }
    return [];
  };

  for (const candidate of candidates) {
    for (const value of scanStrings(candidate)) {
      const normalized = normalizeIsin(value);
      if (normalized) {
        if (isValidIsin(normalized)) return { isin: normalized, status: 'valid' };
        invalidCandidate ??= normalized;
        continue;
      }
      const match = value.trim().toUpperCase().match(
        /(?<![A-Z0-9])[A-Z]{2}[A-Z0-9]{9}[0-9](?![A-Z0-9])/,
      );
      if (match) {
        if (isValidIsin(match[0])) return { isin: match[0], status: 'valid' };
        invalidCandidate ??= match[0];
      }
    }
  }

  return invalidCandidate
    ? { isin: invalidCandidate, status: 'invalid' }
    : { isin: null, status: 'missing' };
}
