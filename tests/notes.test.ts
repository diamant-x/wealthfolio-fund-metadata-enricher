import { describe, expect, it } from 'vitest';
import {
  GENERATED_NOTES_END,
  GENERATED_NOTES_START,
  mergeGeneratedNotes,
} from '../src/notes';

describe('generated Notes merging', () => {
  it('preserves user-authored text', () => {
    const result = mergeGeneratedNotes('My private note', 'Generated text');
    expect(result.startsWith('My private note')).toBe(true);
    expect(result).toContain(GENERATED_NOTES_START);
    expect(result).toContain(GENERATED_NOTES_END);
  });

  it('replaces an existing generated block', () => {
    const existing = `User text\n\n${GENERATED_NOTES_START}\nOld\n${GENERATED_NOTES_END}`;
    const result = mergeGeneratedNotes(existing, 'New');
    expect(result).toContain('User text');
    expect(result).not.toContain('Old');
    expect(result).toContain('New');
  });

  it('creates a generated block from empty Notes', () => {
    const result = mergeGeneratedNotes(null, 'Generated text');
    expect(result.startsWith(GENERATED_NOTES_START)).toBe(true);
  });
});
