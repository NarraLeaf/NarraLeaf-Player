# 进度传递 v1

同一作品的不同发行版本通常使用不同的 gameId，因此存档互不共享。进度传递携带一份明确的进度文档，包括持久化变量、玩家停止所在的场景与已访问场景。作者通过两个蓝图节点决定导出与导入时机

该文档与 Studio 的 `gameProgressFile.ts` 使用同一格式；无论由 Studio 桌面目标打包还是由 Player 安装，读写均为同一文件

## 文件

| 平台 | 路径 |
|---|---|
| Windows | `%APPDATA%\NarraLeaf\progress\<progressKey>.json` |
| macOS | `~/Library/Application Support/NarraLeaf/progress/<progressKey>.json` |
| Linux | `$XDG_DATA_HOME/NarraLeaf/progress/<progressKey>.json`；`XDG_DATA_HOME` 未设置或为相对路径时用 `~/.local/share/NarraLeaf/progress/<progressKey>.json` |

- 该目录不在任何一端的 userData 下，因为两个版本的 userData 本身不共享
- 桌面便携模式不改变进度目录。进度文件用于跨版本共享；若随 portable 目录移动，将无法读取另一版本写入的文件
- 文件名由 `progressKey` 机械映射，扩展名固定 `.json`
- 写入用临时文件 + rename 原子替换；读取时先解析再校验
- 移除游戏不删除进度文档：它属于作品，不属于某一次安装

## progressKey

- 来自安装包的 `pack.json` 的 `progressKey` 字段；缺失表示「该构建不支持进度传递」，两个方向均返回失败，宿主不推断 key
- **不接受游戏 JavaScript 传入的 key**。宿主根据当前窗口装载的游戏包判定，否则 `progress.write` 将成为写入其他作品文档的通道
- key 必须能安全地作为一个文件名：非空、不超过 200 字符、不以 `.` 开头、不含 `/`、`\`、控制字符和 Windows 非法字符、不以点或空格结尾。不合规的 key 按缺失处理
- key 在作品级别稳定，不随发行版本覆盖 `identifier` 而变；这是同一作品的两个版本能读到同一文件的原因

## 文档

```json
{
  "schemaVersion": 1,
  "progressKey": "com.example.sablehours",
  "writtenAt": "2026-12-03T00:00:00.000Z",
  "storyId": "story-1",
  "savedVariables": { "points": 3 },
  "persistentVariables": { "seen": true },
  "anchor": { "sceneId": "scene-2", "sceneRuntimeName": "第二章" },
  "visitedSceneIds": ["scene-1", "scene-2"]
}
```

- `schemaVersion` 必须精确匹配；更高版本拒绝，不降级读取
- `anchor` 为 `null` 表示没有进行中的剧情，但持久化变量仍可携带
- `savedVariables`、`persistentVariables` 以变量的 `storageKey` 为键，跨版本重命名仍能落位
- 该文档为明文 JSON，不加密、不签名。其用途是让无法读取对方存档的版本仍可读取进度

## Host API

| 方法 | 参数 | 结果 |
|---|---|---|
| `progress.read` | — | `PlayerProgressImportResult` |
| `progress.write` | `PlayerProgressExportRequest` | `PlayerProgressExportResult` |

能力字符串：`progress.transfer`

结果里的 `outcome` 区分三种情况：

- `missing`：文件不存在。这是「从未导出过」的正常状态，不属于错误
- `found`：读到并校验通过
- `failed`：无法读取、解析失败、版本更高，或文档属于另一个作品。`write` 仅返回 `written` / `failed`

`write` 的请求仅包含游戏已知的信息（`storyId`、变量、锚点、`visitedSceneIds`）；`progressKey`、`schemaVersion`、`writtenAt` 由宿主写入。宿主使用写入时刻的 ISO 时间覆盖 `writtenAt`

## 兼容

- 新增可选字段不升 `schemaVersion`；字段含义变化或读取端无法安全忽略的结构变化必须升
- Player 的 `progress.*` 属于 Host API v1 的加法扩展；旧宿主返回 `unsupported`，`player.js` 将其转换为 `failed`，作者设置的失败分支仍会执行
- 与 Studio 的桌面构建共用路径和文档格式；因此用户可在 Studio 打包的桌面版与 `.nlgame` 之间继续携带进度
