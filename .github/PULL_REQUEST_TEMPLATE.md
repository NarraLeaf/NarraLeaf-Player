<!--
  A maintainer must approve the change in an issue before you open a pull request, including a draft.
  Only the three core developers in the NarraLeaf organization may skip this step.
  Pull requests opened without the required approval will be closed immediately.
  创建 Pull Request（含草稿）前，须在 Issue 中获得维护者明确同意。除 NarraLeaf 组织内的三名常驻开发者外，未开 Issue 或未通过评估就提交的 Pull Request 将被直接关闭

  Use formal, precise language. English is preferred. Remove sections that do not apply.
  请使用正式、准确的书面语，建议使用英文。请删除不适用的小节
-->

## Summary / 变更说明

<!-- Link the approved issue. Describe what changed and why. / 关联已通过评估的 Issue，说明变更内容与原因 -->

## Checklist / 确认事项

- [ ] This pull request targets `develop` / 目标分支为 `develop`
- [ ] A maintainer approved the change in the linked issue before submission, or I am one of the three exempt core developers / 提交前已在关联的 Issue 中获得维护者批准，或本人属于享有豁免的三名常驻开发者之一
- [ ] Tests cover the changed behavior / 测试覆盖变更涉及的行为
- [ ] Public material has been checked for sensitive data and anonymized / 已检查公开内容并对敏感信息作匿名化处理

All CI checks must pass before a maintainer can merge this pull request. / 合并前须通过全部 CI 检查，并由维护者审查与合并

## Verification / 验证

<!-- Report results and include screenshots or a recording for UI changes. / 说明检查结果，界面变更须附截图或录屏 -->

- [ ] `yarn version:check`
- [ ] `yarn typecheck`
- [ ] `yarn test`
- [ ] `yarn style:ratchet`
- [ ] `yarn measure:release`, after a change to the desktop build or its packaging
- [ ] `./gradlew :core:test :app:assembleDebug :app:lint`, after a change to `apps/android`

## Compatibility and design / 兼容性与设计

- **Does the `.nlgame` package format or the Host API change?** Studio writes the packages and
  exports the API, and [docs/spec](../docs/spec) holds the contract. Say here which Studio change
  goes with this one.
- **Does a save, or a game installed by an earlier version, still open?** Both the desktop and
  Android hosts read them. Say here which hosts you checked.
