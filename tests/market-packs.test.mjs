import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const base = 'public/locales/en-US';
const reference = Object.fromEntries(
  readdirSync(base)
    .filter(file => file.endsWith('.json') && file !== 'admin.json')
    .map(file => [file.slice(0, -5), read(`${base}/${file}`)]),
);
const tokens = value => (value.match(/\{\{\w+\}\}/g) ?? []).sort();
for (const locale of ['ja-JP', 'fr-FR']) {
  test(`${locale} covers every storefront key and preserves variables`, () => {
    const pack = read(`docs/language-packs/${locale}.json`);
    const unchanged = new Set();
    function check(source, value, path) {
      if (typeof source === 'string') {
        assert.ok(typeof value === 'string' && value.trim(), path);
        assert.deepEqual(tokens(value), tokens(source), path);
        assert.doesNotMatch(
          value.replace(/\{\{\w+\}\}/g, ''),
          /[{}<>\u0000]/,
          path,
        );
        if (source === value) unchanged.add(source);
        return;
      }
      assert.deepEqual(
        Object.keys(value).sort(),
        Object.keys(source).sort(),
        path,
      );
      for (const key of Object.keys(source))
        check(source[key], value[key], `${path}.${key}`);
    }
    check(reference, pack, locale);
    // French cognates and the unchanged star count are intentional.
    const allowed =
      locale === 'fr-FR'
        ? [
            'Date',
            'Dimensions',
            'Images',
            'Menu',
            'Message',
            'Notifications',
            'Options',
            'Stock',
            '{{count}} ★',
          ]
        : [];
    assert.deepEqual(
      [...unchanged].filter(text => !allowed.includes(text)),
      [],
    );
  });
}
