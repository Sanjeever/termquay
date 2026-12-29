# TermQuay

[简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md)

TermQuay is an open source desktop workbench for SSH, local terminals and RDP. Organize saved connections without a commercial count limit, edit remote files and inspect Windows and Linux hosts from the same workspace.

Download the macOS, Windows or Linux archive from [GitHub Releases](https://github.com/Sanjeever/termquay/releases). See the [runtime prerequisites](docs/development.md#packaged-desktop) and [recorded verification limits](docs/development.md#verification-and-known-gaps).

This guide and the screenshots follow `main`. For changes in your installed version, see the [release notes](docs/releases).

## Interface languages

Choose **Settings → General → Appearance → Language** to follow the system or select English or Simplified Chinese. Both languages are available offline, including before unlock. See [settings and recovery](docs/development.md#settings-and-recovery) for theme, storage and backup options.

<a id="当前能力"></a>
<a id="comparison-with-other-tools"></a>
<a id="openssh--putty"></a>
<a id="mstsc"></a>
<a id="xshell--securecrt"></a>
<a id="mobaxterm"></a>
<a id="finalshell"></a>
<a id="xterminal--motty"></a>
## Features

- **[Connections](docs/development.md#connections)** — groups, filters, configuration imports, encrypted credentials and master password protection.
- **[SSH and local terminals](docs/development.md#using-the-workbench)** — split panes, pinned SSH tabs, jump hosts, SOCKS5, port forwarding, reconnect and diagnostics.
- **[Files and transfers](docs/development.md#remote-files-and-transfers)** — search, batch uploads and downloads, progress, cancellation and explicit resume for eligible single files.
- **[Remote editing](docs/development.md#editing-and-preview)** — syntax highlighting, search and replace, encodings, line endings and conflict merging. Preview Markdown and common image formats.
- **[Terminal tools](docs/development.md#terminal-tools)** — snippets, shell completion, tmux, ANSI output logs.
- **[Windows and Linux monitoring](docs/development.md#monitoring-and-remote-desktop)** covers CPU, memory, network, disk activity and storage capacity.
- **[Docker containers](docs/development.md#docker-containers)** — inspect, open terminals and manage container state over SSH.
- **[SSH assistant](docs/development.md#ssh-assistant)** — attach workspace evidence, query the current host and review edits and commands. The configured model service receives the conversation and tool results. TermQuay encrypts local history.
- **[Remote desktop](docs/development.md#embedded-rdp)** — embedded RDP, SSH gateways and the Windows system client.
- **[Workspace recovery](docs/development.md#local-recovery)** — disconnected layouts and encrypted file drafts.
- **[Encrypted backups](docs/development.md#backups)** — local files and WebDAV snapshots with previewed recovery and selective configuration migration.

See [usage and boundaries](docs/development.md#using-the-workbench), including the [RDP TLS compatibility boundary](docs/architecture.md#embedded-rdp).

<a id="cli-与-agent-skill"></a>
## CLI and Agent skill

The same executable opens the desktop without arguments and shows CLI usage with `termquay --help`. See the [CLI guide](docs/development.md#local-cli) for access, exact workspace selection and remote command execution.

Install the [TermQuay Agent skill](skills/termquay/SKILL.md):

```sh
npx skills add Sanjeever/termquay --skill termquay -g
```

Omit `-g` for a project installation. Specify `--skill termquay` to avoid installing repository development skills. The skill does not install TermQuay; Node is needed for this installer, not for running the packaged desktop.

<a id="界面预览"></a>
## Screenshots

Select an activity bar icon to open the sidebar. Select it again to collapse it. Use the title bar search field to find workspaces, files and connections. See [workspace controls](docs/development.md#using-the-workbench) for pane layouts and shortcuts. These screenshots use the English interface, light mode and demo data.

![Connection center with groups, protocol filters and latency probes](docs/images/screenshots/connection-center-en.png)

![SSH terminal, remote files and Linux monitoring](docs/images/screenshots/ssh-workspace-en.png)

![Remote editor beside the SSH terminal](docs/images/screenshots/remote-file-editor-en.png)

<a id="运行与开发"></a>
## Build and contribute

Follow [first run](docs/development.md#first-run) to install dependencies and start the desktop. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution workflow and [development commands](docs/development.md#development-commands) for builds, packaging and checks.

<a id="项目结构与文档"></a>
## Repository map

See [architecture and code navigation](docs/architecture.md) for design contracts, source code and relevant tests. [AGENTS.md](AGENTS.md) defines repository instructions for coding agents.

<a id="开源许可"></a>
## License

[Apache License 2.0](LICENSE). Original dependency licenses are in [build/licenses](build/licenses); provenance, review coverage and distribution gaps are tracked in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
