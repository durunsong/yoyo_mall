## F2 运营预览与市场启停

验收代码 `e5655030ce1ed85b208573adf135ba0e1043037a`（功能 `9f9e471e9d7e5238d00caa6510b3349f0c65c25e`，同步 main `566c47d8c9d99fb871493c5da4ff5cc377a19067` 后调整测试测量时机与分组时限），集成 F1 `fca5a398bc28eb746f339d82e90b633ebce23367` 及其前置。用户明确不使用 engineering-standards，案例路径和版本不适用；依据 AGENTS、Next 16.3.3 本地指南及现有报价、门禁、政策与库存规则。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker PostgreSQL 18.1、Playwright 1.61.1 + Chrome、OpenSpec 2.5.0。

- `src/lib/server/market-activation.test.ts` 先红：无预览凭据仍执行了一次修改。改为同事务复核当前能力、输入摘要和版本。`tests/e2e/market-activation.cjs` 再暴露排除未知 ID 仍通过预览，统一预览/发布校验后通过。只允许管理员给停用市场预填价格，复制不继承线路、审批或开通状态。
- `python3 tests/e2e/batch.py --only settings market_admin market_price market_locale`：迁移、schema diff、生产构建通过。初跑 home/support 在滚动及过渡中量尺寸、analytics 超时、catalog 购物车等待失败。等待真实过渡并滚入视口、扩展整组 analytics 时间后，重新构建复跑 16/17 通过（含以上四组），reserve 在定时上架等待响应超时。复用本次隔离构建，在新数据库以 batch.py 单组串行复测 reserve 通过：混合预占、回执重放、定时销售、历史订单与两规格库存。并发时序风险保留，不把复测表述为一次全绿。
- `sales-markets.cjs` / `regional.cjs` / `market-activation.cjs`：从设置进入，键盘及 320/1024/1920，缺包、关键身份、税费、政策、币种、线路和缺价商品均阻断；排除后禁售且回退不算完成。撤线后并发发布 409、越权 403，恢复后 JPY 1599，重复凭据只记录一次且无新增翻译，停用保留地址与交易历史，FR 仅复制安全选项。中英入口、游客/会员、EUR 155 退款 55+100 与旧单对照通过。无真实交易、发信或翻译；连续双市场旅程归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（317/317）、`openspec validate guide-market-activation --strict`、`openspec validate --all --strict`（95/95）、UTF-8 与差异检查通过。无 schema 改动。
