# Contributing to NarraLeaf Player

English | [简体中文](CONTRIBUTING.zh-CN.md)

## Issue approval

**A maintainer must review and approve the proposed change in an issue before you open a pull request.** This applies to all pull requests, including new features, bug fixes and drafts. Maintainers will immediately close any pull request opened without prior issue approval. Only the three core developers in the NarraLeaf organization may skip this step. All other requirements apply to everyone.

- Search [existing issues](https://github.com/NarraLeaf/NarraLeaf-Player/issues) and pull requests first. If no issue covers your change, [open one](https://github.com/NarraLeaf/NarraLeaf-Player/issues/new/choose). Describe the problem, expected behavior and affected areas before implementation.
- Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/NarraLeaf/NarraLeaf-Player/security/advisories/new). Do not disclose them in public issues or pull requests.
- Keep credentials, personal data, unpublished project content and third-party game or character names out of public submissions. Anonymize test data and screenshots. Refer to a ported game as "a ported game".

## Pull requests

- Fork the repository, branch from `develop` and target `develop`. Keep the branch up to date and resolve conflicts locally.
- Link the issue where a maintainer approved the change. After approval, you may open a draft for early feedback.
- Keep each pull request focused on one logical change. Use English Conventional Commits subjects, such as `fix: ...` or `docs: ...`.
- Describe the change and its purpose in formal, precise language. English is preferred. Chinese is discouraged and subject to the same standard. Maintainers will close pull requests whose descriptions are both colloquial and inaccurate.
- Submit high-quality code that follows the existing architecture and conventions. Add tests for changes in behavior. Maintainers will immediately close pull requests containing low-quality AI-generated code.
- Complete the pull request template. Report the checks you ran and their results. Include screenshots or a recording for UI changes.
- All CI checks on the pull request must pass before merge. Fix failures and push the updates. Wait for a maintainer to review and merge the pull request. Do not merge it yourself.

Submit only work you have the right to contribute under the [project license](LICENSE). Identify third-party material and its license in the pull request.

## Local verification

Follow the [development setup](README.md#development). Use Node.js 22.22.2 or later in the 22.x line and Yarn 4.10.3. CI installs dependencies with `yarn install --immutable`. Run these checks from the repository root. The type check builds all workspaces. If you run tests on their own, run `yarn build:packages` first.

```sh
yarn version:check
yarn typecheck
yarn test
yarn style:ratchet
```

- For desktop build or packaging changes, run `yarn measure:release` after packaging.
- For changes under `apps/android`, follow the [Android setup](README.md#android) to build the shared packages and launcher first. Then run `./gradlew :core:test :app:assembleDebug :app:lint` from `apps/android`.

## Compatibility

- If the `.nlgame` format or Host API changes, check the [specifications](docs/spec/README.md) and link the corresponding NarraLeaf Studio change.
- Confirm that existing saves and games installed by earlier versions still open. List the desktop and Android hosts you tested.
- Follow the [design system](docs/design-system.md) for launcher UI, copy and localization.
