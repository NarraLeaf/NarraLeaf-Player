<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-transparent.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-light.png">
    <img alt="NarraLeaf Project" src="https://raw.githubusercontent.com/NarraLeaf/.github/refs/heads/master/doc/banner-md-light.png">
  </picture>
</p>

<h1 align="center">NarraLeaf Player</h1>

<h4 align="center">Multi-game launcher for NarraLeaf visual novels on Windows, macOS and Android</h4>

<p align="center">English | <a href="README.zh-CN.md">简体中文</a></p>

NarraLeaf Player runs compiled game packages (`.nlgame`) only. It does not read the editable project packages that Studio works on. The current release does not provide an iOS build.

## Download, install and support

Official 1.0.0 downloads are published under Releases in the [NarraLeaf Player repository](https://github.com/NarraLeaf/NarraLeaf-Player):

- Windows x64: NSIS installer or portable executable.
- macOS Apple Silicon: DMG or ZIP.
- Android 8.0 / API 26 or later: universal APK; the AAB is supplied for store distribution.
- Windows builds are unsigned; macOS builds are signed with NarraLeaf's self-signed certificate and are not notarized; Android APK and AAB files use NarraLeaf's release key.
- Verify each download against `SHA256SUMS`. Downloads, compatibility and known limitations are documented in [RELEASE_NOTES.md](RELEASE_NOTES.md).
- Version 1.0.0 uses manual updates and does not include Linux, iOS, Windows ARM64 or macOS Intel binaries.
- Report Player bugs or usage questions through [GitHub Issues](https://github.com/NarraLeaf/NarraLeaf-Player/issues). Problems in the Studio editor or `.nlgame` export belong in [NarraLeaf Studio issues](https://github.com/NarraLeaf/NarraLeaf-Studio/issues/new/choose). Report security vulnerabilities privately through [GitHub Security Advisories](https://github.com/NarraLeaf/NarraLeaf-Player/security/advisories/new).
- See [SUPPORT.md](SUPPORT.md), [SECURITY.md](SECURITY.md), [PRIVACY.md](PRIVACY.md) and [CHANGELOG.md](CHANGELOG.md) for support, security, privacy and release history.

NarraLeaf Player 1.0.0 is the current release. It provides the launcher, game library, SQLite save management, publisher signature checks, booth mode, desktop version rollback and Android save import and export. The desktop and Android hosts share the launcher and package format, and each game runs in its own WebView origin. Release assets, signing limitations and known restrictions are listed in [RELEASE_NOTES.md](RELEASE_NOTES.md).

## Layout

```
docs/spec/                  P0 contracts: package format, Host API v1, gameId and saves
docs/design-system.md       Launcher tokens, sizes, copy and i18n rules
packages/host-protocol/     manifest, Host API and shared validation (@narraleaf/player-protocol)
packages/package-format/    reading, writing and validating .nlgame (@narraleaf/player-format)
packages/launcher-protocol/ IPC contract between the launcher page and each host
packages/launcher-i18n/     en / zh / ja interface copy and translator
packages/launcher-ui/       React tile launcher shared by every host
apps/desktop/               Electron host for Windows and macOS
apps/android/               Android host: :core (format, saves, Host API, library; JVM tests) and :app
fixtures/                   Shared packages, a desktop-written save and an end-to-end test game
```

## Development

Before opening a pull request, read the [contribution guide](CONTRIBUTING.md) for issue approval, local checks and compatibility requirements.

Node 22 is required.

```sh
yarn install
yarn workspace @narraleaf/player-desktop rebuild:native
yarn dev:desktop
```

`rebuild:native` builds `better-sqlite3` against the installed Electron ABI. Repeat it after an Electron upgrade.

### Desktop command line

- `--portable`: keep data in `data/` beside the executable (any platform; a `portable` file there is equivalent)
- `--data-dir <path>`: use that directory for all Player data
- `--profile <name>`: use an isolated profile under the user data directory's `profiles/<name>/`
- `--clean`: clear the directory named by `--profile` or `--data-dir` before starting

A `.nlgame` passed as a command-line argument or opened from the file manager installs and opens the game in the default launch mode. In a non-booth game window, F12 or Ctrl/Cmd+Shift+I toggles DevTools; F5 or Ctrl/Cmd+R reloads the page.

```sh
yarn build
yarn test
yarn typecheck
yarn measure:release
```

`measure:release` reads the artifacts under `apps/desktop/release`, checks them against the size budgets and prints each one.

### Android

JDK 17 and the Android SDK (platform 36) are required. The APK carries the launcher page and the message catalogs, so build those first:

```sh
yarn build:packages
yarn workspace @narraleaf/player-launcher-ui build
cd apps/android
./gradlew :core:test :app:assembleDebug
```

The debug APK is written to `apps/android/app/build/outputs/apk/debug/`. The `:core` tests run on the JVM against `fixtures/` and need no emulator.

## Related repositories

- [NarraLeaf Studio](https://github.com/NarraLeaf/NarraLeaf-Studio): the editor and its `player` export target
- [Studio-Shell](https://github.com/NarraLeaf/Studio-Shell): reference implementation of the Android/iOS WebView shell template

License: MPL-2.0
