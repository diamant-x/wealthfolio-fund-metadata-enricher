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
    if (index % 2 === 1) {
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
  for (const candidate of explicitCandidates) {
    const normalized = normalizeIsin(candidate);
    if (normalized) {
      return { isin: normalized, status: isValidIsin(normalized) ? 'valid' : 'invalid' };
    }
  }

  const fallbackCandidates = [profile.displayCode, profile.instrumentSymbol, hint];
  for (const candidate of fallbackCandidates) {
    if (typeof candidate !== 'string') continue;
    const match = candidate.trim().toUpperCase().match(/(?<![A-Z0-9])[A-Z]{2}[A-Z0-9]{9}[0-9](?![A-Z0-9])/);
    if (match) {
      return { isin: match[0], status: isValidIsin(match[0]) ? 'valid' : 'invalid' };
    }
  }

  return { isin: null, status: 'missing' };
}
