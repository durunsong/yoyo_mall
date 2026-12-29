# 购物与履约验收记录

[总览 #2](https://github.com/durunsong/yoyo_mall/issues/2) · [验收 #27](https://github.com/durunsong/yoyo_mall/issues/27) · [任务](tasks.md)

## 集成版本

[验收代码与脚本 `14210984c73c2b49adf170855b664cf328d5571c`](https://github.com/durunsong/yoyo_mall/commit/14210984c73c2b49adf170855b664cf328d5571c) 对应 [PR #52](https://github.com/durunsong/yoyo_mall/pull/52)。下表记录首轮实测版本。后续同步了[批次索引](../../shopping-fulfillment.md)、#5 和 #10 的归档与文档引用。服务页登录等待修正及随后发现的历史迁移缺口见下文。最终复跑使用仓库迁移，不以首轮建模结果证明可升级。

目标 `main`：`bd920c7d980e4eabe607c62f9de1fdca589d7f06`。集成提交 `d52e07d46f137fddb6c2332467f3ac35778c1315`，与 `3e8a8072b736b0aecf941bafb67fc062d7d7f396` 树相同，额外包含 #20 两项联调勾选的提交。验收脚本和本记录在 `codex/27-verify-shopping-fulfillment-e2e`。逐项比对远端提交、Git 祖先关系及任务文件，24/24 已纳入，不代表已合入 main。

| 子项 | 分支与提交 | 完整 SHA | 记录 |
| --- | --- | --- | --- |
| [#3](https://github.com/durunsong/yoyo_mall/issues/3) | [`codex/3-unify-payment-currency`](https://github.com/durunsong/yoyo_mall/commit/68bf1972391a6b58c0cf0a6b4265e9784c26ee80) | `68bf1972391a6b58c0cf0a6b4265e9784c26ee80` | [实测](../unify-payment-currency/tasks.md) |
| [#4](https://github.com/durunsong/yoyo_mall/issues/4) | [`codex/4-snapshot-order-shipping-address`](https://github.com/durunsong/yoyo_mall/commit/3d36eb8efd095aef722e0b35fe5fe0acfb8e3703) | `3d36eb8efd095aef722e0b35fe5fe0acfb8e3703` | [实测](../snapshot-order-shipping-address/tasks.md) |
| [#5](https://github.com/durunsong/yoyo_mall/issues/5) | [`codex/5-stabilize-cart-synchronization`](https://github.com/durunsong/yoyo_mall/commit/3f1949b93cb88aa6e54179a5e009eea3dd43b0ad) | `3f1949b93cb88aa6e54179a5e009eea3dd43b0ad` | [实测](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/tasks.md) |
| [#6](https://github.com/durunsong/yoyo_mall/issues/6) | [`codex/6-unify-storefront-localization`](https://github.com/durunsong/yoyo_mall/commit/329a0118a553ef7124c31ef1f616d4320e5241d5) | `329a0118a553ef7124c31ef1f616d4320e5241d5` | [实测](../unify-storefront-localization/tasks.md) |
| [#7](https://github.com/durunsong/yoyo_mall/issues/7) | [`codex/7-track-order-line-reservations`](https://github.com/durunsong/yoyo_mall/commit/8edd86cc68006ce427b396f483654d02b9fdd85e) | `8edd86cc68006ce427b396f483654d02b9fdd85e` | [实测](../track-order-line-reservations/tasks.md) |
| [#8](https://github.com/durunsong/yoyo_mall/issues/8) | [`codex/8-publish-configured-storefront-home`](https://github.com/durunsong/yoyo_mall/commit/15dd54be7f88a2924cb6570dadd913f9f5145092) | `15dd54be7f88a2924cb6570dadd913f9f5145092` | [实测](../publish-configured-storefront-home/tasks.md) |
| [#9](https://github.com/durunsong/yoyo_mall/issues/9) | [`codex/9-publish-store-service-information`](https://github.com/durunsong/yoyo_mall/commit/499858bc5b29030dc35057927db88066ec6e1a24) | `499858bc5b29030dc35057927db88066ec6e1a24` | [实测](../publish-store-service-information/tasks.md) |
| [#10](https://github.com/durunsong/yoyo_mall/issues/10) | [`codex/10-stabilize-account-settings-rendering`](https://github.com/durunsong/yoyo_mall/commit/35c0b78215f5c5e73ad28f19bb7921c2723319c9) | `35c0b78215f5c5e73ad28f19bb7921c2723319c9` | [实测](../archive/2026-12-29-stabilize-account-settings-rendering/tasks.md) |
| [#11](https://github.com/durunsong/yoyo_mall/issues/11) | [`codex/11-confirm-checkout-quote`](https://github.com/durunsong/yoyo_mall/commit/7b9e8ca86ddd43ab58708771dc35efc37f2ab899) | `7b9e8ca86ddd43ab58708771dc35efc37f2ab899` | [实测](../confirm-checkout-quote/tasks.md) |
| [#12](https://github.com/durunsong/yoyo_mall/issues/12) | [`codex/12-merge-guest-cart-on-login`](https://github.com/durunsong/yoyo_mall/commit/b9e70c6e1d4aa17b37c11e6e56181d1416335e7c) | `b9e70c6e1d4aa17b37c11e6e56181d1416335e7c` | [实测](../merge-guest-cart-on-login/tasks.md) |
| [#13](https://github.com/durunsong/yoyo_mall/issues/13) | [`codex/13-enable-variant-purchasing`](https://github.com/durunsong/yoyo_mall/commit/e1b2a6d474fce4269aa5054daa5941388c78fa35) | `e1b2a6d474fce4269aa5054daa5941388c78fa35` | [实测](../enable-variant-purchasing/tasks.md) |
| [#14](https://github.com/durunsong/yoyo_mall/issues/14) | [`codex/14-improve-catalog-discovery`](https://github.com/durunsong/yoyo_mall/commit/d1c9fe87591f53587bf07d4f13327328e9c8ce7b) | `d1c9fe87591f53587bf07d4f13327328e9c8ce7b` | [实测](../improve-catalog-discovery/tasks.md) |
| [#15](https://github.com/durunsong/yoyo_mall/issues/15) | [`codex/15-unify-published-product-reviews`](https://github.com/durunsong/yoyo_mall/commit/0e3436e1c136c9549d4e1b80932b3a05c021dacc) | `0e3436e1c136c9549d4e1b80932b3a05c021dacc` | [实测](../unify-published-product-reviews/tasks.md) |
| [#16](https://github.com/durunsong/yoyo_mall/issues/16) | [`codex/16-align-product-search-indexing`](https://github.com/durunsong/yoyo_mall/commit/6979fa1f8b2e58a24876b1436561acccf64a57a3) | `6979fa1f8b2e58a24876b1436561acccf64a57a3` | [实测](../align-product-search-indexing/tasks.md) |
| [#17](https://github.com/durunsong/yoyo_mall/issues/17) | [`codex/17-deduplicate-checkout-attempts`](https://github.com/durunsong/yoyo_mall/commit/cb438c41b41a4cdf5ba9b396ae4249158e2a948c) | `cb438c41b41a4cdf5ba9b396ae4249158e2a948c` | [实测](../deduplicate-checkout-attempts/tasks.md) |
| [#18](https://github.com/durunsong/yoyo_mall/issues/18) | [`codex/18-reserve-coupon-redemptions`](https://github.com/durunsong/yoyo_mall/commit/131928608168220cbe81eb4dde8a24a7cee2fd7f) | `131928608168220cbe81eb4dde8a24a7cee2fd7f` | [实测](../reserve-coupon-redemptions/tasks.md) |
| [#19](https://github.com/durunsong/yoyo_mall/issues/19) | [`codex/19-complete-order-history`](https://github.com/durunsong/yoyo_mall/commit/d8ceb5b8d4353154bfc201041a085931f79e90d6) | `d8ceb5b8d4353154bfc201041a085931f79e90d6` | [实测](../complete-order-history/tasks.md) |
| [#20](https://github.com/durunsong/yoyo_mall/issues/20) | [`codex/20-reconcile-payment-transitions`](https://github.com/durunsong/yoyo_mall/commit/3801872cf604f34cea9d7e50a75ebf842a1234f5) | `3801872cf604f34cea9d7e50a75ebf842a1234f5` | [实测](../reconcile-payment-transitions/tasks.md) |
| [#21](https://github.com/durunsong/yoyo_mall/issues/21) | [`codex/21-reconcile-refund-operations`](https://github.com/durunsong/yoyo_mall/commit/8fac07fecc3df1ccd95b72141ee25beed5c88293) | `8fac07fecc3df1ccd95b72141ee25beed5c88293` | [实测](../reconcile-refund-operations/tasks.md) |
| [#22](https://github.com/durunsong/yoyo_mall/issues/22) | [`codex/22-recover-checkout-payment-results`](https://github.com/durunsong/yoyo_mall/commit/2dbaae62288c7095addb68e9a9aba8ae0eec1a6a) | `2dbaae62288c7095addb68e9a9aba8ae0eec1a6a` | [实测](../recover-checkout-payment-results/tasks.md) |
| [#23](https://github.com/durunsong/yoyo_mall/issues/23) | [`codex/23-release-cancelled-order-reservations`](https://github.com/durunsong/yoyo_mall/commit/f2a5697b6a4ab9fcf33e1a68ee5b7181b02d7727) | `f2a5697b6a4ab9fcf33e1a68ee5b7181b02d7727` | [实测](../release-cancelled-order-reservations/tasks.md) |
| [#24](https://github.com/durunsong/yoyo_mall/issues/24) | [`codex/24-enforce-order-fulfillment-actions`](https://github.com/durunsong/yoyo_mall/commit/2a1854148005644571b2bab6e0c0cf0e82ef6bae) | `2a1854148005644571b2bab6e0c0cf0e82ef6bae` | [实测](../enforce-order-fulfillment-actions/tasks.md) |
| [#25](https://github.com/durunsong/yoyo_mall/issues/25) | [`codex/25-reconcile-commerce-analytics`](https://github.com/durunsong/yoyo_mall/commit/3acbdc699d1bf44eb36ace1791aa731161907915) | `3acbdc699d1bf44eb36ace1791aa731161907915` | [实测](../reconcile-commerce-analytics/tasks.md) |
| [#26](https://github.com/durunsong/yoyo_mall/issues/26) | [`codex/26-track-shopping-funnel`](https://github.com/durunsong/yoyo_mall/commit/fe34301b58bd6feead1a69399905504db24da037) | `fe34301b58bd6feead1a69399905504db24da037` | [实测](../track-shopping-funnel/tasks.md) |

## 复跑与隔离

- 使用独立、无 dotenv 配置的工作树。本次 Node 22.23.2、pnpm 9.15.9、Next.js 16.3.3、Prisma 5.22、Python 3.9、Docker 本机 Unix socket，已有本机镜像 `postgres:18.1-alpine3.23`、Playwright 1.62.1 和 Chrome。Playwright 由隔离工具环境通过 `NODE_PATH` 提供，未写入商城依赖。先用 `node -e "require('playwright')"` 检查可解析性。端口见 [batch.py](../../../tests/e2e/batch.py) 的 CASES，运行前须空闲。
- 在项目根按下列顺序运行。每次新建仅本机映射的临时数据库容器，重放仓库迁移，核对模型差异和无规格购物车的部分唯一索引，不连接既有数据库。Jest 及浏览器分别用新的分库；准备两账户、管理员、旧单、两地址、不同市场/运区、普通/预售/不跟踪及多规格库存、限额券与零评价商品按场景分开建。测试登录使用随机值，浏览器走本机生产构建；未配置真实收款、邮件服务。命令退出时关闭服务，停止并核对本批容器已移除。异常中断时只检查日志 `Isolated batch` 对应的本次容器；不得操作共享数据库。

```sh
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm db:generate
python3 tests/e2e/batch.py --early-paid
python3 tests/e2e/batch.py
```

局部重跑可选 `--only variant recovery` 或 `--only jest`。首轮两种时序各执行 `pnpm exec prisma db push --skip-generate`、`pnpm build`、`pnpm exec jest --runInBand --silent` 及分库命令、`pnpm exec next start` 与对应 `node tests/e2e/*.cjs`（reserve、variant 预加载 `tsx/cjs`）。**两轮均退出 0**，早收款批次 `36c8ffe7f2d1`，晚收款批次 `6b9e5593bcc2`，各 180 项 Jest 和 18 组浏览器入口，均输出 `Cleaned batch`。全量 Jest 首个分库 117 项通过，另外 63 项受分库开关保护，随后逐库跑完 6+6+9+8+1+3+4+3+5+5+3+5+3+1+1，非重复相加。仅验证临时库与本地构建，不等同于存量生产库升级演练。

## 2026-12-29 归档与迁移预演

- 本轮预演基线是 `main` 的 `bd920c7d980e4eabe607c62f9de1fdca589d7f06`。使用 [#52 的 `24f6907`](https://github.com/durunsong/yoyo_mall/commit/24f69076f93abe25a1c5320c58685ade03a8ba72) 实测，应用、迁移和测试脚本与 `1421098` 一致。以下是独立的第三轮预演，不是目标分支合入证明。
- **数据库**：在一次性 PostgreSQL 18.1 空库中，用 `git show bd920c7:prisma/schema.prisma` 和 `pnpm exec prisma migrate diff --from-empty --to-schema-datamodel <基线文件> --script` 还原目标模型，另执行 `20261228000100_unique_cart_without_variant` 的 SQL。按路径排序，逐个用 `psql -X -v ON_ERROR_STOP=1` 执行 `git diff --name-only bd920c7 24f6907 -- prisma/migrations` 列出的 13 个脚本。升级前、后分别以 `pnpm exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel <对应模型> --exit-code` 比对，均退出 0。另查 `pg_indexes`，无规格购物车部分唯一索引始终存在。
- **回归**：本次用上述建库流程替换 `tests/e2e/batch.py` 的临时库初始化，沿用分库、构建、Jest 与 Chrome 入口。`pnpm build`、117 + 63 项 Jest、18 组浏览器场景全部通过，收款晚于回跳。同单 140 − 40 = 100 美元，双标签只建一单，核销一次，发货签收、首评、20 + 20 + 60 全退后余额为零。容器 `ac73dd8381d0` 已移除。未导入存量业务数据，未演练生产迁移历史或真实 Stripe 通知。
- **合入顺序**：使用 `git merge-tree --write-tree` 在本地逐步预演以下 PR：#53 → #29 → #35 → #31 → #32 → #33 → #37 → #36 → #38 → #39 → #40 → #41 → #42 → #43 → #44 → #45 → #46 → #47 → #48 → #34 → #49 → #50 → #51 → #52。先合 #45 时，原 #46 的支付任务 4.2 与前置记录冲突；[修正提交](https://github.com/durunsong/yoyo_mall/commit/9616f2f5f226c0a0334bfe8cb67a11cdb60e30a4) 保留已核实状态和退款证据。另修复 #5 归档导致的 13 处失效引用。复跑 24 步无冲突，最终文件树与 #52 和 #53 的合并预演一致。此顺序仅用于检查，草稿、审批和渠道限制仍有效。

## 2026-12-29 合入复核与模拟历史数据升级

- [main · 2de43d8](https://github.com/durunsong/yoyo_mall/commit/2de43d896c00ea96e266d2e6b32ffbc33f57cc63) 已包含 #53、#29 和 #54。同步主线仅引入 OpenSpec 文档，见[账户设置合入复验](../archive/2026-12-29-stabilize-account-settings-rendering/tasks.md)和[购物车合入复验](../archive/2026-12-29-stabilize-cart-synchronization/tasks.md)。其余 22 个实施 PR 尚未合入。
- 在本机一次性 PostgreSQL 18.1 上，用该主线模型生成临时基线迁移，另加入无规格购物车部分唯一索引。建立 1 个模拟用户、1 个市场、8 张旧订单，各带 1 行商品、1 笔支付、1 条物流。只向临时迁移目录复制 `git diff --name-only 2de43d8 e2c0741 -- prisma/migrations` 的 13 个增量脚本，使用 Prisma 5.22 `migrate deploy --schema <临时模型>` 执行，再执行一次无待应用迁移。`migrate status` 为最新，`migrate diff --exit-code` 无差异。
- 核对 6 表共 34 行，全部原字段值保持不变，新增字段均为空或预期默认值（`resumedPayment=false`），无规格购物车部分唯一索引保留。容器已移除。使用合成基线而非生产迁移历史，未验证线上数据、锁等待或备份恢复。构建不自动执行迁移；发布前需单独确认目标库迁移历史、购物车唯一索引及各 PR 所需的新结构。若历史不一致或存在重复行，停止发布并单独核对，不自动补写历史订单。

## 2026-12-29 管理员登录导航与双时序复跑

[集成起点](https://github.com/durunsong/yoyo_mall/commit/e891af02bd2ed7b10e2e516c39d162646e665849) 先收款轮通过，后收款轮中 `/admin/footer-config` 导航被登录触发的 `/en-US` 刷新打断。仅等待购物车响应无法证明页面刷新已结束。合入 [#9 测试修正](https://github.com/durunsong/yoyo_mall/commit/337ad1e83c0d2ba280ea9a2461736f2752c6d19d) 后，[服务页测试](../../../tests/e2e/store-service.cjs) 等待主框架导航、DOM 就绪和购物车成功，不以固定延时或重试规避失败。与 `1421098` 相比，除文档外只改变该脚本。

在这两个提交的合并工作树分别执行 `python3 tests/e2e/batch.py` 和 `python3 tests/e2e/batch.py --early-paid`。两轮均通过生产构建、分库 Jest 180 例及 18 组 Chrome，临时容器均已移除。管理员登录后能打开服务配置，未审联系信息仍不可见；双标签同单、扣减一次、签收首评和 20 + 20 + 60 全退结果不变。仍使用测试政策与支付替身，不替代正式审批和 Stripe 通知。

## 2026-12-29 重放仓库历史与备份恢复

- 目标 `main` 为 `2de43d896c00ea96e266d2e6b32ffbc33f57cc63`。原集成 `16cfe0b` 改用真实迁移后，`python3 tests/e2e/batch.py --only reserve` 失败：P3018，报价迁移引用的 `market_configs` 不存在。原 10 条迁移和当前主线模型相差 9 张表、31 列等。此前按模型建库的通过结果不能证明迁移可重放。
- 本次纳入 [#35 基线补丁](https://github.com/durunsong/yoyo_mall/commit/ecea2bc65ffae122809b7ef72d2a49472b9d956b)，[6 组拒绝路径和历史数据保护](../track-order-line-reservations/tasks.md) 已单测。[集成代码与脚本](https://github.com/durunsong/yoyo_mall/commit/431cc28bf3844f38d863b57e74e44159bdff183c) 在本地一次性 PostgreSQL 18.1 从空库执行 `pnpm db:migrate:deploy`，不再以 `db push` 或手工补索引绕过迁移。对 `pg_indexes` 断言无规格购物车部分唯一索引；`prisma migrate diff --script` 仅比较输出，保留 `products_brandId_fkey`、`products.brandId`、`brands`、`notification_templates`、`UserTargetType`，不执行清理 SQL。有额外差异即失败。
- 单独演练升级：先重放主线 10 条，补基线至 11 条，插入 1 用户、1 市场、8 张订单及各 1 条明细、支付和物流，`pg_dump -Fc` 备份。`git merge-tree --write-tree` 依次模拟 #35 → #31 → #32 → #33 → #37 → #36 → #38–#48 → #34 → #49–#52，各步以对应模型和迁移目录执行待迁移、比对迁移登记及上述差异。最终共 24 条成功，重复 `migrate deploy` 无待应用，`migrate status` 为最新。6 表 34 行所有原值保持，新列为 NULL 或预期的 `resumedPayment=false`。`pg_restore -e` 到另一空库，34 行、11 条迁移登记、原索引及基线差异一致。另从完整主线模型合成库插入相同数据，再应用全部 14 个增量：原字段保持、索引存在、模型无差异，重复执行无待应用。
- `python3 tests/e2e/batch.py`（`54bfcb4978c1`，后收款）与 `python3 tests/e2e/batch.py --early-paid`（`89838dcd8c94`，先收款）各退出 0。每轮均重放 24 条迁移，生产构建、分库 Jest 117 + 63 和 18 组 Chrome 通过。同单 140 − 40 = 100 美元，双标签只核销一次，发货签收和首评完成，20 + 20 + 60 退清。隔离容器均清理。`pnpm type-check`、`pnpm lint:check`（0 错误，265 警告）、`pnpm exec prisma validate`、`node scripts/check-storefront-i18n.cjs`（两语言 520 处调用）通过。
- 上述是隔离环境的模拟订单和支付，不代表已有生产数据可直接迁移。生产升级不在本批内；正式政策、核实联系渠道、Stripe 测试通知和退款仍待验，任务 5.1 保持开放。

## 跨项断言与结果

| 归属 | 真实入口、夹具及操作 | 实际结果（两轮） |
| --- | --- | --- |
| AC1、AC2 发现 | `home / locale / support / catalog / indexing`：管理员发布主图和精选；从中英文首页进入列表、搜 SKU、分类、筛选、返回与分享，桌面键盘与 320/390/430 手机视口；下架、空数据、锁表超时 | 发布和语言一致，坏图可降级，11 个公开地址可读；下架 404，故障 503 后可重试。政策入口使用隔离样例，未审批内容隐藏。 |
| AC1、AC2 购物车 | `guest / cart / settings`：游客加购、改量刷新、取消登录、重试丢失的确认响应、切换账户和慢会话 | 同规格 1+2 仅合并到 3，另一账户未见前人数据。慢写入禁止结算；双语设置页首次 503 后 Tab、Enter 仅加载当前用户。 |
| AC1、AC2 报价 | `address`、quote 和 shipping 集成测试：改量、选地址及线路、改价、过期、缺货和超重；改地址簿 | USD 100+8+5+1+0=114；券后 107 或 109；移除回到 114。过期须重确认，无效请求无预留；已建单保留原快照，丢响应重试找回同一单。 |
| AC1、AC3 同单 | [variant](../../../tests/e2e/variant-selection.cjs) 经列表、详情、游客选 Ocean、登录合并、失败后再加购及 Sand、改量、用券、报价，双击和双标签重发 | 40×2+60−40=100 USD。两个标签均 200 返回同一订单，持有 2/1。拒付未释放，重试成功后仅一次核销，库存 3/3→1/2，预留归零。另测中文 390×844 触控和隐藏 31 秒后失效重选。 |
| AC2、AC3 收款 | 同单点支付，浏览器 SDK 替身先拒付再处理；两轮分别在回跳前后提交渠道观察值并重放；`recovery` 从账户补付、断网、清空登录态重新登录。attempt、transition、currency、reservations 分库测试真实处理器 | 回跳不凭 URL 报成功，刷新两次仍同一单；空车保留结果页，补付 A 留下 B，普通购买新加同 SKU 仍在。初始化超时及登记失败查询补登，最后一件和最后一券分别仅一人成功；预售与不跟踪未误扣。SDK 本机测试签名修改正文被拒，原文两次仅提交一次。事务故障回滚、确认与通知并发、错币种/金额拒绝、乱序不回退。 |
| AC2、AC3 取消 | `cancellation` 与分库用例：后台取消、付款竞态、可控时钟到期、取消后写库失败及重跑 | 仅确定未付时释放本单一次；处理中及未知归属不放行，已付不释放，迟到收款登记待核对。 |
| AC1 履约 | 同单 [备货、发货、签收、首评](../../../tests/e2e/order-journey.cjs)；`fulfillment / reviews / history` 单独测失败、通知重试、物流、售后、历史分页和评价重试 | 仅一张运单，顾客页可查，首评 4 星一次。未付或字段不足拒绝，通知失败重试不重复建单；联系入口仅用已核实样例。25 条公开评价均分 4.2，重发不重复。 |
| AC1、AC3 退款 | 同单通过 [本地退款替身](../../../tests/e2e/offline-refund.cjs) 调用业务服务，管理员 API 重试第一笔；另跑 `refund` 和 refund.integration | 两次各 20 后已退 40、剩余 60，后台净收 60；退清后余额 0，3 个独立渠道样例编号。并发超额仅一笔受理；在途占额、明确失败释放、响应丢失只查、逆序不回退。 |
| AC1、AC3 对账与许可 | `analytics` 看两张后台报表；独立原币及跨期样本。漏斗先拒绝再授权，失败加购、上报延迟、撤销、回调重放 | USD 实收 100、成功退 20、在途 10，净额 80；EUR 50 单列，次期 USD −80。授权同单在退清前一买两退，退清后第三笔退款单独计，撤销后事件清零。未授权支付成功且无事件。 |

## AC4 工程检查、失败与阻断

- `pnpm type-check`、`pnpm exec prisma validate`、`pnpm exec eslint src --no-fix`、本项 JS/TS `pnpm exec prettier --check`、`node scripts/check-storefront-i18n.cjs` 均退出 0。只读 lint 前后源码差异摘要一致，0 错误、265 警告；双语 520 处，`--simulate-missing` 按预期非零并定位 `en-US/product:resetFilters`。
- 初次不存在批次入口。实跑暴露匿名抽屉显示规格名而非登录后的 SKU、测试期望数组重复追加、重跑端口冷却、回跳清理异步竞态；按真实入口区分名称与 SKU、修正测试计数、保留监听冲突检查并等待规范 URL。最终两轮独立建库、运行、清理通过，未放宽业务结果断言。
- **渠道实测阻断**：没有获准使用的 Stripe 测试环境及真实测试通知入口。USD 12.99 → 1299、JPY 500 → 500 及退款仅验证本地真实路由配合 SDK 替身；本地签名不等于渠道通知。待授权后独立核对创建、确认、返回、真实测试通知与退款，再复核 #3 4.2、#27 5.1。未发真实邮件，未上线。
- **正式内容阻断**：#9 的配送、退换、隐私、服务条款各中英文 8 份和 1 个核实联系方式缺运营审批；#9 4.1/4.2 保留。#27 的政策与售后入口仅判定功能，不代表正式内容验收。维持总览与子项打开。

## 2026-12-29 · 结账配置补验（3.3、5.2，不替代 5.1）

- 目标 `main` `2de43d896c00ea96e266d2e6b32ffbc33f57cc63`；[支付恢复 #47](https://github.com/durunsong/yoyo_mall/commit/4525ecaec1be3b350639ca282b47702e6d60abd4)，[本次验收代码](https://github.com/durunsong/yoyo_mall/commit/2f542855c20d3af3786de57ca26ed5e2c36beb12)。按前置顺序本地预演合入 22 项，结果树与验收分支一致，不是生产合入记录。
- 新增断言前，离线 SDK 无论收到什么参数都能模拟付款。在旧版 `7ec6530` 增加构建测试标记与断言，运行 `python3 tests/e2e/batch.py --only recovery`，实际收到标记为 false，失败。同步 #47 后，隔离构建仅给旧名 `STRIPE_PUBLIC_KEY` 传入非真实测试标记。从商品进入新购，以及从 `/account/orders` 进入原单补付，均在首次拒付后检查 SDK 实际收到此标记。测试仅返回布尔值，未输出配置内容。
- 在本机 Node 22.23.2、pnpm 9.15.9、PostgreSQL 18.1、Chrome，`python3 tests/e2e/batch.py` 和 `python3 tests/e2e/batch.py --early-paid` 均退出 0。每轮重放 24 条迁移、`pnpm build`、分库 Jest 183 通过、Chrome 18 组通过并清理；收款分别晚于和早于回跳，核对原单、购物车、一次核销、发货和退款。另在隔离库按 PR 顺序升级：34 行模拟存量原值一致，重试无待执行迁移，另库恢复到 11 条历史和原索引。非生产备份。
- `pnpm type-check`、`pnpm lint:check`（0 错误、265 警告）、`pnpm exec prisma validate`、`node scripts/check-storefront-i18n.cjs`（520 处）、修改的 SDK 与两处消费脚本 Prettier、`openspec validate --all --strict --no-interactive`（25 项）均通过。真实 Stripe 签名测试通知、渠道退款和运营审批仍缺证据，#3、#9、#27 对应任务不勾选。
