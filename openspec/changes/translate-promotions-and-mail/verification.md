## E4 活动、优惠券与邮件

验收代码 `53646a5b4f6abd8c151eada9c7722f0a87bc0d23`，`main` `f46ada8fe70afed0257eddde20dce9b35d41f590`，集成 E3 `ecc71a640378bf0d6f687b88d7dfe513ff6918d0`。按用户要求不用 engineering-standards，案例路径和版本不适用。按项目 AGENTS、Next 16.3.3 本地指南和现有 D2/D4 规则验证。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker PostgreSQL 18.1 / Chrome + Playwright 1.61.1 / OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/email/campaign-template.test.ts` 首次日语 TEMPLATE_REQUIRED（2 绿 1 红），修后 3/3。迁移 05000 独立邮件原文和版本，活动条款与模板版本绑定审批，投递前重读；不改旧发送记录与优惠计算。`pnpm db:generate`、隔离 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 修复复选框类型后通过。
- `python3 tests/e2e/batch.py --only promotions audiences mail` 迁移、结构比对、pnpm build、audiences 和 mail 通过，老促销加购等待 POST 9 秒超时。复用该构建，新隔离库串行运行 batch.py 三组（外层超时 350s，不改断言）全部通过。`localized-offer.cjs` 与 `localized-mail.cjs` 覆盖原页键盘、320/1024/1920、未审拒绝、日语同券 USD 100 → 95、未到期开始时间和禁售市场拒绝，五字段盘点、变量损坏、旧审批、退订和未订阅阻断，合规样本仅投递一次，重放及旧记录不变。
- 独立加载 catalog 中 `tests/e2e/offer-worker.cjs` 通过，回环仅收到合成占位模板，无受众资料；未跑完整 catalog。未真实发信或调用外部翻译。扩展语言需有中英原文，固定退订尾注非中文保持英语。跨项归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误，192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（311/311）、`openspec validate translate-promotions-and-mail --strict`、`openspec validate --all --strict`（92/92）、差异和 UTF-8 检查通过。
