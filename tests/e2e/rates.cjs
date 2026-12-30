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
      assert.equal(
        (await guest.request.patch(api, { data: {} })).status(),
        401,
      );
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
    await open();
    const auto = panel.getByRole('region', { name: '自动更新' });
    const control = name => auto.getByRole('button', { name, exact: true });
    const action = async (name, result) => {
      const wait = a.waitForResponse(
        r => r.url() === base + api && r.request().method() === 'PATCH',
      );
      await control(name).press('Enter');
      assert.equal((await (await wait).json()).result, result);
      await panel
        .getByRole('status')
        .filter({ hasText: /已保存|已更新|重复|较旧|超时|无效/ })
        .waitFor();
    };
    await auto.getByLabel('频率（秒）').fill('1');
    await auto.getByLabel('有效期（秒）').fill('8');
    await action('启用模拟源', 'SAVED');
    const submit = async (rate, time, result) => {
      await auto.getByLabel('样本时点（UTC）').fill(time);
      await auto.getByLabel('样本汇率').fill(rate);
      await action('立即补跑', result);
    };
    const time = new Date(Date.now() - 3500).toISOString();
    await submit('7.31', time, 'PUBLISHED');
    const [autoVersion] = await history();
    assert.equal(autoVersion.source, 'fixture');
    assert.equal((await trial('100', 'USD', 'CNY')).amount, '731.00');
    await auto.getByText(/上次成功：\d/).waitFor();
    await submit('7.31', time, 'DUPLICATE');
    await submit(
      '7.30',
      new Date(+new Date(time) - 100).toISOString(),
      'STALE',
    );
    await submit('-8', new Date().toISOString(), 'INVALID');
    await action('模拟超时', 'TIMEOUT');
    await auto.getByRole('alert').filter({ hasText: '超时' }).waitFor();
    assert.equal((await history()).length, 5);
    await new Promise(resolve =>
      setTimeout(
        resolve,
        Math.max(0, Date.parse(autoVersion.endsAt) - Date.now() + 100),
      ),
    );
    assert.equal((await trial('100', 'USD', 'CNY', 422)).error, 'EXPIRED');
    await submit('7.32', new Date().toISOString(), 'PUBLISHED');
    await put({ ...payload, rate: '7.5', revision: 6 }, 200);
    await open();
    await auto.getByText('人工锁定中').waitFor();
    assert(await control('立即补跑').isDisabled());
    assert.equal((await trial('100', 'USD', 'CNY')).amount, '750.00');
    await action('解锁并恢复自动', 'SAVED');
    await submit('7.33', new Date().toISOString(), 'PUBLISHED');
    assert.equal((await trial('100', 'USD', 'CNY')).amount, '733.00');
    await action('停用自动更新', 'SAVED');
    await control('启用模拟源').waitFor();
    assert.equal((await history()).length, 8);
    assert.deepEqual(
      await prisma.order.findUnique({ where: { id: old.id } }),
      old,
    );
    console.log(
      'Auto FX: 731, duplicate, stale, invalid, timeout, expiry, 732, manual lock 750, resume 733, disabled',
    );
    await a.goto('/admin/orders/' + old.id);
    await a.getByText(/\$100/).first().waitFor();
    console.log(
      'USD 100 → CNY 720.00, inverse 100.00, JPY 151, two operators 200/409, replay, restore v3, expiry, original USD 100 OK',
    );
  });
};
