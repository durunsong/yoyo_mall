## F3 集成验收：从草稿到日法交易

目标 `main` `654456eddda88c4563aa0a0bc99e8546c38bfa6a`，实测代码 `7ab553ed8e720878bce63a6305bcde2b85806b76`，包含下表全部提交，直接前置为 C4 和 F2。用户明确免用 `engineering-standards`，案例路径/版本不适用；依据仓库 AGENTS、Next.js 16.3.3 本地指南及 OpenSpec 的 6 条验收标准。运行环境：Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker 29.9.2 + 隔离 PostgreSQL 18.1、Playwright 1.61.1 + Chrome、OpenSpec 2.5.0。

### 实现与红绿记录

- `tests/e2e/batch.py` 最初不接受 `--only l10n_journey`；`node tests/e2e/l10n-copy.cjs` 先观察到 `Add to Cart` 不等于 `Ajouter au panier`，补日法样本后通过。新增单独场景，沿用强制回环网关约束，既有 catalog 结束后换用空模板库，不能从既有测试继承发布结果。抽取 `create-shirt.cjs` 共用商品输入，`offline-refund.cjs` 单独核验本场景的主机、库、端口和测试标识。
- 早期集成 `a749fa33d277b1948d4988f62bd4e35e8513beb5` 全量退出 1：日法连续旅程通过，但 fulfillment 测量时重复匹配后台面板，promotions 等加购、market_locale 等同意状态、market_fulfillment 对账后进程超时。限定可见面板，等购物车、实时库存和会话就绪，校验同意响应；不跳过履约、不压掉超时。`fbd912534e90117d4b882c241feaf3cd6dafa016` 专跑在日语结果跳详情等待标题超时，改为点可见商品文字链接、等待精确地址再断言标题和规格。以上失败不作为通过证据。
- 最终代码：`pnpm type-check`、`pnpm lint:check`（192 警告，0 错误）、`node scripts/check-storefront-i18n.cjs`（554 个调用）、`pnpm exec jest --runInBand src/components/ui/tabs.test.tsx`（4/4）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（96 套 320/320）、`pnpm exec prisma validate`（隔离占位地址）、`openspec validate verify-self-service-localization --strict` 与 `openspec validate --all --strict`（96/96）、`git diff --check`、UTF-8/BOM/替换字符检查通过。
- 最终专跑与全量均退出 0，临时容器均已清理。全量 16 次分库 Jest 合计 418 项通过（首轮按库跳过的 91 项在各自库实际运行），39/39 组浏览器通过，含上轮失败的 fulfillment、promotions、market_locale、market_fulfillment。未单独在每个中间提交重复全量构建；并行浏览器曾有时序失败，保留复现记录。

### 验收口径与可观察结果

1. **AC1** `l10n-journey.cjs`、`l10n-load.cjs`：两位管理员，第二人在 `/admin/translations` 筛选 65 项入队，持住网关响应。第一人在 `/admin/products` 以 390px 和键盘创建双规格棉质短袖，保存草稿并一键翻译，201 返回可继续编辑后关页，商品外呼仍为零；游客读详情 404。放行后独立执行器处理，唯一草稿，10 项 done，10 次商品调用。全量 catalog 的 `translation-{protection,jobs,changes,usage,inline}.cjs` 另测并发人工锁、两进程领取、重启续跑、未知回执隔离、预算及单项重试，只改描述增量生成、库存无调用。
2. **AC2** `l10n-admin.cjs`：分类和商品原页改稿并检查「已保护」，先选中英日发布，后加法语；设置页审核提示、热词、分类、关键词和商品别名。匿名从 `/en-US` 键盘切语，选项和名称、详情 URL、SEO 标题、黑色 M、会员购物车互相核对。日本、法国各先被未审政策阻断，再审批四份政策并预览开通。全量独立 `translation-release`、`localized-search`、`merchandising`、`localized-store-pages`、`localized-offer`、`localized-mail` 检查恢复、目标隔离、审批与邮件变量；不把这些故障用例说成同一订单。
3. **AC3** `market-activation.cjs`、`market-purchase.cjs` 和购物偏好回归另验缺包、缺价、撤线阻断，地址、优惠和报价保持及换币重报价。连续旅程预置停用 JP/FR 合成规则与汇率 100 / 0.8；三名会员在 `/cart` 切英语再切回，核对同一规格 ID 和数量。`/checkout` 经报价、模拟拒付、成功与回执重放，后台 `/admin/orders` 备货发货，会员 `/account/orders/{id}` 核对追踪号；两笔 JPY 2200 和一笔 EUR 17.60（1760 分）按原币全额退款，对照支付、退款记录与通知。黑色 M 库存 9 → 8 → 7 → 6，支付预占清零，旧 USD 订单不变。通道、SDK 和创建意图 HTTP 边界替身，调用实际初始化、入账、退款业务函数，不是第三方联调。
4. **AC4** 日语结束后仅从管理页登记法语、导入和发布、补译、审批及启用市场。无中途重启、部署或直接写库造法语发布数据；只读查询佐证，支付退款经业务函数。离线阶段网关只返回 503，异常外网由浏览器隔离，积压流量按任务键分开，逐步断言购物翻译计数差为零。
5. **AC5** 下表每行是一趟 11 步顺序采样：首屏、切语、别名搜索、详情、390px 刷新、会员偏好和规格刷新、购物车、结算、支付、订单、消息。请求量为顾客页向本地站点发出的请求，5xx 为响应计数，后台操作不在时延合计内。日本空闲与积压使用相同商品和操作；后者在本地替身放行前已完成购买和退款，允许工作器超时隔离。样本不用于推算生产吞吐、费用或 SLA。
6. **AC6** `l10n-copy.cjs`、`l10n-shop.cjs`：法语包首次报告仅缺 `navigation.language`，独立匿名请求逐项对比 navigation，仅该项回退英语；补发后变为 `Langue`、缺项清零。匿名实际使用 `Sélection été`、`Maillot coton` 命中 `T-shirt en coton`；匿名及会员刷新核对包版本、`Noir M` 和 `Ajouter au panier`，结算 `Confirmer et payer`，`/account/notifications` 核对 `Paiement reçu`、`Colis expédié`、`Montant remboursé` 及数据库消息语言与订单号。日法为取样语言包，其余沿用内置文案；政策使用合成样本，非全站翻译质量或法务验收。

