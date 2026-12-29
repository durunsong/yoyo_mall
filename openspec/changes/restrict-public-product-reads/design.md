## Context

[总览 #2](https://github.com/durunsong/yoyo_mall/issues/2) · [#14](https://github.com/durunsong/yoyo_mall/issues/14) · `main`。后台使用 `/api/products?limit=100`，前台 Hook 也使用此 API，不能靠客户端过滤或只判断是否登录。

## Goals / Non-Goals

公开列表、计数和详情在数据库查询阶段限制状态。保留后台全部状态管理。此项不补商品字段、不掩盖查询错误，不做数据回填或交易。

## Decisions

- 后台显式请求 `scope=admin`，复用 `auth()`、`isAdmin`，无会话 401，普通顾客 403。普通请求始终与 `PUBLISHED` 求交；管理响应禁止共享缓存。页面、详情与实时查询合并 ID 和状态条件，复用原 404 分支。
- 本项不依赖后续表结构；与 [#38](https://github.com/durunsong/yoyo_mall/pull/38) 的详情过滤重叠时保留相同条件。当前 Change 在隔离库从列表、详情和后台真实入口验收；整链由 [#27](https://github.com/durunsong/yoyo_mall/issues/27) 合并前复验。

## Risks / Trade-offs

旧后台页面缓存需刷新。前后端必须同版本上线。线上若商品表与部署模型不一致仍可能 500，需另外对齐并复查。不得只回退服务端的公开过滤。
