const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (prisma, base) => {
  const api = '/api/admin/exchange-rates';
  await adminSession(prisma, base, async ({ a, ctx, email }) => {
    const payload = {
      base: 'USD',
      target: 'CNY',
      source: 'isolated test',
      revision: 0,
      rate: '7.20',
      adjustment: '0',
      precision: 2,
      rounding: 'HALF_UP',
      ending: null,
      reversible: true,
      startsAt: new Date(Date.now() - 60000).toISOString(),
      endsAt: new Date(Date.now() + 3600000).toISOString(),
    };
    const guest = await a.context().browser().newContext({ baseURL: base });
    try {
      assert.equal(
        (await guest.request.put(api, { data: payload })).status(),
        401,
      );
      assert.equal((await guest.request.get(api)).status(), 401);
    } finally {
      await guest.close();
    }
    const put = async (data, status) => {
      const response = await ctx.request.put(api, { data });
      assert.equal(response.status(), status);
    };
    for (const data of [
      { rate: '0' },
      { rate: '-1' },
      { rate: '1.2345678901234' },
      { rounding: 'UNAPPROVED' },
      { adjustment: '-100' },
      { adjustment: '2', reversible: true },
      { base: '' },
      { target: 'JPY', precision: 0, ending: '99' },
      { endsAt: new Date(0).toISOString() },
    ])
      await put({ ...payload, ...data }, 400);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const old = await prisma.order.create({
      data: {
        orderNumber: 'FX-OLD',
        userId: user.id,
        currency: 'USD',
        subtotal: 100,
        totalAmount: 100,
      },
    });
    const legacy = await prisma.currencyRate.create({
      data: {
        baseCurrency: 'USD',
        targetCurrency: 'CNY',
        rate: 9,
        source: 'historical',
      },
    });
    const trial = async (amount, base, target, status = 200) => {
      const res = await ctx.request.post(api, {
        data: { amount, base, target },
      });
      assert.equal(res.status(), status);
      return res.json();
    };
    assert.equal((await trial('100', 'USD', 'CNY', 422)).error, 'NO_RATE');
    assert.equal((await trial('100', 'USD', 'USD')).amount, '100.00');
    const history = async () =>
      (await (await ctx.request.get(api)).json()).versions.filter(
        v => v.pair === 'CNY/USD',
      );
    const panel = a.getByRole('region', { name: '手动汇率' });
    const open = async () => {
      await a.goto('/admin/settings');
      await panel.getByLabel(/汇率（1 USD/).waitFor();
    };
    const press = async (name, expected) => {
      await panel.getByRole('button', { name, exact: true }).press('Enter');
      await panel.getByRole('status').filter({ hasText: expected }).waitFor();
    };
    const interval = async () => {
      const local = ms =>
        new Date(ms - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
      await panel.getByLabel('生效时间').fill(local(Date.now() - 120000));
      await panel.getByLabel('截止时间').fill(local(Date.now() + 3600000));
    };
    await open();
    await interval();
    await panel.getByLabel(/汇率（1 USD/).fill('7.20');
    await panel.getByLabel('汇率来源').fill('isolated test');
    await panel.getByLabel(/舍入方式/).selectOption('HALF_UP');
    await panel.getByLabel(/批准逆向/).check();
    await press('发布汇率 v1', '已发布 USD → CNY v1');
    await panel.getByLabel('试算金额').fill('100');
    await press('试算 USD → CNY', 'CNY 720.00 · v1 · 正向');
    await panel.getByLabel('试算金额').fill('720');
    await press('试算 CNY → USD', 'USD 100.00 · v1 · 逆向');
    const [one] = await history();
    assert.equal(one.operator, user.id);
    await put({ ...payload, revision: 1, base: 'CNY', target: 'USD' }, 400);
    const first = { ...payload, rate: '7.30', revision: 1 };
    const second = { ...first, rate: '7.40' };
    await adminSession(prisma, base, async ({ ctx: other }) => {
      const [x, y] = await Promise.all([
        ctx.request.put(api, { data: first }),
        other.request.put(api, { data: second }),
      ]);
      assert.deepEqual([x.status(), y.status()].sort(), [200, 409]);
      const retry = x.ok()
        ? await ctx.request.put(api, { data: first })
        : await other.request.put(api, { data: second });
      assert.equal(retry.status(), 200);
      assert.equal((await history()).length, 2);
      assert.equal(
        (await trial('100', 'USD', 'CNY')).amount,
        x.ok() ? '730.00' : '740.00',
      );
    });
    await a.setViewportSize({ width: 390, height: 844 });
    await open();
    await interval();
    await panel.locator('summary').press('Enter');
    await press('恢复 v1', '已发布 USD → CNY v3');
    const rows = await history();
    assert.equal(rows.length, 3);
    assert.equal(rows[0].restoredFrom, one.id);
    assert.equal((await trial('100', 'USD', 'CNY')).amount, '720.00');
    const until = Date.now() + 1300;
    await put(
      { ...payload, revision: 3, endsAt: new Date(until).toISOString() },
      200,
    );
    await put({ ...payload, target: 'JPY', rate: '150.5', precision: 0 }, 200);
    assert.equal((await trial('1', 'USD', 'JPY')).amount, '151');
    await new Promise(resolve =>
      setTimeout(resolve, Math.max(0, until - Date.now() + 50)),
    );
    assert.equal((await trial('100', 'USD', 'CNY', 422)).error, 'EXPIRED');
    assert.deepEqual(
      await prisma.currencyRate.findUnique({ where: { id: legacy.id } }),
      legacy,
    );
    assert.deepEqual(
      await prisma.order.findUnique({ where: { id: old.id } }),
      old,
    );
    assert.equal(await prisma.rateVersion.count(), 5);
    await a.goto('/admin/orders/' + old.id);
    await a.getByText(/\$100/).first().waitFor();
    console.log(
      'USD 100 → CNY 720.00, inverse 100.00, JPY 151, two operators 200/409, replay, restore v3, expiry, original USD 100 OK',
    );
  });
};
