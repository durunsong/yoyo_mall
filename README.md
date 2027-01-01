# Yobuy · 多市场跨境商城

Yobuy 把顾客商城、运营后台和交易 API 放在同一个 Next.js 应用中。顾客可以按语言浏览商品、按收货市场选择币种，并在确认包含运费和税费的报价后付款。运营人员可以发布商品和译文、配置销售市场、处理发货与售后，并按原币核对收款和退款。

**商品能展示，不代表能配送；能配送，也不代表已经收款。** 排查问题时，先找到最后一个通过的检查点，再沿下面的图查对应代码。

| 我想做什么           | 从哪里看                                                                              |
| -------------------- | ------------------------------------------------------------------------------------- |
| 在本地跑起来         | [开发环境](#开发环境) · [验证与排障](#验证与排障)                                     |
| 看懂模块边界         | [系统总览](#系统总览) · [模块索引](#模块索引)                                         |
| 上架商品、开通新市场 | [商品与市场](#商品与市场) · [语言与翻译](#语言与翻译)                                 |
| 追踪一笔订单         | [购物车与报价](#购物车与报价) · [支付与取消](#支付与取消) · [履约与售后](#履约与售后) |
| 核对运营结果         | [营销与报表](#营销与报表) · [发布检查](#发布检查)                                     |

## 系统总览

```mermaid
flowchart TB
  buyer[顾客] --> shop[商城页面 · App Router]
  operator[运营人员] --> admin[管理后台 · /admin]
  shop -->|交互请求| api[Route Handlers · /api]
  admin -->|会话与角色检查| api
  shop -->|服务端渲染| domain[领域逻辑 · src/lib]
  api --> domain
  worker[受控脚本与调度入口] --> domain
  domain -->|Prisma + pg| db[(PostgreSQL)]
  domain -->|按配置启用| providers[Stripe · 邮件 · 存储 · 翻译]
  providers -.->|Stripe 签名回调| api
```

- **请求入口**：[proxy.ts](src/proxy.ts) 处理语言路径和后台访问。登录使用 [Auth.js](src/lib/auth-server.ts) 的凭据提供方与 JWT 会话。代码也配置了 Google 提供方，启用前须验证账号关联和回调。后台角色以签名声明为上限，结合数据库当前角色判断；[审计逻辑](src/lib/server/admin-audit.ts) 在关键写入事务内复核操作者。
- **读取边界**：[公共缓存](src/lib/server/public-cache.ts) 只接收可序列化的公开投影，在 Next 运行时按标签缓存 30 秒。先解析请求、市场和会话，再读取对应数据。写入后使相关标签失效；刷新失败不应触发重复写入。
- **数据边界**：[数据模型](prisma/schema.prisma) 描述当前表关系，[迁移目录](prisma/migrations) 还保存历史兼容对象及部分唯一索引。浏览器传来的价格、角色、支付结果都不能替代服务端校验。

### 技术基线

| 层次       | 直接依赖                                               | 在项目中的职责                                      |
| ---------- | ------------------------------------------------------ | --------------------------------------------------- |
| 应用       | Next.js 16.5.3 · React 19.3.1 · TypeScript 6.0.3       | App Router、服务端渲染、Route Handlers、Turbopack   |
| 界面       | Tailwind CSS 4.3.5 · Radix UI · Lucide · Framer Motion | [共用控件](src/components/ui)、交互动效和响应式布局 |
| 表单与状态 | React Hook Form · Zod · Zustand                        | 输入校验、购物车与页面状态                          |
| 数据与身份 | Prisma 7.10.1 · PostgreSQL · Auth.js 5 beta            | 服务端会话、连接池、事务和审计                      |
| 交易与运营 | Stripe · Resend · ECharts                              | 收退款、邮件与后台图表                              |
| 质量检查   | ESLint · Jest 30 · Testing Library · Node Test Runner  | 静态检查、组件测试、交易集成测试和脚本测试          |

版本以 [package.json](package.json) 和 [pnpm-lock.yaml](pnpm-lock.yaml) 为准。**1.9.0 的兼容选择**：

- Prisma CLI、客户端与 PostgreSQL 适配器统一为 7.10.1。连接 URL 由 [Prisma CLI 配置](prisma.config.ts) 和[运行时连接工厂](prisma/client.cjs)分别读取；[驱动参数](prisma/database-options.cjs)处理连接上限、超时与 schema。
- `eslint-config-next` 限制 TypeScript 版本，配套 React、导入和可访问性插件要求 ESLint 9，因此使用 TypeScript 6.0.3 和 ESLint 9.39.5。Node 类型按开发基线选用 24 系列。
- `next-auth` 沿用 5.0.0-beta.32，Nodemailer 8.0.11 满足其对等依赖。Stripe SDK 23.4.0 仍使用[现有 API 版本](src/lib/stripe.ts) `2025-02-24.acacia`，不随 SDK 默认值切换。

### 一次后台写入如何授权？

```mermaid
flowchart TD
  request[受保护的后台 API 请求] --> session{有有效会话？}
  session -->|否| unauthorized[401 · 重新登录]
  session -->|是| role{声明与数据库当前角色均允许？}
  role -->|否| forbidden[403 · 拒绝访问]
  role -->|是| input[路由校验参数、资源和版本]
  input --> tx[进入需要审计的业务事务]
  tx --> lock{共享锁下复核操作人}
  lock -->|权限已撤回| rollback[回滚本次写入]
  lock -->|仍有权限| save[业务变更与审计记录一起提交]
  save --> cache[按需刷新相关公开缓存]
```

这里以使用 [tracked](src/lib/server/audit-route.ts) 和 [audit](src/lib/server/admin-audit.ts) 的写入为例。后台页面和 API 的未登录响应不同；新增路由不能只靠前端隐藏按钮来限制权限。

## 商品与市场

### 01 · 顾客为什么看到了这个版本？

```mermaid
flowchart TD
  request[访问首页、分类、搜索或详情] --> locale{路径指定了已开放语言？}
  locale -->|是| select[使用路径语言]
  locale -->|否| fallback[已保存选择 → 浏览器推荐 → 店铺默认]
  select --> context[结合市场偏好解析展示上下文]
  fallback --> context
  context --> home[首页：有效市场版本优先，回退全店版本]
  context --> catalog[目录：筛选已发布商品与可用规格]
  catalog --> localize[匹配译文、检索词和本地化链接]
  localize --> detail[详情页与实时价格、规格查询]
```

浏览器推荐只在允许自动语言切换时生效。首页按发布时间、有效期和撤回状态选版；商品链接优先使用 slug，保留旧 ID 访问。公开列表不因传入 `status=DRAFT` 而开放草稿。

源码：[语言选择](src/lib/server/storefront-locale.ts) · [首页版本](src/lib/server/home-releases.ts) · [搜索排序](src/lib/server/search-ranking.ts) · [目录链接](src/lib/i18n/locale.ts) · [商品 API](src/app/api/products)

### 02 · 市场如何从草稿变为可售？

```mermaid
flowchart TD
  draft[配置国家、语言、币种和销售限制] --> check[预览：读取同一事务内的市场与商品]
  check --> price[逐币种核对价格、规格、线路与费用政策]
  price --> copy[逐语言检查语言包与必需商品字段]
  copy --> block{存在阻断项？}
  block -->|有| fix[按报告链接修正配置或内容]
  fix --> check
  block -->|无| approval[运营确认预览并提交摘要]
  approval --> same{重算摘要与版本仍一致？}
  same -->|否 · 409| check
  same -->|是| live[发布市场配置并记录审计]
```

预览不会自动发布译文、启动翻译或改动公开缓存。价格可能来自市场覆盖价、商品原价或汇率换算；即使显示金额相同，计价来源或汇率版本变化也会影响结算复核。市场发布后，具体订单仍须通过地址、重量、库存与配送校验。

源码：[市场 API](src/app/api/admin/sales-markets/route.ts) · [开通检查](src/lib/server/market-activation.ts) · [价格簿](src/lib/server/market-prices.ts) · [销售政策](src/lib/server/sales-market.ts)

## 语言与翻译

### 03 · 界面语言、内容翻译和交易市场分别发布

```mermaid
flowchart TD
  register[登记语言、来源语和回退语] --> pack[导入界面词典候选版本]
  pack --> valid{键、占位符与预览通过？}
  valid -->|否| pack
  valid -->|是| publish[审核并发布语言包版本]
  register --> inventory[盘点商品、页面与营销字段]
  inventory --> review[翻译、审校并按资源发布]
  publish --> gate[检查语言开放条件]
  review --> gate
  gate -->|开放后| storefront[顾客可选择该语言]
  storefront -.->|销售另行配置| market[市场预览与开通]
```

随代码提供 `zh-CN`、`en-US`。仓库的 [日语和法语候选包](docs/language-packs/README.md) 供导入，不代表已在某个环境开放。界面包不会翻译商品，也不会改变价格、配送范围或退款条款。商品可通过[多语言发布检查](src/lib/server/product-release.ts)核对草稿与候选字段版本。

### 04 · 翻译任务失败时能否重试？

```mermaid
flowchart TD
  origin[字段变更意图或历史回填] --> queue[生成带业务键的任务]
  queue --> claim{未暂停且有容量和预算？}
  claim -->|否| wait[保留任务，等待额度或人工处理]
  claim -->|是| run[领取租约，检查术语、人工保护与译文记忆]
  run --> result{复用译文或请求供应商后的结果}
  result -->|明确拒绝的限流且少于三次| queue
  result -->|回执未知| hold[停止自动重发，核实回执与用量]
  result -->|结果有效且源版本一致| draft[写入候选译文]
  draft --> approve[审核发布 → 记录待刷新资源]
  approve --> flush[刷新标签和页面，失败保留待办]
```

`manual`、`economy`、`balanced`、`refine` 决定服务选择；供应商还需单独授权。一般任务只生成草稿。例外是显式开启、非回填且满足保护规则的已公开图片缺失替代文本。任务处理数不是发布数，刷新积压也不是翻译队列长度。

源码：[任务领取](src/lib/server/translation-jobs.ts) · [草稿与回执](src/lib/server/translation-drafts.ts) · [审核发布](src/lib/server/translation-publish.ts) · [刷新补偿](src/lib/server/translation-refresh.ts) · [调度说明](docs/translation-scheduler.md)

## 购物车与报价

### 05 · 切换市场后，原购物车怎么办？

```mermaid
flowchart TD
  visitor[访客本地草稿] --> preview[预览目标国家和交易币种]
  member[登录用户服务端购物车] --> preview
  preview --> compare[逐项比较价格、限售、优惠与可用性]
  compare --> decision{接受变化？}
  decision -->|否| old[保留原偏好]
  decision -->|是| verify[带版本提交，服务端重新读取并计价]
  verify -->|版本已变| preview
  verify -->|一致| saved[更新偏好，按新市场继续购物]
```

访客草稿和账号购物车不是同一份数据。登录同步走 [cart/sync](src/app/api/cart/sync/route.ts)；偏好变更走 [shopping-preferences](src/app/api/shopping-preferences/route.ts) 和 [cart-review](src/lib/server/cart-review.ts)。购物车展示价不是成交价。

### 06 · 为什么第一次提交订单会返回 409？

```mermaid
sequenceDiagram
  autonumber
  participant C as 顾客
  participant E as 估算 API
  participant O as 订单 API
  participant D as PostgreSQL
  C->>E: GET 目的地，POST 商品与配送信息
  E-->>C: 费用试算，不锁价或占库存
  C->>O: 登录后 POST /api/orders
  O->>D: 校验地址与购物车，重算价格并保存报价指纹
  O-->>C: 409 QUOTE_REQUIRED，返回报价和到期时间
  C->>O: 确认金额并携带 quoteId 再提交
  O->>D: 查询用户与本次提交的历史订单
  alt 已有订单
    O-->>C: 同一请求复用订单，内容不同则 ATTEMPT_CHANGED
  else 报价过期或指纹不一致
    O-->>C: 409 QUOTE_CHANGED，需再次确认新报价
  else 报价有效
    O->>D: 串行化事务消费报价、写快照、占券和预留库存
    D-->>O: 提交成功，或冲突时整体回滚
    O-->>C: 返回待支付订单或明确冲突原因
  end
```

**金额口径**：商品小计 + 运费 + 税 + 关税 + 保险 − 折扣，折扣不超过合计。配送线路可包含基础费、重量费、燃油附加费和免邮门槛。服务端逐项验证精度；新结算允许 USD、EUR、GBP、CNY、JPY，实际取决于市场配置。JPY 按零位小数处理，其他上述币种按两位处理；历史支付另按币种核对。

**并发边界**：报价绑定用户、商品与规格、价格来源、市场、线路及优惠版本。报价不是预留。建单成功后，需要跟踪库存且不允许缺货销售的行进入 `HELD`；无须预留的行标记为 `NONE`。库存不足不能留下半张订单。

源码：[估算](src/app/api/orders/estimate/route.ts) · [订单入口](src/app/api/orders/route.ts) · [报价指纹](src/lib/server/checkout-quote.ts) · [合计](src/lib/pricing.ts) · [库存预留](src/lib/payments/reservations.ts)

## 支付与取消

### 07 · 页面返回与 Webhook 哪个先到？

```mermaid
sequenceDiagram
  participant U as 结算页
  participant A as 支付 API
  participant D as 交易库
  participant S as Stripe
  U->>A: create-intent，提交订单 ID
  A->>D: 核对归属、金额与初始化记录
  alt 首次取得创建权
    A->>S: 创建 PaymentIntent，幂等键 order:订单ID
    S-->>A: 返回渠道 ID 和客户端确认信息
    A->>D: 绑定渠道 ID 与本地支付记录
  else 已有初始化记录
    A->>S: 查回原意图，匹配不唯一则转复核
  end
  A-->>U: 匹配成功后返回支付所需信息
  U->>S: Stripe.js 确认付款
  par 渠道通知
    S->>A: webhook，校验原始请求签名
  and 页面回到商城
    U->>A: confirm 或 result
    A->>S: 服务端查询支付意图
  end
  A->>D: 统一核对归属、币种、应付与实收，再推进状态
  D-->>A: 首次提交、已处理或冲突
```

两条路径没有固定先后顺序。页面跳转本身不证明付款成功。`result` 会重新读取本人订单，符合条件时只清理下单时的原购物车行，不会误删后来新增的同款商品。初始化结果未知时，不能仅因搜索暂时无结果就再创建一笔支付。

源码：[初始化与恢复](src/lib/payments/initialize-stripe.ts) · [签名回调](src/app/api/payments/stripe/webhook/route.ts) · [结果查询](src/app/api/payments/stripe/result/route.ts) · [统一入账](src/lib/payments/apply-stripe-transition.ts)

### 08 · 什么时候扣库存，什么时候释放？

```mermaid
flowchart TD
  obs[收到渠道状态] --> match{归属、金额和币种匹配？}
  match -->|否| review[记录 PaymentReview，人工核对]
  match -->|是| guard{可推进本地状态？}
  guard -->|一致的终态重放| skip[返回已有结果，不再扣库存]
  guard -->|状态冲突| review
  guard -->|可推进| status{PaymentIntent 状态}
  status -->|succeeded 且实收一致| paid[支付 COMPLETED · 订单 CONFIRMED]
  status -->|canceled| cancel[支付与订单 CANCELLED]
  status -->|processing 或待操作| keep[订单仍 PENDING，保留占用]
  paid --> commit[提交预留，扣库存并核销优惠]
  cancel --> release[释放预留与优惠占用]
```

支付、订单、库存预留和优惠占用在同一事务内变化。`P2034` 最多重试两次已回滚的数据库工作，不重发渠道请求。成功后才尝试发送通知；发信失败不撤销收款。

**主动取消与超时**共用[取消逻辑](src/lib/payments/cancellation.ts)。没有初始化记录且满足安全条件时可直接释放；已有渠道意图时先查证。未知扣款、历史占用不明或状态冲突都不能按“超时即未付款”处理。[扫描脚本](scripts/expire-orders.ts) 不带 `--run` 不执行取消。

源码：[币种与状态映射](src/lib/payments/stripe-transition.ts) · [预留结算](src/lib/payments/reservations.ts) · [优惠占用](src/lib/payments/coupon-holds.ts)

## 履约与售后

### 09 · 从付款确认到签收

```mermaid
stateDiagram-v2
  [*] --> CONFIRMED: 已核实收款
  CONFIRMED --> PROCESSING: PREPARE 备货
  CONFIRMED --> SHIPPED: SHIP 直接发货
  PROCESSING --> SHIPPED: SHIP 登记承运商与单号
  SHIPPED --> SHIPPED: 在途或延误事件
  SHIPPED --> DELIVERED: 有效签收事件或符合条件的人工签收
  DELIVERED --> [*]
```

这里画的是**订单**状态。`IN_TRANSIT` 是运单状态，`DELAYED` 是物流事件。发货前复核唯一已完成支付、金额、实收、地址快照、退款占用和承运商限制。操作 ID 重放必须与原参数一致；迟到事件可以留档，但不能把已签收订单改回运输中。通知失败可独立重试。

源码：[履约与事件排序](src/lib/server/fulfillment.ts) · [订单消息](src/lib/server/order-messages.ts) · [后台订单](src/app/admin/orders)

### 10 · 退换货不等于退款

```mermaid
flowchart TD
  delivered[已签收订单行] --> eligible{政策版本和可申请数量有效？}
  eligible -->|否| check[更新政策或核对历史申请]
  eligible -->|是| requested[REQUESTED · 退货或换货]
  requested -->|拒绝| rejected[REJECTED]
  requested -->|批准| approved[APPROVED]
  approved --> received[RECEIVED · 登记收货]
  received --> disposed[DISPOSED · 记录处置]
  received -.->|退货可另发起退款| refund[独立退款操作]
  disposed -.->|退货可另发起退款| refund
```

申请按订单行和数量校验，已拒绝的数量不占额度。内置售后说明不自动授予自助退换货资格。关联售后单退款时只接受已收货或已处置的 `RETURN`，不会把换货直接当成退款，也不能由退款推断已退库存。

```mermaid
flowchart TD
  ask[后台提交 operationId 与退款金额] --> lock[锁定支付行，核对可退余额与在途金额]
  lock --> fresh{是否为新操作？}
  fresh -->|是| reserve[记录 PENDING，提交后调用 Stripe]
  fresh -->|已有待定记录| lookup[按原操作只查询，不重新退款]
  reserve --> reconcile[用响应或签名回调核对渠道退款明细]
  lookup --> reconcile
  reconcile -->|冲突或无法归属| review[复核，不推定成功]
  reconcile -->|成功| total{累计成功退款等于实收？}
  total -->|否| partial[保留部分退款明细与余额]
  total -->|是| full[支付与订单标记 REFUNDED]
```

退款幂等键为 `refund:操作ID`。已终结的操作返回现有结果；明确失败记录为 `FAILED`，回执不确定则保留待核对状态。不要更换操作 ID 绕过在途检查。

源码：[退换货](src/lib/server/order-returns.ts) · [退款账本](src/lib/payments/refund-ledger.ts) · [退款金额校验](src/lib/payments/refund.ts)

## 营销与报表

### 11 · 同一批营销邮件怎样避免重复发送？

```mermaid
flowchart TD
  audience[选择受众、优惠与语言模板] --> preview[生成收件人快照和预览]
  preview --> approve[审核内容与退订入口]
  approve --> current{发送前快照仍有效？}
  current -->|已变化| preview
  current -->|有效| consent{收件人仍符合条件？}
  consent -->|否| exclude[EXCLUDED · 排除]
  consent -->|是| claim[先记录 UNKNOWN 和投递键，再调用邮件服务]
  claim --> result{投递结果}
  result -->|已确认| known[SENT 或 FAILED]
  result -->|未知| reconcile[核对回执，禁止盲目重发]
```

营销活动、订单通知与人工邮件分别留痕。经营报表按原币汇总已核验的收款、退款和净额，无法核实的交易列入异常。统一报表币种是额外换算视图，不改写订单或实收。访问、结算与支付漏斗以事件为依据，不能代替交易账本。

源码：[受众](src/lib/server/audiences.ts) · [活动审批与投递](src/lib/server/campaigns.ts) · [交易报表](src/lib/server/commerce-report.ts) · [报表汇率](src/lib/server/reporting-currency.ts) · [购物漏斗](src/lib/server/funnel.ts)

### 12 · 怎样核对不同币种的净收款？

```mermaid
flowchart TD
  data[读取区间内相关支付与退款] --> valid{唯一支付、付款时间、金额与币种可核验？}
  valid -->|否| error[列入异常，单独核对]
  valid -->|是| events[按付款或退款成功时间分别归属区间]
  events --> original[原币分组：实收减已成功退款]
  original --> view{选择了报表币种？}
  view -->|否| keep[保留各币种净额]
  view -->|是| rate{当日汇率可用或同币种？}
  rate -->|是| net[逐事件换算和舍入，计入已覆盖净额]
  rate -->|否| gap[保留未覆盖金额，不按零汇率入账]
```

区间按左闭右开 `[from, to)` 计算，收款和退款可以落入不同日期。查看换算结果时同时核对 `covered` 与 `total`；没有任何事件被覆盖时，换算净额为 `null`，不是零。

## 模块索引

| 场景                             | 页面和 API                                                                                                                           | 排查入口                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 首页、公告、页脚、服务页         | [首页配置](src/app/admin/home-config) · [页脚配置](src/app/admin/footer-config) · [服务版本](src/app/api/admin/service-releases)     | [首页读取](src/lib/server/storefront-home.ts) · [店铺页面](src/lib/server/store-pages.ts)         |
| 商品、分类、规格、评价、导入导出 | [商品后台](src/app/admin/products) · [分类](src/app/api/categories) · [评价](src/app/api/reviews)                                    | [商品操作](src/lib/server/product-operations.ts) · [批量传输](src/lib/server/catalog-transfer.ts) |
| 搜索、推荐词、索引               | [搜索](src/app/api/search) · [推荐词配置](src/app/api/admin/search-prompts)                                                          | [搜索效果](src/lib/server/search-outcomes.ts) · [站点地图](src/app/sitemap.ts)                    |
| 顾客中心                         | [账号](src/app/account) · [地址](src/app/api/user/addresses) · [收藏](src/app/api/wishlist) · [通知](src/app/api/user/notifications) | [地址规则](src/lib/shipping-address.ts) · [订单历史](src/app/account/orders)                      |
| 市场、汇率、配送、语言           | [设置](src/app/admin/settings) · [翻译工作台](src/app/admin/translations)                                                            | [区域规则](src/lib/regional.ts) · [翻译 API](src/app/api/admin/translations)                      |
| 购物、支付与售后                 | [购物车](src/app/cart) · [结算](src/app/%28shop%29/checkout) · [支付 API](src/app/api/payments/stripe)                               | [支付服务](src/lib/payments) · [后台订单 API](src/app/api/admin/orders)                           |
| 促销、订阅与邮件                 | [促销](src/app/admin/promotions) · [订阅](src/app/admin/newsletter) · [邮件](src/app/admin/email)                                    | [优惠规则](src/lib/coupon.ts) · [订阅 API](src/app/api/newsletter)                                |
| 用户、审计和分析                 | [用户](src/app/admin/users) · [概览](src/app/admin/dashboard) · [分析](src/app/admin/analytics)                                      | [审计 API](src/app/api/admin/audit) · [分析 API](src/app/api/admin/analytics)                     |

## 开发环境

推荐使用 Node.js 24 LTS、`pnpm@12.31.0` 和独立 PostgreSQL 开发库。以下命令从仓库根目录运行。先用 `node -v`、`pnpm -v` 确认版本；安装后显式生成客户端，不依赖安装钩子。

```bash
pnpm install --frozen-lockfile
pnpm db:generate
```

在当前终端或本地密钥管理工具中注入以下变量，确保 **Prisma CLI、应用和独立脚本指向同一个开发库**。不要把 `.env.local` 当作所有脚本都会读取的配置，也不要把真实值写入仓库。

| 配置                                                                               | 使用场景                                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                     | 指向专用 PostgreSQL 数据库。生成客户端不需要连接；查询、迁移和包含服务端读取的构建需要正确配置。 |
| `AUTH_SECRET`、`AUTH_URL`、`NEXT_PUBLIC_APP_URL`                                   | 使用独立随机会话密钥；本地两个站点地址通常均为 `http://localhost:3000`。                         |
| `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`                                         | 仅用于 Google 联调。当前 schema 未声明标准 `Account` 模型，仅填入配置不能证明 OAuth 链路可用。   |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET` | 分别用于浏览器、服务端和回调验签；开发时只用测试环境。                                           |
| `OSS_ACCESS_KEY_ID`、`OSS_ACCESS_KEY_SECRET`、`OSS_REGION`、`OSS_BUCKET`           | 仅用于[图片存储](src/lib/oss.ts)。不上传时不需要提供；不要将私有配置暴露给浏览器。               |
| `RESEND_API_KEY`、`RESEND_FROM_EMAIL`                                              | 邮件投递；验证收件范围后再启用。                                                                 |
| `SHOPPING_ANALYTICS`、`NEXT_PUBLIC_SHOPPING_ANALYTICS`                             | 服务端与浏览器的购物漏斗开关。翻译调度另见[运行手册](docs/translation-scheduler.md)。            |

确认 `DATABASE_URL` 指向**空白、可丢弃的开发库**后再执行：

```bash
pnpm db:migrate:deploy
pnpm dev
```

打开 `http://localhost:3000`。空库不保证有商品、管理员或配送目的地。先准备经过批准的本地测试数据；完整购物流程可直接使用下方的隔离验收。不要用强制重置、`db push` 或覆盖式种子脚本修补已有库。

## 验证与排障

```bash
pnpm exec prisma validate
pnpm type-check
pnpm lint
pnpm exec jest --runInBand
node --test tests/*.test.mjs
pnpm build
```

额外运行 `node scripts/check-storefront-i18n.cjs` 可检查词典调用与硬编码语言分支。它对未登记的历史条件分支也会报错，需逐条核对，不要自动扩充豁免名单。

普通 Jest 运行不会自动启用所有数据库用例。[隔离验收脚本](tests/e2e/batch.py) 要求独立检出、无本地环境文件、Python 3、本机 Docker、已缓存的 `postgres:18.1-alpine3.23`、可由 Node 加载的 Playwright 及 Chrome。它会创建临时容器、应用迁移、检查历史保留对象和购物车部分唯一索引，构建后再按场景分库运行。

```bash
python3 tests/e2e/batch.py --only jest
python3 tests/e2e/batch.py --only upgrade reserve recovery refund
python3 tests/e2e/batch.py --only catalog cart fulfillment
python3 tests/e2e/batch.py --only locale l10n_journey
```

**1.9.0 验收记录**：`upgrade`、`reserve`、`recovery`、`refund` 在隔离库通过。`cart`、`locale`、`home`、`legacy`、`catalog`、`backfill`、`fulfillment` 仍有失败，升级前的 `9a1328e` 也能复现。排查时分别检查购物车交互、默认语言与市场、首页布局、会话请求等待和语言缓存，不要跳过断言。

| 现象                                    | 先检查什么                                       | 不要做什么                   |
| --------------------------------------- | ------------------------------------------------ | ---------------------------- |
| 列表有商品，配送目的地为空              | 市场、默认交易币种、可计价线路和费用政策         | 不要用界面语言推断收货国家   |
| `503 CHECKOUT_PAUSED`                   | 结算暂停开关、缺失表或列、迁移历史               | 不要绕开校验直接写订单       |
| `409 CART_REVIEW` 或 `CART_CHANGED`     | 重新获取购物车并核对变化                         | 不要继续沿用旧购物车版本     |
| `409 QUOTE_REQUIRED` 或 `QUOTE_CHANGED` | 展示服务器的新报价和到期时间                     | 不要替顾客自动确认变价       |
| 支付页返回却没有成功订单                | 查原订单、初始化记录、渠道意图和 `PaymentReview` | 不要以跳转地址为凭据再次扣款 |
| 译文已审核但页面未更新                  | 资源发布版本、语言开放状态、待刷新记录           | 不要重复提交供应商任务       |

## 发布检查

```mermaid
flowchart TD
  code[冻结安装、生成、静态检查与单测] --> isolated[临时库迁移、构建、交易与浏览器验收]
  isolated --> ready{目标库预检通过且有目的地？}
  ready -->|否| stop[核对历史、索引、重复行与市场配置]
  ready -->|是| deploy[经授权部署]
  deploy --> event[收到生产部署成功事件]
  event --> smoke[检查已发布商品、详情、结构化数据和草稿隔离]
  event --> shipping[独立检查配送目的地]
  shipping -->|暂停或为空| warning[工作流告警，结算仍需处理]
  shipping -->|有目的地| accept[下单和支付仍需单独验收]
```

图中部署前是建议的人工检查顺序；仓库的 [GitHub Actions](.github/workflows/catalog-smoke.yml) 从生产部署成功事件开始，不负责部署、迁移或实际扣款。

- [只读预检](scripts/check-commerce-db.cjs)：在无环境文件的独立检出中，明确注入允许的 `YOYO_DATABASE_URL` 后运行 `pnpm db:preflight`。它不会回退使用 `DATABASE_URL`。退出码 `0` 表示结构满足检查且有目的地，`1` 表示未就绪，`2` 表示目标不合规或预检执行失败。
- **回退**：本次依赖升级不包含表结构迁移。应用回退要同时恢复匹配的代码、清单、锁文件和 Node 环境，重新生成客户端。不要执行预检产生的差异 SQL，也不要在回退时重复发送支付、退款或营销请求。
