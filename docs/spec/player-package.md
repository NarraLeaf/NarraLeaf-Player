# `.nlgame` 游戏包格式 v1

Player 只消费**编译后的产物**，不读 `.nlspkg` 工程包。`.nlgame` 是 Studio 导出、Player 安装的容器；它和 `.nlspkg` v2 共享「正文首尾相接 + 尾部索引」的思路，但 magic、索引编码和完整性校验都不同，两种包不会被混淆

- 扩展名：`.nlgame`
- MIME：`application/vnd.narraleaf.game`
- 格式字符串：`narraleaf-player.game-package`
- 当前版本：1

## 字节布局

所有整数小端

| 区间 | 内容 |
|---|---|
| `[0, 8)` | magic：ASCII `NLGAME\0`（7 字节）+ 格式版本号（1 字节） |
| `[8, bodyEnd)` | 文件正文，按索引顺序首尾相接，无填充 |
| `[bodyEnd, bodyEnd + n)` | UTF-8 JSON 索引 |
| `[bodyEnd + n, +4)` | uint32，索引字节长度 `n` |

正文起点与各文件偏移均由索引中的 `size` 累加得出。写入端可顺序流式写入，无需将整个包放入内存；读取端可按偏移随机读取单个文件，以支持音视频的 Range 请求

## 索引

```json
{
  "format": "narraleaf-player.game-package",
  "version": 1,
  "gameId": "@mewbaka/my-game",
  "createdAt": "2026-12-02T00:00:00.000Z",
  "directories": ["assets", "assets/empty-folder"],
  "files": [
    { "path": "manifest.json", "size": 412, "sha256": "…64 hex…" },
    { "path": "index.html", "size": 1284, "sha256": "…" }
  ]
}
```

规则：

1. `format` 与 `version` 必须精确匹配；更大的 `version` 拒绝，并提示更新 Player
2. `gameId` 必须符合 [game-id-and-save.md](./game-id-and-save.md) 的格式
3. `files` 至少一项，必须包含根目录的 `manifest.json`
4. 每个 `path` 是包内相对路径：`/` 分隔、无前导 `/`、无 `..` 或 `.` 段、无反斜杠、无 NUL、无盘符、无 Windows 保留名（`con`、`nul`、`com1` 等）、无结尾点或空格
5. 所有路径（文件与目录）在**大小写不敏感**比较下必须唯一。`Assets/A.png` 与 `assets/a.png` 在 macOS/Windows 上会映射到同一文件，导出时必须拒绝
6. `sha256` 为小写十六进制 64 位。安装时逐文件校验
7. 所有 `size` 之和必须精确等于正文长度；不符即拒绝，不尝试修补
8. `L` 最大 16 MiB，文件数最大 100 000，单条路径最长 512 字节。超出由宿主拒绝，不分配无界内存
9. `directories` 记录包内所有目录（含空目录）；读取端解包时逐个创建。它不参与正文长度计算，空目录靠它保留

## 发行者签名（可选）

索引可包含一个 `signature` 字段，用于证明游戏包由持有特定私钥的发行者生成。该字段为可选字段，不提升格式版本：无法识别该字段的旧 Player 会照常安装，但不执行校验

```json
"signature": {
  "algorithm": "ed25519",
  "publicKey": "…base64url，32 字节…",
  "value": "…base64url，64 字节…"
}
```

### 签名对象

签名对象是下面这段 UTF-8 文本（下称「声明」），每行以 `\n` 结尾，没有多余空白：

```
narraleaf-player.game-package/1 signature
gameId @mewbaka/my-game
createdAt 2026-12-02T00:00:00.000Z
directory assets
file <sha256> <size> manifest.json
file <sha256> <size> index.html
```

- 第一行固定为格式字符串与格式版本
- `directory` 行按索引里 `directories` 的顺序，`file` 行按 `files` 的顺序；`size` 是十进制整数
- 路径与 gameId 均不含控制字符（见上方路径规则），`createdAt` 也不得含控制字符，因此按行拼接不存在歧义，各平台无需执行 JSON 规范化

索引已列出每个文件的 sha256，签名覆盖索引即覆盖全部正文与 `manifest.json` 中的标题、作者和版本。`signature` 字段本身不在声明中，因此签名可在写完包后追加：仅重写尾部索引，不修改正文

### 校验

1. 存在 `signature` 时，`algorithm` 必须为 `ed25519`；无法识别的算法按「需要更新 Player」拒绝，不视为未签名
2. `publicKey` 解码后必须正好 32 字节，`value` 正好 64 字节，否则拒绝
3. 使用 `publicKey` 对声明执行 Ed25519 校验，不通过即拒绝安装。不得将无效签名降级为未签名，否则将允许篡改者通过降级签名绕过校验
4. 签名仅证明「该密钥签署了这些字节」，不证明密钥归属。由于没有中心注册表，归属依赖下方的指纹与首次信任机制

### 发行者指纹

指纹是公钥原始 32 字节的 SHA-256 取前 16 字节，大写十六进制，每 4 位一组，空格分隔：

```
3F2A 9C01 7B44 E0D2 1A9F 33C8 0B6E 52D7
```

发行者可在其网站或商店页面公布指纹，用户可在游戏信息中核对

### 首次信任（宿主行为）

