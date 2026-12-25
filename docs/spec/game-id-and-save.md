# gameId 与 `.nlsave` 存档 v1

## gameId

格式：`@<发行者>/<游戏>`，例如 `@mewbaka/my-game`

- 每段仅允许小写字母、数字与 `-`；首尾不得为 `-`；每段 1–63 个字符
- `<游戏>` 默认取工程已有的 `identifier`（`.nlproj` 必填、创建后不可修改）
- `<发行者>` 来自项目设置中的「发行者 ID」，默认按 `metadata.author` 转换为 slug，作者可修改；导出前必须确认
- 相同 gameId 表示同一游戏，与版本号无关。发布后不可修改：存档、磁贴与更新判断均绑定该值
- App Tag 或不同发行版本覆盖 `identifier` 后，将得到不同的 gameId 与存档文件
- 跨版本进度继承由 `pack.progressKey` 负责，不由 gameId 负责

### 冲突

没有中心注册表，宿主不阻止其他发行者使用相同 gameId。安装 gameId 相同但发行者信息不同的包时，若签名密钥未延续，界面提示用户选择「替换」或「取消」；签名密钥延续时按更新或重新安装处理。包带发行者签名时，宿主按 gameId 记录签名公钥，更换密钥或移除签名均会发出警告，见 [player-package.md](./player-package.md#发行者签名可选) 的「首次信任」

### 文件名

存档文件名由 gameId 机械映射：

```
<发行者>__<游戏>.nlsave
```

`@` 不进入文件名，`/` 变成 `__`。例：`@mewbaka/my-game` → `mewbaka__my-game.nlsave`

## 存档文件

每个游戏对应一个 SQLite 文件，文件内同时记录 gameId。采用 SQLite 的原因在于游戏每 5 秒自动存档且每档包含约 50–150 KB 截图：JSON 单文件每次均需整文件重写，SQLite 支持局部更新与原子提交，并且仍保持单文件结构

### 文件头

```sql
PRAGMA application_id = 0x4E4C5356; -- "NLSV"
PRAGMA user_version = 1;            -- schema 版本
PRAGMA journal_mode = DELETE;       -- 保证用户看到的始终是一个 .nlsave
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
```

`application_id` 使读取端在打开前可区分「这不是存档」与「存档损坏」。`user_version` 是迁移入口

**不使用 WAL**：WAL 会生成 `-wal`/`-shm` 旁文件。用户手动复制 `.nlsave` 时不会同时复制旁文件，最近数次自动存档可能丢失。导出使用 `VACUUM INTO`，运行期间也能获得一致快照

### 表

```sql
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- schemaVersion / gameId / createdAt / lastPlayerVersion

CREATE TABLE slots (
  id              TEXT PRIMARY KEY,
  header_json     TEXT NOT NULL,  -- SaveHeader，含 line/speaker
  saved_game_json TEXT NOT NULL,  -- 引擎序列化结果，Player 不解释
  capture         BLOB,           -- 截图原始字节；无截图为 NULL
  capture_mime    TEXT,           -- image/png / image/jpeg / image/webp
  updated_at      INTEGER NOT NULL -- epoch 毫秒，UTC
);
CREATE INDEX slots_updated_at ON slots(updated_at DESC);

CREATE TABLE persistence (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
```

- 时间戳统一为 INTEGER 毫秒，避免各平台字符串格式差异；展示层转换为 ISO 格式
- JSON 一律使用 UTF-8 TEXT，不使用 SQLite JSONB，保持 Kotlin 与 TypeScript 读取一致
- `slots.id` 直接使用 Studio 的槽位 id，保留 `@autosave.N`、`@locale.restart` 等保留 id 的语义（见 `src/shared/types/saves.ts`）
- `saved_game_json` 与 Studio 的 `RuntimeSaveFileRecord.savedGame` 同构；读取时仍要按不可信输入校验
- `header_json` 由写入端从 `metadata` 派生，至少包含 `id`、`createdAt`、`updatedAt`、可选的 `compatibility` 与 `playtimeSeconds`；Player 额外写 `line` / `speaker`

### 写入

每次自动存档使用一个事务：先写 `slots`（`INSERT … ON CONFLICT(id) DO UPDATE`），再更新 `updated_at`。宿主串行化同一游戏的写操作，游戏侧无需加锁

`capture` 从 Host API 的 data URL 解出 MIME 与字节；`saved_game_json` 直接保存为 JSON 文本。读回时将 `capture` 重新编码为 data URL 并填入 `metadata.capture`，游戏侧读取的记录与 Studio 桌面/Web 端一致

### 导出

```sql
VACUUM INTO '/path/to/export.nlsave';
```

`VACUUM INTO` 需要 SQLite ≥ 3.27。Android 10（API 29）及更早版本的 SQLite 不满足要求（API 29 自带 3.22，Android 11 起为 3.28），因此 Android Player 使用随应用打包的 SQLite（`androidx.sqlite:sqlite-bundled`），minSdk 26，不依赖系统版本。Electron 38 自带的 SQLite 满足要求

导出后写入游戏名与时间作为建议文件名，并校验新文件可打开

### 导入

1. 复制到临时目录，只读打开
2. 校验 `application_id`、`user_version`、`integrity_check` 与 `meta.gameId`
3. gameId 不一致直接拒绝；schema 版本更高提示更新 Player
4. 备份当前存档（同样用 `VACUUM INTO`）
5. 关闭当前连接，原子 rename 替换，重新打开
6. 游戏运行中禁止导入；导入完成后刷新槽位列表

### 恢复与写入检查

- 检测到当前存档损坏时，宿主保留原文件与相关备份，并显示恢复状态；空存档文件按不可用处理
- 导出与写入采用临时文件与替换流程，失败时回退至原文件；写入结果不明确时，要求先核对当前存档，再决定是否重试
- 启动时发现未完成的恢复操作，宿主显示恢复通知；恢复完成前，相关写入与导入操作保持禁用
- Android 的 SAF 导出在文件提供方无法确认持久写入时返回有限持久性结果；用户应在删除源数据前检查导出文件
- 自定义存档目录不可用、磁盘未连接或恢复默认位置发生冲突时，宿主显示存档位置复查界面，并在确认前保留现有文件
- `launcher-settings.json` 损坏时，宿主保留原文件副本，恢复默认设置并显示恢复提示

### 位置

| 平台 | 路径 |
|---|---|
| Windows | `%APPDATA%\NarraLeaf Player\saves\`；exe 旁有 `portable` 标记文件时用 `PORTABLE_EXECUTABLE_DIR` 下的 `data\saves\` |
| macOS | `~/Library/Application Support/NarraLeaf Player/saves/`（不得放入 `.app`，否则会破坏签名） |
| Android | 应用私有目录下的 `files/saves/`；不可更改，通过系统文件选择器（SAF）导入导出 |

上表为默认位置。备份存放在存档目录下的 `backups/`。当前正式版不提供 iOS 构建

### 自定义存档目录（桌面端）

用户可在设置中将存档目录更改为任意可写文件夹，例如同步盘或其他磁盘。该值保存在 `launcher-settings.json` 的 `savesDirectory` 中（绝对路径，缺省为默认位置），快照中以 `saveLocation` 报告给启动器

- **迁移**：更改或恢复默认位置时，将旧目录中的全部 `.nlsave`（包括已移除游戏保留的存档）与 `backups/` 迁移至新目录。流程分为两步：先将每个文件以隐藏临时名复制到新目录并核对大小，任一步骤失败即删除临时文件，两端保持原样；全部复制成功后再在新目录内重命名并就位，最后删除旧文件。启动时清理中断遗留的临时文件。迁移、启动清理、单档写入、导入导出与删除游戏存档均使用存档目录及 `backups/` 目录内的 `.nlplayer-lock` 协作锁；发现锁被另一实例占用时保留文件并报告错误，不继续修改
- **冲突**：新目录中已有同名存档时仅询问一次：使用新位置的存档，或使用当前存档替换。未采用的副本重命名为 `<stem>-relocated-<时间>.nlsave` 或 `<stem>-replaced-<时间>.nlsave` 并放入新目录的 `backups/`，不删除任何数据
- **限制**：游戏运行期间禁止更改。不得选择游戏目录（更新时会整体替换）或当前备份目录
- **不可用**：自定义目录不存在时（磁盘未连接），不自动创建目录，避免在原位置创建空目录并形成第二套存档。此时启动游戏会报告错误，设置页提示连接磁盘或改用其他位置；改用其他位置时没有可迁移文件，确认后切换

## 验收

- 同一 `.nlsave` 在桌面端与 Android 打开后，槽位、截图与最后一句台词一致
- 运行中导出，导出的快照能打开且不包含半次写入
- 篡改一个字节或改 gameId 后导入必须失败
- 自动存档连续写 100 次后文件仍只有一个，无旁文件
