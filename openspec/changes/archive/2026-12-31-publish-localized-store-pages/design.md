# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#75 管理店铺导航自定义页面与本地化素材](https://github.com/durunsong/yoyo_mall/issues/75) · `main` · C4（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C4`

## Context

页脚、站点和图片配置分散，顶部导航及帮助页面缺少一致的可运营目标和素材引用管理。见[提案](proposal.md)及[行为契约](specs/localized-store-pages/spec.md)。

- 入口与影响面：/admin/footer-config、/admin/settings、src/components/admin/image-upload.tsx、src/components/layout、/help、/faq、/contact。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 已合入的复用基线：[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 本地化页面、导航和素材引用。为导航、页脚、自定义页和媒体库提供按语言与市场编辑、预览、发布和引用检查；管理图片版本、替代文本、导航排序与目标 ID，政策沿用审核记录。

**Non-Goals:** 复用已有媒体上传及权限，不更换供应商，不改路由保留字；旧外链和旧图片可读，不删除在用资源。

## Decisions

1. 复用上传组件，为自定义页、媒体版本和导航建立稳定引用，写时检查保留路径、跳转与使用关系。
2. 按市场和语种发布头尾入口及内容版本，撤下时同步移除不可达入口；政策仍走原审批。
3. 按图片 URL 替换会破坏历史版本，因此在用资源拒绝删除，旧图片及有效外链兼容读取。

## Risks / Trade-offs

- [按图片 URL 替换会破坏历史版本] → 以「保存冲突路径或危险目标、越权删在用素材，再撤页」验证：冲突路径、危险跳转、越权及删除在用资源被拦截；撤下页面不留可点击死链。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

管理员上传两种语言活动图，创建帮助页并关联顶部导航和页脚；分别访问两市场，撤下目标页并尝试删除在用素材。

### Acceptance Criteria

1. 头尾入口同指有效页面，标题、图与替代文本随语言变化；旧链接可访问。
2. 冲突路径、危险跳转、越权及删除在用资源被拦截；撤下页面不留可点击死链。
3. 未审核政策不公开，发布失败继续使用上一版；手机导航可操作。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
