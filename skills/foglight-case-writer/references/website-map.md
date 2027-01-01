# 网站地图与工作环境

## 真实项目位置

```text
C:\Users\季永静\Documents\deepseek-harness\default-workspace\foglight-detective
```

如果换了机器或移动了目录：在当前工作区搜索同时包含 `index.html`、`js/data.js`、`tests/validate.js` 的目录。项目是纯静态网站，没有构建步骤。

## 文件和职责

| 路径 | 作用 |
|---|---|
| `index.html` | 页面骨架、SVG 图标库、CSS/JS 引入；引用的 `?v=` 版本号用于刷新缓存 |
| `js/data.js` | 所有案件内容：`FOGLIGHT_CASES`、`FOGLIGHT_INCOMING`；新增案件主要改这里 |
| `js/app.js` | 渲染、路由、存档、问询、小本本、质疑、指认、结局、名望、音效；一般不需要为个案改 |
| `css/style.css` | 全部样式与响应式 |
| `assets/scenes/` | 场景 / 封面 SVG（目前 5 张） |
| `assets/portraits/` | 人物立绘 SVG（目前 7 张，含林渡） |
| `tools/build_art.py` | 用 Python 标准库生成现有全部 SVG 插画的脚本 |
| `tests/validate.js` | 数据完整性与可达性校验；自动遍历 `FOGLIGHT_CASES` |
| `tests/e2e.mjs` | 真实 Edge 浏览器通关回归；目前完整覆盖前两案；首页数量已按 `FOGLIGHT_CASES.length` 动态判断 |
| `docs/screenshots/` | README 截图 |
| `README.md` | 给用户看的玩法、结构、扩展说明 |
| `skills/foglight-case-writer/` | 本技能的项目内副本；安装版在用户技能目录 |

## 当前数据规模（编写前以 `js/data.js` 为准）

- 编写前用当前 `js/data.js` 核对案件数量。目前已有多桩案件，例如 `clocktower`《钟楼里的第十三声》、`gallery`《第七分钟的赝品》、`dorm317`《四只衣柜》；之后的案件以实际数据为准。
- `FOGLIGHT_INCOMING` 里目前有三卷未来案卷预告：第四案《失踪的第十三位客人》、第五案《雨夜的第二封遗书》、第六案《谢幕后的第七位演员》。新案可以占用其中一卷，也可以作为全新的第 N 案；以当前数组为准。
- 现有资源名称见 `assets/scenes/*.svg` 和 `assets/portraits/*.svg`；新角色尽量用能表现职业的新立绘或按要求复用/生成。

## 运行和预览

本地预览：

```powershell
cd "C:\Users\季永静\Documents\deepseek-harness\default-workspace\foglight-detective"
.\start-preview.bat
# 或
python -m http.server 8080
```

也可以直接双击 `index.html`，但个别浏览器对 `file://` 的本地存档有限制。

当前开发环境中曾用的预览地址是 `http://127.0.0.1:8899/`，但该进程不保证一直存在；以重新启动后的地址为准。

线上站点（由用户的 GitHub Pages 提供）：

```text
https://yongjingji.github.io/foglight-detective/
```

是否已经推送以用户本地 Git 状态为准；技能不能假设改动已上网。技能默认会在新案校验通过后提交并推送，交付前用 `git status --short --branch` 和 `git log -1` 核对。

## 校验命令

在项目目录执行：

```powershell
node tests/validate.js
node tests/e2e.mjs
```

如果 `node` 不在 PATH，可以使用当前 DSH 运行时的 Node（按实际安装位置确认）：

```text
C:\Users\季永静\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe
```

`tests/e2e.mjs` 会启动 Edge 无头浏览器。在受限 Windows 沙箱里 Edge 的渲染进程可能需要权限；如果运行失败，先确认是不是权限/环境问题，不要把它误报成案件数据错误。

## Git 与发布

- 本地仓库：`foglight-detective/.git`，分支 `main`，远程 `origin` 指向 `https://github.com/yongjingji/foglight-detective.git`。
- 当前版本通常落后或领先远程；推送前用 `git status` 确认。
- **默认自动提交并推送**：用户确认定稿、案件校验通过后，按下面步骤提交并推送到 `origin main`；除非用户在本次对话明确说“先别发布 / 只改本地”，或存在无法安全处理的无关改动、权限错误、远程冲突。
- 不要 force push，不要改写远程历史；只暂存本次任务涉及的文件。
- 推送命令：

  ```powershell
  git status --short
  git add <本次相关文件>
  git commit -m "feat: 新增案件《案件标题》"
  git push origin main
  git status --short --branch
  ```

- 如果 push 失败，保留本地提交，如实告诉用户错误信息和处理办法，不要声称已发布。
- 推送成功后，告诉用户线上地址。GitHub Pages 重新构建通常需要 1–3 分钟；如想要更强确认，可以在稍后检查线上页面。

### 推送排障（本机 DSH 环境）

- 在本机 DSH 沙箱中曾遇到 `schannel: ... SEC_E_NO_CREDENTIALS`。当前仓库已在本机 `.git/config` 配置 `http.sslBackend=openssl` 和 `http.sslCAInfo=<仓库>/.git/foglight-ca-bundle.pem`，并已实际验证 `git push origin main` 成功。
- 如果新对话仍报 `couldn't create signal pipe` 或 `could not read Username`，通常是沙箱不允许 Git 启动凭据助手。可以在允许启动凭据助手的权限下重试（可能需要用户批准或完整权限）；仍失败就如实告诉用户，请他在普通终端执行 `git push origin main`。
- 不要关闭 TLS 校验（不要用 `http.sslVerify=false`），不要 force push，不要把 GitHub token 或密码写进文件、命令或对话。
- 如果 `.git/foglight-ca-bundle.pem` 不存在，可用本机 Python 的 `ssl.create_default_context()` 证书生成一份 PEM CA bundle，并设置仓库本地 `http.sslCAInfo`。注意这只影响本机仓库，不会随 GitHub 同步。

## 测试档案

`tests/e2e.mjs` 的默认流程目前会完整通关前两案，不一定会自动游玩新加的案件。`tests/validate.js` 会自动校验 `FOGLIGHT_CASES` 里的每一案。新案至少要过 `validate.js`；如果希望更强的回归保障，可仿照现有 E2E 为它增加针对性的检查，或至少人工试玩完整流程。
