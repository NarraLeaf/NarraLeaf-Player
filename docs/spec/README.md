# 契约目录

本目录记录 Player 1.0.0 当前的包格式、Host API、存档与进度文档契约。格式版本独立演进：包容器、manifest、Host API、存档 schema 与进度文档各有自己的版本号

| 文档 | 覆盖 | 实现 |
|---|---|---|
| [player-package.md](./player-package.md) | `.nlgame` 字节布局、索引、发行者签名与指纹、manifest、安装/更新、路径安全 | `packages/package-format`、`packages/host-protocol` 的 manifest；桌面安装管线在 `apps/desktop/src/main/library.ts` |
| [host-api-v1.md](./host-api-v1.md) | `window.__NL_PLAYER_HOST__`、方法表、错误码、origin 规则、启动方式 | `packages/host-protocol` 的 host-api；Electron 分发在 `apps/desktop/src/main/host-api.ts` |
| [game-id-and-save.md](./game-id-and-save.md) | gameId 规则、存档文件名、SQLite 表、导入导出、恢复与写入检查 | `apps/desktop/src/main/save-store.ts` |
| [progress-transfer.md](./progress-transfer.md) | 跨版本进度文档、`progressKey`、文件位置、Host API 两方法 | `packages/host-protocol` 的 progress；桌面在 `apps/desktop/src/main/progress-store.ts` |

当前版本不包含加密包、补丁包与 DLC

界面规范见 [../design-system.md](../design-system.md)
