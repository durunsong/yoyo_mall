## B7 · 锁定市场报价并按原币收退

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）；先合 [B6 #107](https://github.com/durunsong/yoyo_mall/pull/107) `1772aba50c965b169d1c6b8c846f09a554d89c9b` 及其前置，验收包含上述提交。跨期链路归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 将 B3 实际销售单元报价用于试算和串行化建单，替换原币相等的临时限制。保留市场和地址、禁售、重量、费用、券、精度和有效期保护。指纹 v2 和已有订单行 JSON 冻结市场版本、单元、原币金额、价源和规则版本、不可变汇率版本 ID、运区、券和订单级费项。相同金额换币或版本也需重确认。没有新增迁移或回写旧单；切换时未成交的 v1 报价需重报。紧急时暂停新建单，保留原币查付退、预留释放和对账，不倒退外部动作。
- 红灯：合规 EUR 本应返回 409 重报，原实现返回 400；修复后核实 USD/EUR 总额同为 114、券后 110，相同汇率切版本拒旧，无占用；并发确认只建一单、一次预留。原 B3 临时禁止所有跨币结算的断言改验 CNY 指定价 699、SKU 汇率价 792，保留未配置、禁售、过期拒绝。分库支付路由用测试传输核实 EUR 955 最小单位、USD、JPY，收款重试、错误通知、部分退和退清、拒超退。
- `tests/e2e/market-checkout.cjs`：登录后在 `/cart` 仅换交易币，USD 50 → EUR 40，`/checkout` 用 5 欧元券，估费与报价逐项相同。重发等值汇率，旧报价要求确认；并发提交只生成一单。停用 EUR 后另一报价不能建单，改价、换英国市场和中文后，原单仍显示并补付 €35；拒等额美元回调、重放欧元回调，库存和券仅结算一次，退款 10 + 25 整笔核对。首次复测发现之前用例已下架目标市场，改用独立英国样本。测试 SDK、收款及退款传输均为模拟，未操作生产、实付或外发邮件。
- 用户免用 engineering-standards，无外部案例或 SHA。依据项目约定及安装版 Next 16.3.3 Route Handlers、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 531 处）、`pnpm lint:check`（0 错误 204 警告）退出 0。`python3 tests/e2e/batch.py --only jest recovery refund cancellation variant cart legacy` 退出 0：迁移、结构对照、生产构建、214 个 Jest 和 76 个分库集成、6 组 Chrome 全通过，批次 9452157b34e6 已清理。
- `openspec validate --all --strict` 42/42，任务 11/11；14 文件 UTF-8、链接及空白检查通过。
