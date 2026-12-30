# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#88 按语言审核并发送营销邮件](https://github.com/durunsong/yoyo_mall/issues/88) · `main` · E7（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E7`

直接前置：[E6 #87 segment-consenting-customers](../segment-consenting-customers/proposal.md)、[E5 #86 target-market-promotions](../target-market-promotions/proposal.md)、[D3 #81 review-translation-releases](../review-translation-releases/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/localized-campaign-delivery/spec.md) · [隔离与验证约定](../../multi-market-operations.md)

## 1. 营销邮件审核与发送幂等

- [x] 1.1 编写最小失败用例：双语预览后退订一人，并重复提交相同活动。执行并确认失败原因是尚未满足「只向仍同意订阅的对象投递已审核且语言匹配的活动内容，并避免重试造成重复投递」，不是环境或样本异常。
- [x] 1.2 绑定已审核模板版本、活动和目标语言，预检变量、落地页、交易币和退订链接。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：交易通知与营销许可分离；仅用模拟邮件箱测试，不接新供应商、不真实群发，缺审版本禁止发送。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 发送前复核许可，按活动及收件人去重，分项记录投递、未知、失败和重试，按语言汇总。补齐该入口的集成测试并运行，逐项核对 AC1：收件语种、币种、活动链接和退订入口正确；已退订、未审核与重复项均不发。
- [x] 2.2 针对「超时不代表未送达」落实以下保护：先查隔离邮箱与操作记录再决定是否补发，禁止以营销任务重试交易通知。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：模拟一封超时、一封明确失败后逐项核查重试。断言：成功件不重发，状态不明先核查，失败重试有独立结果和总数。
- [x] 2.4 编写并运行 AC3：移除模板变量或选错误语种，回归退订和订单通知。断言：缺变量或错误语言提示定位，不影响订单通知和原退订链路；日志访问受控。
- [x] 2.5 补充并运行「发送结果不明」回归：隔离收件箱已投递但发送请求超时，再次提交同一活动。预期：先核查该收件人的投递结果，已送达的不重发；退订或缺审核的版本不补发。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：选两语受众和已发布活动，在预览后退订一人，向隔离收件箱执行两次同一批次并模拟一封超时，再核对发送日志。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest support history`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
