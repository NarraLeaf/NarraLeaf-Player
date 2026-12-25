# Host API v1

游戏包中的 `player.js` 不直接实现 Studio 的 `GameRuntimePreloadBridge`，因为该接口随 Studio 版本变化，Player 不应依赖其内部结构。Studio 的适配层将该桥接接口转换成本文档定义的 Host API，桌面端与 Android 宿主仅实现这一份契约

## 注入

宿主在游戏文档的任何脚本运行前注入：

```js
window.__NL_PLAYER_HOST__ = {
  protocol: 1,
  capabilities: ["launch.quickStart", "saves.file", "saves.capture", "persistence.store", "progress.transfer", "window.fullscreen", "window.scale", "screenshot.save", "saves.getWriteStatus", "saves.closeOperation", "saves.listPendingWrites", "saves.acknowledgeWrite"],
  launchOptions: { mode: "start" },
  request(method, params) { /* Promise<Response> */ }
};
```

只有 `request` 一个入口。每个原生宿主仅需一个消息分发器，origin 校验集中在一处，新增方法无需修改桌面端与 Android 的传输层

启动参数（启动方式）也必须在首帧前可用：宿主将其与上述对象一起注入为 `launchOptions` 同步属性，`player.js` 在渲染包运行前即可读取。`launch.options` 请求保留给测试与后续异步宿主

## 请求与响应

```ts
type Response<T> =
  | { ok: true; result: T }
  | { ok: false; error: { code: ErrorCode; message: string; data?: unknown } };
```

- 参数与结果都必须是 JSON 可序列化的值
- 二进制数据（存档截图）在 v1 中使用 base64 字符串；不传递 `Uint8Array`，避免各平台序列化差异
- 宿主必须校验参数；游戏属于外部输入，不得因包由本项目导出而默认信任
- 超时由 `player.js` 负责；宿主不实现取消

错误码：

| code | 含义 |
|---|---|
| `unsupported` | 本宿主或本版本没有这个能力 |
| `invalid_argument` | 参数不合法 |
| `not_found` | 存档槽或键不存在 |
| `conflict` | 并发冲突或游戏正在运行 |
| `denied` | origin / 权限不允许 |
| `io_error` | 磁盘或平台 API 失败 |
| `internal` | 未分类错误 |

## 方法

| 方法 | 参数 | 结果 | 说明 |
|---|---|---|---|
| `host.info` | — | `HostInfo` | 协议版本、Player 版本、平台、能力 |
| `launch.options` | — | `LaunchOptions` | `start` / `quickStart` / `continue` |
| `saves.list` | — | `SaveHeader[]` | 不含存档正文与截图 |
| `saves.read` | `{ id }` | `SaveRecord \| null` | 完整记录，`metadata.capture` 为 data URL |
| `saves.write` | `{ id, savedGame, capture?, metadata?, compatibility?, playtimeSeconds?, operationId? }` | `{ written: true }` | 覆盖写；保留原 `createdAt` |
| `saves.getOperation` | `{ operationId }` | `PlayerSaveOperation \| null` | 查询写入操作 |
| `saves.getWriteStatus` | `{ operationId }` | `PlayerSaveWriteStatus` | 查询写入状态 |
| `saves.closeOperation` | `{ operationId }` | `PlayerKnownWriteStatus` | 关闭写入操作 |
| `saves.listPendingWrites` | — | `PlayerPendingWrite[]` | 列出未确认写入 |
| `saves.acknowledgeWrite` | `{ operationId }` | `null` | 确认写入 |
| `saves.delete` | `{ id }` | `{ deleted: boolean }` | 不存在返回 false，不算错误 |
| `saves.readPreview` | `{ id }` | `string \| null` | 截图 data URL |
| `persistence.getAll` | — | `Record<string, unknown>` | 游戏持久化键值 |
| `persistence.getValue` | `{ key }` | `unknown` | 不存在返回 null |
| `persistence.setValue` | `{ key, value, operationId? }` | `null` | value 为 JSON 值 |
| `persistence.removeValue` | `{ key }` | `null` | 不存在不报错 |
| `progress.read` | — | `PlayerProgressImportResult` | 读当前作品的进度文档；文件不存在返回 `missing` |
| `progress.write` | `PlayerProgressExportRequest` | `PlayerProgressExportResult` | 覆盖写；`progressKey`、版本与时间由宿主决定 |
| `window.getFullscreen` | — | `boolean` | |
| `window.setFullscreen` | `{ fullscreen }` | `null` | |
| `window.getScale` | — | `number` | 不支持时返回 1 |
| `window.setScale` | `{ scale }` | `null` | 不支持时返回 `unsupported` |
| `app.close` | — | `null` | 关闭游戏窗口，回到启动器 |
| `app.restart` | — | `null` | 重启游戏窗口；存档与持久化保留 |
| `log.write` | `{ level, message }` | `null` | level：`info` / `warning` / `error` |
| `screenshot.save` | — | `ScreenshotResult` | 不支持时 `outcome: "unsupported"` |

### 启动方式

```ts
type LaunchOptions = {
  mode: "start" | "quickStart" | "continue";
  /** continue 时宿主可以点名最新一档；缺省由运行时自己找 updatedAt 最大的槽 */
  saveId?: string;
};
```

