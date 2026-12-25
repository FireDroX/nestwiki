import { EMAIL_REGEX } from './variables.global.js';

describe('EMAIL_REGEX', () => {
  it.each(['a@b.co', 'first.last+tag@sub.example.com', 'a@b..c', 'a@..c'])(
    'accepts %s',
    (email) => {
      expect(EMAIL_REGEX.test(email)).toBe(true);
    },
  );

  it.each(['', 'a', 'a@b', '@b.co', 'a@b.', 'a@.b', 'a b@c.co', 'a@b@c.co'])(
    'rejects "%s"',
    (email) => {
      expect(EMAIL_REGEX.test(email)).toBe(false);
    },
  );

  it('rejects a long hostile value in linear time', () => {
    const hostile = `!@${'!.'.repeat(25_000)}@`;
    const startedAt = performance.now();

    expect(EMAIL_REGEX.test(hostile)).toBe(false);
    expect(performance.now() - startedAt).toBeLessThan(100);
  });
});
