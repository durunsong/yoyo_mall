## F1 市场语言与交易规则

验收代码 `383abf7f5b81c9df0660fba6cf7999feb457afd1`（业务代码 `65431b2a622a658bf0798b9b1b1e56690f356559`，随后只改两个测试文件），main `f46ada8fe70afed0257eddde20dce9b35d41f590`，E5 `36aea8e2c9dbef790602adce7878e9c32674b7ee`。按用户要求不用 engineering-standards，案例路径、版本不适用；沿用 AGENTS、Next 16.3.3 本地指南、eligibleCurrency 和现有原币精度策略。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker PostgreSQL 18.1 / Chrome + Playwright 1.61.1 / OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/regional.test.ts` 先缺模块再缺 regionalLocale，修后 2/2。05100 可空地区规则，后台编辑、偏好和 SSR、结算/地址簿/订单校验；无规则沿用旧口径，不改历史单据。`pnpm db:generate`、隔离 URL `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 升级及恢复 USD 12、`--only jest` 隔离集成通过（含 USD 12.99、JPY 500、EUR 9.55 模拟支付和原币退款）。
- `python3 tests/e2e/batch.py --only address cart market_currency market_price lanes landed refund` 迁移、schema diff、pnpm build、11/12 浏览器组通过；catalog 累积场景超过原 300s。串行发现 `localized-search.cjs` 320px 读到了侧栏动画中间值 40px，改为等待真实过渡结束才测量，保留宽度断言并调整外层总时限。复用同一隔离构建、各建新库，batch.py 串行补跑 address（增加报价次数断言）、定向 localized-search、完整 catalog + backfill 均通过。
- `regional.cjs`、`shipping.cjs` 实测键盘及 320/1024/1920、中英只切语言报价次数、Suite C、优惠后 USD 109 不变，JP 1599 / FR 12.34，HKD、证件、缺价、运费币错配、无效邮编和电话拒绝，停用日语后保留 JPY；换币确认、禁售与配送重算、EUR 155 退款 55+100、旧 USD 114 不变。未触及真实支付、外部翻译或生产，连续同单旅程归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（314/314）、`openspec validate configure-regional-shopping-rules --strict`、`openspec validate --all --strict`（94/94）、UTF-8 和差异检查通过。
