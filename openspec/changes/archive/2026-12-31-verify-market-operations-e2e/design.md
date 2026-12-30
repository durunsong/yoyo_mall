# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#56 验收六期多市场经营全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/56) · `main` · G1（六期收口 · 跨期 E2E） · `YO-MARKETS-V1-G1`

## Context

上一批 E2E 以同币购物与履约为基线，不能证明动态译文、市场独立价、装修发布、AI 审核和跨币报表已联通。 见[提案](proposal.md)及[行为契约](specs/market-operations-verification/spec.md)。

- 入口与影响面：tests/e2e/{batch.py,storefront-localization.cjs,storefront-home.cjs,catalog.cjs,indexing.cjs,order-journey.cjs,shipping.cjs,refund.cjs,analytics.cjs}、.github/workflows/catalog-smoke.yml。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A3 #59 unify-bilingual-product-search](../2026-12-31-unify-bilingual-product-search/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)、[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)、[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[B6 #69 reprice-cart-on-market-change](../2026-12-31-reprice-cart-on-market-change/proposal.md)、[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../2026-12-31-automate-exchange-rate-updates/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[C2 #73 render-merchandising-modules](../2026-12-31-render-merchandising-modules/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C5 #76 streamline-product-inventory-editing](../2026-12-31-streamline-product-inventory-editing/proposal.md)、[C6 #77 import-and-copy-catalog](../2026-12-31-import-and-copy-catalog/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)、[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)、[E1 #82 extend-market-search-discovery](../2026-12-31-extend-market-search-discovery/proposal.md)、[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[E4 #85 publish-localized-search-metadata](../2026-12-31-publish-localized-search-metadata/proposal.md)、[E5 #86 target-market-promotions](../2026-12-31-target-market-promotions/proposal.md)、[E6 #87 segment-consenting-customers](../2026-12-31-segment-consenting-customers/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)、[F2 #90 validate-landed-cost-policies](../2026-12-31-validate-landed-cost-policies/proposal.md)、[F3 #91 track-cross-border-shipments](../2026-12-31-track-cross-border-shipments/proposal.md)、[F4 #92 manage-cross-border-returns](../2026-12-31-manage-cross-border-returns/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)、[F6 #94 analyze-market-conversion](../2026-12-31-analyze-market-conversion/proposal.md)。
- 已合入的复用基线：[verify-shopping-fulfillment-e2e](../../verify-shopping-fulfillment-e2e/proposal.md)（[#27](https://github.com/durunsong/yoyo_mall/issues/27)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 多市场经营全链路验收。承担全批跨项 E2E 和最终验收证据。沿用隔离数据库、可控时间、桌面与手机浏览器、模拟翻译/汇率/物流和邮件箱；保留上一批回归。对真实支付测试渠道与外部供应商另列授权、执行结果及阻断。

**Non-Goals:** 不迁移生产、不真实扣款或外发邮件；替身不能冒充获准渠道验证。各子项仍须本地独验，不把单项缺陷推迟到本项。

## Decisions

1. 在隔离批处理入口登记六段与同市场换币场景，使用可控时钟、独立数据库和可核查的渠道替身。
2. 用同一书架、市场、交易及售后标识串起跨段复验，逐段对照页面、接口、持久化事实和报表。
3. 分段全绿不代表链路可用，因此另跑一条不中途重置业务数据的旅程，区分替身结果与渠道授权结果。

## Risks / Trade-offs

- [分段全绿不代表链路可用] → 以「跨段沿用同一订单和退款标识」验证：按商品及规格 ID、报价、订单、支付操作、运单、退款流水逐段关联；重复提交不增加订单、预留、核销或退款次数，退清后该单原币净收为零，历史单未被改写。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

不发布业务代码。仅对临时库重放仓库迁移；升级前备份，核对原文、唯一索引、库存预留、金额和原币后恢复到另一空库比对。失败留匿名差异，清理隔离进程与容器。

## Verification

准备管理员、两名顾客、游客、双语书架两规格、同币旧单、两市场两币、手动与自动率、目标区禁售项、线路、税费、活动券和退订者。按下列顺序跑成功及失败分支，逐段比对浏览器、API、隔离库、测试流水与报表。

### Acceptance Criteria

1. 一期：/admin/products 录入书架→双语热搜→首页及 /products 搜 bookcase、书架为同一 ID；只切语言不动市场、规格、购物车，缺译明确回退。
2. 二期：USD 100→指定 CNY 699→撤销指定价按 7.20 得 720→缺率禁购；自动源失败及手动锁定、JPY 精度、游客合并和禁售行可恢复；/checkout 报价变更重确认、重复建单与回调只处理一次。
3. 三期：后台按角色管理、批量商品及库存预警→六类装修模块两市场预览→定时发布、撤回和恢复；访客不见草稿，未经授权操作失败。
4. 四期：缺译扫描→AI 批量失败重试→人工审核→改原文阻止旧稿→恢复版本，搜索与站点一致，政策不过审不公开。
5. 五期：两语分享链接及站点地图→联想与空结果→活动领用及下单→隔离邮件查退订与重试；旧 ID、无效路径与拒绝统计回归。
6. 六期：试算配送税费→支付与回跳→/admin/orders 发货→客户跟踪退换→部分退与全退→原币、折算与漏斗核对；验证乱序、缺率和历史单。
7. 留存可重跑命令、基线 SHA、匿名样本、预期/实际、失败归属与重测结果；新库、已有数据升级及回退演练均有证据，未验证外部项不得标通过。
8. 补验同市场换币：固定地区、语言、地址，带券从购物车仅换备选币，取消不变，确认后逐行重算并重报；对比收款、回调、部分退至退清和原币报表。撤销该币后旧报价不得建单，已成交订单仍按原币处理；禁用币种不可绕过校验。

本项负责全部 38 个功能项集成后的跨期 E2E，含旧批次回归。

### Execution Matrix

两语 × 两市场 × 桌面/手机；另测同市场双币，固定地址和地区排除联动干扰。全程使用合成数据和本机隔离应用，记录每格的预期值、实际值和失败来源。下列 `--only` 名称在 `tests/e2e/batch.py` 注册；每段执行独立书架样本和对应前置的异常回归。多段同跑只调度一次重复依赖，参见[本次执行证据](evidence.md)。

#### 1. 双语运营与检索 · `market_locale`

- 前置：[#57 A1](https://github.com/durunsong/yoyo_mall/issues/57)、[#58 A2](https://github.com/durunsong/yoyo_mall/issues/58)、[#59 A3](https://github.com/durunsong/yoyo_mall/issues/59)、[#60 A4](https://github.com/durunsong/yoyo_mall/issues/60)、[#61 A5](https://github.com/durunsong/yoyo_mall/issues/61)、[#62 A6](https://github.com/durunsong/yoyo_mall/issues/62)、[#63 A7](https://github.com/durunsong/yoyo_mall/issues/63)。
- 操作：在 /admin/products 为同一书架录入双语分类、规格和别名，配置首页热搜后在两语首页点击并搜索，选择白色加购，撤下一条译文。
- 断言：核对搜索结果唯一 ID、SKU 与数量；中英文提示变化，缺译只回退内容，市场与币种保持不变。

#### 2. 定价与锁价 · `market_price`

- 前置：[#64 B1](https://github.com/durunsong/yoyo_mall/issues/64)、[#65 B2](https://github.com/durunsong/yoyo_mall/issues/65)、[#66 B3](https://github.com/durunsong/yoyo_mall/issues/66)、[#67 B4](https://github.com/durunsong/yoyo_mall/issues/67)、[#68 B5](https://github.com/durunsong/yoyo_mall/issues/68)、[#69 B6](https://github.com/durunsong/yoyo_mall/issues/69)、[#70 B7](https://github.com/durunsong/yoyo_mall/issues/70)、[#71 B8](https://github.com/durunsong/yoyo_mall/issues/71)。
- 操作：从 /admin/settings 配置两市场和线路，给 USD 100 书架设 CNY 699，撤价并依次模拟 7.20、汇率缺失、自动失败、手工接管；游客加购后登录，改价重交 /checkout。
- 断言：对比 699、720、不可报价与 JPY 整数；禁售行仍可恢复，旧报价零占用，双标签和重复通知只产生一单一次占用。

#### 3. 装修与授权 · `market_admin`

- 前置：[#72 C1](https://github.com/durunsong/yoyo_mall/issues/72)、[#73 C2](https://github.com/durunsong/yoyo_mall/issues/73)、[#74 C3](https://github.com/durunsong/yoyo_mall/issues/74)、[#75 C4](https://github.com/durunsong/yoyo_mall/issues/75)、[#76 C5](https://github.com/durunsong/yoyo_mall/issues/76)、[#77 C6](https://github.com/durunsong/yoyo_mall/issues/77)、[#78 C7](https://github.com/durunsong/yoyo_mall/issues/78)。
- 操作：从 /admin/dashboard 分角色进入商品导入，重复 SKU 修正后重跑，预留跨预警线；在 /admin/home-config 排六类模块并对两市场模拟定时生效、撤回和恢复。
- 断言：核对双端预览和正式页顺序、库存及审计版本；越权 API 无业务写入，访客不见草稿，非目标市场不变。

#### 4. 生成与审核 · `market_translation`

- 前置：[#79 D1](https://github.com/durunsong/yoyo_mall/issues/79)、[#80 D2](https://github.com/durunsong/yoyo_mall/issues/80)、[#81 D3](https://github.com/durunsong/yoyo_mall/issues/81)。
- 操作：在后台翻译中心扫描四个字段，模拟生成超时和变量丢失，仅补失败项；更改原文后批审并恢复，检查商品、搜索和服务政策。
- 断言：核对初始 2/4、人工稿保护、过期稿拦截及恢复后的覆盖率；未经审批政策和坏变量不公开，顾客访问不调用模型。

#### 5. 搜索、分享与触达 · `market_growth`

- 前置：[#82 E1](https://github.com/durunsong/yoyo_mall/issues/82)、[#83 E2](https://github.com/durunsong/yoyo_mall/issues/83)、[#84 E3](https://github.com/durunsong/yoyo_mall/issues/84)、[#85 E4](https://github.com/durunsong/yoyo_mall/issues/85)、[#86 E5](https://github.com/durunsong/yoyo_mall/issues/86)、[#87 E6](https://github.com/durunsong/yoyo_mall/issues/87)、[#88 E7](https://github.com/durunsong/yoyo_mall/issues/88)。
- 操作：分享 /en-US/products 下的商品并查 /sitemap.xml 和旧 ID；触发联想、无结果、拒绝统计；从 /deals 领券并发争最后名额；/admin/email 预览后退订并模拟超时。
- 断言：比对首屏与规范链接、无效路径 404、三次有效提交一次零结果；拒绝统计不入榜，券只占一次，退订者零投递，成功件不重发。

#### 6. 配送、售后与核账 · `market_fulfillment`

- 前置：[#89 F1](https://github.com/durunsong/yoyo_mall/issues/89)、[#90 F2](https://github.com/durunsong/yoyo_mall/issues/90)、[#91 F3](https://github.com/durunsong/yoyo_mall/issues/91)、[#92 F4](https://github.com/durunsong/yoyo_mall/issues/92)、[#93 F5](https://github.com/durunsong/yoyo_mall/issues/93)、[#94 F6](https://github.com/durunsong/yoyo_mall/issues/94)。
- 操作：在 /checkout 对比两条线路、零税与缺配置，测试支付及回跳；/admin/orders 发货并重放乱序物流，从 /account/orders/[id] 退一件后退清，再查 /admin/analytics。
- 断言：核对报价各分项、包裹终态、退款上限、原币净收、折算覆盖和漏斗；拒绝与换货不产生退款，缺历史率和旧单单列。

#### 7. 同市场只换币 · `market_currency`

- 前置：[#67 B4](https://github.com/durunsong/yoyo_mall/issues/67)、[#69 B6](https://github.com/durunsong/yoyo_mall/issues/69)、[#70 B7](https://github.com/durunsong/yoyo_mall/issues/70)、[#92 F4](https://github.com/durunsong/yoyo_mall/issues/92)、[#93 F5](https://github.com/durunsong/yoyo_mall/issues/93)。
- 操作：在同一市场固定语言、地址与 SKU，持原币固定额券从 /cart 只改备选币，先取消再确认，重报支付后停用备选币；分别尝试新建单与原单退款。
- 断言：核对取消零写入、券重验和同币总计；旧报价建单失败，原单收款、回调、部分退至退清及原币报表均为备选币。

#### 8. 连续旅程 · `market_journey`

以同一顾客和同一书架从后台发布审核稿、投放装修及活动，经分享搜索、游客加购、登录合并、换币重报、付款回跳、发货、退件到退清和报表下钻，中途不重置数据库或用预置订单替代前一步输出。按商品及规格 ID、报价、订单、支付操作、运单、退款流水逐段关联；重复提交不增加订单、预留、核销或退款次数，退清后该单原币净收为零，历史单未被改写。

### Regression and Evidence

保留 [#27 旧验收证据](../../verify-shopping-fulfillment-e2e/evidence.md) 及其正式内容审批与 Stripe 测试通知阻断。核验旧单、旧链接、购物车同步、访客合并、会话隔离、可见性、预留释放、补付与异常回跳。模拟时钟和渠道只控制输入，页面、服务端计价、订单事务和报表使用真实实现。不得触发生产烟测或外发。按用例分别列出通过、失败、未运行、外部阻断；失败回到对应功能 Change，修复后重跑该段及连续旅程。

### Feature Fixtures

逐项复用以下前置和失败分支；链接回各自独立验收，不把成功样本当作异常验证。

- [A1 · 管理可发布语言与缺译回退](../2026-12-31-publish-storefront-languages/design.md)：管理员建立中英、一个无词典的草稿语言，分别用 /en-US、/zh-CN 和无前缀 / 进入，再禁用非默认语言并刷新旧链接。 重点断言：未发布语言不出现在选择器，重复代码、停用唯一默认及缺词典发布均失败，原配置不变。
- [A2 · 翻译商品分类与规格](../2026-12-31-localize-catalog-content/design.md)：在商品管理为同一书架及白色规格录入 Furniture、IKEA BILLY Bookcase、White；切换中英文访问分类、列表、详情和规格图。 重点断言：修改一语不抹另一语；空翻译回退，未发布商品或停用规格不因有译文而公开。
- [A3 · 让中英文搜索命中同一商品](../2026-12-31-unify-bilingual-product-search/design.md)：录入双语书架、别名 bookshelf、同名下架商品和另一款近似 SKU；从首页搜索与 /products 分别搜书架、bookcase、bookshelf、精确 SKU，翻页后回退。 重点断言：切语言、回退和刷新不丢关键词、有效分类及排序，分类仍按稳定 ID 过滤。
- [A4 · 配置双语热搜与搜索提示](../2026-12-31-configure-localized-search-prompts/design.md)：配置「蓝牙耳机 / Bluetooth Headphones」指向同一分类，另配直达商品和关键词项；打开两种语言的搜索框，逐条点击并刷新。 重点断言：禁用、下架和不存在目标不引向无关全量列表；缺译有后台提示。
- [A5 · 翻译首页与商详运营配置](../2026-12-31-localize-storefront-campaign-content/design.md)：配置「本周精选 / Weekly Picks」、双语公告、两张不同文字横幅及分享标题；访问首页和 /products/[id]，切换语言，拖动模块后再保存。 重点断言：旧模块无翻译仍可显示；图片无对应版本采用可用原图或隐藏，坏链接不可发布。
- [A6 · 统一导航页脚与服务内容翻译](../2026-12-31-localize-navigation-and-policies/design.md)：管理员修改页脚帮助名称和新英文退换说明，未审核与审核后分别从页脚、帮助及直接 URL 访问，中文保持旧版。 重点断言：未审批版本不可公开；审批失效仅保留有效旧版或显示不可用，联系信息变更需重核。
- [A7 · 贯通购物与订单消息语言](../2026-12-31-localize-order-communications/design.md)：游客选择规格加购，切语言并登录合并；从 /checkout 建测试订单，切换偏好后查看订单及模拟发货、退款邮件和通知。 重点断言：通知与模板选用明确语种，变量齐全；回调重放不重复通知，发送失败可独立重试。
- [B1 · 管理销售市场和可用币种](../2026-12-31-configure-sales-markets/design.md)：在设置中为隔离美国、另一测试市场指定不同默认币和一个备选币，停用一条线路并核对 /checkout 的地区选项。 重点断言：无可用线路、禁售分类及停用市场不能新下单；旧市场和订单详情仍可查。
- [B2 · 维护可追溯的手动汇率与舍入](../2026-12-31-version-manual-exchange-rates/design.md)：测试 USD 100，手动设置 1 USD=7.20 CNY，无调价/尾数；试算、更新版本、令旧率过期，并验证 JPY 和逆向场景。 重点断言：零、负、方向冲突、过期和缺率不能得到新交易价；不允许只换符号。
- [B3 · 按商品和规格制定市场售价](../2026-12-31-price-market-sellable-units/design.md)：为原价 USD 100 的单品配 CNY 699、汇率 7.20，给另一商品两个 SKU 配不同价格；清除指定价后再使汇率失效。 重点断言：SKU 切换命中各自价，划线价同币且高于售价，非法精度、重复价目与越权修改失败。
- [B4 · 切换地区语言与交易币种](../2026-12-31-select-shopping-preferences/design.md)：从带分类、关键词的 /products 进入有选中规格的详情并加购，以美国＋中文＋USD 刷新，改配送区，再取消第二次修改并切换账号。 重点断言：切市场只列允许币，取消不生效；禁用偏好或无效输入可恢复且不会静默改变已确认交易。
- [B5 · 统一市场商品展示与价格筛选](../2026-12-31-align-market-catalog-prices/design.md)：准备基础价格顺序与市场价顺序相反的两款商品、无价和禁售 SKU；跨两个市场访问列表，筛选价格、排序、翻页、进详情并换规格。 重点断言：禁售不进入在售推荐，无价不可加购；过期缓存或慢响应不串市场。
- [B6 · 切换市场时重算购物车与优惠](../2026-12-31-reprice-cart-on-market-change/design.md)：带两个 SKU、一个目标区禁售项和一张原币券，从抽屉换市场，分别取消、确认、重新选券并模拟登录合并及断网。 重点断言：固定额不跨币裸用，门槛边界前后一致；失效提示可恢复，预览不消耗名额。
- [B7 · 锁定市场报价并按原币收退](../2026-12-31-freeze-market-checkout-prices/design.md)：登录带券购物车选择有运区的测试地址，获取报价后改汇率或国家，提交旧报价；重新确认、并发提交、测试支付回跳及重复通知，再部分退和全退。 重点断言：详情、收款请求、回调和账本金额币种一致；异常币种不推进，超时可核查原流水。
- [B8 · 自动更新汇率并支持人工接管](../2026-12-31-automate-exchange-rate-updates/design.md)：后台启用模拟源，按时点推送新值、同批重放、晚到旧值和超时，人工覆盖后再执行自动任务。 重点断言：异常响应不污染有效版本，超期无指定价停止报价，重试恢复有记录。
- [C1 · 重组后台工作台与功能导航](../2026-12-31-reorganize-admin-navigation/design.md)：以管理员从工作台进入待处理订单、商品、旧首页配置及翻译入口，再以普通用户和未登录态直达原地址。 重点断言：不可用功能隐藏，未授权访问不能通过菜单、搜索、直接 URL 或 API 获得数据。
- [C2 · 补齐首页三类模块的前台展示](../2026-12-31-render-merchandising-modules/design.md)：后台将六类模块交错排序，新增双语横幅、品牌与卡片，预览后生效；拖动、禁用、删除一个引用目标并刷新首页。 重点断言：坏图、无效链接、禁售目标和未知类型安全降级，不影响相邻模块。
- [C3 · 按市场预览定时发布并恢复装修版本](../2026-12-31-schedule-market-home-releases/design.md)：已有通用首页，新增只给市场甲的双语活动，比较两种宽度预览，模拟发布前、边界和到期后访问两个市场，再恢复旧版。 重点断言：定时重放不二次发布，时段冲突、并发旧稿、缺素材阻止覆盖线上版。
- [C4 · 管理店铺导航自定义页面与本地化素材](../2026-12-31-publish-localized-store-pages/design.md)：管理员上传两种语言活动图，创建帮助页并关联顶部导航和页脚；分别访问两市场，撤下目标页并尝试删除在用素材。 重点断言：冲突路径、危险跳转、越权及删除在用资源被拦截；撤下页面不留可点击死链。
- [C5 · 统一商品编辑与库存预警](../2026-12-31-streamline-product-inventory-editing/design.md)：新增一商品两规格，设置不同图、价、数量和可售区，按时上架；制造一次预留跨过阈值，再释放并下架。 重点断言：重复 SKU、无效属性及低于已预留量的库存调整失败，不丢其他页签草稿。
- [C6 · 批量导入导出并复制商品](../2026-12-31-import-and-copy-catalog/design.md)：导出双语两规格商品，修改一项市场价并插入一条重复 SKU，预检、修正、重复提交，再从原商品复制。 重点断言：错误定位到行和字段，失败商品无半写，重跑不重复建档；越权导出被拒。
- [C7 · 审计后台敏感操作与管理权限](../2026-12-31-audit-admin-operations/design.md)：以不同已有角色通过菜单和直达 API 尝试修改汇率、发布首页、导出和退款，按对象查询成功与拒绝记录。 重点断言：可从记录定位对应版本或业务操作，失败与成功分开，历史动作仍可读。
- [D1 · 集中盘点缺译与过期译文](../2026-12-31-track-translation-coverage/design.md)：准备 4 个必译字段，其中 2 个已发布、1 空、1 草稿；查看英文进度，再修改已译字段原文并手工补译。 重点断言：同源重扫不重复；删除或停用资源按规定移出分母，旧内容来源不明标待确认。
- [D2 · 批量生成受保护的 AI 翻译草稿](../2026-12-31-draft-protected-ai-translations/design.md)：选带 IKEA、BILLY、SKU、变量和格式的商品及分类，启动两语批次，模拟限流、无效响应、重放、编辑原文及中途恢复。 重点断言：变量丢失、术语更改或源版本过时不能发布，保留错误原因和可恢复入口。
- [D3 · 审核发布并恢复翻译版本](../2026-12-31-review-translation-releases/design.md)：审核员预览双语商品和横幅，驳回一条，修改另一条原文后批量通过；重新审核有效稿，发布并回滚。 重点断言：通过后对应商品、搜索与目标市场预览一致；另一语种和未选字段不变。
- [E1 · 按市场提供搜索联想和零结果推荐](../2026-12-31-extend-market-search-discovery/design.md)：给甲市场配耳机同义词、iPhone 前缀及推荐分类，乙市场禁售其中一款；快速输入 iph、耳机、未知词并切市场和排序。 重点断言：零命中仍显示 0，推荐单独标识，禁售、下架、缺价商品不误导购买。
- [E2 · 统计热词与无结果搜索](../2026-12-31-measure-search-outcomes/design.md)：开启隔离统计，提交两次有效检索和一次空结果，重放同一事件；再拒绝跟踪、输入含个人信息样本并模拟服务失败。 重点断言：自动联想、失败请求、拒绝跟踪和敏感词不进入可见词榜；无数据不除零。
- [E3 · 让语言化商品与分类链接可分享](../2026-12-31-enable-localized-catalog-links/design.md)：从 /en-US 进入列表筛选及规格页，复制链接到中文偏好浏览器；访问旧 /products/[id]?lang=zh-CN、旧 slug、无效语言和下架商品。 重点断言：旧入口到有效页面无环；别名冲突不可保存，未知或下架返回 404、暂时性读取失败 503。
- [E4 · 统一多语言索引与商品分享卡](../2026-12-31-publish-localized-search-metadata/design.md)：为双语商品、分类和内容页配置不同 SEO 与图片，无偏好访问 HTML 及 /sitemap.xml，随后撤回一语和下架商品。 重点断言：结构化数据解析通过，价格、币种、可售性与公开页面一致，无跨市场缓存污染。
- [E5 · 按市场投放优惠券和促销活动](../2026-12-31-target-market-promotions/design.md)：配置市场甲限定的双语满额券，设置最后一个名额；从活动入口加购，在门槛上下、到期前后、跨市场切换及两个用户并发建单下验证。 重点断言：预览不占券；最后名额只成功一次，取消按原流程释放，重复通知不二次核销。
- [E6 · 维护客户分组与订阅受众](../2026-12-31-segment-consenting-customers/design.md)：准备重复邮箱、已订阅、待验证、退订及只有会员身份的样本，按市场和标签分组，变更订阅状态后重新预览。 重点断言：修改标签不改变同意状态，旧订阅记录仍可用；空组不可误选全体。
- [E7 · 按语言审核并发送营销邮件](../2026-12-31-deliver-reviewed-market-email/design.md)：选两语受众和已发布活动，在预览后退订一人，向隔离收件箱执行两次同一批次并模拟一封超时，再核对发送日志。 重点断言：成功件不重发，状态不明先核查，失败重试有独立结果和总数。
- [F1 · 配置国际配送区域与运费试算](../2026-12-31-configure-shipping-lanes/design.md)：建立两条测试线路及不同重量商品，从后台试算后到 /checkout 改国家、邮编、重量和购物车金额，停用所选线路。 重点断言：缺重量、地址不全、禁售或无可用线路有明确阻断，无静默免邮。
- [F2 · 核验税费关税保险与到手价](../2026-12-31-validate-landed-cost-policies/design.md)：准备明确零税、非零税和缺配置样本，带券在关税门槛前后试算，跨币切换并在建单前变更策略版本。 重点断言：显式零与缺失分开；无依据、非法精度或已过期报价阻止建单，未占库存或券。
- [F3 · 让跨境包裹进度可追踪](../2026-12-31-track-cross-border-shipments/design.md)：为已付款可履约测试单选线路、登记运单，模拟运输中、重复更新、延误、送达及迟到事件；从客户订单和通知查看。 重点断言：重复事件只通知一次，迟到事件不回退终态，服务失败可重试且不伪造状态。
- [F4 · 跟踪退换申请与原币退款](../2026-12-31-manage-cross-border-returns/design.md)：对已送达两件的订单申请退一件，后台审核、登记退件并部分退款，重试后再退余额；另测换货、拒绝和在途争议。 重点断言：原币在途加成功不超实收；失败可核对重试，重放不重复入账，汇率变化不影响退款。
- [F5 · 按市场核对原币与报表折算](../2026-12-31-reconcile-market-reporting-currencies/design.md)：准备不同市场两币收款、跨日部分退、重复通知、在途退款及缺率旧单；按日和币种切换后导出，更新当前汇率再复查。 重点断言：按固定历史率可复算报表币金额；换当前率不改变冻结记录，缺率显示未覆盖金额而非零。
- [F6 · 分析市场转化商品和经营异常](../2026-12-31-analyze-market-conversion/design.md)：模拟甲市场从活动搜索、选规格、加购、确认、付款到退款，乙市场仅搜索无结果；重复通知、关闭跟踪后比较仪表板和明细。 重点断言：商品有效销量、退款和原币金额与账务视图一致，异常入口能还原筛选项。
