# TermQuay

[English](README.md) · [贡献指南](CONTRIBUTING.md)

TermQuay 是面向 SSH、本地终端和 RDP 的开源桌面工作台。可分组管理连接、编辑远端文件和查看 Windows 与 Linux 主机状态，保存连接数量不设商业限制。

支持 macOS、Windows 和 Linux。从 [GitHub Releases](https://github.com/Sanjeever/termquay/releases) 下载对应平台的压缩包；运行前提见 [发行包运行环境](docs/development.zh-CN.md#发行包运行环境)，已记录的验证范围与缺口见 [验收记录](docs/development.zh-CN.md#已有验收记录与缺口)。

本页说明和截图跟随 `main` 分支。已安装版本的变更见[发布日志](docs/releases)。

## 界面语言

在“设置 → 通用 → 外观 → 语言”选择跟随系统、简体中文或 English。两种语言均可离线使用，解锁前也可切换。主题、字体和快捷键见[设置说明](docs/development.zh-CN.md#设置与演示模式)。

<a id="对比其他工具"></a>
<a id="openssh--putty"></a>
<a id="mstsc"></a>
<a id="xshell--securecrt"></a>
<a id="mobaxterm"></a>
<a id="finalshell"></a>
<a id="xterminal--motty"></a>
## 当前能力

- [连接管理](docs/development.zh-CN.md#连接与工作区)：分组与筛选、配置导入、加密凭据与主密码保护。
- [SSH 与本地终端](docs/development.zh-CN.md#ssh-工作区与本地终端)：分屏、固定 SSH 标签、跳板、SOCKS5、端口转发、重连与诊断。
- [文件管理与传输](docs/development.zh-CN.md#远端文件与传输)支持搜索、批量上传下载、查看进度和取消传输。符合条件的单文件传输可手动续传。
- [文件编辑](docs/development.zh-CN.md#文件编辑)：语法高亮、查找替换、多编码、换行符与冲突合并；[文件预览](docs/development.zh-CN.md#文件预览) 支持 Markdown 与常见图片。
- [终端工具](docs/development.zh-CN.md#终端工具与命令片段)：片段与补全、tmux、ANSI 输出日志。
- [Windows 与 Linux 监控](docs/development.zh-CN.md#监控与日志查看)支持查看 CPU、内存、网络、磁盘读写和存储容量。
- [Docker 容器](docs/development.zh-CN.md#docker-容器)支持通过 SSH 查看容器、打开终端和管理运行状态。
- [SSH 助手](docs/development.zh-CN.md#内置-ai-助手)支持显式引用、当前主机查询、文件修改审查与命令审批。对话内容与工具结果会发送给配置的模型服务，历史记录在本机加密保存。
- [远程桌面](docs/development.zh-CN.md#远程桌面)：内嵌 RDP、SSH 网关与 Windows 系统客户端。
- [工作区恢复](docs/development.zh-CN.md#本地草稿与布局恢复)可找回断开连接的布局和加密文件草稿。
- [加密备份](docs/development.zh-CN.md#备份与恢复)：本地文件与 WebDAV 快照、预览恢复与配置迁移。

操作方式与限制见 [使用说明](docs/development.zh-CN.md#使用说明)，内嵌 RDP 的 TLS 兼容边界见 [RDP 设计说明](docs/architecture.zh-CN.md#内嵌-rdp)。

## CLI 与 Agent Skill

同一程序无参数启动桌面，`termquay --help` 查看 CLI 帮助。访问设置、工作区选择和远端命令用法见 [本机 CLI](docs/development.zh-CN.md#本机-cli)。

[CLI and Agent skill](README.md#cli-and-agent-skill) 提供给外部 Agent 使用的 TermQuay Skill 安装命令。

## 界面预览

点击活动栏图标打开左侧栏，再次点击即可收起。点击标题栏搜索框查找工作区、文件和连接。窗格布局和快捷操作见[使用说明](docs/development.zh-CN.md#使用说明)。以下截图使用中文界面、深色主题和演示数据。

![连接中心，支持分组、协议筛选与延迟探测](docs/images/screenshots/connection-center.png)

![SSH 终端、远端文件树与 Linux 监控](docs/images/screenshots/ssh-workspace.png)

![远端文件编辑器和 SSH 终端并排显示](docs/images/screenshots/remote-file-editor.png)

## 运行与开发

按 [首次运行](docs/development.zh-CN.md#首次运行) 安装依赖并启动桌面。贡献流程见 [CONTRIBUTING.md](CONTRIBUTING.md)，构建、打包和检查入口见 [开发命令](docs/development.md#development-commands)。

## 项目结构与文档

[架构说明](docs/architecture.zh-CN.md) 记录设计约束和取舍，[代码导航](docs/architecture.md#code-navigation) 指向源码和测试，[AGENTS.md](AGENTS.md) 记录仓库内的 Agent 指令。

## 开源许可

项目采用 [Apache License 2.0](LICENSE)。依赖许可原文位于 [build/licenses](build/licenses)，来源、核对范围与发行前待办见 [第三方依赖声明](THIRD_PARTY_NOTICES.md)。
