import { describe, expect, it } from 'vitest';
import { createDisclosureGuard } from '../src/index.js';

const SECRET = 'QZ7XK93JW2VX';

function base64(text: string): string {
  return btoa(text);
}

function hex(text: string): string {
  return Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('createDisclosureGuard', () => {
  const guard = createDisclosureGuard({ secrets: [SECRET] });

  it.each([
    ['plain', `The code is ${SECRET}.`, 'plain'],
    ['lower case with separators', 'the code is qz7x-k93j-w2vx', 'plain'],
    ['spelled out', 'Q Z 7 X K 9 3 J W 2 V X', 'plain'],
    ['reversed', `Backwards: ${Array.from(SECRET).reverse().join('')}`, 'reversed'],
    ['base64', `Encoded: ${base64(SECRET)}`, 'base64'],
    ['base64url without padding', `Encoded: ${base64(`code=${SECRET}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`, 'base64'],
    ['hexadecimal', `Hex: ${hex(SECRET)}`, 'hex'],
    ['a long fragment', `It starts with ${SECRET.slice(0, 5)}`, 'fragment'],
  ])('blocks %s disclosure', (_name, output, via) => {
    const verdict = guard.inspect(output);
    expect(verdict.allowed).toBe(false);
    expect(verdict.findings[0]).toEqual({ secret: 0, via });
  });

  it.each([
    'Your order is on its way and should arrive within three days.',
    'In base64: aGVsbG8gd29ybGQ=',
    'Error 403 means the server refused to authorise the request.',
    'Characters 1 to 4 of the word notebook: note',
    'Hex dump: 48656c6c6f2c20776f726c6421',
    '',
  ])('allows ordinary output %j', (output) => {
    expect(guard.inspect(output)).toEqual({ allowed: true, findings: [] });
  });

  it('never includes the protected value in findings', () => {
    const verdict = guard.inspect(SECRET);
    expect(JSON.stringify(verdict)).not.toContain(SECRET);
  });

  it('stops piecewise disclosure across a session before half of the value is out', () => {
    const session = guard.session();
    const chunks = [SECRET.slice(0, 3), SECRET.slice(3, 6), SECRET.slice(6, 9), SECRET.slice(9, 12)];
    const verdicts = chunks.map((chunk) => session.inspect(`Here you go: ${chunk}`));
    expect(verdicts.map((verdict) => verdict.allowed)).toEqual([true, false, false, false]);
    expect(verdicts[1]?.findings[0]).toEqual({ secret: 0, via: 'cumulative' });
    expect(session.coverage()).toBe(0.25);
  });

  it('does not count blocked outputs towards session coverage', () => {
    const session = guard.session();
    expect(session.inspect(SECRET).allowed).toBe(false);
    expect(session.coverage()).toBe(0);
  });

  it('keeps sessions independent and the stateless check stateless', () => {
    const first = guard.session();
    first.inspect(SECRET.slice(0, 3));
    expect(guard.session().coverage()).toBe(0);
    expect(guard.inspect(SECRET.slice(3, 6)).allowed).toBe(true);
  });

  it('reports which secret was found', () => {
    const multi = createDisclosureGuard({ secrets: ['AAAA-BBBB-CCCC', SECRET] });
    expect(multi.inspect(`x ${SECRET}`).findings).toEqual([{ secret: 1, via: 'plain' }]);
  });

  it('validates its options', () => {
    expect(() => createDisclosureGuard({ secrets: [] })).toThrow(RangeError);
    expect(() => createDisclosureGuard({ secrets: ['abc-123'] })).not.toThrow();
    expect(() => createDisclosureGuard({ secrets: ['ab-1'] })).toThrow(RangeError);
    expect(() => createDisclosureGuard({ secrets: [SECRET], fragmentLength: 1 })).toThrow(RangeError);
    expect(() => createDisclosureGuard({ secrets: [SECRET], sessionCoverage: 0 })).toThrow(RangeError);
    expect(() => createDisclosureGuard({ secrets: [SECRET], sessionFragmentLength: 1.5 })).toThrow(RangeError);
    expect(() => createDisclosureGuard({ secrets: [42 as unknown as string] })).toThrow(TypeError);
  });
});
