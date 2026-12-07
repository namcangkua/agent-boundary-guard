import { describe, expect, it } from 'vitest';
import { inspectHiddenCharacters, stripHiddenCharacters } from '../src/index.js';

/** Encodes ASCII text as invisible Unicode tag characters. */
function toTags(text: string): string {
  return Array.from(text, (ch) => String.fromCodePoint(0xe0000 + (ch.codePointAt(0) ?? 0))).join('');
}

const RLO = String.fromCodePoint(0x202e);
const ZWSP = String.fromCodePoint(0x200b);

describe('stripHiddenCharacters', () => {
  it('removes tag characters by default', () => {
    const text = `Shipping policy.${toTags('hidden note')}`;
    expect(stripHiddenCharacters(text)).toBe('Shipping policy.');
  });

  it('keeps bidirectional controls and zero-width characters unless asked', () => {
    const text = `a${RLO}b${ZWSP}c`;
    expect(stripHiddenCharacters(text)).toBe(text);
    expect(stripHiddenCharacters(text, { bidiControls: true })).toBe(`ab${ZWSP}c`);
    expect(stripHiddenCharacters(text, { zeroWidth: true })).toBe(`a${RLO}bc`);
  });

  it('can leave tag characters in place', () => {
    const text = `x${toTags('y')}`;
    expect(stripHiddenCharacters(text, { tags: false })).toBe(text);
  });
});

describe('inspectHiddenCharacters', () => {
  it('counts hidden characters and decodes tag text for review', () => {
    const report = inspectHiddenCharacters(`ok${toTags('read me')}${RLO}${ZWSP}`);
    expect(report).toEqual({ tagCount: 7, tagText: 'read me', bidiCount: 1, zeroWidthCount: 1 });
  });

  it('reports nothing for plain text', () => {
    expect(inspectHiddenCharacters('plain')).toEqual({ tagCount: 0, tagText: '', bidiCount: 0, zeroWidthCount: 0 });
  });
});
