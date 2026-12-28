# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#9 提供可信的配送退换和联系入口](https://github.com/durunsong/yoyo_mall/issues/9) · `main` / A · `YO-SHOP-29a464d-07`

## Why

13 个信息入口复用中文待发布模板；空配置显示示例电话、地址与固定年份。

## What Changes

- 先打通双语配送、退换、联系、隐私、条款及帮助入口，复用页脚配置与可维护内容。资料须经运营确认；缺失时不编政策或示例联系方式，非必要空入口隐藏，必要资料未齐标为发布阻断。保留原有 URL，不新建客服或法律系统。
- 让顾客经页脚和帮助入口找到经过确认的配送、退换、联系方式和条款，在资料不足时能识别缺失而非收到错误承诺。
- 不包含：编写未经确认的政策、客服平台或法律系统。

## Capabilities

### New Capabilities

- `store-service-information`: 提供可信的配送退换和联系入口，详见[行为与场景](specs/store-service-information/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/components/content/store-info-page.tsx、src/app/{support,shipping,returns,contact,privacy,terms}、src/components/layout/footer.tsx、/admin/footer-config。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
