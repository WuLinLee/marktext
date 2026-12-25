<p align="center">
  <img src="docs/assets/logo-small.png" alt="MarkText Favorites" width="108">
</p>

<h1 align="center">MarkText Favorites</h1>

<p align="center">
  基于 <a href="https://github.com/marktext/marktext">MarkText</a> 的 Windows 中文功能分支<br>
  保留简洁、流畅的 Markdown 写作体验，并补齐长期高频使用所需的收藏、排序和模式切换能力
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/WuLinLee/marktext.svg" alt="MIT License"></a>
  <a href="https://github.com/WuLinLee/marktext/releases/latest"><img src="https://img.shields.io/github/v/release/WuLinLee/marktext.svg?label=最新正式版" alt="最新正式版"></a>
  <a href="https://github.com/WuLinLee/marktext/actions/workflows/favorites-build.yml"><img src="https://github.com/WuLinLee/marktext/actions/workflows/favorites-build.yml/badge.svg?branch=feat%2Fglobal-favorites" alt="Windows 云构建"></a>
  <img src="https://img.shields.io/badge/平台-Windows%20x64-0078D4" alt="Windows x64">
</p>

> 本项目是面向实际使用的独立功能分支，不是 MarkText 上游官方发行版。它不会自动跟随或覆盖上游更新，发布节奏和功能取舍由本仓库独立维护。

## 为什么有这个分支

MarkText 的实时预览、源码模式和简洁界面已经非常好用，但在大量文档之间长期工作时，还缺少一些直接影响效率的能力：

- 不能把常用文件和整个文件夹固定到侧边栏
- 收藏项和普通文件树无法方便地调整顺序
- 普通模式与源码模式之间切换时，光标、选区和滚动位置容易错位
- 一些自动隐藏的界面行为会打断连续操作

MarkText Favorites 在保留原项目核心体验的基础上，集中解决这些问题。目标是让编辑器保持简单，同时把每天都会反复使用的操作做顺手。

## 主要功能

### 文件和文件夹收藏

- 在文件树、已打开文件列表和收藏面板中使用星标直接收藏或取消收藏，不额外占用编辑器快捷键
- 文件和完整文件夹都可以收藏
- 收藏文件夹可以在收藏侧边栏内直接展开，像普通目录一样查看其中的文件
- 收藏条目使用规范化路径去重，同一路径仅因大小写不同不会生成两个收藏
- 收藏列表保存在本机，重新启动 MarkText 后自动恢复
- 收藏不会修改 Markdown 内容，也不会把路径写入文档

### 收藏与文件树排序

- 收藏栏中的文件、文件夹可以拖动排序
- 收藏文件夹内部的条目可以在该文件夹内拖动排序，不会跨出所属文件夹
- 普通文件树中的文件、文件夹可以在同一父目录内拖动排序
- 文件树排序只能在同一层级和同一目录内进行，不会把文件误移到其他目录
- 自定义排序会随本机状态保存，重新打开软件后继续使用

### 普通模式与源码模式连续切换

- 普通模式切换到源码模式时，根据正文光标定位到对应源码行列
- 源码模式切回普通模式时，重新定位到对应段落、标题、表格单元格或选区
- 切换后会把光标所在位置带入可视区域，无需再寻找刚才编辑的位置
- 覆盖普通文本、跨行选区、图片选择、表格矩形选区和带填充空格的表格单元格
- 切换前会先保存待写入的编辑，避免紧随模式切换的输入丢失
- 保留已有的撤销历史，模式切换本身不会打断编辑流程

### 更适合连续工作的界面

- 视图切换入口保持可用，减少因控件自动隐藏造成的操作中断
- 点击视图按钮时会先保存编辑状态和光标，再执行模式切换
- 修正无边框窗口标题栏的拖动区域
- 在保留 MarkText 原有主题、快捷键和编辑体验的基础上做最小改动

## 下载安装

前往 [GitHub Releases](https://github.com/WuLinLee/marktext/releases/latest) 下载最新的 Windows x64 正式版。

每个正式版本提供：

- `marktext-favorites-win-x64-<版本>-setup.exe`
- `SHA256SUMS.txt`

安装包由 GitHub Actions 在云端完成构建和校验。安装前建议确认文件哈希与 `SHA256SUMS.txt` 一致：

```powershell
$installer = Get-ChildItem -Filter 'marktext-favorites-win-x64-*-setup.exe' |
  Select-Object -First 1

Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256
Get-Content -LiteralPath './SHA256SUMS.txt'
```

下载得到 `marktext-favorites-win-x64-*-setup.exe` 后，直接运行安装程序即可。当前正式发行版面向 Windows 10/11 x64；macOS 和 Linux 用户请使用 MarkText 上游版本。

## 收藏数据如何保存

收藏路径、收藏关系和自定义顺序保存在这台电脑的 MarkText 用户数据中，属于本地持久化数据，不会写入 Markdown 文件。

这意味着：

- 退出并重新启动软件后，收藏和排序仍然存在
- 修改文件内容不会影响收藏
- 收藏目前不等同于云同步，不会自动出现在另一台电脑上
- 删除 MarkText 的本地用户数据或彻底重置应用数据后，本地收藏记录也会丢失

## 与上游的关系

本项目基于 [marktext/marktext](https://github.com/marktext/marktext) 的开放源代码，主要维护分支为 `feat/global-favorites`。

本分支不会自动合并上游改动，也不会被上游发布覆盖。需要引入上游修复或功能时，会先检查与本分支收藏、排序和光标切换改动的兼容性，再决定是否移植。

本项目继续使用上游的编辑器内核、界面结构和大部分原有功能。与收藏、排序、模式切换和 Windows 正式包有关的问题，请提交到 [本仓库 Issues](https://github.com/WuLinLee/marktext/issues)。仅发生在原版且与本分支改动无关的问题，可以同时参考上游 Issue 和修复记录。

## 开发与验证

项目要求 Node.js `>=22.12.0` 和 pnpm `10.x`。

```bash
pnpm install
pnpm run dev
pnpm run test
pnpm run typecheck
pnpm run build:win:x64
```

正式 Windows 安装包由 [.github/workflows/favorites-build.yml](.github/workflows/favorites-build.yml) 在 GitHub Actions 中构建。发布流程会先运行收藏功能和双向光标切换相关测试，再构建安装包；带发布标签或指定现有 Release 时，才会上传正式安装包和校验文件。

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交代码前，请先阅读仓库中的开发约定，保持改动范围明确，并运行与改动相关的测试、类型检查和构建。

如果准备修改收藏或排序的数据格式，请同时说明旧数据的兼容方式；如果准备修改模式切换逻辑，请同时验证以下两个方向：

1. 普通模式切换到源码模式
2. 源码模式切换到普通模式

## 许可与致谢

本项目基于 MarkText，沿用其 [MIT License](LICENSE)。感谢 MarkText 作者 Jocs、所有上游贡献者，以及为本分支提供反馈和测试场景的使用者。

原项目：<https://github.com/marktext/marktext>
