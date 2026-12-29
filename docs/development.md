# Development and usage

[简体中文](development.zh-CN.md) · [Contributing](../CONTRIBUTING.md) · [Architecture](architecture.md)

Run commands from the repository root. For detailed operating procedures, see the [Chinese user guide](development.zh-CN.md#使用说明).

[First run](#first-run) · [Checks](#changes-and-checks) · [Workbench](#using-the-workbench) · [SSH assistant](#ssh-assistant) · [CLI](#local-cli) · [Packaging](#build-and-local-packaging) · [Releases](#versions-and-releases) · [Verification records](#verification-and-known-gaps)

<a id="环境与定义入口"></a>
## Environment

### Packaged desktop

Release archives run without a development toolchain. Windows needs WebView2. Install the Linux runtime libraries listed in the [package metadata](../build/linux/nfpm/nfpm.yaml) before launching the archived executable. The macOS bundle declares its minimum OS in [Info.plist](../build/darwin/Info.plist). See [verification and known gaps](#verification-and-known-gaps) for tested environments.

### Source development

- Use the Go language/toolchain in [go.mod](../go.mod). Keep the Wails CLI aligned with its module version.
- Use the matching pnpm declarations in [package.json](../package.json) and [frontend/package.json](../frontend/package.json), the checked-in [frontend lockfile](../frontend/pnpm-lock.yaml), and a Node version compatible with pnpm/Vite. [CI](../.github/workflows/ci.yml) defines the build matrix; actual verification environments are recorded in the [verification ledger](#verification-and-known-gaps).
- Source builds need macOS Command Line Tools, or a C compiler and GTK/WebKit development libraries on Linux. The [Windows tasks](../build/windows/Taskfile.yml) default to `CGO_ENABLED=0`; race detection or explicitly enabling CGO needs a compatible C compiler. Installer tools are separate [packaging prerequisites](#build-and-local-packaging). [CI](../.github/workflows/ci.yml) lists Ubuntu development packages; runtime requirements are [above](#packaged-desktop). Cross-compilation does not verify a native WebView.
- Keep toolchain changes project-local. Do not change global package manager configuration, dependency mirrors or another project's tools.

[Taskfile.yml](../Taskfile.yml), [build/config.yml](../build/config.yml) and [platform tasks](../build) define ports, resources and build flags. Template server/Docker/iOS tasks do not imply supported product deployment modes: this is a desktop application.

Use `WAILS_VITE_PORT` for a custom development port. The RDP bridge derives its exact loopback origin allowlist from Wails' `FRONTEND_DEVSERVER_URL`; custom launchers must keep it consistent with the real frontend server. Do not permit arbitrary origins to bypass a setup error.

<a id="首次运行"></a>
## First run

Build frontend assets before compiling or testing the root Go package:

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build
```

Start desktop development with the same command on Windows, macOS and Linux:

```sh
pnpm dev
```

The [launcher](../scripts/wails.mjs) installs the CLI version selected by `go.mod` into the ignored `.tools` directory when missing or mismatched. It adds that directory to PATH for Wails and its child tasks. New terminals need no PATH setup. The root package has no dependencies and needs no separate install; frontend dependencies stay in `frontend`.

Development tasks generate bindings and start the desktop and Vite server. Browser previews do not verify the native Wails runtime.

### Development commands

The root [package.json](../package.json) defines the following entry points.

| Command | Action |
| --- | --- |
| `pnpm dev` | Start the desktop and Vite development server |
| `pnpm build` | Build the desktop application |
| `pnpm package` | Package the application for the host platform |
| `pnpm wails:doctor` | Run `wails3 doctor` (`pnpm doctor` is pnpm's own command) |
| `pnpm bindings` | Run `wails3 generate bindings -ts -i` |
| `pnpm task <task> [args]` | Run a Wails task |
| `pnpm wails <command> [args]` | Run any Wails CLI command |
| `pnpm dev:frontend` | Start Vite without the desktop |
| `pnpm build:frontend` | Type-check and build frontend assets |
| `pnpm check` | Run the frontend TypeScript check |
| `pnpm test` | Run the existing frontend and script tests |
| `pnpm lint` | Run Oxlint and Go vet; build frontend assets first for the root Go package |
| `pnpm format` / `pnpm format:check` | Format handwritten frontend/scripts and Go source, or check without writing |
| `pnpm docs:check` | Check repository-local links and Markdown anchors |
| `pnpm test:ui` | Run the Chromium layout and editor-state regressions |
| `pnpm verify` | Check docs links and formatting, run frontend lint/build, Go vet, script/frontend/Go tests and browser regressions |

Arguments pass through to Wails. Use `pnpm task darwin:package:universal` on macOS to build a universal bundle. See the [platform tasks](../build) for packaging prerequisites. Builds can update Go modules and generated bindings, so inspect the resulting diff.

<a id="日常修改与验证"></a>
## Changes and checks

Follow the [documentation workflow](../AGENTS.md#documentation-consistency) when changing an API, error, configuration, or behavior.

After changes to exposed Go services/models/events, regenerate bindings and inspect the result:

```sh
pnpm bindings
pnpm --dir frontend test
pnpm --dir frontend check
pnpm --dir frontend build
```

Do not edit [generated bindings](../frontend/bindings) manually. Choose backend checks proportional to the change:

```sh
go test ./internal/...
go test ./...
```

The second command includes the root entry point and needs built frontend assets. On a supported platform with CGO and a C compiler, run relevant race checks, for example `go test -race ./internal/...`.

CI's quality job checks documentation links, formatting, Oxlint, TypeScript and Chromium regressions. The platform matrix runs frontend/script suites, Go vet/tests, native builds, binding consistency and the [CLI smoke check](../scripts/cli-smoke.mjs). Linux also runs race detection.

### Documentation checks

After installing frontend dependencies, run `pnpm docs:check` and `git diff --check` for a documentation-only change. Review the content against its sources and check changed external references separately. The [link checker](../scripts/docs-check.mjs) validates repository-relative Markdown links, images and headings, including the guides' explicit anchor aliases. It excludes imported skills and collected licenses as source documents and runs without network requests.

### Linting and formatting

Oxlint and Oxfmt are pinned development dependencies in [frontend/package.json](../frontend/package.json). The root commands invoke the same configuration as the frontend package. [Oxlint configuration](../.oxlintrc.json) enables correctness checks and the core React Hooks rules, fails on warnings and reports unused suppressions. The React Compiler-specific rules listed there are disabled for this React application without compiler optimization. TypeScript checking remains `tsc --noEmit` with the existing [compiler settings](../frontend/tsconfig.json); type-aware Oxlint and a TypeScript migration are separate changes.

Inspect Effect dependency findings against the resource owner and cleanup path. Local lint exceptions explain which identity or explicit action owns an Effect; preserve those boundaries when changing dependencies. Terminal/editor recreation, repeated requests and clearing pending drafts are behavior changes. Follow the [lifecycle](architecture.md#communication-backpressure-and-lifecycle) and [language-switching](architecture.md#localization-and-collaboration) contracts.

[Oxfmt configuration](../.oxfmtrc.json) keeps existing import, Tailwind class and package-field order. Formatting covers handwritten frontend files, project scripts, package/tool configuration and the CI workflow; generated bindings, lockfiles, build outputs, third-party materials and historical documentation are excluded. The [Go formatter entry point](../scripts/go-format.mjs) checks root Go files and `internal/`; its check mode fails when gofmt reports differences. Keep a formatting migration separate from semantic fixes.

After installing frontend dependencies, install the browser selected by the pinned Playwright package once, then run the aggregate check from the repository root:

```sh
pnpm --dir frontend exec playwright install --no-shell chromium
pnpm verify
```

Linux hosts also need Playwright system libraries; CI installs them with `--with-deps`. `pnpm verify` builds embedded frontend assets before Go vet/tests. It does not run race detection or native packaging; choose those separately for affected behavior. `pnpm lint:frontend` and `pnpm lint:go` run the language-specific checks independently.

### Browser regressions

For screenshots, start `pnpm dev:frontend` and open `/e2e/workflow.html?scene=connections&language=en&theme=light` on the local Vite server. The [fixture entry point](../frontend/e2e/workflow.tsx) also accepts `terminal` and `editor` for the [demo workbench](../frontend/e2e/demo), `zh-CN` for the language and `dark` for the theme. The packaged desktop has no demo command.

[Playwright configuration](../frontend/playwright.config.ts) defines the isolated loopback Vite server, Chromium selection and worker count. The [browser fixtures and specifications](../frontend/e2e) cover the titlebar/editor, SSH files and auxiliary panels, local terminal layouts, terminal input and rendering. They mount actual components with controlled state and substitute Wails calls, terminal streams and clipboard boundaries. Fixtures stay outside the production entry point and Vitest projects; test names and assertions define current coverage.

Coverage includes mouse/keyboard access, narrow layouts, transfer controls, pane changes, focus return and terminal/editor instance preservation. Editor checks retain document, selection and undo across language, theme and font changes. Terminal checks inspect input bytes and rendered glyphs. Platform variants exercise Chromium styling and available fonts; they do not establish native WebView, clipboard, PTY or real-remote behavior. Browser diagnostics are captured on failure and uploaded by CI.

### Frontend tests

Frontend tests use [Vitest](../frontend/vitest.config.ts), inheriting the application's Vite configuration, React transform and locale-context alias. Colocate pure logic tests as `*.test.ts` in the `unit` project (Node). Name component and Hook tests `*.test.tsx` in the `components` project (jsdom), using React Testing Library and user-event. Existing Node assertions remain valid. [Script tests](../scripts/test.mjs) retain Node's built-in `node:test`.

| Command | Scope |
| --- | --- |
| `pnpm test` or `pnpm --dir frontend test` | Run script and frontend tests once; stop with a nonzero exit code if either suite fails |
| `pnpm --dir frontend test:unit` | Run frontend pure logic tests |
| `pnpm --dir frontend test:components` | Run component and Hook tests |
| `pnpm --dir frontend test:components useFileDrafts` | Filter component tests by file name |
| `pnpm --dir frontend test:watch` | Watch frontend tests; optionally add `--project unit` or `--project components` |

The [DOM setup](../frontend/src/test/setup.ts) unmounts components, clears local storage and restores English after each test. Use accessible roles/names and user interactions to assert visible behavior. Keep deferred operations under test control, reset mocks between cases and restore any test-specific browser API substitutes. Mock generated Wails service calls and native events at their boundary; keep the component, Hook and state logic real. See [file drafts](../frontend/src/features/files/useFileDrafts.test.tsx), [close protection](../frontend/src/features/workspaces/WorkbenchCloseDialog.test.tsx), [connection forms](../frontend/src/features/connections/ConnectionDialog.test.tsx) and [language/editor state](../frontend/src/features/settings/AppearanceProvider.test.tsx) for examples.

jsdom tests do not verify browser layout, native WebView input, terminal/RDP rendering or real remote operations. The editor tests use actual CodeMirror state and history with substituted layout APIs; retain browser, native desktop and real-service checks for their respective behavior. Go tests remain separate from `pnpm test`.

## Interface localization

Resources live in [frontend/src/i18n/locales](../frontend/src/i18n/locales), grouped by feature, and ship offline with the application. English is the fallback. Maintain both languages, semantic keys, whole sentences, interpolation parameters and appropriate plurals. `pnpm --dir frontend test` checks resource consistency.

Language extends [appearance settings](../frontend/src/features/settings/appearance.ts) and the existing portable UI/backup path. Legacy missing preferences default to following the system. Supported English and Simplified Chinese preferences are matched in order; unsupported locales fall back to English without claiming Traditional Chinese support. Store `auto` itself and resolve it again on the destination device.

Keep the document language, Radix control labels, CodeMirror phrases, xterm accessibility labels, formatting, sorting and Go-owned native UI synchronized. The [local shadcn/ui components](../frontend/src/components/ui) share the [workbench colors](../frontend/src/styles/tokens.css). Check keyboard navigation and focus return when updating overlays.

Follow the [localization contract](architecture.md#localization-and-collaboration) for initialization, translation boundaries and state preservation. Keep original error objects/metadata in transient state so open notices can update; retain unknown diagnostics and remote output. Test language changes with pending operations and actual editor selection/history, as in the [frontend tests](#frontend-tests). Preserve published release notes in their original language.

<a id="使用说明"></a>
<a id="ssh-工作区与本地终端"></a>
## Using the workbench

[Connections](#connections) · [Files and transfers](#remote-files-and-transfers) · [Monitoring and RDP](#monitoring-and-remote-desktop) · [Settings and recovery](#settings-and-recovery) · [SSH assistant](#ssh-assistant) · [Terminal tools](#terminal-tools) · [Local terminals](#local-terminal-workspaces) · [Docker](#docker-containers)

The activity bar controls one left sidebar. Select an icon to open its panel, another to switch panels, or the selected icon to collapse it. Use the arrow keys to move between icons and Enter or Space to activate one. In the connection center the monitor-shaped icon toggles the group list.

In SSH workspaces, **Workspace terminals** lists the terminals on that host. Select a terminal to focus it or choose **New terminal**. **Search remote files** starts in content mode and searches when you submit a query. Switching panels cancels a pending search and keeps the query and completed results. **Open remote log** accepts an absolute path or a path from an open file. Choose **Open** to start reading. **Command snippets** lets you filter saved snippets and review one before insertion.

Use the right end of the SSH toolbar for **Monitoring**, **AI assistant** and **Port forwarding**. Monitoring and the assistant share the right panel. Select the active tool again to collapse it. If the assistant is disabled, its button opens settings. The title bar contains Docker, settings and layout controls. The status bar shows the active SSH destination and connection state. Select **Transfer tasks** there to review progress, cancel transfers or resume eligible files.

In **Port forwarding**, choose **New** and review the route before starting. Local and dynamic forwards listen on this computer. Remote forwards listen on the SSH host. Closing the dialog retains the draft and running tunnels. See the [SSH workspace guide](development.zh-CN.md#ssh-工作区与本地终端) for presets, listener options and route details.

Select the title bar search field or press Command+P on macOS or Ctrl+Alt+P on Windows and Linux. **Quick open** searches workspaces, files, saved connections and actions. File results come from open tabs and regular files already loaded in the current SSH file view. An exact name ranks ahead of a prefix. A saved host can switch to its workspace or open another connection. Enter an SSH address here to review it in Quick connect or an absolute path to locate it in the current SSH file panel. Search never sends input to a shell. The back and forward buttons revisit workspaces and open SSH tabs.

Command+Shift+P on macOS or Ctrl+Shift+P elsewhere opens the command list. See the [shortcut definitions](../frontend/src/lib/shortcuts.ts) for platform defaults. Change them in **Settings → Keyboard shortcuts**.

Each workspace holds a connection or local terminals. Inside SSH, terminal and file tabs share the toolbar in a single pane. A lone terminal hides its tab. Duplicate file names show distinguishing parent paths. Pin a tab to move it ahead of unpinned tabs in that pane. Tab pins last until the workspace closes. Closing the active tab returns to the most recently used tab in the same pane when possible.

Middle-click a workspace or terminal/file tab to close it without first selecting it. Local split-pane headers support the same action. Unsaved-file and running-local-terminal confirmations still apply. Saving, restoring or another pending operation can temporarily block closing.

With a terminal and a file open, select **Show terminal and file side by side** to place the most recently used file on the left and terminal on the right. **Toggle terminal below the editor** stacks them. Use the action again to merge them without closing the terminal. **Pane layout** also offers stacked panes, an editor above two terminals and a four-pane grid. Use a pane's **+** to open a terminal. A single pane offers **Split right** and **Split down**. The lower pane in a stacked pair also offers **Split right**. Changing layout preserves terminal instances and editor drafts. Restored workspaces start disconnected. See [pane controls and reconnect](development.zh-CN.md#ssh-工作区与本地终端) and the [layout compatibility contract](architecture.md#communication-backpressure-and-lifecycle).

New SSH workspaces show the remote file tree when space permits. Monitoring starts collapsed. The workspace list sits above the active sidebar panel and moves to a horizontal strip when the sidebar is hidden. Restored workspaces use the saved panel preferences. The workspace reserves room for terminal columns using the configured terminal font. It docks both sides when space permits and gives the most recently opened side priority when space is limited. On a narrow workspace, the active tool uses the main area. Use the header's **Back** button or press Escape from the tool to return to the active tab.

SSH tabs use reported directory names, adding parent paths or terminal numbers to distinguish duplicates. Hover for the full path. A bound tmux session keeps its name.

Drag an SSH terminal or file tab to the left, right, top or bottom edge to split a single pane. In a split layout, drop onto another pane to move the tab there. Moving the last tab out of one of two panes merges them. Escape cancels a drag. Restore a maximized pane before dragging.

In **Workspace terminals**, expand tmux or Docker to query the connected instance. Select a session to focus its bound terminal or attach in a new tab. Select a container to inspect it in Docker. Saved connections also offer directory bookmarks and remote services. Opening a bookmark pauses directory following. Service shortcuts use this instance and require a matching saved target.

<a id="连接与工作区"></a>
### Connections

After SSH authentication, the connection center and sidebar remember the detected operating system on this device. Change the icon under **Environment and tags** to override its appearance. The override travels with connection preferences and never selects the remote interpreter. Unknown targets retain their protocol icon.

The monitor-shaped **Connection center** button in the activity bar opens the connection sidebar in SSH and local workspaces. Use **Connection center** in the sidebar to manage groups, saved filters and columns. The two views share the query, order and selection. **Compact connections** keeps production labels visible in a single row. Hover or focus a host to check its address, group, environment and session state. The density stays on this device. A gold line marks the SSH toolbar in production.

In an empty connection center, choose **New connection** or **Import connections** in the middle of the page. Once you save a connection, both actions move to the header.

For a temporary session, choose **Quick connect**. Enter an SSH address and choose **Parse**, or choose **Enter SSH / RDP manually**. Review the target and authentication method before choosing **Connect**. **Parse SSH address** returns to the address field.

Choose **Open workspaces** in the connection center to list saved connections with open workspaces, including disconnected ones. You can search and filter this view, but you cannot save its filters. In the wide catalog, a separate status column shows workspace states and counts.

Use **Filters** for environment, tags and saved filters. Active conditions remain visible. **Clear filters** also resets the protocol. The catalog footer shows the result count and selection actions.

Select **Connect** to open a saved connection. If it already has a workspace, the row shows **Switch**. To start a separate session, choose **Open another workspace** from the row menu. Usernames appear alongside host addresses by default. Use the header settings to show a separate username column or resize columns on this device. A narrow catalog combines the enabled address fields beneath the connection name and keeps the row action visible. Use the list menu to sort by individual fields. The address action copies the host name or IP and preserves selection. TCP latency refreshes in the wide catalog and sidebar. The status bar shows the probe for the active saved connection.

Connection progress and errors appear on the matching catalog row or workspace. From the row, cancel a pending connection, open diagnostics, or retry a failed saved SSH connection. TCP probe results describe the route measurement. The workspace state shows whether a session is connected.

Verify new fingerprints and certificates against a trusted source. Changed identities block connection. Review legitimate changes in **Settings → Security → Identity trust**. To update a shared credential, review the affected connections under **Security → Credentials**.

<a id="远端文件与传输"></a>
### Remote files and transfers

Use **Show remote files** in command search or its default shortcut, Command+L on macOS and Ctrl+L elsewhere, to focus the path from the SSH workspace. When the path field loses focus, the breadcrumb shows up to the last three directory names. Select a parent to go there or the current directory to edit the full path. The folder menu lists all ancestors. Press Down Arrow from the path field to move to the list, then Enter to open the chosen item. Toggle **Directory list** to switch between the tree and the current directory. Use **Directory bookmarks** to save or revisit a path.

Choose **Filter files** to match names in expanded folders or the current directory list. Press Down Arrow to focus the first match. Escape in the filter field or a second click on **Filter files** clears the filter and closes it. **Recursive search** opens a separate search by name or content.

Click the reported path below a connected terminal to open the file panel and follow that terminal. Without a confirmed directory, choose **Enable directory reporting** in **Workspace terminals** or **Follow terminal directory** in the file panel. Review the integration script, insert it at a blank prompt and press Enter to run it. See [directory following](development.zh-CN.md#远端文件与传输).

Control/Command-click a path in normal SSH output to open the remote file at the indicated line. Relative links use the directory reported for that output. A report naming another host clears the base for subsequent links. Disconnected terminals cannot open files on a new instance.

Enable file browsing mode in the header to block new file writes in this SSH workspace. Reads and downloads remain available. The switch does not cancel work already in progress or restrict shell commands.

<a id="文件编辑"></a>
<a id="文件预览"></a>
#### Editing and preview

After saving, use **Compare with previous save** in the editor toolbar to inspect the replaced text and format. Restoring replaces the draft and supports Undo. Save explicitly to write the file. Each open file can retain one previous version in memory for the SSH instance. The [workspace limit](../frontend/src/features/files/fileDrafts.ts) evicts older versions first. Reloading or closing a file clears its version.

By default, click a file to select it and double-click to open it. Enable **File view options → Preview files on single click** for the current SSH workspace to reuse a temporary tab for regular files. Double-click the file or preview tab, edit the file, or pin the tab to keep it open. Ctrl/Command-click and Shift-click still select multiple entries.

Markdown files open with source and preview side by side. A narrow pane stacks them. Drag the divider or focus it and use the arrow keys to resize. Opening a search match at a line starts in source mode.

[Image preview](../internal/app/image_preview.go) supports PNG, JPEG, WebP and the first frame of a GIF. External images in Markdown load on request. Open SVG as source text.

The editor toolbar shows save state. Change encoding and line endings in the status bar. Editor options offer reload and draft download. Saving checks the remote baseline and preserves drafts on conflict. Compare and merge the changes before saving again. Draft-download errors remain separate from remote save errors. [Editing with sudo](architecture.md#remote-files-and-monitoring) requires separate authorization for each read and save.

#### Upload, paste and resume

Use **File view options** to upload files, paste into the current directory or choose **Upload folder contents**. Review the destination and select the folder changes to upload. Copy and paste remote files within the same SSH session. The path toolbar also provides a paste button. See [file operations](development.zh-CN.md#远端文件与传输) for selection, overwrite and deletion rules.

SFTP uploads and saves normally use [automatic staging](architecture.md#remote-files-and-monitoring). On Windows OpenSSH, enter a drive path such as `C:\Users` or `/C:/Users`. Saving and uploading require Windows PowerShell and a writable parent directory. Windows uploads always use staging. On Unix, select **Write directly** in the upload confirmation for an unstaged upload. After a failed ordinary editor save, select **Save directly** and confirm the destination. A failed direct write can leave a partial file. Direct uploads restart from the beginning after an interruption.

If a staged single-file transfer retains progress after an interruption, choose resume on a connection to the same verified destination. TermQuay rechecks the route, files and staging length. Removing a record leaves its staging files behind. Use staging cleanup to delete them. See the [transfer lifecycle contract](architecture.md#communication-backpressure-and-lifecycle).

<a id="linux-监控与日志查看"></a>
### Monitoring and remote desktop

Every connected Linux or Windows SSH workspace collects resource samples, even before you open **Monitoring**. Switching workspaces, opening settings or hiding the panel keeps the history up to date. Reopen the panel to review recent samples. A failed reading leaves a gap. Collection stops when the connection closes, and reconnecting starts a new history.

With the panel closed, the status bar shows recent CPU activity and metrics for the active SSH instance as space permits. Select CPU or memory for process diagnostics on supported systems, the system drive for capacity, or network rates for the chart. The file sidebar shows the first running transfer for that instance when the transfer panel is closed. Select the progress display to open the queue.

Windows OpenSSH monitoring uses Windows PowerShell and CIM. Expand the system drive summary to see all fixed drives. Missing counters leave gaps in the charts. The systemd and iproute2 operations below apply to Linux.

Open **Processes and services** to sort Windows processes by CPU or working set, inspect a PID, filter services by name or find the owner of a listening port. Service details show matching Service Control Manager events from the System log. Confirm the target, service and operation before starting, stopping or restarting. The operation uses your SSH account. After an interrupted request, refresh the service state before taking further action.

Open **Monitoring** at the right end of the SSH toolbar to see CPU, memory, network and disk I/O trends alongside root filesystem usage. Choose **Full monitoring view** to use the whole SSH workspace. Choose a time range, hover to read all four charts at the same time, or click a sample to hold it. Focus **Live** and use the arrow keys to step through samples. Press Esc or select **Live** to resume. The overview hides axis labels. Expand a chart to see the axes and zoom into a time range. On a wide window the terminal stays beside the chart. On a narrow window the chart covers the workspace until you return to the overview. Interface, block device and mount readings are available below the overview. See [Linux collection and data gaps](architecture.md#remote-files-and-monitoring). [Docker containers](#docker-containers) use the current workspace over an SSH-forwarded Unix socket.

<a id="远程桌面"></a>
#### Embedded RDP

The RDP toolbar wraps on narrow windows. In **Desktop options**, dynamic resolution with **Fit window** can use the display's pixel density. This defaults on for macOS and requests up to two physical pixels per logical pixel per axis, subject to the [frame budget](../frontend/src/features/rdp/desktopInput.ts). The server may decline resizing. On macOS, **Prefer local** keeps Command shortcuts on the Mac. Select **Remote (⌘ → Ctrl)** to send Command chords as Control chords to the focused desktop. Use the combinations menu for the Windows key. Check the [TLS compatibility boundary](architecture.md#embedded-rdp) before connecting. Clipboard is opt-in per session. The Windows system client owns its authentication/identity UI and does not report remote connection success to the app.

<a id="设置与演示模式"></a>
### Settings and recovery

**Search settings** filters the sidebar by category and common options such as WebDAV, font or language. Press Enter to open the first result or Escape to clear the search. Searching leaves the current settings page open.

**General → Appearance** shows previews for the system, light and dark themes. The default follows the system. Choose the interface language, font and zoom here. TermQuay bundles Geist and Geist Mono. The [browser demo scenes](#browser-regressions) run separately from the packaged desktop.

Under **Workbench colors**, hover or focus a palette to preview it. Move away or press Escape to cancel. Click to save the palette for the current light or dark mode. System mode recalls each choice independently. Both choices travel with appearance settings. An explicit terminal palette overrides the workbench colors in terminals.

If the system keychain is unavailable, choose master password protection or temporary session storage. Connection names and addresses remain unencrypted. Configure locking under **Security → Credentials → Storage protection**. Locking a master-password store blocks interaction and cancels assistant turns. Existing sessions, transfers and tunnels can continue. A forgotten master password requires an independent backup.

<a id="本地草稿与布局恢复"></a>
#### Local recovery

**Data and backup → Local draft recovery** manages encrypted copies of unsaved files on this device. [Restoring a layout](development.zh-CN.md#本地草稿与布局恢复) opens disconnected workspaces. Reconnect and compare a recovered draft with the remote file before saving.

<a id="备份与恢复"></a>
#### Backups

Open **Data and backup → Backup and restore** for the latest status, device history, local restore and WebDAV configuration. Backup encryption passwords are separate from WebDAV login passwords. Explicitly include credentials when needed.

Review the preview before restoring. Selective import adds independent copies. Full replacement removes the local credential set even when the snapshot has none. Restored tunnels start with automatic startup paused. Reselect local private key files on the destination device. See [backup and recovery](architecture.md#encrypted-backup-and-recovery) for safety copies, migration and older snapshots.

<a id="内置-ai-助手"></a>
### SSH assistant

In **Settings → AI assistant**, choose Chat Completions, Messages or Responses. Enter the complete request URL, model and API key if required. Enable the assistant and save. Named profiles can use separate endpoints, models and keys. Choose a saved model profile in the composer. The next turn sends conversation context to the selected provider. A reasoning effort override resets after sending. Set reasoning effort only for compatible Chat Completions or Responses models. Approval policy applies across profiles.

The assistant opens in **Agent** mode. In this mode, select a suggested question in an empty conversation to fill the draft. You can edit it before sending. The assistant can query the current host and propose file edits. Review each command and its interpreter before approving it. Choose **Ask** to use the conversation and explicit attachments without querying the host.

Choose **No approval** under **Tool permissions** or enter `/mode auto` to let the assistant accept plans and run commands without prompting. Commands can modify or delete data with the SSH account’s permissions. Questions still wait for your answer. This choice applies to subsequent turns on the current SSH instance until you switch modes or reconnect.

The conversation follows new output. Scroll up to pause. Scroll to the bottom or click the down arrow to resume.

Use **Attach to AI conversation** on selected SSH terminal text, an editor, the monitoring overview, process details or container logs. The editor includes the selection or the current draft. Logs include a bounded excerpt of the displayed matches. Review attachments for secrets. The configured model service receives the SSH target and workspace ID, conversation context, attachments and tool results.

Type `/` to browse commands such as `/model`, `/thinking`, `/mode`, `/new` and `/resume`. Use the arrow keys and Tab or Enter to select, or Esc to dismiss. Type `@` at a word boundary to filter sources and open drafts. Confirm **Attach** to capture a bounded snapshot of a remote file, directory, service, resource sample, process list, port list, log or container, or attach an open editor draft. Inspect the attachment before sending it. **Review edit** opens an editable comparison for an exact replacement. Apply it to a clean draft, then save in the editor. A changed file revision or unsaved edits require a fresh review. Answer questions and accept or decline plans in the conversation. Plan acceptance never grants command approval.

Open **Host library** to inspect [bundled skills](../internal/app/skills.json), import a reviewed SKILL.md, create a note from a reply or save a prompt template. Choose **Skill** or type `/skills` to search by name or description. Select a skill to insert `/skill:name` before your question. Expand the selection to review its text. Sending attaches the current host’s copy within the attachment limits, including in Ask mode. The skill grants no tool permissions. Use `/name arguments` or `/prompt:name arguments` to expand a template, with `$ARGUMENTS` marking the insertion point. Use the latter form for names shared with built-in commands. In Agent and No approval modes the provider receives skill and note descriptions and can request their text. Imported files do not install scripts. Local additions are encrypted and scoped to the target and verified SSH route.

With the run idle, choose **Branch here** on a complete answer to create an independent conversation through that answer. Deleting the original does not delete the branch. Each copy counts toward encrypted history limits.

Stopping a turn, locking the application or disconnecting invalidates pending approvals. A remote command already sent may still be running. Check its state before retrying. See [AI ownership and approvals](architecture.md#ai-ownership-and-approvals) for run budgets, repeated failure handling and command approvals.

<a id="终端工具与命令片段"></a>
### Terminal tools

SSH uses the server's default shell. For Windows, choose **Remote terminal** under **Environment and tags** to set the saved connection's initial shell. The arrow next to the new terminal button lists available Windows interpreters. Directory navigation inserts a command for the selected shell. Check the command before running it if you started another shell inside the terminal. In cmd, paths containing `%` or `!` require manual navigation.

Use **Quick input** to edit a command draft or add a reviewed snippet. Insert at an empty shell prompt, then press Enter to run. Multiline drafts open a preview and require active bracketed paste. Cancellation or an unavailable paste mode keeps the draft.

**Settings → Keyboard shortcuts → WezTerm** applies the supported Control-based bindings for new local tabs, tab switching/search, copy/paste, close, find and font size. Existing custom bindings stay until explicitly replaced. Control and Command are distinct on macOS. New local terminals and new terminals inside SSH workspaces have separate actions. Terminal search starts with the current selection.

The preset also binds **Shift+Enter** to modified Enter in the focused local terminal for TUI multiline input. When the local PTY enables Windows `win32-input-mode`, [terminal input](../frontend/src/features/terminal/windowsInput.ts) preserves Ctrl+J and modified Enter as Win32 key records. The newline action uses Shift+Enter records in that mode and [CSI-u modified Enter](https://sw.kovidgoyal.net/kitty/keyboard-protocol/) otherwise. Clear **Insert newline in local TUI** for shells/apps that do not consume modified Enter. IME composition keeps its own Enter handling.

In that mode, plain-text curly quotes (`“”‘’`) also use Win32 character press/release records. This avoids ConPTY synthesizing them as Alt-release characters that some TUI input handlers discard. Input containing escape sequences, including bracketed paste and protocol responses, retains its original encoding.

The [terminal palettes](../frontend/src/features/settings/appearance.ts) use a subdued ANSI bright-black color in Classic Dark and when following a dark interface theme, reducing the brightness of TUI panels. The [terminal view](../frontend/src/features/terminal/TerminalView.tsx) enables xterm's minimum-contrast adjustment for text so gray foregrounds remain readable in both renderers. Explicitly dimmed text and background glyphs follow xterm's contrast rules.

**Settings → Terminal → Terminal and editor → Copy terminal selection on mouse release** enables PuTTY-style copying for terminal selections. It is [disabled by default](../frontend/src/features/settings/appearance.ts). Releasing the left mouse button after selecting terminal text copies it to the system clipboard, including when the pointer leaves the terminal. The preference applies to existing terminals and travels with portable UI settings. Clipboard errors appear at the terminal.

Terminal selection copying removes trailing ASCII spaces from each logical line after xterm joins soft-wrapped rows. Automatic, shortcut, menu and browser copying share this rule, including intentionally entered trailing spaces. Leading indentation, internal spaces, blank lines and line endings are preserved; rows containing only spaces become empty lines.

In a local terminal's actions menu, **Paste multiline text directly** disables multiline confirmation for that PTY until it closes. **Confirm multiline paste** restores it. The default remains confirmation. Shell-integration setup uses one preview with an expandable script; **Insert into terminal** inserts a grouped script without a final newline. At an empty shell prompt, press Enter to execute it. This also applies when bracketed paste is unavailable. Integration expires when that shell exits. Direct paste preserves the application's bracketed-paste mode. While browsing normal-buffer history, new output leaves the viewport in place and **New output** returns to the live position. Pane titles follow bounded terminal title reports; directory tracking remains separate.

The integration dialog supports PowerShell as well as Bash/Zsh. [PowerShell integration](../frontend/src/features/terminal/shell/integration-powershell.ps1) reports filesystem directories and, with PSReadLine loaded, records subsequent command text, boundaries and success/failure (0/1) for command navigation and output selection. It preserves the original prompt/read-line functions and native exit-code variable, does not rewrite profiles or key bindings, and requires FullLanguage mode. **Command completion** delegates to native Tab completion for PowerShell. **Enable directory reporting** can be used independently without PSReadLine. Confirmed local directories update session labels and directory inheritance; the full path remains available on the session button rather than adding a terminal footer.

Local paste reads text through the native clipboard. If there is no text and the native clipboard advertises an image, it sends Ctrl+V to the TUI, preserving negotiated ConPTY key records. The application running inside that terminal owns image retrieval and attachment; image bytes are not sent as terminal text. Image-only browser paste events follow the same shortcut path. This requires a terminal application with native clipboard-image support; remote terminals cannot read the host clipboard this way. Native file drops insert quoted absolute paths without Enter, using the target PTY's actual shell kind. [Input preparation](../internal/app/local_terminal_input.go) bounds file count/input bytes and rejects unavailable paths, control characters, unsafe cmd.exe expansion and unconfigured WSL path mapping.

<a id="local-terminal-file-links"></a>
Control/Command-click a file reference in a local terminal to open the existing local file in an external editor. References accept native absolute paths, relative paths, optional `:line:column` or `#LlineCcolumn` positions and quoted paths with spaces. Normal and alternate buffers are supported, including soft-wrapped references and Unicode cell positions. Relative references use the local OSC 7 directory associated with their output; without a confirmed directory, a native picker requests the base directory. Reports naming another host invalidate that context. Nested SSH/container paths require an explicitly selected local counterpart; WSL file links are currently unsupported. **Settings → Terminal → Terminal and editor → Local file editor** selects Visual Studio Code or Insiders. The [native service](../internal/app/local_terminal_files.go) validates the owning PTY, local file and line position before opening the editor's registered URL handler, so its command-line launcher need not be in PATH. Missing files and native launch errors appear in the terminal. Editor selection follows portable appearance settings; editor installation remains device-specific. Scan, reference and directory-marker limits live in [localFileLinks.ts](../frontend/src/features/terminal/localFileLinks.ts). Directory context requires explicit reports and cannot infer unreported directory changes inside child processes.

A BEL from an unfocused terminal marks that pane/workspace **Needs attention**. Focusing that terminal acknowledges it; focusing a different pane does not. **Enable terminal notifications** explicitly requests system notification permission for the session. Repeated bells coalesce until acknowledgement, and notification activation returns to the owning terminal. Bell handling does not infer completion or approval requests from output text. Existing shell-integration completion states/reminders remain available independently.

Local terminals accept [OSC 7501 program status](https://www.superlogical.com/rex/docs/build/program-status) in normal and alternate screens. Programs that emit it can report activity, progress, completion, failure and requests for approval, answers or sign-in. Focus the pane to acknowledge completion or failure. Blocked status remains until the program reports a change or the record clears under the [protocol lifecycle rules](../frontend/src/features/terminal/programStatus.ts). The notification toggle also covers background blocked, completed and failed reports. Programs without reports retain ordinary bell behavior.

Closing an active local terminal requires confirmation; exited terminals close directly. Application exit or update restart lists active local sessions alongside existing task/draft checks. Canceling keeps the sessions open. Layout recovery does not restart local processes.

### Local terminal workspaces

Use the fixed **+** beside the workspace tabs or **Local terminal** in the connection center. The adjacent menu selects a shell, opens a native directory picker or reuses a recent directory. New local tabs inherit the selected local shell's directory. macOS/Linux query the shell process on demand; local OSC 7 reports update labels and supply the confirmed directory on other platforms. Without either source, the launch directory remains the baseline. Remote-host reports are ignored. Tabs show directory names and distinguishing parent paths; manual names survive directory changes. Recent launch directories stay on this device, outside backups. WSL retains its Linux home by default and accepts explicitly selected Windows directories; WSL OSC paths are not mapped to native directories.

The [local workspace](../frontend/src/features/terminal/LocalTerminalWorkspace.tsx) supports single, two-column, two-row, three-column, three-row and four-pane layouts. **Terminal layout** offers **Split right**, **Split down** and visual layout presets. Wider workspaces also show both split actions directly on the toolbar. Splitting starts one terminal beside the focused pane in its confirmed directory; unavailable splits are disabled at the layout boundary. Presets rearrange existing sessions without starting processes; empty cells have an explicit new-terminal button. **New terminal** fills an empty cell first, otherwise opens another session in the focused cell. All sessions remain in the toolbar's scrollable session strip, including sessions hidden by a smaller layout or a new terminal. Session buttons show program-reported attention and accept Left/Right/Home/End navigation; selecting one focuses its terminal. Single and maximized views omit the duplicate pane header. Input locking is available under **Terminal actions**, with an explicit unlock button while locked. Drag a pane title onto another pane to exchange positions; drag a divider to resize or double-click to equalize. Divider arrow keys adjust ratios. On a focused pane title, arrows focus neighboring terminals and Shift+arrows exchange positions. **Maximize pane** retains the other sessions. These operations preserve PTYs, xterm instances and buffers.

**New terminal** opens inside the selected local/SSH workspace; **New local terminal** creates an outer workspace. Closing the current tab closes the focused terminal; closing the outer workspace confirms all running sessions, including hidden ones. Local focus-direction shortcuts default to Command+Option+arrows on macOS and Ctrl+Alt+arrows elsewhere, and remain configurable under keyboard settings. The [global local-PTY limit](../internal/app/local_terminal.go) counts every session, including hidden panes.

Local split, maximize/restore and previous/next session actions are available in command search and keyboard settings. Their defaults live in [shortcuts.ts](../frontend/src/lib/shortcuts.ts); existing custom bindings are preserved when new actions are introduced.

### Terminal rendering

Under **Settings → Terminal → Terminal and editor → Monospace font → Custom**, enter the family name of a font installed on this computer, for example `JetBrainsMono Nerd Font Mono`. Nerd Font Mono families provide fixed-width icons for prompts such as Powerlevel10k. The preference applies to terminals, editors and the settings preview, persists locally and travels with UI settings backups. All presets and custom-font fallbacks provide explicit local CJK fonts when the selected font lacks Chinese glyphs, retaining the chosen Latin monospace font. The platform fallback chains live in [appearance.ts](../frontend/src/features/settings/appearance.ts); the app does not download fonts. Font changes preserve open sessions and editor drafts/history.

**Settings → Terminal → Terminal and editor** provides separate **Local terminal renderer** and **Terminal renderer** controls. Local terminals default to WebGL; SSH/container terminals default to basic rendering. The [appearance defaults](../frontend/src/features/settings/appearance.ts) define these preferences; [TerminalView](../frontend/src/features/terminal/TerminalView.tsx) selects the applicable one. WebGL loads on demand. Hiding a terminal retains its renderer, with inactive renderers eligible for eviction under the [shared retention policy](../frontend/src/features/terminal/webglRenderer.ts). Closing the terminal releases it. Initialization failure or context loss reports an error and restores basic rendering.

The pinned xterm version supports synchronized output (DEC 2026), allowing participating TUIs to finish a screen update before it becomes visible. Parsing acknowledgements continue during synchronized output. Applications that do not send synchronized updates still require workload-specific flicker checks. Rendering evidence and platform gaps belong in the [verification ledger](#local-terminal-workspaces-and-tui-verification-2026-11-10).

### Docker containers

In a connected SSH workspace, select **Docker containers** in the title bar. Select it again or choose **SSH workspace** to return to your terminals. Filter by name, image, Compose project or ID prefix and combine the search with a state filter. **Not running** includes every state other than `running`, including paused and restarting. Press Escape in the search field to clear the text.

Filtering can hide the selected container from the list while its details and actions stay available. Verify the host and container in **Overview** before acting. Use **Copy container ID** to copy the full ID. The other tabs show **Logs**, **Terminal**, and **Mounts and ports**. Compose labels group existing containers for browsing.

The SSH server must allow Unix socket forwarding and the login user must already have socket permissions. **Connection settings** applies a custom/rootless socket explicitly. Saved SSH connections retain it in local [connection preferences](../internal/store/preferences.go); a temporary connection keeps the change for that SSH instance. Connection preferences are ordinary local settings, not credential storage. No Docker TCP listener, remote dependency installation, or automatic elevation is needed.

**Overview** includes health checks and their recent output, exit status, OOM and restart count. While the selected running container’s overview is visible, TermQuay samples CPU, memory including cache and cumulative network and disk I/O. A zero reading can reflect an [incomplete sample](#incomplete-docker-samples). Logs load when their page opens and share the bounded log viewer, filtering Worker, copy and scroll controls. **Follow** rereads a recent window and does not guarantee a complete archive. Hidden/minimized/locked pages stop log reads and resource sampling. Switching workspaces preserves selection and read content; disconnect preserves cached content without automatically binding to a new SSH instance.

Container terminals use the shell selector's supported choices, enforced by the [Docker client](../internal/docker/client.go). They remain mounted when selecting other containers or hosts and can be reached from the open-terminal menu. They do not offer host filesystem completion, host tmux management, output logging or snippets. Closing a terminal or its SSH workspace releases the channel. The container process may continue. Confirm the SSH target, container name, full ID and action before start/stop/restart. A completed operation followed by a failed state refresh is reported separately. Canceling a request does not undo a remote state change. Mount actions open host directories; port actions create SSH-workspace-owned local tunnels, which remain manageable after returning to the SSH view. Runtime limits remain in the client and [workspace service](../internal/app/docker.go).

<a id="本机-cli"></a>
## Local CLI

The desktop must be running and unlocked. Enable **Settings → Security → Local CLI** for the same OS user and environment. This switch permits queries and command execution without prompts from the CLI. It starts off and stays local to the device. It does not grant access from a container, WSL or remote development host. Setup, unlock and identity confirmation stay in the desktop.

Run `termquay` from PATH or use the executable's path. On macOS it is inside `.app/Contents/MacOS/termquay`. On Windows use `termquay.exe` and a caller that waits and captures both standard streams and the exit code.

```sh
termquay --version
termquay --help
termquay status --json --no-input
```

Before querying or executing commands, check that the status response has no `error`, `data.running=true`, `data.compatible=true`, `data.enabled=true` and `data.locked=false`. A disabled or locked desktop can return exit code zero. While locked, it reports `enabled=false` regardless of the saved setting. Open the desktop to initialize or unlock storage if the response reports `storage_unavailable`.

Use `connection list` for saved metadata and `workspace list` for SSH instances known to the desktop backend. Match `id`, `connection_id`, `target` and `state`. Temporary connections have an empty `connection_id`. Use the exact ID of a connected workspace and look it up again after reconnecting. Substitute absolute paths on that host, using a known text file for `file read`.

```sh
termquay workspace list --json --no-input
termquay file list --workspace '<exact-workspace-id>' --path '<absolute-remote-directory>' --json --no-input
termquay file read --workspace '<exact-workspace-id>' --path '<absolute-remote-text-file>' --json --no-input
```

Use `termquay --help` to discover catalog, service, port, and container queries and `termquay <command> --help` for arguments. Repository definitions are in [CLI help](../internal/cli/help.go) and the [IPC protocol](../internal/localapi/protocol.go).

Queries use the remote account's permissions. Check errors, encoding, versions, warnings and truncation. The [CLI directory scan](../internal/app/cli_directory.go) sorts the entries it collected. If `data.truncated` is true, a missing name may be outside that subset. The CLI has no next-page argument. An oversized IPC response fails with `response_too_large`. Files and results may contain sensitive text.

Container queries take their own `--socket` argument; omitting it uses the default in [CLI help](../internal/cli/help.go), independently of the Docker tool's saved connection preference. For rootless Docker, pass the intended socket explicitly. AI container tools likewise take a separate `socket` argument in their [tool definitions](../internal/app/ai_tools.go).

`exec` can modify the remote system. Review the script and target before running it.

```sh
termquay exec --help
termquay exec --workspace '<exact-workspace-id>' --script-file '<local-script-path>' --timeout 30s --json --no-input
```

Exec runs in a separate non-PTY session without the interactive terminal's directory or environment. The default is `sh -s`. Use `--shell powershell` for Windows. The desktop checks the interpreter before execution. Use `--script-file <path>` or `--script-file -` for multiline scripts.

For a batch, replace `--workspace` with `--workspaces '<id1>,<id2>'` and provide both `--shell` and `--json`. The CLI executes sequentially, writes one JSON line per attempted target and stops at the first error. Earlier targets may already have changed.

Check the process exit code, response `error` including `remote_state_unknown`, and `data.result.exit_code`, `error` and `truncated`. JSON includes bounded `stdout_base64` and `stderr_base64` on text decoding failure. A timeout, cancellation or disconnect may leave the remote command running. Verify its state before taking further action. See the [distributed skill](../skills/termquay/SKILL.md) for agent use and the [IPC contract](architecture.md#local-cli-boundary) for authorization and cancellation.

<a id="真实-ssh-与-webdav"></a>
## Optional real services

Community contributions do not require maintainer servers. Unit tests/local protocol services work without SSH/WebDAV credentials. Do not access someone else's server or add credentials merely to avoid a skipped test.

Real tests opt in through securely injected process settings. Never put real values in Git, screenshots or shell history:

| Suite | Configuration |
| --- | --- |
| Password suites matching `TestSG1*`, excluding `TestSG1Workflow*` | `SSH_MCP_SERVER_SG1_HOST`, `SSH_MCP_SERVER_SG1_PORT`, `SSH_MCP_SERVER_SG1_USERNAME`, `SSH_MCP_SERVER_SG1_PASSWORD`, `TERMQUAY_TEST_HOST_FINGERPRINT` |
| [`TestRealFileOperations`](../internal/app/files_workflow_integration_test.go) | `TERMQUAY_TEST_FILES_HOST`, `TERMQUAY_TEST_FILES_PORT`, `TERMQUAY_TEST_FILES_USERNAME`, `TERMQUAY_TEST_FILES_PASSWORD`, `TERMQUAY_TEST_HOST_FINGERPRINT`; creates and cleans an isolated `/tmp/termquay-files-*` tree |
| [`TestRealWindowsSSH`](../internal/app/windows_ssh_integration_test.go) | Set `TERMQUAY_WINDOWS_TEST_HOST`, `TERMQUAY_WINDOWS_TEST_PORT`, `TERMQUAY_WINDOWS_TEST_USER`, `TERMQUAY_WINDOWS_TEST_KEY` (test key path) and `TERMQUAY_WINDOWS_TEST_FINGERPRINT`. Requires Windows OpenSSH, PowerShell, CIM and writable local storage under the remote account's TEMP directory. |
| [`TestSG1Workflow*`](../internal/app/ssh_workflow_integration_test.go) | Host, port, username and verified fingerprint above, plus `TERMQUAY_TEST_PRIVATE_KEY_PATH` pointing to an unencrypted test private key; no password required |
| [`TestRealWebDAV`](../internal/backup/webdav_test.go) | `TERMQUAY_WEBDAV_URL`, `TERMQUAY_WEBDAV_USERNAME`, `TERMQUAY_WEBDAV_PASSWORD`, `TERMQUAY_WEBDAV_DIRECTORY` for an existing isolated writable collection; creates and cleans a unique child collection |

Independently verify the target fingerprint. File tests create and clean their own `termquay-*` directories in the remote temporary directory. Do not change system, SSH, services or business files or install remote tools. Some workflow cases require existing sudo, tmux and Docker socket permissions. The jump test needs TCP forwarding and loopback access to the configured SSH port on the test host. Follow [remote-operation boundaries](../AGENTS.md#credentials-and-remote-operations).

```sh
go test -count=1 -v ./internal/app ./internal/ssh ./internal/files ./internal/monitor -run '^TestSG1' -skip '^TestSG1Workflow'
go test -count=1 -v -timeout=10m ./internal/app -run '^TestSG1Workflow'
go test -count=1 -v ./internal/backup -run '^TestRealWebDAV$'
go test -count=1 -v ./internal/app -run '^TestRealWindowsSSH$'
go test -count=1 -v ./internal/app -run '^TestRealFileOperations$'
go test -count=1 -v ./internal/app -run '^TestSavedConnectionFileEditing$'
```

Run the password and private-key selections with their respective settings. Use `-race` where supported. The [saved-connection file test](../internal/app/files_integration_test.go) uses `TERMQUAY_TEST_SAVED_CONNECTION`, `TERMQUAY_TEST_HOST_FINGERPRINT` and the system vault. It cannot unlock master-password storage. Ordinary `go test` package selections also include configured real-service tests. Missing settings cause skips, which must be reported separately from passes.

### Known SSH test deadline failures

The [historical SSH run](development.zh-CN.md#ssh-verification-2026-11-05) recorded deadline failures in `TestSG1Transfers` and `TestSG1Forwarding`. Their internal context and I/O deadlines remain in [transfer_test.go](../internal/app/transfer_test.go) and [forward_test.go](../internal/ssh/forward_test.go). Increasing `go test -timeout` does not extend those internal deadlines. Temporary overlays passed the recorded scenarios with longer deadlines; they do not establish that the unmodified tests pass on that link. The ledger contains no later passing result for these unmodified tests. A follow-up needs the same verified target, measured link conditions and cleanup of the run's staging files before deciding whether the deadlines or application behavior need correction.

<a id="已有验收记录与缺口"></a>
<a id="重连修复与验证缺口"></a>
<a id="内置-ai-验收2026-11-06"></a>
<a id="windows-ssh-ai-适配验收2026-11-09"></a>
## Verification and known gaps

Report unit tests, local protocol integration, browser substitutes, native desktop, real SSH, real RDP and real WebDAV separately. A browser substitute, local SSH fixture or cross-build cannot establish native/real-remote acceptance.

Historical evidence and unresolved gaps remain in the [Chinese acceptance ledger](development.zh-CN.md#已有验收记录与缺口), including [AI acceptance](development.zh-CN.md#内置-ai-验收2026-11-06) and [Windows SSH AI adaptation](development.zh-CN.md#windows-ssh-ai-适配验收2026-11-09). Platform input/IME, RDP clipboard/concurrency, native menus/dialogs, real multi-hop reconnect, provider behavior and sustained application-wide resource measurements need environment-specific evidence. Do not present historical results as current checks.

### 1.8.2 candidate verification (2026-12-29)

The [candidate build](https://github.com/Sanjeever/termquay/actions/runs/52532856847) at `08119be` produced all three archives. Their SHA-256 checksums and top-level entries matched. On macOS 27.2.1 arm64, the universal bundle passed strict signature verification, both plist version checks, CLI version and help. Its window opened and closed with isolated locked storage. The CLI reported a running 1.8.2 process awaiting unlock.

Wails 3.0.0 replaced a temporary copy of the public 1.8.1 bundle with the candidate. A test launcher checked the executable version. An injected launch failure restored 1.8.1 and an unwritable installation directory preserved it. Both recovered bundles passed signature verification. Local tests covered interrupted and canceled downloads, digest mismatch, replacement failure, SSH authentication, independent terminals, RDP transport and unsaved draft protection. Live SSH, RDP, WebDAV, native Windows and Linux desktop interaction and Intel Mac execution were outside this check.

The [first Windows CI job](https://github.com/Sanjeever/termquay/actions/runs/52532856900/job/162530526149) and [retry](https://github.com/Sanjeever/termquay/actions/runs/52532856900/job/162539055978) timed out in `TestAIRunContinuesBeyond32Tools`. The test now checks progress between model requests and still requires 41 requests and 40 successful tool results.

### Incomplete Docker samples

The [resource contract](architecture.md#product-and-technology-boundaries) requires unknown readings to stay distinct from zero. For a timestamped response containing `"memory_stats": {}`, the [Go decoder](../internal/docker/stats.go) assigns the missing `usage` field its integer zero value and returns a non-null memory reading. The [overview](../frontend/src/features/docker/ContainerResources.tsx) displays `0 B`. Missing network counters and a block I/O list without a matching read or write entry can also produce zero totals.

This finding comes from source inspection at `3ff9296`. The frequency of these responses on real Docker engines is unknown. Regression coverage should distinguish omitted fields, partial totals and explicit zeros from decoding through display.

### 1.7.0 workbench verification (2026-12-23)

On macOS 27.2.1 arm64, the workbench through `8e4bbf3` passed 109 Playwright tests using installed Chrome. Two Windows font checks skipped. The tests exercised sidebar switching and keyboard focus at 1440 and 760 CSS pixels, terminal identity, unsaved edits, Markdown resizing, snippet review and assistant input. They used simulated Wails calls and streams.

With the 1.7.0 version resources, the release audit, formatting, frontend lint, TypeScript, five script tests, 160 frontend tests, Go tests and vet passed with Node 26.13.1, pnpm 11.20.0 and Go 1.26.10. Five frontend tests skipped. Native GUI interaction, live SSH, RDP and WebDAV sessions and end-to-end desktop updates require separate platform checks.

### 1.6.1 workbench verification (2026-12-23)

On Windows amd64, the changes through `94b34ef` passed TypeScript, frontend lint, formatting and documentation checks with Node 26.15.0 and pnpm 11.20.0. Local SSH and model-stream fixtures with Go 1.27.5 covered manual approval, automatic execution and questions that still require an answer. Chromium fixtures covered the SSH toolbar, forwarding in both languages, Docker layout at 750 and 1280 CSS pixels, assistant mode reset on reconnect and scroll tracking during streamed replies and resize.

These checks used simulated Wails calls and local protocol peers. Native WebView interaction, live providers, remote SSH and Docker, RDP, WebDAV and desktop upgrades remain unverified for this patch.

### 1.6.0 workbench verification (2026-12-22)

On macOS arm64 with Go 1.26.10 and pnpm 11.20.0, the 1.6.0 tree through `11aa2b9` passed `pnpm verify` with the synchronized release resources. Five script tests, 160 frontend tests and 101 Chromium tests passed. Five shell cases and two Windows font cases skipped on this host. Local fixtures covered SSH approvals and invalidation, same-session paste, file conflicts, transfer cancellation, encrypted recovery and RDP bridge verification. Loopback SSE tests ran a tool round trip through Eino for Chat Completions, Responses and Messages. The Wails updater tests used temporary bundles, simulated launchers and injected failures to cover download failure, checksum mismatch, replacement denial and recovery on launch failure.

The terminal fixture ran in headless Chromium 156.0.8078.4 at 1280 × 820 against local Vite servers with the DOM renderer and a substituted WebSocket. After one warm-up per revision, three fresh contexts each received 40 keystrokes. Comparing `8a72cee` with the 1.6.0 terminal code at `745803c`, median navigation through input focus and font readiness was 235.7 and 237.4 ms. Median idle task time over 1.5 seconds was 32.0 and 25.1 ms. Used JS heap was 25.32 and 23.76 MiB, falling to 1.18 MiB in each case after navigation away and forced collection. Median per-run p95 from Playwright key dispatch to the input frame was 2.23 and 2.28 ms. This short sample excludes native WebView processes, remote latency and paint time.

Isolated UI checks also covered English and Simplified Chinese, both themes, reduced motion and 900 × 600. Live provider, real RDP, real SSH through the application, remote WebDAV, physical keyboard and native window behavior still require separate verification.

The [manual candidate at `abb5036`](https://github.com/Sanjeever/termquay/actions/runs/51094478001) passed all three builds and archive checksums. In disposable directories, the Wails 3.0.0 updater replaced the official macOS 1.5.0 bundle with the candidate. A test launcher checked the installed CLI version. Injecting launch failure restored 1.5.0. A read-only installation directory left 1.5.0 intact. All three resulting bundles passed strict signature verification. A separate canceled partial download left no staging files. These checks used the CLI entry point and a simulated launcher failure. They did not open desktop windows. The [independent CI job](https://github.com/Sanjeever/termquay/actions/runs/51094439339) lacked a macOS runner and the candidate's CLI help omitted the Security category.

### Release 1.4.12 verification (2026-12-09)

Candidate `053f1b3` passed the three-platform CI matrix and the Linux race suite. Local SFTP tests covered shared-directory staging, cross-filesystem rejection, direct save truncation and revision conflicts. Chromium fixtures verified upload mode selection and the direct save confirmation with substituted Wails and SSH calls. [CI](https://github.com/Sanjeever/termquay/actions/runs/48254941681)

The Windows amd64 executable built with Go 1.26.10 reported 1.4.12 in its file resources and CLI. The local build started with isolated application and WebView data and answered the CLI status request. The downloaded Windows candidate executable also reported 1.4.12. Real remote write behavior, native editor interaction and in-app upgrade behavior remain unverified.

All three candidate archives matched their `SHA256SUMS` and contained the expected application entry points. The tag workflow published the same commit as the latest stable version. GitHub's published archive digests matched the downloaded public `SHA256SUMS`, and the public notes matched the repository's bilingual release log. [Candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/48254945735) · [Tag workflow](https://github.com/Sanjeever/termquay/actions/runs/48256541070) · [Public release](https://github.com/Sanjeever/termquay/releases/tag/v1.4.12)

### Release 1.4.11 verification (2026-11-28)

Candidate `b769aec` passed version consistency, the license audit, `pnpm check` and `pnpm verify` on macOS 27.2.1 / arm64 with Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. The frontend suite passed 153 tests with 5 skips. Chromium passed 92 tests with 2 skips.

In the first Linux CI attempt, `TestAIRunContinuesBeyond32Tools` timed out waiting for the AI run to finish during `go test -race ./...`. The focused race test passed three times on macOS. The CI rerun passed the full Linux race suite and completed the three-platform checks for the same commit. [First Linux attempt](https://github.com/Sanjeever/termquay/actions/runs/46156162626/job/141013258995) · [CI rerun](https://github.com/Sanjeever/termquay/actions/runs/46156162626/attempts/2)

The candidate and tag workflows built the same commit. The tag workflow published v1.4.11 as the latest stable release on 2026-11-28 UTC. Its public notes matched the bilingual version log. [Candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/46156163880) · [Tag workflow](https://github.com/Sanjeever/termquay/actions/runs/46157383757) · [Public release](https://github.com/Sanjeever/termquay/releases/tag/v1.4.11)

All three downloaded archives from each workflow matched their `SHA256SUMS`, expected top-level structure and target architectures. All four public downloads also matched GitHub's recorded digests. Both universal macOS bundles passed strict signature-integrity checks with ad-hoc signatures. Their plist version fields and executables reported 1.4.11, and both passed the CLI smoke suite on arm64.

The Chromium fixtures substitute Wails calls and SSH streams. Native workbench interaction, real SSH/RDP/WebDAV and in-app upgrade acceptance remain open for this release.

### Release 1.4.9 verification (2026-11-22)

Candidate `83eca4f` passed version consistency, the license audit and local `pnpm verify` on macOS 26.6.2 / arm64 with Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. The frontend suite passed 149 tests with 5 skips. Chromium passed 85 regressions with 2 Windows font cases skipped. The focused keyboard confirmation check passed three repetitions. See [Quick Input multiline confirmation](#ssh-quick-input-multiline-confirmation) for the browser and local PTY evidence.

The [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/45022171761), [candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/45022172485) and [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/45022937426) passed at the same commit. The tag workflow published [v1.4.9](https://github.com/Sanjeever/termquay/releases/tag/v1.4.9) on 2026-11-22 UTC. The public notes matched the bilingual version log. The three downloaded public archives matched `SHA256SUMS`, and all four downloaded assets matched GitHub's recorded digests. The candidate and public archives had the expected top-level structure and platform architectures. The universal macOS bundle passed strict signature-integrity checks with an ad-hoc signature, reported 1.4.9 in both plist fields and the executable, and ran CLI help on arm64.

The browser fixture substitutes SSH streams. Native desktop workbench interaction, Quick Input over real SSH and in-app upgrades remain outside this verification record.

### SSH Quick Input multiline confirmation

At `cfae33a`, confirming a multiline Quick Input draft could emit bare carriage returns when bracketed paste was inactive. A shell could submit part of the draft during insertion. The pinned xterm paste API wraps those carriage returns only while bracketed paste is active. Quick Input now checks the mode at confirmation and retains the draft if the mode is unavailable. See the [insertion path](../frontend/src/features/terminal/TerminalView.tsx).

The [Quick Input regression](../frontend/e2e/workflow.spec.ts) checks that a mode change after the preview opens blocks insertion without writing input and retains the draft. With bracketed paste enabled, it checks that keyboard confirmation sends the complete paste frame and that Enter must be pressed again after focus returns to the terminal. The browser test substitutes the SSH stream. A separate local PTY check on macOS 26.6.2 / arm64 with zsh 5.9 sent the same frame structure and confirmed that both lines ran only after a separate Enter.

### Documentation audit (2026-11-17)

Review at `f778f4b` checked documentation, comments, CLI examples and the distributed skill against source and test assertions. Commits `e31aa71`, `f59c3f8` and `a536742` establish the catalog column, directory selection and pane layout changes. A parser-based Markdown link and anchor check and `git diff --check` passed on macOS 26.6.2 / arm64 with Node 26.11.0 and pnpm 11.20.0. The [SSH deadline failures](#known-ssh-test-deadline-failures) remained open. Builds and runtime tests belong to the separate release record below.

### Release 1.4.8 verification (2026-11-17)

Version consistency and the license audit passed during release preparation from `cff3d13` on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. The [release log](releases/1.4.8.md) covers changes since `v1.4.7`.

Local `pnpm verify` passed formatting, frontend lint/production build with TypeScript compilation, Go vet/package tests, 5 script checks, 148 frontend tests and 79 Chromium regressions. Five shell-availability cases and two Windows-font browser cases skipped under their existing guards. Real-service opt-ins were removed from the verification process; no real SSH/RDP/WebDAV or saved-connection operations were performed. Existing frontend chunk-size and macOS linker warnings remain. The browser suite substitutes native calls/streams and does not establish native desktop behavior. Repository-owned Markdown links/anchors and `git diff --check` also passed.

The [candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/44101996412), [CI](https://github.com/Sanjeever/termquay/actions/runs/44101965668) and [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/44106733219) succeeded at `c8da183`. The tag workflow published [v1.4.8](https://github.com/Sanjeever/termquay/releases/tag/v1.4.8) on 2026-11-17 UTC. The public notes match the version log. The downloaded `SHA256SUMS` matches GitHub's recorded digest, and the three archive digests recorded by GitHub match their checksum entries. This comparison used GitHub's archive metadata. The native workbench, physical input/IME, real services, old-to-new desktop upgrades and sustained application/WebView resource usage still require separate evidence.

### Connection headers and auxiliary task panels (2026-11-17)

Source through `cf104ea` was checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/production build, Go vet/package tests, 5 script checks, 148 frontend tests and 79 Chromium regressions. Five shell-availability cases and two Windows-font browser cases skipped under their existing guards. Existing frontend chunk-size and macOS linker warnings remain.

Browser coverage substitutes Wails calls and terminal streams. It checks single-line English/Chinese protocol headers at three widths and 100–200% CSS zoom, file-tool task containment and manual global task access, closing the tool with a running task record without issuing cancellation, forwarding sidebar placement without reducing terminal height, retained terminal/form instances, monitor exclusivity, narrow-drawer Escape/focus return and automatic presets starting exactly once while the panel is hidden. English/light and Chinese/dark forwarding screenshots were visually reviewed. These checks do not establish native WebView behavior or real SSH forwarding/transfer acceptance; no real-remote or native-desktop run was repeated for this presentation change.

### Remote file operations and compact SSH panes (2026-11-17)

Source through `a536742` was checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/production build, Go vet/package tests, 5 script checks, 148 frontend tests and 77 Chromium regressions. Three Bash-hook and two PowerShell cases skipped under their availability guards; two Windows-font browser cases skipped on macOS. Targeted Go race checks passed for deletion, exclusive file creation, paste plans, layout validation and portable accent settings. Regenerating bindings reproduced the expected split-direction field. Existing macOS linker and frontend chunk-size warnings remain.

Browser coverage uses substituted Wails/stream boundaries. It checks host-only address copying without selecting a connection, branch refresh without reading root, double-click file opening, editor-above-terminal placement and terminal/editor instance preservation across orientation changes. The resulting component screenshot was visually reviewed. Local SFTP tests cover dot directory entries, empty/nonempty deletion, source/destination changes, same-directory naming, explicit overwrite, unsupported entries, cancelled previews, type conflicts and read-only writes.

The opt-in `TestRealFileOperations` passed against the explicitly authorized `sqyl` Ubuntu 22.04 target through the application's SSH/SFTP stack with a separately probed fingerprint. It created and cleaned its own `/tmp/termquay-files-*` tree and verified exclusive creation, editing, same-server directory copying including empty directories, empty/nonempty deletion and symlink isolation. Credentials were injected into the test process rather than stored. This run does not establish cross-host copying, native clipboard/WebView behavior, Windows/Linux desktop behavior or RDP/WebDAV acceptance.

### Release 1.4.7 verification (2026-11-12)

Release preparation started from `385a489` on Windows 11 / amd64, Go 1.26.10, Node 22.17.0 and pnpm 11.20.0. The bilingual version log covers changes since `v1.4.6`; the version tool synchronized platform resources. Version consistency and the dependency/license release audit passed. The [dependency review](../build/licenses/review.json) records the WebGL patch and lockfile digest changes; dependency versions and other resolutions remain unchanged.

On Windows 11 build 26100, local `pnpm verify` passed formatting, frontend lint and production build, Go vet/package tests, 5 script checks, 144 frontend tests and all 68 Chromium regressions. Three Bash-hook tests were skipped by their shell-availability guard. The frontend build retained its existing chunk-size warning. Browser checks used substituted Wails calls and streams; Go package results included cached results and do not establish real SSH/RDP/WebDAV acceptance. The installed WebGL dependency's MIT license matched the collected original byte for byte.

Candidate commit `ef03cec` passed the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/43146046142) after rerunning its Linux dependency-installation failure. The failed runner could not connect to the kernel.org Ubuntu mirror over IPv4 and had no IPv6 route; the rerun passed without source changes. All three downloaded candidate archives matched `SHA256SUMS`, expected top-level structure and target architectures. Windows executable/resource versions and both macOS plist fields reported 1.4.7; the macOS executable contained x86_64 and arm64. Windows CLI version, root/exec help, redirected standard streams and unavailable-desktop status passed. Its executable had no Authenticode signature.

The same candidate passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/43146039566), including Linux race detection, native builds, binding consistency and CLI smoke checks. The quality job passed formatting, frontend lint, TypeScript and 66 Chromium regressions, with two Windows font checks skipped on Linux. Its first two attempts failed during Ubuntu mirror access before browser tests; the third attempt passed without source changes. These infrastructure failures and the candidate's failed first attempt do not count as successful verification runs.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/43147323166) passed every job and published [v1.4.7](https://github.com/Sanjeever/termquay/releases/tag/v1.4.7) as the latest stable Release on 2026-11-12 (Asia/Shanghai), pointing to the same candidate commit. The public body matched the repository version log, and the four expected assets were uploaded. The downloaded public `SHA256SUMS` matched GitHub's recorded SHA-256; each archive's GitHub-recorded upload digest matched its checksum entry. Direct public-CDN archive downloads stalled and were stopped, so that transfer does not establish complete archive downloads from the public URL.

This release verification did not repeat native GUI startup/workbench interactions, physical fractional-DPI rendering, real SSH/RDP/WebDAV or old-to-new desktop upgrade acceptance. macOS/Linux artifacts were inspected as files on Windows, not executed locally; macOS signature integrity was not checked on this host. Historical native and browser evidence above retains its original scope.

### Fractional DPI terminal glyph alignment (2026-11-12)

On Windows Chromium at DPR 1.25, a 32-row WebGL terminal produced an 833-pixel backing canvas for an 832-pixel cell grid. Normalizing row positions by row count distributed the extra pixel across the grid, moving glyphs off pixel boundaries. The WebGL dependency patch now normalizes glyph positions and sizes against the actual backing dimensions while preserving integer cell coordinates. Identical Chinese text at rows 1, 11 and 21 differed before the correction and produced identical, nonempty GPU pixel samples afterward.

All six terminal-rendering browser checks passed, covering this pixel regression, Windows font selection, retained terminal instances, backing-size changes and synchronized output. Physical fractional-DPI rendering in the native WebView remained unverified.

### Chinese terminal font fallback verification (2026-11-12)

Font fix `4f67f69` was checked on the Windows host described in [local terminal interaction verification](#local-terminal-interaction-verification-2026-11-12). Cascadia, Consolas and JetBrains presets previously ended at generic `monospace` without an explicit CJK family. A local Chromium font probe selected NSimSun for their Chinese text; the English-language terminal fixtures selected Noto Sans SC. Font selection therefore depended on the browser's implicit fallback rather than the application's font chain.

Formatting, frontend lint, TypeScript and all 13 appearance/provider tests passed. Both corrected Windows glyph-selection regressions failed their requested CJK-font assertions before the fix, then passed after it. All 5 terminal-rendering browser checks and the separate editor font/theme/language preservation regression passed. The glyph checks use actual DOM font styles or captured WebGL glyph-rasterization font strings, Chromium's reported platform glyph fonts and substituted Wails calls/streams. They confirm Microsoft YaHei UI for Chinese, retained Latin monospace fonts and the same live terminal node across the three presets. These checks require the installed Windows font and skip other platforms.

A separate dark WebGL check with 16 px text at emulated DPR 1.25 showed a 1550×838 drawing buffer matching the GPU viewport without page overflow. Physical monitors and native WebViews require separate verification.

### Local terminal interaction verification (2026-11-12)

Changes `e3e2530`–`18d9b72` were checked on Windows 11 build 26100 / amd64, Go 1.26.10, Node 22.17.0, pnpm 11.20.0 and PowerShell 7.6.9. The final `pnpm verify` passed formatting, frontend lint and production build, Go vet/package tests, 5 script checks, 144 frontend tests and all 65 pinned Chromium regressions. Three existing Bash-hook tests were skipped by their shell-availability guard. The final bilingual setup wording separately passed formatting, lint, TypeScript and both i18n script checks. The production build reported a chunk larger than 500 kB; no dependency or lockfile changes were introduced.

Browser coverage used the actual React/xterm/WebGL components with substituted native calls and streams. It covered the compact single-pane toolbar, discoverable retained sessions, duplicate-label numbering, reported background attention, all six layouts, explicit directional splits, presets that never launch processes, empty panes, failed creation, close/cancel, retained instances, resizing, pane exchange, maximize/restore, language changes and input focus after layout selection. PowerShell coverage checked script insertion without automatic execution, confirmed command recording, native completion and cancellation of a draft shell choice. Existing IME, ConPTY key encoding, clipboard, file-link, history-scroll and renderer regressions also passed. A separate visual inspection covered dark single-pane and three-session grid views at 1280×800 and 900×650 without page overflow; the regression suite also covered 760×650.

Script tests executed installed PowerShell and Windows PowerShell without user profiles, using isolated temporary directories. They checked escaped Unicode/special-character paths, strict-mode prompts, preserved failure/native-exit-code state, repeated setup and upgrading directory-only hooks to command integration. The real Windows ConPTY test ran the production integration script through the same Go PTY library, with an isolated working directory and synthetic cursor-position responses. It checked interactive PSReadLine command input, Unicode directory changes, command records and success/failure markers. It did not exercise a native WebView or the full desktop startup flow.

An earlier concurrent diagnostic run timed out in the existing custom-font component regression; it passed in the final sequential aggregate run. The six-layout browser trace separately showed about 24 seconds spent navigating through cold Vite compilation, exhausting that long scenario's original 30-second budget. Its budget is now 60 seconds, with all interaction assertions retained and retries disabled.

Open verification covers native desktop paint/input latency, physical IME, clipboard-image attachments, multi-monitor DPI transitions, WSL behavior, macOS/Linux native interaction, real remote services and sustained application/WebView resource use.

### Release 1.4.6 verification (2026-11-11)

Release preparation started from `3f3213c` on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. The version log covers changes since `v1.4.5`; the version tool synchronized platform resources, and version consistency and the dependency/license release audit passed. Both README entry points, architecture/development guides, contributor instructions and the preceding terminal verification record were reviewed against the release diff. No dependency, CLI, protocol or backup-format change is part of this release preparation.

The initial aggregate check passed formatting, frontend lint/build, Go vet/package tests, 5 script tests and 137 frontend tests, with three Bash-hook cases skipped by their shell-availability guard. Its Chromium suite passed 60 cases and failed the directory-setup cancellation regression. The unchanged regression then failed all three isolated repetitions: Ctrl+C was sent before the closing dialog released focus. The test now waits for dialog removal and terminal focus before keyboard input, and verifies the transmitted interrupt. All three corrected repetitions passed without changing product behavior.

After the test correction, local `pnpm verify` passed formatting, frontend lint/build and TypeScript compilation, Go vet/package tests, 5 script tests, 137 frontend tests and all 61 Chromium regressions. The same three Bash-hook cases remained skipped. Existing macOS SDK/deployment-target linker and frontend bundle-size warnings remain.

Initial candidate commit `872f479` was packaged locally with formal-release linker flags into `bin/termquay.app`. The executable contains x86_64 and arm64, both plist version fields report 1.4.6, and strict signature-integrity verification passed with an ad-hoc signature. The CLI smoke suite passed version, help, redirected standard streams and unavailable-desktop status checks on the arm64 host. Generated bindings and Go module files remained unchanged. These CLI checks do not establish GUI behavior or execution on x86_64.

The initial [CI](https://github.com/Sanjeever/termquay/actions/runs/43048736184) and [candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/43048737522) were cancelled after Linux dependency installation stalled. CI logs confirm repeated DNS failures for `azure.archive.ubuntu.com` in both native and browser dependency installation; Windows CI and Windows/macOS candidate builds had passed. The downloaded Windows candidate contained one amd64 executable. The downloaded macOS candidate passed universal-architecture, signature-integrity and executable-version checks on the arm64 host. The workflows now select the official HTTPS Ubuntu archive through the hosted runner's APT mirror list. Workflow YAML, shell syntax and repository formatting checks passed locally; this configuration change requires fresh hosted runs.

The second [CI](https://github.com/Sanjeever/termquay/actions/runs/43050199056) at `348498a` was cancelled to inspect the continuing installation stall. Its Linux and quality job logs also confirmed DNS failures for `archive.ubuntu.com`; the official-archive change did not resolve the hosted environment problem. The second [candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/43050204739) was cancelled as well. The final configuration selects the kernel.org Ubuntu mirror, checks its DNS resolution before installation and makes package-index errors fatal. Ubuntu archive signing-key verification remains in force.

Final candidate `6bbac2f` passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/43051485716), including all 140 frontend tests on each platform, Linux race detection and all 61 Chromium regressions, and the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/43051489423). This confirms native and browser dependency installation through the selected mirror on those hosted runs. All three downloaded candidate archives matched `SHA256SUMS` and had the expected executable or `.app` root. File-format inspection identified Windows amd64, Linux amd64 and macOS x86_64/arm64. The macOS candidate passed strict signature-integrity verification, reported 1.4.6 in both plist fields and its executable, and ran CLI help on the local arm64 host.

The same candidate was rebuilt locally with formal-release linker flags. The resulting universal `bin/termquay.app` passed both plist-version checks, strict signature-integrity verification and the native arm64 CLI smoke suite; bindings and Go module files remained unchanged. Both checked macOS packages use ad-hoc signatures, without Developer ID authentication or notarization.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/43052904989) succeeded and published [v1.4.6](https://github.com/Sanjeever/termquay/releases/tag/v1.4.6) as the latest stable Release on 2026-11-12 (Asia/Shanghai). Its tag points to the same candidate commit. All three downloaded public archives matched the published `SHA256SUMS`, expected top-level structure and target architectures. The public macOS package passed strict signature-integrity verification with an ad-hoc signature, both plist-version checks, executable version and CLI help on the arm64 host. The public Release body exactly matched the repository version log, and its four assets comprised the three platform archives and checksum file.

Current release checks do not establish native workbench interaction, physical input/IME, real SSH/RDP/WebDAV or model-provider behavior, actual external-editor activation, old-to-new desktop upgrade or sustained resource acceptance. Earlier dated native and browser evidence remains separate.

### Release 1.4.5 verification (2026-11-11)

The documentation audit started at `cd6c4f5`. It checked both README entry points, architecture/development guides, AGENTS.md, affected comments, CLI help/examples and the distributed Agent skill against manifests, tasks, schemas, direct callers and effective tests. README comparisons now link to operational guidance; CLI argument details stay in executable help. The audit corrected tool-rail placement, clarified Windows CGO prerequisites, distinguished SFTP module versions from protocol versions, and separated terminal-application clipboard handling from TermQuay's local CLI. Identity, backpressure, recovery and the explicit unbounded ordinary-directory exception retain their design rationale. The [historical SSH deadline failures](#known-ssh-test-deadline-failures) remain unresolved; this audit did not rerun those real-server cases or change their contracts.

On Windows 11 build 26100 / amd64, Go 1.26.10, Node 22.17.0 and pnpm 11.20.0, the initial `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script tests, 129 frontend tests and 52 Chromium regressions. Three frontend tests were skipped by platform conditions. Real-service opt-ins were removed from the check process; real SSH/WebDAV and saved-connection integration were not exercised. A separate TypeScript check passed.

The preceding [CI run at cd6c4f5](https://github.com/Sanjeever/termquay/actions/runs/42952805989) failed two test fixtures. The narrow Chinese workspace assertion sampled a translated panel during its entrance animation; it now polls the same geometry bound rather than accepting greater overlap. The Windows PowerShell Unicode case returned the expected output but exited nonzero after 20.34 seconds, exceeding its 15-second test context. That timing is consistent with process-startup pressure, but the old failure omitted context/stderr evidence. The local-process fixture now allows one minute and includes both in failures; production command deadlines and exit/output assertions are unchanged. All native PowerShell cases passed locally before and after this adjustment. After the fixture changes, formatting, frontend lint and TypeScript checks passed; both language variants of the geometry regression passed three consecutive runs each.

Candidate commit `33d5125` passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/42973651512), including Linux race detection, and the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/42973670788). All three downloaded candidate archives matched `SHA256SUMS` and had the expected executable or `.app` root. File-format inspection identified Windows amd64, Linux amd64 and both x86_64/arm64 in the macOS executable. The macOS plist version fields and Windows executable/resource versions were 1.4.5. Windows CLI help for the root, exec and container commands passed through redirected standard streams with explicit process waiting. The Windows executable had no Authenticode signature. macOS/Linux programs were inspected as files on Windows, not executed.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/42974608647) succeeded and published [v1.4.5](https://github.com/Sanjeever/termquay/releases/tag/v1.4.5) as the latest stable Release on 2026-11-11. Its tag points to the same candidate commit. All three downloaded public archives matched the published `SHA256SUMS` and expected top-level structure. Public binary architecture inspection, macOS plist versions, Windows resource/executable versions and Windows CLI help checks also passed. The Release body matched the repository version log. The public Windows executable was unsigned; macOS signature integrity and macOS/Linux execution were not checked on this Windows host.

The final Markdown structure check covered 108 files and 681 local links/heading anchors without errors, excluding original third-party license texts. These checks do not establish native workbench, physical input/IME, real SSH/RDP/WebDAV, desktop upgrade or sustained resource acceptance. Earlier dated native evidence remains separate.

### Terminal defaults reset correction

<a id="known-settings-reset-defect"></a>
Source inspection at `efa0a1c` found that selecting basic rendering for local terminals, then choosing **Restore defaults** under **Terminal and editor**, retained that selection instead of restoring the WebGL default. Commit `be8115c` added the independent preference without extending the [reset handler](../frontend/src/features/settings/AppearanceSettings.tsx). The handler now restores both renderer preferences from [appearance.ts](../frontend/src/features/settings/appearance.ts). The [component regression](../frontend/src/features/settings/AppearanceProvider.test.tsx) failed before the correction and passed afterward, including persistence across remounts and retention of unrelated appearance settings. This fixes the omission without changing the renderer defaults.

### Release 1.4.4 verification (2026-11-10)

Runtime fixes at `e9046cb` were checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script checks, 123 frontend tests and 37 pinned Chromium regressions. A separate `pnpm check` passed. Existing macOS SDK/deployment-target and duplicate Objective-C linker warnings remain. The version resources and bilingual release log passed the version tool; the dependency/license release audit passed without changing dependency inputs.

Both new regressions failed against the preceding implementation before passing with the fixes. The settings test exercises the actual appearance provider and reset action, persisted renderer preferences, remounting and retention of unrelated appearance preferences. The file-tree browser test uses the actual component with demo directory data and substituted Wails calls. It covers English/light and Chinese/dark views at 220, 300 and 420 pixels, Space selection, select-all and clearing selection. The empty toolbar previously reserved 44 pixels, leaving a 52-pixel gap below the path bar; after correction, the toolbar takes no space and the remaining list inset is 8 pixels. Screenshots were inspected at 300 pixels in English/light and 220 pixels in Chinese/dark, including the selected-action state without horizontal overflow.

The earlier Windows CI run at `bdab488` [timed out](https://github.com/Sanjeever/termquay/actions/runs/42771611792) in the console-key fixture's `ClosePseudoConsole` cleanup after closing its output reader. The [fixture](../internal/app/local_terminal_windows_test.go) now keeps draining output until console teardown completes, following the [Windows pseudoconsole lifecycle](https://learn.microsoft.com/en-us/windows/console/creating-a-pseudoconsole-session#ending-the-pseudoconsole-session). All four key-record assertions remain enabled. Windows amd64 test cross-compilation passed on the macOS host; that establishes compilation, not Windows execution. The first candidate/CI runs at `79a4d6a` were canceled to include this correction before release.

Candidate and tag commit `c94db86` passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/42843734971), including Linux race detection and the Windows ConPTY key-record fixture, and the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/42843753240). All three downloaded candidate archives matched `SHA256SUMS` and had the expected top-level executable or `.app`. The macOS candidate contained x86_64/arm64, passed strict signature-integrity verification, reported 1.4.4 in its plist and executable, and ran CLI help on the local arm64 host.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/42846576573) succeeded and published [v1.4.4](https://github.com/Sanjeever/termquay/releases/tag/v1.4.4) as the latest stable Release on 2026-11-10. All three downloaded public archives matched the published `SHA256SUMS` and expected top-level structure. The public macOS package also contained both architectures and passed strict signature-integrity, version and CLI-help checks on the local arm64 host. Its signature was ad-hoc, without Developer ID authentication; x86_64 execution and native GUI behavior were not checked. The public Release body exactly matched the repository version log.

These checks do not establish native WebView, physical keyboard/IME, real SSH/RDP/WebDAV, old-to-new desktop upgrades or sustained resource behavior for these fixes. Earlier native terminal evidence remains in its separate dated records. Both README entry points, architecture/development guides, AGENTS.md, affected callers, comments, examples, CLI help and the distributed skill were checked for documentation impact. Usage guidance and the prior defect record were updated; service/model signatures, generated bindings and translation keys did not change.

### Workbench workflow and resource verification (2026-11-10)

Changes `81cc0d9`–`9adbf08` were checked on macOS 26.6.2 / arm64, Mac16,10 with 16 GiB RAM and 10 logical CPUs, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. Formatting, frontend lint, TypeScript, the production frontend build, Go vet and Go package tests passed. Script/frontend suites passed 5 script checks and 122 frontend tests. The full pinned Chromium suite passed 36 regressions at `1b30c1a`; all 6 workflow regressions also passed with the subsequent table-width fix. The later response-fixture timing correction passed 6 workflow component tests, its editor browser regression and formatting/lint/TypeScript checks. These commands ran individually rather than through a new aggregate `pnpm verify` invocation. Existing macOS SDK/deployment-target and duplicate Objective-C linker warnings remain.

Browser checks mounted actual React/editor/monitoring components with substituted Wails boundaries. They covered bilingual narrow monitoring, live local/remote/dynamic forwarding-route updates, retained dual-pane paths/selections across tabs and language changes, cross-host copy arguments and selected differences, disconnected endpoints without local fallback, and the actual App tools menu/tab/transfer-panel lifecycle. Editor checks covered ordinary Save without commands, explicit save-before-validation, missing/failed validation, separate reload confirmation followed by health checks, and owner closure preventing late validation. Browser layout was inspected at 620, 760 and 1280 pixels. This does not prove real SSH/SFTP or native remote operations.

A separate native diagnostic used production assets built at `1b30c1a` in the actual workbench and macOS WKWebView. Temporary startup and framework copies selected session storage, a separate CLI endpoint, a nonpersistent WebKit data store, a hidden 1280×820 window and a Bash wrapper without user profiles. Runtime services, Wails Streams, Go PTYs and xterm/WebGL remained real. A 20 ms diagnostic command-file poll remained active; an optional 20 ms JavaScript heartbeat kept the hidden view awake during the active-output sample. No framework/module-cache or product source was changed by this harness. These differences prevent treating it as normal foreground desktop acceptance.

The resource sample followed the application PID and the GPU, Networking and WebContent processes created with it. RSS below is their sum in MiB, excluding local shell/sleep processes; shared pages can be counted more than once, so this is not private physical footprint. Samples were five seconds apart. CPU estimates use cumulative CPU-time differences, include diagnostic overhead and use 100% for one logical CPU.

| Phase | Observed span | RSS first / last / peak | Mean / maximum interval CPU |
| --- | --- | --- | --- |
| Empty connection center | 30.2 s | 320.0 / 320.3 / 320.3 MiB | 3.4% / 4.0% |
| Four PTYs emitting output, heartbeat off | 60.4 s | 397.4 / 324.0 / 446.1 MiB | 10.7% / 51.2% |
| Continued four-PTY output, heartbeat on | 60.4 s | 345.4 / 362.5 / 362.5 MiB | 63.8% / 69.9% |
| After closing the workspace, heartbeat off | 30.2 s | 382.1 / 382.0 / 382.1 MiB | 2.3% / 3.6% |

Each of four shells ran 1,000 batches of 100 numbered lines with a requested 50 ms pause per batch. All four completion titles and final numbered lines were observed after roughly 145.5–145.9 seconds; the run included hidden-view throttling and a later heartbeat change, so it is not a throughput benchmark. Four WebGL instances produced eight canvas elements, with 80×24 terminal geometry and bounded 5,024-line buffers. No operation alerts appeared. Before this load, 50 sequential inputs through xterm's input API, the real PTY and the output title parser measured P50 10 ms, P95 15 ms and maximum 19 ms. After the load, all four terminals responded to an interrupt followed by another command; the title round trips took 4–5 ms. These measure injected input to parsed output, not physical keyboard or paint latency, and do not establish latency under sustained load.

After confirmed workspace closure, backend local-terminal count fell from four to zero, terminal/canvas elements disappeared and the sampled goroutine count returned from approximately 34–36 to 18, compared with 17 before opening terminals. Go heap allocation was approximately 3.8 MiB immediately after closure. RSS stayed above its initial value during the 30-second observation; neither a leak verdict nor long-duration memory stability follows from this run. The native workbench also opened the new file-transfer tab, browsed the isolated test directory through the real local browsing API in both panes, retained its component when switching tabs, closed the tool while retaining the transfer panel, and showed no page overflow or operation alerts. No remote files were copied by this native check.

Windows/Linux native WebViews, foreground paint/input latency, physical IME/clipboard, long-duration resource stability, real SSH/SFTP cross-host transfer, real RDP/WebDAV and upgrade flows remain unverified for this change. No performance improvement over the parent commit is claimed. README entries, architecture/development documents in both languages, contributor instructions, affected translations, direct callers, CLI help/examples and the distributed Agent skill were reviewed for documentation impact; CLI/protocol/default/backup contracts and generated bindings did not change.

### Release 1.4.3 verification (2026-11-10)

Candidate and tag commit `b8e0967` passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/42746293453), including Linux race detection, and the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/42746296250). On macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0, local `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script tests, 114 frontend tests and 8 Chromium regressions. TypeScript checking, targeted portable-settings tests, version synchronization and the release audit also passed. Existing macOS SDK/deployment-target linker warnings remain.

The first candidate at `8e2915e` failed the WezTerm preset regression on Linux and Windows because Control+Shift+W normalized to a reserved combination. The added platform regression reproduced both failures on the local host before the fix. `b8e0967` aligns frontend and portable-settings validation for the close action while retaining duplicate and reserved-combination rejection. Bilingual shortcut guidance and related README, architecture, contributor, CLI/example and distributed-skill entry points were checked; their intended behavior remains accurate.

All three downloaded candidate archives matched `SHA256SUMS` and had the expected top-level executable or `.app`. The macOS candidate contained x86_64/arm64, passed strict signature-integrity verification, reported 1.4.3 in its plist and executable, and ran CLI help on the local arm64 host. Its signature was ad-hoc, without Developer ID authentication. This release check did not repeat native GUI, real SSH/RDP/WebDAV, old-to-new desktop upgrade or sustained resource acceptance. Earlier native local-terminal evidence is recorded separately below; Chromium platform styles do not establish native WebView behavior.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/42747390194) succeeded and published [v1.4.3](https://github.com/Sanjeever/termquay/releases/tag/v1.4.3) as the latest stable Release on 2026-11-10. All three downloaded public archives matched the published `SHA256SUMS` and expected top-level structure. The public macOS package also passed strict signature-integrity, version and CLI-help checks on the local arm64 host. The public Release body exactly matched the repository version log. The requester received the release link and toolbar-fix confirmation in [issue #1](https://github.com/Sanjeever/termquay/issues/1#issuecomment-6758024118).

### Local program status and file links verification (2026-11-11)

Changes committed as `8bb1ea7` were checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script checks, 137 frontend tests and 61 Chromium regressions. Three existing Bash-hook cases were skipped by their shell-availability guard. Targeted Go tests covered local file existence/type, URL escaping/line positions, PTY ownership, locking, WSL rejection and portable editor validation. Regenerating Wails bindings after the final code commit left no diff. Existing macOS linker and frontend bundle-size warnings remain.

Browser coverage used actual App/local-workspace/xterm components with substituted native calls and terminal streams. It covered status-probe response ordering before device attributes, alternate-screen reports, blocked-state retention on focus, clear/prompt lifecycle, notification transition deduplication, idle versus completed semantics, directory-history resolution, Unicode/wrapped links, explicit unknown-directory selection and live editor preference changes. English/light at 1000×650 and Chinese/dark at 760×650 two-pane views were visually inspected without page overflow. The directory-setup cancellation regression that failed during the preceding review passed in this aggregate run; no targeted fix or native acceptance is claimed for that earlier failure.

Live Codex/Claude Code state production, native WKWebView/Windows/Linux input and rendering, physical file picking, system notification permission/activation, actual editor URL-handler launch and line positioning, WSL mapping and sustained resource behavior remain unverified. The browser capture endpoint is not a real editor. README entries, both architecture/development guides, contributor rules, translations, CLI help/examples and the distributed skill were reviewed; CLI operations, dependencies, version and backup format did not change.

### Local terminal workspaces and TUI verification (2026-11-10)

Changes through `1b9e831` were checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script checks, 116 frontend tests and 30 pinned Chromium regressions. Targeted local-terminal, output relay/coalescer and renderer-preference tests passed with Go race detection. A Windows amd64 production cross-build passed; regenerated bindings left no diff, and the dependency/license input check passed. Existing macOS SDK/deployment-target linker warnings remain.

Browser coverage used actual React/xterm/WebGL with substituted native calls/streams. It checked all six layouts, drag/keyboard pane exchange, divider changes, immediate input after focus switching, maximize/restore, hidden-session retention, language switching, close confirmation/cancellation, partial creation failure and late-PTY cleanup. Rendering checks retained canvases across hiding and compared screenshots while a synchronized update was incomplete. Input checks covered opt-in direct bracketed paste, legacy/ConPTY image-shortcut bytes, quoted drop routing/input lock, Ctrl+C, Esc, Tab/Shift+Tab, Ctrl+J, existing IME regressions, history browsing and explicit bell attention. Both light/dark views and a 760×650 four-pane layout were inspected without page overflow.

A final browser visual check reproduced incorrectly scaled/offset text when the physical canvas backing size exceeded the GPU viewport. The device-pixel regression first failed against the unpatched addon, then passed with the [local WebGL patch](../frontend/patches/@xterm__addon-webgl@0.19.0.patch). The regression substitutes doubled device-pixel observations; a separate visual check confirmed a 672×520 backing store and matching viewport after the fix, with correctly positioned text. This does not establish physical multi-monitor DPI transitions on native platforms.

A separate real PTY diagnostic ran npm 11.20.0 against a temporary local file dependency with offline, script-free installation and an isolated cache. It observed cursor positioning, line erasure and the replacement Braille glyph in separate reads, sometimes microseconds apart, without synchronized-output markers. The relay regression verifies that adjacent erase/replacement writes reach xterm together while preserving bounded buffers, byte identity, read errors and parsing acknowledgements.

A temporary production-built native fixture mounted the same local-workspace/terminal components in a hidden macOS WKWebView. A Go startup overlay selected session storage and a temporary shell wrapper without user shell profiles; real Wails calls/Streams, Go PTYs and the output relay remained in use. Go-driven test ticks kept the hidden fixture active. It checked four WebGL contexts, Unicode input through a real shell, title reports, synchronized-update byte flow, successful isolated npm installation with parsed spinner glyphs, 8,000 lines across four PTYs, retained instances/canvases across all layouts and hiding, and Ctrl+C followed by responsive input. Codex CLI 0.167.0 and Claude Code 2.1.322 startup interfaces were observed without submitting model turns. No terminal operation errors were reported.

The hidden native run did not capture npm spinner paint frames, so its successful installation does not establish foreground animation quality. Foreground desktop animation, physical IME input, actual clipboard-image attachments, native file dragging, system notification permission/activation, Windows/Linux native WebViews and sustained application/WebView resource measurements remain acceptance gaps. The native fixture's entry point/storage/scheduler differed from normal desktop startup; it is not full-workbench or model-provider acceptance. These changes do not restart local processes during layout recovery.

### Local terminal workflow verification (2026-11-10)

Runtime changes through `81a3c93` were checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. `pnpm verify` passed formatting, frontend lint/build, Go vet/package tests, 5 script tests, 111 frontend tests and 8 Chromium regressions. The targeted local-terminal/portable-settings race tests and Windows amd64 production cross-build passed. Regenerating bindings left no diff. Real SSH/WebDAV settings were excluded from the aggregate run; their absence is not remote acceptance. Existing macOS SDK/deployment-target linker warnings remain.

Native checks used production frontend assets and the actual local PTY stack. Temporary Go overlays isolated business storage, and a temporary process environment isolated the CLI endpoint. Coverage included the visible launcher, native directory picker, directory-based labels, `cd` followed by directory inheritance without OSC reports, the WezTerm preset, native clipboard copy/paste, multiline confirmation and close/quit confirmation with cancel. Codex CLI 0.167.0 and Claude Code 2.1.318 rendered in separate local tabs; Unicode/multiline paste and modified Enter were exercised without treating model-answer quality as terminal acceptance. The final `81a3c93` native build separately confirmed that the terminal regains focus after paste-dialog removal.

The rapid-confirmation browser regression failed with duplicate input when single-use paste consumption was removed, then passed after restoring it. It checks actual xterm bracketed input and focus through substituted clipboard/stream boundaries. Native tests separately exposed WebKit clipboard permission failure, which was corrected using the existing Wails clipboard API. Windows/Linux native WebViews, WSL directory behavior, physical IME composition, clipboard images and sustained resource measurements remain unverified for this change. Local layout restoration still does not restart processes.

### Quality-tool integration verification (2026-11-10)

The formatting baseline is `50c4c0b` and Hook/lifecycle changes are `47382e7`. These source changes and the quality configuration/browser fixtures committed with this record were checked on macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0. The aggregate `pnpm verify` passed formatting, Oxlint, the TypeScript/production frontend build, Go vet, 5 script tests, 103 frontend tests, Go package tests and 7 Chromium regressions. An offline frozen-lockfile install and the release audit passed. Temporary unused-variable and formatting probes returned nonzero through the public check commands and the Go formatter; the probes were removed. Existing macOS SDK/deployment-target linker warnings remain.

The browser suite used the pinned Playwright package's Chromium revision and substituted Wails HTTP calls. It checked macOS/Windows/Linux header styles at two widths, zero/one/many workspaces, overflow and mouse/keyboard activation; editor checks retained the real CodeMirror instance, document, selection and undo history across language/theme/font changes. Platform styling in Chromium does not establish native WebView behavior, window dragging, real SSH/RDP/WebDAV/model-provider or upgrade acceptance. The new remote CI job has not run for these local commits. No version bump, tag, publication or remote settings change was performed.

The [dependency review](../build/licenses/review.json) compares the original lockfile at `53cb7cb`: all 588 existing package records and 588 snapshots, production resolutions, Go audit inputs and the RDP patch are unchanged. New records are development-only toolchains and platform bindings. Both README entry points, architecture/development guides, contributor instructions, comments, examples, CLI help and the distributed skill were reviewed for affected instructions; the canonical quality guide and Chinese entry point were updated.

### Custom font verification for 1.4.2 (2026-11-09)

The font fix is `b7e61ee`. On macOS 26.6.2 / arm64, Node 26.11.0 and pnpm 11.20.0, `pnpm test` passed 5 script tests and 103 frontend tests across 28 files. TypeScript checking, the production frontend build, version synchronization and release audit passed. Regression coverage checks legacy preferences, custom-family serialization/escaping, existing presets, persistence, reset and preservation of the actual CodeMirror instance, draft, selection and undo history during font changes. Both README entry points, architecture/development guides, AGENTS.md, comments, CLI help/examples and the distributed skill were checked for affected guidance; both usage guides now describe custom fonts.

The release candidate also updates Go's portable UI validator to accept custom fonts and reject non-string family values. `go test ./internal/app -run '^TestPortable' -count=1` passed with Go 1.26.10 on the same host, covering legacy/language preferences and custom font values. The existing macOS SDK/deployment-target linker warnings remain. No Go service/model signatures changed, so bindings are unchanged.

A Chromium browser harness mounted the real appearance provider, settings and xterm terminal, with Wails calls substituted at the boundary and fixed terminal output. The locally installed `FiraCode Nerd Font Mono` rendered prompt/icon glyphs, updated the terminal and preview font, retained the terminal DOM node during font changes and restored the preference after reloading. This is browser rendering evidence, not a live shell or native WebView check. Native three-platform font rendering, real Powerlevel10k sessions, old-to-new desktop upgrades and sustained resource behavior remain unverified for this patch.

Candidate and tag commit `e3cb45e` passed [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/42646313853), including Linux race detection, and the [manual candidate workflow](https://github.com/Sanjeever/termquay/actions/runs/42646316551). All three downloaded candidate archives matched `SHA256SUMS` and had the expected top-level executable or `.app`. On the local arm64 host, the macOS candidate contained x86_64/arm64, passed strict signature-integrity verification, reported 1.4.2 in its plist and executable, and ran CLI help successfully. This does not establish GUI behavior or execution on x86_64.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/42648552501) published [v1.4.2](https://github.com/Sanjeever/termquay/releases/tag/v1.4.2). All three downloaded public archives matched the published `SHA256SUMS` and expected top-level structure. The Release body matched the version log. [Issue #1](https://github.com/Sanjeever/termquay/issues/1#issuecomment-6744568791) records the reported font issue and the setup steps.

### Documentation audit and 1.4.1 candidate verification (2026-11-09)

The candidate is `51dcbf2`. The audit compared README entries, architecture/usage guides, contributor instructions, configuration comments, CLI help/examples and the distributed skill against implementation, configuration, tests and history. It corrected stale transfer-removal and editor-action guidance, consolidated operational recipes/code navigation and preserved design rationale and historical evidence. Local checks covered 104 Markdown files outside vendored license texts, 551 local links/anchors and syntax checks for 15 shell examples. The [dependency review](../build/licenses/review.json) records the development-only lockfile delta and unchanged production resolutions.

On macOS 26.6.2 / arm64, Go 1.26.10, Node 26.11.0 and pnpm 11.20.0, `pnpm test` passed 5 script tests and 101 frontend tests across 28 files; `pnpm check` and `go test -race ./...` passed. Existing macOS SDK/deployment-target linker warnings remain. The [three-platform CI](https://github.com/Sanjeever/termquay/actions/runs/42637140057) and [manual candidate build](https://github.com/Sanjeever/termquay/actions/runs/42637138768) succeeded for the same commit, including generated-binding consistency and native CLI smoke checks. All three downloaded candidate archives matched `SHA256SUMS` and had the expected top-level program or `.app`. The macOS candidate contained x86_64/arm64, reported version 1.4.1 in its plist and executable, passed strict signature-integrity verification, and ran CLI help on the local arm64 host. Its signature was ad-hoc, without Developer ID authentication.

The [tag workflow](https://github.com/Sanjeever/termquay/actions/runs/42638513293) succeeded and marked [v1.4.1](https://github.com/Sanjeever/termquay/releases/tag/v1.4.1) as the latest stable Release at publication. All three downloaded public archives matched the published `SHA256SUMS` and expected top-level structure; the Release body matched the repository version log.

These checks add no native desktop interaction, real SSH/Docker/RDP/WebDAV/model-provider, old-to-new application upgrade or sustained resource acceptance. The macOS CLI checks do not establish GUI behavior or execution on both architectures.

### Frontend test migration verification (2026-11-09)

Changes through `e136b91` were checked on macOS / arm64 with Node 26.11.0, pnpm 11.20.0 and Vitest 5.1.0. `pnpm test` passed 5 Node script tests and 95 frontend tests across 27 files, including 23 new component/Hook cases. TypeScript checking, the production frontend build and offline frozen-lockfile installation passed. A filtered watch run entered its waiting state and exited cleanly; an invalid project filter returned a nonzero exit code through the root test command.

Coverage includes pending saves, later edits and format changes, repeated submission, error/retry behavior, stale session responses, reload confirmation, cancelled sudo authorization, unsaved-workspace close protection, native close-event coordination, local persistence failure, connection form validation/partial failure and quick-connect parsing. Language tests retain the actual CodeMirror instance, document, selection and undo/redo history, selected tab and pending save. The stale-save rejection regression failed before the session guard in `889ffb6` and passed after the fix.

Wails service/native-event calls use test doubles. jsdom supplies no real layout; these checks do not establish native WebView, real SSH/RDP/WebDAV, Windows/Linux behavior or sustained resource performance. No remote operations or native desktop acceptance checks were performed for this migration.

### Workbench UI verification (2026-11-09)

UI changes through `edd70a0` were checked on macOS / arm64 with Node 26.11.0, pnpm 11.20.0 and Chromium 156.0.8078.80. `pnpm test` passed 77 tests, including recovery action selection, duplicate file labels, complete workspace-switcher results and POSIX/Windows transfer grouping. The TypeScript check and production frontend build passed.

Browser checks used the actual React views with isolated demo data or temporary Wails request/stream substitutes. Coverage included protocol/environment/search filters and clearing empty results; save state, line-ending edits and undo; retained editor DOM/content on language changes; 200-pixel file navigation; distinguishing duplicate file tabs; and a fixed switcher with 20 workspaces and arrow-key selection. Monitoring/AI switching and narrow/wide transitions retained the AI input element and its unsent draft. Transfer checks covered batch summaries, collapsed finished entries, visible running/failed entries, separate resume/cleanup confirmations and the corresponding action arguments. Injected save conflicts, encoding failures and local download failures verified targeted recovery and preservation of both draft and error context. Light/dark themes and 760×650, 900×650 and 1280×820 viewports were inspected; the checked narrow layouts had no page overflow.

These checks do not establish native WebView input, native zoom, OS clipboard/dialog behavior, real SSH/RDP/WebDAV behavior or sustained resource performance. No remote server operations were performed for this UI change.

### Docker workspace verification (2026-11-09)

Docker runtime changes through `0d0dac4` were checked on Windows 11 build 26100 / amd64, Go 1.26.10, Node 22.17.0 and local pnpm 12.16.1. The declared toolchain and lockfile were unchanged. `pnpm --dir frontend test` passed all 72 tests, the TypeScript check and production build passed, and `go test ./internal/docker ./internal/store ./internal/app` passed. Bindings were regenerated for the socket preference API. Preference regression coverage checks connection isolation, preservation across unrelated preference writes, reset and invalid/non-SSH targets.

Browser substitutes exercised automatic container reads, filtering and empty results, socket save arguments, container switching, filtered logs and forwarding a log source, confirmation before mutation with exact host/socket/container arguments, successful mutation followed by refresh failure, stale detail response rejection, stopping hidden-page polling, disconnect cache retention and disabled actions, terminal DOM retention across selection/language changes, and a 760×650 layout without horizontal overflow. The actual workbench tools menu, tool tab selection/keyboard navigation and closing were also exercised. The settings update at `d91510c` passed a TypeScript check and browser inspection confirming all 11 navigation icons have distinct SVG paths.

The shell selector follow-up at `a8d11d0` passed the TypeScript check and a browser check selecting `/bin/bash`, verifying that exact argument in the terminal creation request and observing no missing-option warnings.

Wails responses and container terminal creation were synthetic in the browser. No real Docker/SSH connection, native WebView, native terminal stream, macOS/Linux UI, or sustained resource measurement was verified for this change. Backend package tests and browser state checks do not establish those scenarios.

### Localization verification (2026-11-09)

Runtime changes through `3d19d0f` were checked on Windows 11 build 26100 / amd64, Go 1.26.10, Node 22.17.0 and WebView2 157.0.4341.42. Dependency installation used the declared pnpm 11.20.0; later validation commands used the locally available pnpm 12.16.1 without changing the manifest or lockfile policy.

| Layer | Actual coverage | Limits |
| --- | --- | --- |
| Automated | 72 frontend tests, including an English-host-language run; TypeScript check and production build; `go test ./...` with 304 test cases passing and 24 skipped; `go vet ./internal/...`; regenerated bindings unchanged on repeat | Skips include missing real-service settings and Windows/POSIX-only fixtures. `-race` could not start because CGO is disabled; no C compiler was available. |
| Browser substitutes | English first-storage setup, password unlock failure, retained error translation, settings in both languages, component dismiss/select accessibility labels, 900×600 layout without horizontal overflow, editor DOM/content/undo continuity | Wails responses were substitutes; this does not establish remote or native integration. |
| Windows native WebView | Production frontend with temporary Go overlays isolating app data, WebView profile and CLI pipe; real password-vault failure/success, application lock failure/success, English retained across process restart, demo editor identity/content/caret/undo and open search query retained on language change | Demo editor content is in memory. The overlay used a disposable test password and did not read saved connections or credentials. |
| Windows native file dialog | Recording picker title was `Open terminal recording`, confirmed using Windows UI Automation, then canceled | Operating-system-owned controls use the OS language. macOS menu updates and other platform dialogs were not exercised. |

No real SSH, RDP, WebDAV or model-provider verification was performed for this change. Language switching during live remote transfers/tasks, other native WebViews, IME/screen readers and sustained application-wide resource behavior remain unverified. Backend error/identity/conflict/restore/cancellation regression tests and stable owner/effect dependencies provide separate evidence; they do not replace those real scenarios. Test processes were closed and their data stayed outside the repository. A [Chinese summary](development.zh-CN.md#中英文界面验收2026-11-09) links to this record.

<a id="构建与本地打包"></a>
## Build and local packaging

```sh
pnpm build
pnpm package
```

Builds go to `bin/`. Consult [platform tasks](../build): macOS packaging uses local ad-hoc signing; Windows NSIS needs `makensis`; MSIX/Linux formats need their tools. These documented workflows do not authorize publishing or signed distribution. Full tasks can run `go mod tidy` and regenerate bindings; inspect the diff and preserve build customizations. The [Chinese resource guide](development.zh-CN.md#构建与本地打包) retains detailed icon procedures.

<a id="版本与发布"></a>
## Versions and releases

[frontend/package.json](../frontend/package.json) is the application version source; [scripts/version.mjs](../scripts/version.mjs) synchronizes platform resources. Database, backup and layout versions evolve independently.

Release operations require authorization. Before a bump, write `docs/releases/<version>.md` from the changes since the previous tag, English first and Chinese second in the same file. Commit the log with the version resources and preserve published logs/public versions. Run these commands in a sh-compatible shell, substituting the intended version:

```sh
next_version='<next-version>'
pnpm --dir frontend bump "$next_version"
node scripts/version.mjs check "v$next_version"
node scripts/release-check.mjs
```

The version tool validates the release log and resource structures before writing files; it does not commit or tag. Its accepted version format and synchronized resource list live in [scripts/version.mjs](../scripts/version.mjs), with regression coverage in the script suite. The release audit rejects registered pending items, changed audited dependency inputs and missing/empty WASM license files. Update the collected materials and review after dependency or patch changes; do not bypass a failed audit. A change confined to development dependencies still changes the audited lockfile: compare production resolutions and patch settings against the previous reviewed version and record that evidence before refreshing the input digest.

### Candidate and public release

Commit the candidate on `main`, push it, and manually dispatch the release workflow at that commit's branch. Confirm the run's `headSha` matches the candidate; dispatching a branch that has moved checks another commit. The manual run creates a `release-bundle` artifact with platform archives and `SHA256SUMS`, without publishing a Release:

```sh
git push origin main
gh workflow run release.yml --ref main
```

[CI](../.github/workflows/ci.yml) defines the check matrix. [The release workflow](../.github/workflows/release.yml) defines runners, architectures, artifact names and release flags. Candidate archives contain one top-level executable or `.app`, matching [the update provider](../internal/update/provider.go) and updater unpacking requirements. Candidates are formal builds and can check the currently public stable release. Keep [task inputs](../build/Taskfile.yml) current when adding source directories or Wails include resources so builds do not scan dependency links recursively.

Check candidate startup, system integration, core connections, unsaved-file exit protection and upgrade from an older program. Cover download failure/cancellation, checksum mismatch, unwritable installation directories and replacement failure. Record the candidate commit, environment, coverage and outstanding platform/service gaps in the [verification ledger](#verification-and-known-gaps). Native builds and test doubles do not establish desktop or real-remote acceptance.

After the candidate checks and audit, create an annotated tag for the same checked commit already on remote `main`, then push it:

```sh
candidate_commit='<verified-candidate-commit>'
git tag -a "v$next_version" "$candidate_commit" -m "Release v$next_version"
git push origin "v$next_version"
```

Tag runs repeat version, ancestry, tests and audit checks, build every target and assemble checksums before publishing. Release notes come directly from the version log; the update UI reuses that body. The workflow can complete an unpublished draft and rejects overwriting a public version. A green manual run proves candidate assembly; completion also requires a successful tag run and a public Release with all expected archives and checksums.

### Signing and license collection

Release linker flags are defined in the workflow. Ordinary local production builds retain the development marker and do not check/install updates. Windows archives currently have no Authenticode distribution signature. macOS uses ad-hoc signing unless the release signing settings are configured. For Developer ID signing, notarization and stapling, the workflow requires GitHub Secrets `MACOS_CERTIFICATE` (Base64 p12), `MACOS_CERTIFICATE_PASSWORD`, `MACOS_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_APP_PASSWORD`. Keep their values outside the repository/logs. Checksums establish integrity; signing/authenticity is separate.

After production frontend dependency changes, export license metadata to an OS-appropriate temporary path and collect original texts:

```sh
license_metadata='<absolute-temporary-file-path>'
pnpm --dir frontend licenses list --prod --json > "$license_metadata"
node scripts/licenses.mjs "$license_metadata"
```

The collector removes installation paths and reports missing materials. Collection does not complete the audit: reconcile Go modules, prebuilt JavaScript/WASM provenance, actual distributed artifacts and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) with the [review record](../build/licenses/review.json).

<a id="应用检查与安装更新"></a>
### Application updates

**Settings → General → About** shows the version, build commit, update state, release notes and licenses. Formal builds check after startup and periodically when automatic checking is enabled; settings stay local. A new version marks the settings entry without automatically downloading or restarting. After reviewing its notes, explicitly download and choose **Restart and update**. Cancellation of exit returns to the current application; unsaved files and persistence failures must be handled before updater handoff.

The project/platform/version and SHA-256 entry must match. Installation and parent directories must be writable; use the installer or manual replacement for managed locations. Binary replacement/recovery does not roll back data migrations. Scheduling and state live in [update.go](../internal/app/update.go); invariants are in [Releases and updates](architecture.md#releases-and-updates). The [Chinese update guide](development.zh-CN.md#应用检查与安装更新) retains the historical Windows helper verification and remaining native acceptance gaps.