宿主记录每个已安装游戏所使用的签名公钥，后续安装按下表处理：

| 已安装 | 新包 | 处理 |
|---|---|---|
| 未安装 | 任意 | 直接安装；若同一发行者段（`@<发行者>/…`）已有使用**另一密钥**签名的游戏，或新包未签名而同段已有签名游戏，则先发出警告 |
| 已签名 K | 签名 K | 正常更新，标题或作者变化也不视为冲突 |
| 已签名 K | 签名 K′ | 警告「签名密钥不一致」，默认操作为取消 |
| 已签名 K | 未签名 | 警告「新包没有签名」，默认操作为取消 |
| 未签名 | 签名 K | 按原有规则（作者或标题不同时发出警告），此后固定 K |
| 未签名 | 未签名 | 按原有规则 |

用户确认替换后，已固定的公钥随新安装版本更新；移除游戏后清除该记录

### 工具

`@narraleaf/player-format` 提供 `nlgame` 命令：

```sh
nlgame keygen publisher-key.pem     # 生成私钥（PKCS#8 PEM，权限 0600），打印公钥与指纹
nlgame sign game.nlgame --key publisher-key.pem
nlgame verify game.nlgame           # 校验签名与全部 sha256，打印指纹
```

`writePlayerPackage({ signingKey })` 在写包时直接签名。私钥仅保存在发行者本机，不进入游戏包

## manifest.json

位于包根，启动器仅读取该文件即可绘制磁贴，无需加载 `pack.json` 或编译游戏

```json
{
  "schemaVersion": 1,
  "gameId": "@mewbaka/my-game",
  "title": "My Game",
  "author": "Mewbaka",
  "version": "1.0.0",
  "hostApi": 1,
  "capabilities": { "quickStart": true },
  "entry": "index.html",
  "icons": {
    "tile": "icons/tile.png",
    "wide": "icons/wide.png",
    "large": "icons/large.png"
  },
  "accentColor": "#40a8c4"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `schemaVersion` | 是 | 当前为 1；更大的值拒绝 |
| `gameId` | 是 | 存档绑定它，发布后不可改 |
| `title` / `author` / `version` | 是 | 展示与更新判断；`version` 不参与语义比较 |
| `hostApi` | 是 | 游戏需要的 Host API major 版本 |
| `capabilities` | 是 | 作者声明，当前只有 `quickStart`；未知布尔键保留 |
| `entry` | 否 | 默认 `index.html`，必须是包内安全相对路径 |
| `icons` | 否 | 三档磁贴图；缺省时由启动器使用项目图标与 `accentColor` 生成 |
| `accentColor` | 否 | `#rrggbb` |

`manifest.json` 的 `gameId` 必须与索引一致。manifest 不允许声明 `gameId` 之外的包内路径段；所有路径同样受上面的路径规则约束

## 包内必须存在的文件

容器读取器只要求 `manifest.json` 与 `manifest.entry`（默认 `index.html`）存在。安装宿主在写入磁盘前还必须确认以下运行文件齐全，缺任一项即拒绝安装：

- `pack.json`（Studio 编译产物，游戏运行时读）
- `renderer.js`、`renderer.css`（游戏运行时，随包走）
- `player.js`（Host API 适配层）
- `manifest.entry` 指定的入口文件

`plugin-api/`、`assets/` 与 `plugins/` 按项目内容携带，不属于强制运行文件

`missingPlayerRuntimeFiles()` 是这条规则的参考实现。Player 不执行包内任何安装脚本，不展开符号链接，也不访问包外路径

## 安装与更新

1. 读 magic 与尾部索引，校验索引结构、路径与总长度
2. 解包到 `<gameDir>/versions/.staging-<uuid>`，逐文件校验 sha256
3. 全部通过后原子重命名为 `<version>-<时间戳>-<随机后缀>`
4. 写 `current.json` 指针，再让 launcher 刷新
5. 同一 `gameId` 的新包按「更新」处理；桌面端每部游戏最多保留 5 个已记录版本，未记录的旧目录在启动时清理，Android 不提供版本回退，存档不变
6. 安装失败删除临时目录，不触碰当前版本和存档

## 兼容规则

- 新增可选字段不升版本
- 字段含义变化、或读取端无法安全忽略的结构变化，必须升 `version`
- 低版本 Player 遇到高版本包必须明确报告「需要更新 Player」，不得尝试降级读取
- v1 不接受加密包、压缩包、补丁包；上述内容属于后续版本范围
- 签名是可选字段：未签名的包仍然合法

## 读取器实现

TypeScript 实现见 `packages/package-format`。Kotlin 与 TypeScript 读取器必须实现同一套规则，并由 `fixtures/` 下的同一组包执行往返测试：正常包、截断包、单字节篡改、路径穿越、大小写冲突；`minimal-signed.nlgame` 用于签名校验，测试中再分别修改公钥、`sha256` 与算法值

## Studio 的写入实现

Studio 的导入管线位于 Studio 仓的 `src/main/buildWorker/packagePlayerGame.ts`：该管线读取编译后的 Web 站点，覆盖 `manifest.json` 与 `index.html`，再按本规范写入容器。该管线与 `packages/package-format` 通过 `fixtures/studio-export.nlgame` 及同一组字节断言保持一致