两次运行各自迁移、schema diff、`pnpm build`、升级、重放和双 `pg_restore`，在日法旅程前完成。`batch.py/check_upgrade` 对照旧书架 `legacy-shelf`、库存 7/预占 3/购物车 1、USD 12.00/1200；带人工译文的中间版本还核对 `Furniture`、`manual-v1`、热词 `旧书架/Shelf` 和别名 `Books`、状态 `CONFIRMED`。以下两次独立计算，不跨轮拼接。

### 专跑：`python3 tests/e2e/batch.py --only l10n_journey`

start / switch / finish 三次一致：入口静态脚本清单 SHA-256 `f77d08d1956bcf1d32e98139aae02078a05aeda7499f44147587b4d4329869af`（不是制品签名），应用进程组成员 62478 / 62479，旧订单数据集 `cmybb3gly000c6pvmu13ybxp7`，代码 `7ab553ed8e720878bce63a6305bcde2b85806b76`。保存并关页 81 ms；草稿/购买完成时（仍排队，替身尚未应答）分别为 (64, 1)、(53, 3)，注入一次 429。

| 场景 | 各步 ms | 合计 ms | 请求 | 5xx | 购物翻译增量 |
|---|---|---:|---:|---:|---:|
| ja-JP offline | 93, 122, 77, 183, 90, 476, 706, 220, 1251, 182, 86 | 3486 | 566 | 0 | 0 |
| ja-JP loaded | 91, 115, 66, 159, 84, 483, 725, 194, 1055, 106, 98 | 3176 | 550 | 0 | 0 |
| fr-FR offline | 85, 111, 56, 106, 89, 403, 707, 176, 1035, 88, 87 | 2943 | 553 | 0 | 0 |

### 全量：`python3 tests/e2e/batch.py`

start / switch / finish 三次一致：入口静态脚本清单 SHA-256 `f77d08d1956bcf1d32e98139aae02078a05aeda7499f44147587b4d4329869af`（不是制品签名），应用进程组成员 67090 / 67093，旧订单数据集 `cmybbcu75000cemkxxhivdcpn`，代码 `7ab553ed8e720878bce63a6305bcde2b85806b76`。保存并关页 97 ms；草稿/购买完成时（仍排队，替身尚未应答）分别为 (64, 1)、(53, 3)，注入一次 429。

| 场景 | 各步 ms | 合计 ms | 请求 | 5xx | 购物翻译增量 |
|---|---|---:|---:|---:|---:|
| ja-JP offline | 92, 106, 75, 187, 102, 472, 693, 226, 1289, 105, 92 | 3439 | 543 | 0 | 0 |
| ja-JP loaded | 84, 94, 53, 142, 106, 446, 705, 199, 1039, 188, 93 | 3149 | 560 | 0 | 0 |
| fr-FR offline | 97, 112, 63, 105, 101, 442, 702, 199, 1070, 95, 93 | 3079 | 538 | 0 | 0 |

### 边界与前置版本

