# 为 NarraLeaf Player 贡献

[English](CONTRIBUTING.md) | 简体中文

## Issue 评估

**创建 Pull Request 前，必须先由维护者在 Issue 中评估并明确同意拟议变更。** 此规则适用于所有 Pull Request，包括新增功能、缺陷修复和 Draft Pull Request。未开 Issue 或未通过评估就提交的 Pull Request 将被直接关闭。仅 NarraLeaf 组织内的三名常驻开发者可跳过此步骤，其他要求对所有人均适用

- 请先搜索[已有的 Issue](https://github.com/NarraLeaf/NarraLeaf-Player/issues) 与 Pull Request。如无相关 Issue，请[创建 Issue](https://github.com/NarraLeaf/NarraLeaf-Player/issues/new/choose)，并在开始实现前说明问题、预期行为与影响范围
- 安全漏洞请通过 [GitHub Security Advisories](https://github.com/NarraLeaf/NarraLeaf-Player/security/advisories/new) 私下报告，不得在公开的 Issue 或 Pull Request 中披露
- 公开提交的内容不得包含凭据、个人信息、未公开的项目内容或第三方游戏与角色名称。测试数据与截图须匿名化，涉及移植项目时统一使用 `a ported game`

## Pull Request 要求

- 请先 Fork 仓库，从 `develop` 创建主题分支，并将 Pull Request 的目标分支设为 `develop`。保持分支与 `develop` 同步，在本地解决冲突
- 请关联维护者已评估通过的 Issue。评估通过后，可创建 Draft Pull Request 征求早期反馈
- 每个 Pull Request 聚焦单一逻辑变更。提交标题使用英文并遵循 Conventional Commits，例如 `fix: ...` 或 `docs: ...`
- 使用正式、准确的书面语说明变更内容与原因。建议使用英文，不建议使用中文。中文描述须遵循相同标准。描述口语化且不准确的 Pull Request 将被关闭
- 请提交符合现有架构与规范的高质量代码，并为行为变更补充测试。包含低质量 AI 生成代码的 Pull Request 将被直接关闭
- 按模板填写 Pull Request，列出已执行的检查与结果。界面变更须附截图或录屏
- 合并前必须通过 Pull Request 的全部 CI 检查。若检查失败，请修复后重新推送。请等待维护者审查与合并，不得自行合并

仅提交有权按[项目许可](LICENSE)贡献的内容，并在 Pull Request 中注明第三方材料的来源与许可

## 本地验证

请按[开发说明](README.zh-CN.md#开发)配置环境，使用 Node.js 22.x（至少 22.22.2）和 Yarn 4.10.3。CI 使用 `yarn install --immutable` 安装依赖。在仓库根目录依次运行以下命令。类型检查会构建所有工作区，如单独运行测试，请先执行 `yarn build:packages`

```sh
yarn version:check
yarn typecheck
yarn test
yarn style:ratchet
```

- 修改桌面端构建或打包流程时，请在打包后运行 `yarn measure:release`
- 修改 `apps/android` 时，请按 [Android 开发说明](README.zh-CN.md#android)先构建共享包和启动器，再进入 `apps/android` 运行 `./gradlew :core:test :app:assembleDebug :app:lint`

## 兼容性

- 如变更 `.nlgame` 包格式或 Host API，请核对[协议规范](docs/spec/README.md)，并关联 NarraLeaf Studio 的对应变更
- 请确认已有存档与旧版安装的游戏仍能打开，并列出实际验证过的桌面端与 Android 环境
- 启动器界面、文案与本地化变更须遵循[设计规范](docs/design-system.md)
