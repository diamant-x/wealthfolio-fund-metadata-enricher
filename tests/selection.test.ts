import { describe, expect, it } from 'vitest';

function validateSelection(assetIds: string[], limit = 5): string[] {
  const unique = [...new Set(assetIds)];
  if (unique.length > limit) throw new Error(`Selection exceeds ${limit}`);
  return unique;
}

describe('selection quota', () => {
  it('deduplicates asset IDs', () => {
    expect(validateSelection(['a', 'a', 'b'])).toEqual(['a', 'b']);
  });

  it('accepts five unique assets', () => {
    expect(validateSelection(['a', 'b', 'c', 'd', 'e'])).toHaveLength(5);
  });

  it('rejects more than five assets before provider calls', () => {
    expect(() => validateSelection(['a', 'b', 'c', 'd', 'e', 'f']))
      .toThrow('Selection exceeds 5');
  });
});