[C1 真实联调](https://github.com/durunsong/yoyo_mall/pull/164) 仍为草稿，3.3/3.6 需测试网关、合成小样外发和费用授权。本批不读取真实凭据、不付费、不发信、未设生产调度，替身通过不等于供应商通过。[生产目录问题 #134](https://github.com/durunsong/yoyo_mall/issues/134) 仍单独阻断上线。本阶段只提 PR，不代表已合入或开启真实交易。

| Issue | 前置 PR | 集成 SHA |
|---|---|---|
| [#137](https://github.com/durunsong/yoyo_mall/issues/137) | [#158](https://github.com/durunsong/yoyo_mall/pull/158) | `5176ad05453ac700670962c65678f604be0ca611` |
| [#138](https://github.com/durunsong/yoyo_mall/issues/138) | [#159](https://github.com/durunsong/yoyo_mall/pull/159) | `6edc973b5a08a9c5a0aefe9d773c747fb91343fb` |
| [#139](https://github.com/durunsong/yoyo_mall/issues/139) | [#160](https://github.com/durunsong/yoyo_mall/pull/160) | `fbd1cc6d5c8c9739f10c7dac62b4212d3726af5b` |
| [#140](https://github.com/durunsong/yoyo_mall/issues/140) | [#161](https://github.com/durunsong/yoyo_mall/pull/161) | `17d9bdb0e867fd405b5b5cce9491789d110db8b4` |
| [#141](https://github.com/durunsong/yoyo_mall/issues/141) | [#162](https://github.com/durunsong/yoyo_mall/pull/162) | `d4a950f0f2989a943690087e5b9ff0dd121b03a2` |
| [#142](https://github.com/durunsong/yoyo_mall/issues/142) | [#163](https://github.com/durunsong/yoyo_mall/pull/163) | `e02e3e0953c5c4c90b6a1df85a1425268a58268d` |
| [#143](https://github.com/durunsong/yoyo_mall/issues/143) | [#164](https://github.com/durunsong/yoyo_mall/pull/164) | `fc0d4e2dbf67da9617330daa61cd623821445a22` |
| [#144](https://github.com/durunsong/yoyo_mall/issues/144) | [#165](https://github.com/durunsong/yoyo_mall/pull/165) | `4e87336cfb7dd8335e139c8738fd0839931e63a6` |
| [#145](https://github.com/durunsong/yoyo_mall/issues/145) | [#166](https://github.com/durunsong/yoyo_mall/pull/166) | `11e70f1f40b2891bbc9b18b505697784127a7b64` |
| [#146](https://github.com/durunsong/yoyo_mall/issues/146) | [#167](https://github.com/durunsong/yoyo_mall/pull/167) | `abcc0ddf1d6ac57669c7e58e79daa44f852b5a96` |
| [#147](https://github.com/durunsong/yoyo_mall/issues/147) | [#168](https://github.com/durunsong/yoyo_mall/pull/168) | `24acd9d23cb86171a0cf4086f0da573719587a80` |
| [#148](https://github.com/durunsong/yoyo_mall/issues/148) | [#169](https://github.com/durunsong/yoyo_mall/pull/169) | `fbfcbfef1046c25d418195f6ec5ea6d89db7cb63` |
| [#149](https://github.com/durunsong/yoyo_mall/issues/149) | [#171](https://github.com/durunsong/yoyo_mall/pull/171) | `90437e84a7111ca89ab9a4587746383ee1b3ffa5` |
| [#150](https://github.com/durunsong/yoyo_mall/issues/150) | [#170](https://github.com/durunsong/yoyo_mall/pull/170) | `b05a74004421a5e65650caa179e413a5353941a1` |
| [#151](https://github.com/durunsong/yoyo_mall/issues/151) | [#172](https://github.com/durunsong/yoyo_mall/pull/172) | `eb6d68713ad00d73adaf6063f937f134fe655fc1` |
| [#152](https://github.com/durunsong/yoyo_mall/issues/152) | [#173](https://github.com/durunsong/yoyo_mall/pull/173) | `d36ba2e17a19789e1f6584e32311701575377393` |
| [#153](https://github.com/durunsong/yoyo_mall/issues/153) | [#174](https://github.com/durunsong/yoyo_mall/pull/174) | `dd21e2adf6a6b8362cdda09c4ca43819b7320956` |
| [#154](https://github.com/durunsong/yoyo_mall/issues/154) | [#175](https://github.com/durunsong/yoyo_mall/pull/175) | `4ed4359d989c2b78973cc2ca8ba9349f53813189` |
| [#155](https://github.com/durunsong/yoyo_mall/issues/155) | [#176](https://github.com/durunsong/yoyo_mall/pull/176) | `f4ab2a810a51be730968e64d98ef6c532711ea47` |
| [#156](https://github.com/durunsong/yoyo_mall/issues/156) | [#177](https://github.com/durunsong/yoyo_mall/pull/177) | `90759654f191611ba1cf251fc5b34f10966ab791` |
| [#157](https://github.com/durunsong/yoyo_mall/issues/157) | [#178](https://github.com/durunsong/yoyo_mall/pull/178) | `8657402dee499bbd243dedb1b4be0eb0f9359ecd` |
