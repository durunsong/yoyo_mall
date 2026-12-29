# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#9 提供可信的配送退换和联系入口](https://github.com/durunsong/yoyo_mall/issues/9) · `main` / A · `YO-SHOP-29a464d-07`

**入口、数据与操作**：运营配置真实可用的测试联系方式及两套已审样例内容；顾客从页脚及 /support 访问 /shipping、/returns、/contact，再模拟仅有一种语言和配置读取失败。

**代码边界**：src/components/content/store-info-page.tsx、src/app/{support,shipping,returns,contact,privacy,terms}、src/components/layout/footer.tsx、/admin/footer-config。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客经页脚和帮助入口找到经过确认的配送、退换、联系方式和条款，在资料不足时能识别缺失而非收到错误承诺。

**Non-Goals:** 编写未经确认的政策、客服平台或法律系统。

## Decisions

1. **政策可达**：复用 StoreInfoPage、原 URL 及页脚配置，按语言与主题选择已审内容，与联系配置分离，避免复制示例文案。

2. **资料不足**：将已审、缺失与停用分开，按必要性生成检查清单并记录来源；删除固定年份和示例回退，不能把另一语言标成本地内容。

3. **读取失败**：让配置读取失败保留独立错误分支，重试重新加载，不把错误吞成空配置。

## Risks / Trade-offs

样例误发布会形成错误承诺 → 样例限隔离环境；缺正式资料记录发布阻断并由运营确认，回退仅恢复已审版本或隐藏可选入口。

## Verification

扩展 support、navigation/support 与 footer-config 回归，检查中英文桌面、手机和键盘导航，逐项核对运营审批记录与前台实际文案。

验收依据（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）：

- **AC1** 顾客能查配送范围、费用、时效、退换条件、办理步骤和可用联系方式；必要条款可到达。
- **AC2** 无待发布模板、示例地址或无依据承诺；关闭可选链接不产生空导航。缺语言时明确提示，不把另一语言当作本地内容。
- **AC3** 模拟超时仍可重试；上线验收附内容确认记录，缺真实政策不以测试内容替代。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

## 资料接入与撤回

- 仓库尚无政策正文或审批模型。复用 FooterContact、后台 `/admin/footer-config` 和公开 `/api/footer-config`，不改数据库。服务端 `src/lib/server/store-service.ts` 的 `reviewed` 是受版本控制的审批清单，本次为空。仅由运营确认后在受审变更中按 `zh-CN`、`en-US` 分别填入配送 `area/fees/timing`、退换 `conditions/steps`、隐私和条款 `text`；每项均需 `enabled: true` 和可追溯的非敏感 `source` 审批编号。字段为可直接展示的正文，不拼接推断出的承诺。
- 在后台核对联系渠道实际可用后，按管理端返回的联系记录 `id`、`updatedAt`（ISO 时间）和审批来源登记，至少一个有效邮箱或电话。更新后原审批失效，禁用可停止展示。前台不返回审批来源。旧种子值不算真实渠道。撤回政策将对应审批项停用后重新构建，不回填示例或另一语言。
- 重新核对后台阻断清单和两语顾客页面；清单为空也不代替人工确认。缺资料不得将本 Change 记录为可上线。
