<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-transparent.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-light.png">
    <img alt="NarraLeaf Project" src="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-light.png">
  </picture>
</p>

<h1 align="center">NarraLeaf Player</h1>

<h4 align="center">多游戏启动器，运行 Windows、macOS 与 Android 上的 NarraLeaf 视觉小说</h4>

<p align="center"><a href="README.md">English</a> | 简体中文</p>

Player 仅运行编译后的游戏包（`.nlgame`），不读取 Studio 的可编辑工程包。1.0.0 不提供 iOS、Linux、Windows ARM64 或 macOS Intel 构建

## 下载、安装与反馈

1.0.0 的正式下载发布在 [NarraLeaf Player 仓库](https://github.com/NarraLeaf/NarraLeaf-Player)的 Releases 中：

- Windows x64：NSIS 安装包或便携可执行文件
- macOS Apple Silicon：DMG 或 ZIP
- Android 8.0 / API 26 及以上：通用 APK；AAB 用于应用商店分发
- Windows 产物未使用 Authenticode 签名；macOS 产物使用 NarraLeaf 自签证书且未经 Apple 公证；Android APK 与 AAB 使用 NarraLeaf 正式发布密钥签名
- 下载后使用 `SHA256SUMS` 校验。下载、兼容范围与已知限制见 [RELEASE_NOTES.md](RELEASE_NOTES.md)
- 1.0.0 使用手动更新，不包含 Linux、iOS、Windows ARM64 或 macOS Intel 产物
- Player 的问题与使用反馈通过 [GitHub Issues](https://github.com/NarraLeaf/NarraLeaf-Player/issues) 提交；Studio 编辑器或 `.nlgame` 导出问题通过 [NarraLeaf Studio Issues](https://github.com/NarraLeaf/NarraLeaf-Studio/issues/new/choose) 提交；安全漏洞通过 [GitHub 私密漏洞报告](https://github.com/NarraLeaf/NarraLeaf-Player/security/advisories/new) 提交
- 支持、安全、隐私与版本历史分别见 [SUPPORT.md](SUPPORT.md)、[SECURITY.md](SECURITY.md)、[PRIVACY.md](PRIVACY.md) 与 [CHANGELOG.md](CHANGELOG.md)

NarraLeaf Player 1.0.0 是当前正式版本，提供启动器、游戏库、SQLite 存档管理、发行者签名校验、展台模式、桌面端版本回退以及 Android 存档导入与导出。桌面端与 Android 共用同一套启动器和游戏包格式，每部游戏运行在独立的 WebView origin 中。发布产物、签名限制与已知限制见 [RELEASE_NOTES.md](RELEASE_NOTES.md)

## 目录结构

```
docs/spec/                  P0 契约：包格式、Host API v1、gameId 与存档
docs/design-system.md       启动器 UI 的 token、尺寸、文案与 i18n 规范
packages/host-protocol/     manifest、Host API 与共享校验（@narraleaf/player-protocol）
packages/package-format/    .nlgame 读写与校验（@narraleaf/player-format）
packages/launcher-protocol/ 启动器页面与各宿主之间的 IPC 契约
packages/launcher-i18n/     en / zh / ja 界面文案与翻译器
packages/launcher-ui/       React 磁贴启动器，桌面端与 Android 共用
apps/desktop/               Electron 宿主（Windows / macOS）
apps/android/               Android 宿主：:core（包格式、存档、Host API、游戏库，JVM 测试）与 :app
fixtures/                   共享夹具：游戏包、桌面写出的存档、端到端测试游戏
```

## 开发

创建 Pull Request 前，请阅读[贡献指南](CONTRIBUTING.zh-CN.md)，了解 Issue 前置评估、本地检查与兼容性要求

需要 Node 22

```sh
yarn install
yarn workspace @narraleaf/player-desktop rebuild:native
yarn dev:desktop
```

`rebuild:native` 将 `better-sqlite3` 编译到当前 Electron 的 ABI；升级 Electron 后需重新执行

### 桌面端命令行

- `--portable`：将数据写入程序旁的 `data/`（任何平台；在可执行文件旁创建 `portable` 文件效果相同）
- `--data-dir <path>`：将数据写入指定目录
- `--profile <name>`：在用户数据目录的 `profiles/<name>/` 下创建独立配置档案
- `--clean`：启动前清空 `--profile` 或 `--data-dir` 指定的目录

以命令行参数或文件关联方式打开 `.nlgame` 时，安装完成后按默认启动方式进入游戏。非展台游戏窗口可使用 F12 或 Ctrl/Cmd+Shift+I 打开 DevTools，使用 F5 或 Ctrl/Cmd+R 重新载入页面

```sh
yarn build
yarn test
yarn typecheck
yarn measure:release
```

`measure:release` 读取 `apps/desktop/release` 下的安装包与解包目录，按体积预算核对并打印结果

### Android

需要 JDK 17 与 Android SDK（platform 36）。APK 内置启动器页面和文案目录，先构建这些资源：

```sh
yarn build:packages
yarn workspace @narraleaf/player-launcher-ui build
cd apps/android
./gradlew :core:test :app:assembleDebug
```

调试版 APK 输出到 `apps/android/app/build/outputs/apk/debug/`。`:core` 的测试在 JVM 上直接读取 `fixtures/`，无需模拟器

## 相关仓库

- [NarraLeaf Studio](https://github.com/NarraLeaf/NarraLeaf-Studio)：编辑器及 `player` 导出目标
- [Studio-Shell](https://github.com/NarraLeaf/Studio-Shell)：Android/iOS WebView 壳模板的参考实现

许可证：MPL-2.0
