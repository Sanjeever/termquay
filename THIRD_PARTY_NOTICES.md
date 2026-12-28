# 第三方依赖声明

TermQuay 采用 Apache-2.0。各依赖保留其原有许可证、版权与声明。

- [go.mod](go.mod)、[go.sum](go.sum) 固定 Go 依赖版本。[Go 收集清单](build/licenses/go/modules.json) 记录收集时 macOS、Windows 与 Linux 的依赖解析结果，目录内保存相应模块附带的许可证、NOTICE 和版权文件。
- Go 工具链原始许可证保存在 `build/licenses/go/Go/LICENSE`。
- The [SSH assistant](internal/ai/agent.go) uses [Eino ADK](build/licenses/go/github.com/cloudwego/eino/v0.9.24/LICENSE-APACHE) under Apache-2.0 and [jsonschema](build/licenses/go/github.com/eino-contrib/jsonschema/v1.0.3/COPYING) under MIT. The Go inventory includes Sonic, its loader and the original notices for bundled code in Sonic.
- [前端锁文件](frontend/pnpm-lock.yaml) 固定前端依赖。[前端收集清单](build/licenses/frontend/packages.json) 记录收集时的生产依赖元数据，目录内保存包附带的许可文件。以下按用途说明许可，具体版本以锁文件和收集清单分别核对。
- Wails、React、Radix UI、xterm.js 和 CodeMirror 采用 MIT。界面组件基于 [shadcn/ui](https://github.com/shadcn-ui/ui) 源码定制，保留 [MIT 许可](build/licenses/shadcn-ui/LICENSE.md)。Lucide 图标包含 ISC 和 MIT 许可，Geist 和 Geist Mono 字体采用 SIL OFL 1.1，class-variance-authority 采用 Apache-2.0。各包原文见前端许可目录。
- 离线界面本地化使用 `i18next` 和 `react-i18next`，包括依赖 `html-parse-stringify`，均采用 MIT。许可原文保存在 `build/licenses/frontend/`。
- 终端搜索与链接使用 `@xterm/addon-search`、`@xterm/addon-web-links`，均采用 MIT；许可原文随包保存在前端许可目录。
- 终端 Unicode 11 宽度与可选 WebGL 渲染使用 `@xterm/addon-unicode11`、`@xterm/addon-webgl`，采用 MIT；许可原文随包保存在前端许可目录。
- 本地 [addon-webgl 补丁](frontend/patches/@xterm__addon-webgl@0.19.0.patch) 在画布像素尺寸变化时同步 GPU 视口、uniform 状态和单元格缓存。pnpm 将补丁应用到源码和两种分发模块格式。包版本与 MIT 许可原文保持原样。
- 快速连接使用 `github.com/google/shlex` 解析引号与词法，采用 Apache-2.0；不执行解析内容。许可原文保存在 Go 许可目录。
- AI 模型流使用 `github.com/tmaxmax/go-sse` 解析 SSE，采用 MIT；许可原文保存在 Go 许可目录。
- 文件冲突对比使用 `@codemirror/merge`，采用 MIT；许可原文保存在前端许可目录。
- SSH 监控图表使用 Apache ECharts（Apache-2.0）及其 Canvas 渲染依赖 zrender（BSD-3-Clause）。ECharts 与 zrender 使用 tslib（0BSD）。许可原文和 ECharts NOTICE 保存在前端许可目录。
- 多语言语法高亮使用 CodeMirror、Lezer 语言包及 `@codemirror/legacy-modes`，采用 MIT。Markdown 预览使用 `react-markdown`、`remark-gfm` 和 `rehype-slug`，采用 MIT。[版本同步工具](scripts/version.mjs)使用前端依赖 `yaml` 解析平台配置，该包采用 ISC。对应许可原文保存在前端许可目录。
- WebP 图片预览使用 `golang.org/x/image`，采用 BSD-3-Clause；LICENSE 与 PATENTS 原文保存在 Go 许可目录。
- 有界目录扫描使用 `github.com/pkg/sftp/v2`，采用 BSD-2-Clause，许可原文保存在 Go 许可目录。采用预发布分页接口的理由及回归要求见 [远端文件契约](docs/architecture.md#远端文件与监控)。
- Windows SSH Agent 命名管道使用 `github.com/Microsoft/go-winio`，采用 MIT；许可原文保存在 Go 许可目录。
- Windows 系统通知经 Wails 使用 `git.sr.ht/~jackmordaunt/go-toast/v2`，采用 `Unlicense OR MIT`；许可原文保存在 Go 许可目录。
- 本地终端使用 `github.com/aymanbagabas/go-pty`（MIT）；其 `github.com/creack/pty`（MIT）和 `github.com/u-root/u-root`（BSD-3-Clause）许可原文保存在 Go 许可目录。
- 文件编码转换使用 `golang.org/x/text`，采用 BSD-3-Clause；LICENSE 与 PATENTS 原文保存在 Go 许可目录。
- 动态转发使用 `github.com/armon/go-socks5`，采用 MIT；SOCKS 协议解析复用该库，许可原文保存在 Go 许可目录。
- Docker 日志流解复用使用 `github.com/moby/moby/api/pkg/stdcopy`，采用 Apache-2.0；模块许可原文保存在 Go 许可目录。
- OpenSSH 配置解析使用 `github.com/kevinburke/ssh_config`，采用 MIT；许可原文保存在 Go 许可目录。
- Xshell 与 MobaXterm 的 INI 配置解析使用 `gopkg.in/ini.v1`，采用 Apache-2.0；许可原文保存在 Go 许可目录。
- Iron Remote Desktop 和 RDP 后端采用 `MIT OR Apache-2.0`。已核对 npm 发布来源证明、包摘要及源码标签，固定源码提交见 [核对记录](build/licenses/review.json)。[WASM 材料](build/licenses/wasm/) 保存源码锁文件、Rust normal/build 依赖许可清单和原文、来源证明及制品摘要；清单可能包含未链接的依赖。预构建 JavaScript 使用的 Svelte、UAParser.js、esm-env 和 clsx 材料另保存在该目录。

许可文件收集覆盖生产依赖树，可能包含未进入最终 bundle 的依赖和模块中的额外声明。发行核对覆盖记录中的 Go 与前端锁定依赖、已识别的预构建 JavaScript 和 WASM；可核验来源与输入摘要见 [核对记录](build/licenses/review.json)。

上述清单与许可副本是收集时的材料，不会随依赖升级自动更新。依赖或 WASM 制品变化时，按锁文件、实际分发产物与上游来源核对清单、许可和待办；保留第三方许可原文，不将本文件的包声明概述当作完整审计结果。

macOS 应用包和其他平台安装包分发时，需随包携带本文件、项目 `LICENSE` 与适用的依赖许可原文。

主程序通过 [assets.go](assets.go) 内嵌本文件、项目许可和收集的依赖声明，可在“设置 → 通用 → 关于 → 开源许可”读取。[macOS 打包任务](build/darwin/Taskfile.yml) 另保留资源目录副本。Wails 更新组件使用 `golang.org/x/mod`，采用 BSD-3-Clause，许可原文位于 Go 许可目录。

[use-composed-ref 存档](build/licenses/frontend/use-composed-ref/1.4.0)保留早期依赖的包元数据和 MIT 条款。该包已退出前端锁文件。原发布包声明 MIT，未附独立 LICENSE 文件或版权行。源码提交与条款来源见[核对记录](build/licenses/review.json)。

下方标题是 [发行检查](scripts/release-check.mjs) 的待办入口；标题后留空表示无登记待办，新增事项会阻止标签发布。

## 发行前待办
