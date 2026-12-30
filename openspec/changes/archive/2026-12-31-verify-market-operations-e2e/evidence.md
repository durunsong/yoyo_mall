# 六期多市场经营 · 本地集成验收

[批次 #55](https://github.com/durunsong/yoyo_mall/issues/55) · [收口 #56](https://github.com/durunsong/yoyo_mall/issues/56) · [运行矩阵和断言](design.md) · [任务](tasks.md) · [批处理](../../../../tests/e2e/batch.py)

## 版本和放行边界

目标 `main`，基线 `bbf35959b6eddd831f654e921e5652aa15930ae2`。应用集成版本 [F6](https://github.com/durunsong/yoyo_mall/pull/132) `74bc3f2d2d3009fb2052f4dd2b0c870c5fe7706f`。G1 只改隔离测试、OpenSpec 和交付记录，不改业务代码。下表各版本均是此应用提交的祖先（含自身），已核对 GitHub 上的 PR 头、目标分支、标题、总览、Issue 与 Change 双向链接。**按 A1–F6 审查后再验 G1**；各 PR 均指向 `main`，不是互不相关的补丁。C7 汇合前三期，之后顺序堆叠。合并时保留祖先关系，避免逐项 squash 后把已审变更重复带入；若目标分支或集成树改变，应再跑完整两轮。没有合并、改生产、关闭 Issue 或批准上线。

本次按用户说明免用 engineering-standards，未引用外部案例或 SHA。沿用仓库规则及随 Next 16.3.3 安装的 Internationalization、Route Handlers 指南；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1-alpine3.23、Playwright 1.62.1 + 本机 Chrome、OpenSpec 2.5.0。`catalog-smoke.yml` 是生产部署成功后的只读检查，不是本地 E2E；没有触发或用它代替验收。

## 复跑

在无 dotenv 的隔离检出使用项目锁文件、已缓存的 PostgreSQL 镜像、本机 Docker Unix socket、可解析 Playwright 的 Node 和 Chrome。先 `pnpm install --offline --ignore-scripts --frozen-lockfile`、`pnpm db:generate`。每段可用 `python3 tests/e2e/batch.py --only 段名` 单跑。下方是同批调度八段、去重共用回归和两次全量执行的命令。不要并行启动占用同一端口的批次。

```sh
python3 tests/e2e/batch.py --only market_locale market_price market_admin market_translation market_growth market_fulfillment market_currency market_journey
python3 tests/e2e/batch.py
python3 tests/e2e/batch.py --early-paid
```

- 每次先从空库 `prisma migrate deploy`，比较模型差异与主分支保留对象、单独校验无规格购物车唯一索引；`pnpm build` 后按独立库和开关启动回环地址的 Next 生产构建。失败返回非零，清理进程并确认 `--rm` 容器消失。`--only` 不把依赖套件重复计数。Jest 总数只加各分库实跑的 passed，不把默认跳过的其他分库当作通过。
- 独立样本：管理员与匿名会话分离，白桦书架 `BIRCH`（白色 `WHITE` 和原木 `OAK`），有库存及零费用测试运区，旧订单 `LEGACY-01`。各段的额外负例沿用原套件的独立数据库，包括两顾客并发、限售、超时与退订。只有 `market_journey` 作为整链结论；不将多个独立样本拼成一笔交易。
- 每段在同一商品上遍历 zh-CN / en-US × CN / US × 390 / 1280 像素 8 格。预期及实际：中文「白桦书架／白色」、英文「Birch Bookcase／White」；`书架`、`bookcase`、`shelving` 唯一命中同一 ID。美国显示已发的 Birch week，中国不显示，草稿和匿名写请求不可发布。价格接口另核白色 US USD 100 / EUR 80 与 CN CNY 699。8 格是语言、检索、市场投放矩阵，非 8 次独立结算。

## 业务核对（预期与实测）

| 入口 | 实测结果与失败保护 |
| --- | --- |
| `market_locale` | `/admin/products` 录入卖点和别名，后台发布分类、规格及审核稿。`/admin/settings` 录入「搜书架／Find shelves」「本周书架／Featured shelves」。两语首页点热搜到同一书架，白色加购，撤掉卖点后只回退原文。切语言保留 US.USD，登录合并同一规格 1+1=2。 |
| `market_price` | `/admin/settings` 市场、汇率与线路，书架 USD 100 指定 CNY 699，撤价 7.20 得 720，超期禁价，恢复 720。独立回归验证 JPY 151 整数、自动源超时/乱序、手动锁定、禁售购物车行可恢复；过期报价零占用。 |
| `market_admin` | `/admin/dashboard` 角色、旧入口和 API 拒绝；导入重复 SKU 纠错、库存预留跨预警线、审计；`/admin/home-config` 预览六类模块、双市场定时、撤回及恢复。非目标市场不见发布内容。 |
| `market_translation` | `/admin/translations` 四字段初始 2/4，原文变更 1/4，恢复 2/4；超时、限流、丢变量、只重试失败项及人工编辑保护。未审不可见，批审旧稿被拒，历史恢复新版本，普通访问不调用模型，未批准政策不公开。 |
| `market_growth` | `/en-US/products` 分享、旧 ID、规范链接及 `/sitemap.xml` 双语，未知路径 404。联想、三次提交一次零结果、拒绝不计；`/deals` 最后一张券仅一次占用。`/admin/email` 退订不投递、超时核对、成功件不重发。 |
| `market_fulfillment` | `/checkout` 比较线路、明确零和缺费；冻结原报价，发运重放和迟到不回退，换货与拒绝无退款，部分退款后退清。旧单与缺历史率单列；另一独立样本 USD 收 100、退 20、在途 10 不扣，EUR 收 100，折算 EUR 162。 |
| `market_currency` | 美国同地址、语言、白色规格不动。`/cart` USD 固定券预览失效，取消时偏好、地址、行、占用不变。确认后重载，EUR 80 × 2，改用 EUR 5 券；旧报价拒绝，重报通过。撤销 EUR 后新购物篮的存量报价也不能建单，原单继续按 EUR 退。 |
| `market_journey` | 同一位顾客、同一份已审核书架及活动，从分享和搜索、游客加购、登录合并到原币退款，见下面的逐笔追踪。 |

### 连续交易的唯一性和金额

1. 通过审核发布商品名称、美国首页及两张各限一次的活动券。从 `/deals` 进入分享路径、搜索、选白色、加购一件，登录与该顾客已有一件合并。原币订单 `LEGACY-01` 仅作只读对照。未预建目标订单或重置中间数据。
2. 重报前变更 EUR 汇率版本（数值不变），旧确认返回 `QUOTE_CHANGED`，订单、占用和券预留为零。对新报价并发重提返回同一订单；库存 8 预留 2，核销一次。Stripe 替身首拒再支付，模拟通知相对回跳先、后各一轮，重复通知不增收。最终实扣库存 2、预留 0；USD 券未核销。地址、市场、交易语、订单行定价版本、实付币种和报价 ID 均与提交匹配。
3. 从 `/admin/orders` 备货、UPS 发运、在途及送达。迟到的延误事件不回退。顾客在移动 `/account/orders/[id]` 核对运单并申请退 1 件；后台批准、收退件、登记处置不自动退款或补库存。使用退款账本及离线 SDK 退 EUR 55，再退余款 100，两笔均关联这一申请；成功重放和过时 pending 不重复入账。
4. `/admin/analytics` 按 US/EUR 和商品下钻，1 单、2 件、1 次购买、2 次退款。三条原币流水均指向同一订单；实收 15500 分、退款 15500 分、原币净收 0、同币报表覆盖 3/3 净收 0。旧单完整记录比对无变化。

### 迁移与恢复

`upgrade` 在全量批次中另建数据库，用仓库前 25 次迁移恢复到 `main` 的 `20261229001100_shopping_events`，放入旧商品、购物车、库存、订单和收款，容器内 `pg_dump -Fc` 备份。升级到 56 次迁移并再次 deploy，`confirm-catalog-source.ts` 两次补录数为 1、0。在另一空库 `pg_restore --exit-on-error`。升级前、两次升级后及恢复后均核对历史和唯一索引；样本均为 `旧书架 | legacy-shelf | 12.00 | 库存 7 | 预留 3 | 购物车 1 | USD 12.00 | USD 1200 分`，旧 ID 和两语路径在升级库的 Chrome 中均可访问，可用 4 件。仅验证合成样本，不代表线上数据、锁等待或恢复时长已验收。

## 命令与退出状态

业务与测试代码实跑提交 [e1d5f6a0458e39307bb58a94640418bf0561596d](https://github.com/durunsong/yoyo_mall/commit/e1d5f6a0458e39307bb58a94640418bf0561596d)，树 `b7f38928998db7445366069817f8e2c38cdf6e60`。其后一笔只纳入 OpenSpec 和索引，不改应用、数据库或测试；完整 PR 头见 PR 正文。

- `pnpm type-check`、`pnpm lint:check`（0 错误，193 条警告）、`node scripts/check-storefront-i18n.cjs`（双语 551 处）、`pnpm exec prisma validate`、新增市场套件及 `offline-refund.cjs` 的 `pnpm exec prettier --check`、改动脚本 `node --check`、批处理 37 个唯一端口和套件入口检查均退出 0。没有运行会自动改写仓库的 lint 或全仓格式化。
- `openspec validate --all --strict` 68/68，`git diff --check`、UTF-8、BOM、替换字符及相对链接检查按最终提交复核。首轮失败记录见下方，不计入成功次数。

| 执行 | 隔离批次 | Jest 实跑 | Chrome | 退出与清理 |
| --- | --- | --- | --- | --- |
| 完整批次 · 回跳后到账 | `45523ea3346f` | 348 | 37/37 | 0，已清理 |
| 完整批次 · 回跳前到账 | `4cf17fddd97e` | 348 | 37/37 | 0，已清理 |
| 八段合跑 · 回跳后到账 | `96a2ffde55bf` | 未选 | 30/30 | 0，已清理 |

以下为两轮 `market_journey` 的合成追踪标识。复跑会生成新 ID；断言核对同一轮中的关联关系，而非固定字符串。

| 标识 | 回跳后到账 | 回跳前到账 |
| --- | --- | --- |
| product | `cmyagpirj0000qzp8dfxytgv3` | `cmyagvdsd0000ldb3bxoyps9w` |
| variant | `cmyagpjuc0003qzp8z53xw8lt` | `cmyagvesi0003ldb3zptl9ss4` |
| quote | `172c0988-e8ed-4886-810d-85b8063c6f20` | `755f11e7-703d-4e22-9b61-a2d0575097a7` |
| orderId | `cmyagpohq001hg57tducs5qu8` | `cmyagvk2g001h13xf099ndsqy` |
| paymentIntentId | `74584d81-36ad-476e-868a-2316041feaf0` | `b39a52da-b5cb-4834-a931-e66b3f9b15f0` |
| shipment | `cmyagpren001tg57thshm1meo` | `cmyagvl5y001t13xfya5j98ev` |
| returnId | `34ac6bf4-55a9-4ea2-a7d0-b210672c1390` | `8f368bdb-1892-4e43-83e3-95fa5db6b35d` |
| refunds | `e16b8019-5259-4b42-b2e4-f105542a6519`、`bea750ce-5d97-4303-98e6-a142d7deba92` | `13145731-d7c0-48ba-899e-7bc3e66ac2ec`、`235758e7-5d43-4822-a618-d43b119abe0e` |

## 失败归属和重测

- **#56 调度和断言**：登记前 `--only market_journey` 退出 2。八段登记后刻意将白色 SKU 设成 USD 99（应为 100），八个独立库逐个命中同一基础价断言，批次 `e1fc3e85169d` 退出 1 并清理；正式样本恢复 100。最初未确认中文原文导致按站点默认语言回退；补用原有 `confirm-catalog-source.ts`，不改语言规则。旧 ID 应可用而非必须重定向，改为验证内容及规范 URL；规格行实际为「商品 · 规格」，改查商品名并严格核对落库的 variantId 和数量。
- **#56 交易测试**：支付已清空原购物车，直接复用原行请求不能证明币种停用拦截。改成顾客实际再加购并在撤销前取得第二份有效报价，再断言 `INVALID_CURRENCY`。货币切换等新价格与优惠输入就绪并刷新核实持久化；报表先展开再核对订单链接，不把隐藏 DOM 计作可见。交易及退清分别在先后两种回跳顺序下复测。
- **#56 / [#27](https://github.com/durunsong/yoyo_mall/issues/27) 旧回归**：分段首轮 `5b204cb4c7a3` 八个新入口均通过，旧 `variant` 在登录导航附近出现 `route.continue: Route is already handled!`，整批仍报失败并清理。改为只拦截外域与模拟图片，本机正常请求由浏览器自行发出；未吞掉异常或去掉支付回跳断言。单独重测 `2484ab1eea5a` 通过。最终以本次全部复跑的退出状态为准。

## 仍阻断的外部验收

| 项目 | 本次已验 | 不具备放行证据 |
| --- | --- | --- |
| Stripe | 测试 SDK、拒付、回跳先后、真实业务状态迁移、超时查询、重放和原币上限 | 未授权真实测试商户、渠道签名通知及退款。保留 [#3](https://github.com/durunsong/yoyo_mall/issues/3) 4.2、[#27](https://github.com/durunsong/yoyo_mall/issues/27) 5.1。 |
| 汇率 | 本机受控报价、手动锁、版本重放、失效保护、报表冻结 | 外部提供方、正式口径、采样时点及运营审批未核。 |
| 翻译 | 本机模拟服务、变量保护、人工审核、失败重试 | 未调用线上模型，正式提供方、预算与译文质量未验。 |
| 配送与税费 | 隔离线路、零值与缺值、人工物流事件、乱序和固定承运商链接 | 无外部承运商回传、实价、关税及保险政策审批。 |
| 邮件 | 测试收件箱、退订、失败和重试幂等 | 无真实投递、域名和供应商回执验证。 |
| 政策和数据库 | 合成政策和数据，迁移历史与备份恢复演练 | [#9](https://github.com/durunsong/yoyo_mall/issues/9) 4.1/4.2 双语共 8 份正式政策和 1 个核实联系方式仍需运营确认；生产数据、迁移及发布另需授权。 |

这些阻断沿用[上一批证据](../../verify-shopping-fulfillment-e2e/evidence.md)，本项只确认有清单、有本地复测，不把第三方或正式审批标为通过。

## 38 项上游版本

| 顺序 | 子项 | PR | Change 与分项实测 | 验收 SHA |
| --- | --- | --- | --- | --- |
| A1 | [#57](https://github.com/durunsong/yoyo_mall/issues/57) | [#95](https://github.com/durunsong/yoyo_mall/pull/95) | [`publish-storefront-languages`](../2026-12-31-publish-storefront-languages/evidence.md) | `cefb41948640ee60477c250a3d98a5e12aece1b7` |
| A2 | [#58](https://github.com/durunsong/yoyo_mall/issues/58) | [#96](https://github.com/durunsong/yoyo_mall/pull/96) | [`localize-catalog-content`](../2026-12-31-localize-catalog-content/evidence.md) | `9e06d26ff42003ee0b3146aa244bd773a2fd4e00` |
| A3 | [#59](https://github.com/durunsong/yoyo_mall/issues/59) | [#97](https://github.com/durunsong/yoyo_mall/pull/97) | [`unify-bilingual-product-search`](../2026-12-31-unify-bilingual-product-search/evidence.md) | `24e9a1fdd0f80718f70126b869977bbeb59c34de` |
| A4 | [#60](https://github.com/durunsong/yoyo_mall/issues/60) | [#98](https://github.com/durunsong/yoyo_mall/pull/98) | [`configure-localized-search-prompts`](../2026-12-31-configure-localized-search-prompts/evidence.md) | `c3f45eb7869a21b6d33b2602c19a1ea277a31671` |
| A5 | [#61](https://github.com/durunsong/yoyo_mall/issues/61) | [#99](https://github.com/durunsong/yoyo_mall/pull/99) | [`localize-storefront-campaign-content`](../2026-12-31-localize-storefront-campaign-content/evidence.md) | `9ee06b5bbf7c6f9f9e8b9d7a0d96d73d1a4810de` |
| A6 | [#62](https://github.com/durunsong/yoyo_mall/issues/62) | [#100](https://github.com/durunsong/yoyo_mall/pull/100) | [`localize-navigation-and-policies`](../2026-12-31-localize-navigation-and-policies/evidence.md) | `29b5528e596130386fdf082f807f931dc0805022` |
| A7 | [#63](https://github.com/durunsong/yoyo_mall/issues/63) | [#101](https://github.com/durunsong/yoyo_mall/pull/101) | [`localize-order-communications`](../2026-12-31-localize-order-communications/evidence.md) | `2748b0bb0536cc36afd306a5aef3b7186218d319` |
| B1 | [#64](https://github.com/durunsong/yoyo_mall/issues/64) | [#102](https://github.com/durunsong/yoyo_mall/pull/102) | [`configure-sales-markets`](../2026-12-31-configure-sales-markets/evidence.md) | `f81ca3937e10fbb16aaa2a8790edaedbb4ad9c44` |
| B2 | [#65](https://github.com/durunsong/yoyo_mall/issues/65) | [#103](https://github.com/durunsong/yoyo_mall/pull/103) | [`version-manual-exchange-rates`](../2026-12-31-version-manual-exchange-rates/evidence.md) | `b50f97d60dfdc4525dab68ec6d4baae3a34dc5af` |
| B3 | [#66](https://github.com/durunsong/yoyo_mall/issues/66) | [#104](https://github.com/durunsong/yoyo_mall/pull/104) | [`price-market-sellable-units`](../2026-12-31-price-market-sellable-units/evidence.md) | `8bb0082be5b9e8600cb57baeb7660c5cb4fca383` |
| B4 | [#67](https://github.com/durunsong/yoyo_mall/issues/67) | [#105](https://github.com/durunsong/yoyo_mall/pull/105) | [`select-shopping-preferences`](../2026-12-31-select-shopping-preferences/evidence.md) | `24d62aa419642d0cb27b317b942465c67f4531e8` |
| B5 | [#68](https://github.com/durunsong/yoyo_mall/issues/68) | [#106](https://github.com/durunsong/yoyo_mall/pull/106) | [`align-market-catalog-prices`](../2026-12-31-align-market-catalog-prices/evidence.md) | `7a2db8c060cd84892e2c5b9d7f7ac13024e9fb6c` |
| B6 | [#69](https://github.com/durunsong/yoyo_mall/issues/69) | [#107](https://github.com/durunsong/yoyo_mall/pull/107) | [`reprice-cart-on-market-change`](../2026-12-31-reprice-cart-on-market-change/evidence.md) | `1772aba50c965b169d1c6b8c846f09a554d89c9b` |
| B7 | [#70](https://github.com/durunsong/yoyo_mall/issues/70) | [#108](https://github.com/durunsong/yoyo_mall/pull/108) | [`freeze-market-checkout-prices`](../2026-12-31-freeze-market-checkout-prices/evidence.md) | `be6e914541651e680051a0fe9e1435cf0a3f5e49` |
| B8 | [#71](https://github.com/durunsong/yoyo_mall/issues/71) | [#109](https://github.com/durunsong/yoyo_mall/pull/109) | [`automate-exchange-rate-updates`](../2026-12-31-automate-exchange-rate-updates/evidence.md) | `064734118ed3abc6ffd854ea8b4c0009f769b8c2` |
| C1 | [#72](https://github.com/durunsong/yoyo_mall/issues/72) | [#110](https://github.com/durunsong/yoyo_mall/pull/110) | [`reorganize-admin-navigation`](../2026-12-31-reorganize-admin-navigation/evidence.md) | `ea7e3cc25e2dc83ff1c3a9a16eda8bf9a7145688` |
| C2 | [#73](https://github.com/durunsong/yoyo_mall/issues/73) | [#111](https://github.com/durunsong/yoyo_mall/pull/111) | [`render-merchandising-modules`](../2026-12-31-render-merchandising-modules/evidence.md) | `6345c310323f7372125c361acaa5ab07570c173d` |
| C3 | [#74](https://github.com/durunsong/yoyo_mall/issues/74) | [#112](https://github.com/durunsong/yoyo_mall/pull/112) | [`schedule-market-home-releases`](../2026-12-31-schedule-market-home-releases/evidence.md) | `cfe58cf619403850c27c109421cbe5175b14fb53` |
| C4 | [#75](https://github.com/durunsong/yoyo_mall/issues/75) | [#113](https://github.com/durunsong/yoyo_mall/pull/113) | [`publish-localized-store-pages`](../2026-12-31-publish-localized-store-pages/evidence.md) | `0172196f433465404662f4bf556f625dfbc83130` |
| C5 | [#76](https://github.com/durunsong/yoyo_mall/issues/76) | [#114](https://github.com/durunsong/yoyo_mall/pull/114) | [`streamline-product-inventory-editing`](../2026-12-31-streamline-product-inventory-editing/evidence.md) | `82d4194a03de9406f25b404d7b73499d7063e7d8` |
| C6 | [#77](https://github.com/durunsong/yoyo_mall/issues/77) | [#115](https://github.com/durunsong/yoyo_mall/pull/115) | [`import-and-copy-catalog`](../2026-12-31-import-and-copy-catalog/evidence.md) | `0b7406f7a5c580dab413f0f18c80361f2515aae9` |
| C7 | [#78](https://github.com/durunsong/yoyo_mall/issues/78) | [#116](https://github.com/durunsong/yoyo_mall/pull/116) | [`audit-admin-operations`](../2026-12-31-audit-admin-operations/evidence.md) | `e9d6d10e1867fafbba29fc7133e692a26b9c7ff3` |
| D1 | [#79](https://github.com/durunsong/yoyo_mall/issues/79) | [#117](https://github.com/durunsong/yoyo_mall/pull/117) | [`track-translation-coverage`](../2026-12-31-track-translation-coverage/evidence.md) | `f8e72bf449acaf7a6fbf914961ae7f52915ea18f` |
| D2 | [#80](https://github.com/durunsong/yoyo_mall/issues/80) | [#118](https://github.com/durunsong/yoyo_mall/pull/118) | [`draft-protected-ai-translations`](../2026-12-31-draft-protected-ai-translations/evidence.md) | `4576290a41ccbdec2a66e0fb65ed21cf93f0c81c` |
| D3 | [#81](https://github.com/durunsong/yoyo_mall/issues/81) | [#119](https://github.com/durunsong/yoyo_mall/pull/119) | [`review-translation-releases`](../2026-12-31-review-translation-releases/evidence.md) | `08f05b9a3a2b728a04d2b8b525fc0eb7c6589d66` |
| E1 | [#82](https://github.com/durunsong/yoyo_mall/issues/82) | [#120](https://github.com/durunsong/yoyo_mall/pull/120) | [`extend-market-search-discovery`](../2026-12-31-extend-market-search-discovery/evidence.md) | `437dade052e0e54706a57a750c12a581cb2d6d11` |
| E2 | [#83](https://github.com/durunsong/yoyo_mall/issues/83) | [#121](https://github.com/durunsong/yoyo_mall/pull/121) | [`measure-search-outcomes`](../2026-12-31-measure-search-outcomes/evidence.md) | `15a096b8ca8fd5fba67023f2255e79eca5e0154b` |
| E3 | [#84](https://github.com/durunsong/yoyo_mall/issues/84) | [#122](https://github.com/durunsong/yoyo_mall/pull/122) | [`enable-localized-catalog-links`](../2026-12-31-enable-localized-catalog-links/evidence.md) | `fef08ce833aae939b5329523b43e541951505502` |
| E4 | [#85](https://github.com/durunsong/yoyo_mall/issues/85) | [#123](https://github.com/durunsong/yoyo_mall/pull/123) | [`publish-localized-search-metadata`](../2026-12-31-publish-localized-search-metadata/evidence.md) | `0813ba13bcc64afae1f3de8093a438839043f1b3` |
| E5 | [#86](https://github.com/durunsong/yoyo_mall/issues/86) | [#124](https://github.com/durunsong/yoyo_mall/pull/124) | [`target-market-promotions`](../2026-12-31-target-market-promotions/evidence.md) | `86737c98cea9a8eb0604d272d36bad06b26d29ac` |
| E6 | [#87](https://github.com/durunsong/yoyo_mall/issues/87) | [#125](https://github.com/durunsong/yoyo_mall/pull/125) | [`segment-consenting-customers`](../2026-12-31-segment-consenting-customers/evidence.md) | `4ea3b1b15d8e046f4c049243c9332ed949a194da` |
| E7 | [#88](https://github.com/durunsong/yoyo_mall/issues/88) | [#126](https://github.com/durunsong/yoyo_mall/pull/126) | [`deliver-reviewed-market-email`](../2026-12-31-deliver-reviewed-market-email/evidence.md) | `a2c20850962494967aee56d3b9716794ae77bccc` |
| F1 | [#89](https://github.com/durunsong/yoyo_mall/issues/89) | [#127](https://github.com/durunsong/yoyo_mall/pull/127) | [`configure-shipping-lanes`](../2026-12-31-configure-shipping-lanes/evidence.md) | `2a56a75a72812f82f3e5c7914a075515e207377c` |
| F2 | [#90](https://github.com/durunsong/yoyo_mall/issues/90) | [#128](https://github.com/durunsong/yoyo_mall/pull/128) | [`validate-landed-cost-policies`](../2026-12-31-validate-landed-cost-policies/evidence.md) | `f85f9da1e8c8f1a67c4d3d28cbaa1ccaee1b0425` |
| F3 | [#91](https://github.com/durunsong/yoyo_mall/issues/91) | [#129](https://github.com/durunsong/yoyo_mall/pull/129) | [`track-cross-border-shipments`](../2026-12-31-track-cross-border-shipments/evidence.md) | `a0925c65e5b256ec1e5720c6d6dd24f8d5a528cd` |
| F4 | [#92](https://github.com/durunsong/yoyo_mall/issues/92) | [#130](https://github.com/durunsong/yoyo_mall/pull/130) | [`manage-cross-border-returns`](../2026-12-31-manage-cross-border-returns/evidence.md) | `78819afc754dc121f724a0f82aa5851db6d07107` |
| F5 | [#93](https://github.com/durunsong/yoyo_mall/issues/93) | [#131](https://github.com/durunsong/yoyo_mall/pull/131) | [`reconcile-market-reporting-currencies`](../2026-12-31-reconcile-market-reporting-currencies/evidence.md) | `7d0c9152d0e93180b575a5b693c5188a52f58ca5` |
| F6 | [#94](https://github.com/durunsong/yoyo_mall/issues/94) | [#132](https://github.com/durunsong/yoyo_mall/pull/132) | [`analyze-market-conversion`](../2026-12-31-analyze-market-conversion/evidence.md) | `74bc3f2d2d3009fb2052f4dd2b0c870c5fe7706f` |

### 评审顺序与集成节点不同

评审顺序是 #95–#132，再评审 G1。没有对 `main` 进行合并。`git merge-tree --write-tree --name-only --no-messages` 对原分叉头试算发现，例如 #98 与 #99 的设置、布局和旧目录用例，#108 与 #109 的 Prisma 模型与批次索引，#113 与 #114 的目录服务都有重叠；因此不要将它们视作 39 份可按编号逐一 squash 的独立补丁。`git merge-base --is-ancestor` 和 `git rev-list` 已核实以下集成路径，每一站都包含上一站，并且只应在该站所含各项都通过第四步评审后考虑合入：

| 已解决分叉的集成节点 | 相对上一站纳入的 PR（含本项） |
| --- | --- |
| A1 → A2 → A3 → A4 | #95 → #96 → #97 → #98 |
| B4 | #101、#102、#105 |
| B5 | #99、#103、#104、#106 |
| B6 → B7 | #107 → #108 |
| C5 | #110、#114 |
| C6 | #115 |
| C7 | #100、#109、#111、#112、#113、#116 |
| D1 → F6 | #117 至 #132 顺序包含前一站 |
| G1 | 最后加入本验收套件和记录 |

上述是提交祖先关系，不是批准、自动合并或部署指令。若仓库只能 squash，需在第四步按实际的新基线重新整合和验证，不宜复用旧 SHA 的通过结论。
