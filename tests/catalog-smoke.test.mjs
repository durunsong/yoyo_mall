import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const workflow = readFileSync('.github/workflows/catalog-smoke.yml', 'utf8');
const script = workflow.split("<<'JS'\n")[1].split('\n          JS')[0];

// Exercise the actual deployment script without a checkout or network on the runner.
function fixture({ badLink, oldLinks, badProduct, catalogStatus }) {
  const item = { id: 'old-id', status: 'PUBLISHED', price: '12' };
  globalThis.fetch = async (url, options) => {
    const { origin, pathname, search } = new URL(url);
    assert.equal(origin, 'https://yoyo-mall.vercel.app');
    assert.equal(options.redirect, 'error');
    console.log('GET', pathname + search);
    if (search.includes('PUBLISHED'))
      return Response.json(
        { success: true, data: [item], pagination: { total: 1 } },
        { status: catalogStatus ?? 200 },
      );
    if (search.includes('DRAFT'))
      return Response.json({
        success: true,
        data: [],
        pagination: { total: 0 },
      });
    if (pathname === '/api/products/old-id')
      return Response.json({ success: true, data: item });
    if (pathname === '/api/products/old-id/realtime')
      return Response.json({
        success: true,
        data: { variants: [], price: 12 },
      });
    if (pathname.endsWith('/products')) {
      if (pathname === '/zh-CN/products' && badLink !== undefined)
        return new Response(badLink);
      const prefix =
        pathname === '/products'
          ? oldLinks
            ? ''
            : '/en-US'
          : pathname.slice(0, 6);
      return new Response(`<a href="${prefix}/products/%E6%9E%B6">Shelf</a>`);
    }
    if (badProduct && pathname.startsWith('/zh-CN/'))
      return new Response(
        '<script type="application/ld+json">{}</script><div>"@type":"Product"</div>',
      );
    return new Response(
      '<script type="application/ld+json">{"@type":"Product"}</script>',
    );
  };
}

function run(options) {
  return spawnSync(process.execPath, ['--input-type=module'], {
    input: `(${fixture})(${JSON.stringify(options)});\n${script}`,
    encoding: 'utf8',
    timeout: 5000,
  });
}
for (const oldLinks of [true, false]) {
  test(`checks localized targets and legacy ID (legacy listing links: ${oldLinks})`, () => {
    const result = run({ oldLinks });
    assert.equal(result.status, 0, result.stderr);
    for (const path of [
      '/products/old-id',
      '/zh-CN/products/%E6%9E%B6',
      '/en-US/products/%E6%9E%B6',
    ])
      assert.ok(result.stdout.includes(`GET ${path}\n`), path);
  });
}
for (const badLink of [
  '',
  '<a data-href="/zh-CN/products/x">',
  '<a href="/en-US/products/x">',
  '<a href="//example.org/products/x">',
  '<a href="/zh-CN/products/%2e%2e">',
  '<a href="/zh-CN/products/a%2fb">',
  '<a href="/zh-CN/products/a%5cb">',
]) {
  test(`rejects missing or invalid link: ${badLink}`, () => {
    const result = run({ oldLinks: true, badLink });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No product link/);
  });
}
test('rejects a product marker outside JSON-LD', () => {
  assert.match(
    run({ oldLinks: true, badProduct: true }).stderr,
    /Missing product/,
  );
});
test('catalog 500 remains fatal, delivery diagnostics run independently', () => {
  const result = run({ catalogStatus: 500 });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /catalog 500/);
  assert.match(workflow, /id: delivery\s+if: ['"]?!cancelled\(\)/);
});
