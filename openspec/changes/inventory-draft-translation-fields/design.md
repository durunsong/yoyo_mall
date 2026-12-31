# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#140 B1 登记可翻译字段并盘点未上架草稿](https://github.com/durunsong/yoyo_mall/issues/140) · `YO-L10N-V1-B1` · `main`

## Context

`inventory()` 以已发布且在售商品为范围，用另一门中英语言推定来源；商品新建草稿无法进入原有翻译流程。

改动入口与消费方：`src/lib/server/translation-inventory.ts`、`catalog-content.ts`、`src/lib/i18n/{coverage,draft-protection}.ts`、`/api/admin/translations`、`CatalogTranslation` 与 `TranslationWork`。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让有权编辑者按稳定字段盘点未上架内容，并单独统计公开资源的已发布翻译，不以回退或草稿补足覆盖率。契约：[translation-coverage](specs/translation-coverage/spec.md)。

**非目标与兼容：** 只收录允许字段，不遍历任意 JSON；旧译文来源不明标待确认，不重写线上值。草稿、下架与停用数据不混入在售统计，固定词典单列。

## Decisions

以资源类型、稳定 ID、字段路径与子项 ID 识别文本，按源语和文本变化确定源版本。使用声明式白名单而非遍历 JSON；同一适配提供按 ID 读取、分页枚举和编辑定位。

建立可由业务模块声明的字段清单：稳定资源与字段标识、源语与原文版本、目标语、语境、必译性、保护规则、风险等级、编辑入口及读写适配。分开授权草稿准备清单与公开覆盖率，支持按资源增量取数和分页扫描。以商品、分类和规格作首个适配。

## Risks / Trade-offs

草稿泄露或排序串行 → 查询先区分管理授权和公开范围，删除子项后拒绝旧键写回。

## Migration Plan

先为目录字段建立只读映射，核对旧在售分母；来源不明不自动推断。回退到旧统计时保留新标识和人工值。

## Verification

- **真实入口：** `/admin/products` 新增/编辑 → `/admin/translations` → 定位字段；`/api/admin/translations?locale=en-US`。
- **前置数据：** 未上架带 SKU 商品、在售商品、停用品、人工旧译文；在售样本四项必译，两项已发布、一项回退、一项草稿。
- **操作：** 保存草稿后按 ID 盘点，重复扫描；改描述、调库存、重排规格、删除一个规格，再从缺译列表定位回编辑器。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only home catalog visibility`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 管理员能查未上架商品的可译字段，游客与普通用户不能查询草稿；公开分母仍为 4，完成 2，回退不冒充翻译。
- **AC2** 重扫不重复，改描述只变该源版本；规格按稳定 ID 不串行，删除后旧任务不可写回。价格、库存、凭据、顾客信息及非文案内容不入清单。
- **AC3** 加一个样例资源仅声明适配即可获得缺译/过期统计与定位；按 ID 读写不逐条全库盘点，旧字段兼容读有回归。