- `start`：正常进入 `pack.entry` 指向的入口页面
- `quickStart`：跳过入口页面，进入标题页「开始游戏」节点指向的 story/scene。仅当 `manifest.capabilities.quickStart === true` 且游戏包支持时可用；否则启动器禁用该菜单项
- `continue`：启动后读取最新存档并载入

### 存档类型

```ts
type SaveRecord = {
  version: 1;
  metadata: {
    id: string;
    type: "save";
    createdAt: string;   // ISO 8601
    updatedAt: string;
    capture?: string;    // data:image/...;base64,…
    compatibility?: { protocol: number; storyId: string; storyHash: string; gameVersion: string };
    playtimeSeconds?: number;
    user?: unknown;      // 游戏自定义 metadata
  };
  savedGame: unknown;     // 引擎序列化结果，Player 不解释
};

type SaveHeader = {
  id: string;
  createdAt: string;
  updatedAt: string;
  compatibility?: { … };
  playtimeSeconds?: number;
  line?: string;          // 最后一句台词，磁贴/列表用
  speaker?: string;
};
```

`line` / `speaker` 是 Player 为启动器补充的便利字段；游戏侧仍以 `savedGame.meta` 为准

### 写入恢复与 `operationId`

`saves.write` 与 `persistence.setValue` 可携带 `operationId`。`operationId` 长度为 1–128 个字符，仅允许 `A-Z`、`a-z`、`0-9`、`_`、`.` 与 `-`。桌面端与 Android 均支持写入恢复方法；游戏可通过 `saves.getOperation`、`saves.getWriteStatus`、`saves.closeOperation`、`saves.listPendingWrites` 与 `saves.acknowledgeWrite` 查询或确认未完成的写入。后四项在 `capabilities` 中报告

### 进度传递

`progress.read` / `progress.write` 由宿主按 `pack.json` 的 `progressKey` 定位共享文件，游戏侧不传 key。文件位置、文档结构与三态结果见 [progress-transfer.md](./progress-transfer.md)。能力字符串为 `progress.transfer`；旧宿主没有它时 `player.js` 把 `unsupported` 转成失败结果

## 安全

- 宿主只把 Host API 注入**游戏 WebView**，启动器页面拿不到存档接口
- `gameId` 由宿主根据「这个 WebView 装的是哪个游戏」判定，**不接受 JS 传参**
- Android 用 `addWebMessageListener` 的 `allowedOriginRules` 限定游戏 origin，并用 `sourceOrigin` 再验一次
- Electron 在 preload 中校验 `event.senderFrame.url` 的 origin，且在 `will-navigate` 中拒绝离开游戏文档
- 同一时刻一个游戏只允许一个运行实例；宿主负责单实例锁。存档写入由宿主串行化，游戏侧无需加锁
- 未实现的成员不得返回伪造值：不支持时返回 `unsupported`，或在 `capabilities` 中省略，使 `player.js` 执行降级分支

## 版本协商

- `manifest.hostApi` 是游戏需要的 major 版本；`host.protocol` 是宿主实现的版本
- 宿主版本低于 manifest 要求：安装时拒绝，并在磁贴上提示「需要更新 Player」
- 宿主版本更高：按本文的加法兼容规则读取；新增字段忽略，新增方法通过 `capabilities` 查询
- 能力字符串见 `@narraleaf/player-protocol` 的 `PLAYER_CAPABILITY`
- `host.info.capabilities` 与注入的 `capabilities` 是同一份列表，表示**这个游戏当前可用**的能力：`launch.quickStart` 只在 `manifest.capabilities.quickStart === true` 时出现，宿主不应在 `host.info` 里无条件宣称它

## 平台能力

`capabilities` 按平台不同。下表为桌面端与 Android 实现报告的能力；不在列表中的方法仍可调用，宿主按 `unsupported` 返回，游戏据此执行降级分支

| 能力 | 桌面（Electron） | Android |
|---|---|---|
| `launch.quickStart` | 游戏声明时报告 | 游戏声明时报告 |
| `saves.file` / `saves.capture` / `persistence.store` | 报告 | 报告 |
| `saves.getWriteStatus` / `saves.closeOperation` / `saves.listPendingWrites` / `saves.acknowledgeWrite` | 报告 | 报告 |
| `window.fullscreen` | 报告，可切换 | 不报告；游戏总是全屏，`window.getFullscreen` 返回 `true`，`window.setFullscreen` 接受参数但不执行任何更改 |
| `window.scale` | 报告 | 不报告；`window.getScale` 返回 `1`，`window.setScale` 返回 `unsupported` |
| `screenshot.save` | 报告 | 不报告；`screenshot.save` 返回 `{ outcome: "unsupported" }` |
| `progress.transfer` | 报告 | 不报告；设备上没有与 Studio 版本共用的进度目录，`progress.read` / `progress.write` 返回 `unsupported` |

## 平台传输

| 平台 | 注入方式 | 回复 |
|---|---|---|
| Electron | preload + `contextBridge` 暴露同形对象 | 直接 Promise |
| Android | `WebViewCompat.addWebMessageListener`，注入 10–20 行 shim | shim 维护请求表，`replyProxy.postMessage` 回包 |

shim 仅负责将平台原语封装为 `{ protocol, capabilities, request }`；`player.js` 在桌面端与 Android 使用同一实现
