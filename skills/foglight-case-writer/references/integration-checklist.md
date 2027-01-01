# 把新案接进网站：执行清单

开始编码前，先读当前项目的 `js/data.js` 和 `tests/validate.js`；下面步骤以这套项目的实际实现为准。不要为了配合样本而修改旧案件的逻辑。

## 1. 选择放置方式和 ID

- 新案通常追加到 `FOGLIGHT_CASES` 末尾，并使用下一个 `order` 和 `label`（例如第三案 → `order: 3`、`label: "第三案"`）。
- **保持现有《钟楼里的第十三声》和《第七分钟的赝品》仍然在前**，除非用户明确要求改变顺序；自动测试默认会从第一案开始依次游玩。
- 案件 `id` 用稳定、唯一的小写英文/下划线，如 `hotel-thirteenth`。
- 如果新案就是 `FOGLIGHT_INCOMING` 里的某一卷：
  - 从 `FOGLIGHT_INCOMING` 中删除对应条目；
  - 问用户是否要补一个新的未来预告（补的话按 `incoming` 格式写：`id`、`label`、`title`、`genre`、`blurb`、`unlockReputation`、`previewNote`、`icon`）；
  - 如果暂时不补，首页“未来案卷预告”会变少，这是正常结果，要告知用户。

## 2. 准备内容数据

- 照着项目内现有案件的结构写完整案件对象：
  - 必须包含：`id`、`order`、`label`、`title`、`subtitle`、`genre`、`tagline`、`summary`、`cover`、`story`、`reward`、`timeClaims`、`challenges`、`difficulty`、`duration`、`warning`、`briefing`、`scenes`、`suspects`、`evidence`、`solution`、`hints`。
  - `easterEggs` 可选。
- 字段的准确形状和例子见同目录 `case-schema.md`，可复制的骨架见 `templates/case-object.js`。
- 不要留下 `待填写`、`todo`、`xxx` 之类的占位内容；不确定的内容先问用户。

### 证据链和可达性

- 每件关键证物都必须有 `hints.byEvidence[evidenceId]`。
- 每件证物都必须能通过现场、话题、证物反应获得；`tests/validate.js` 会从空存档模拟，任何不可达证物都会报错。
- 每条时间证言都对应一个嫌疑人的原话片段（`highlights`）；该片段必须逐字出现在该嫌疑人的对话里。
- 每条 `challenge` 的 `claimId`、`acceptEvidence`、`unlockEvidence`、`unlockClaims` 引用必须存在。
- 每案至少 1 件关键证物、至少 1 条 `challenge`、至少 4 条时间证言、4 格真相漫画、完整的四类指认反馈台词。

### 美术资源

- 先看 `assets/scenes/`、`assets/portraits/` 里已有的资源，能复用就复用，并在确认单里告诉用户。
- 用户需要新的人物立绘 / 场景时：
  - 问清楚是“复用现有”“按现有风格生成新 SVG”还是“用户自己提供”；
  - 生成时按 `tools/build_art.py` 的现有写法添加参数并运行脚本，不要手写几万字节的 SVG；
  - 所有被引用的文件路径必须真实存在，并保持相对路径 `assets/...`。
- 新角色如果复用旧立绘，要在确认单里说明这是临时方案，避免用户误以为不认识的人长同一张脸。

### 彩蛋

- 用户明确要写彩蛋时，按 `case-schema.md` 的结构和已支持 `trigger` 写；
- 没有彩蛋可以省略 `easterEggs` 或写空数组；
- 不要编造未支持的触发条件。

## 3. 写入 `js/data.js`

- 优先用补丁方式在 `FOGLIGHT_CASES` 中插入完整对象；不要重排或重写整个文件，减少误伤。
- 保持项目现有缩进、引号风格、行尾逗号风格一致。
- 如果新案使用中文引号，确保它们在双引号字符串中没有未转义的 ASCII 双引号；必要时用单引号包裹该字符串。
- 写完后先做语法检查（见下）。

## 4. 更新配套内容

### 固定需要检查的文件

| 文件 | 要做什么 |
|---|---|
| `README.md` | 更新案件列表/数量、目录中的人数若写了固定值、彩蛋/新机制说明；加入新案简介 |
| `tests/validate.js` | 一般不用改，它会自动遍历新案；如果新案引入新字段，要同步增加校验，不允许删除现有检查 |
| `tests/e2e.mjs` | 首页数量和封印数量已按 `FOGLIGHT_CASES.length` 判断；但新增案件本身不会自动被完整通关。至少跑一遍现有 E2E，确认没有回归；若你改了首页顺序或机制，要同步更新断言 |
| `index.html` | 把 `css/style.css`、`js/data.js`、`js/app.js` 的 `?v=` 查询参数递增（例如 v7 → v8），让浏览器拿新数据；注意三个引用保持一致 |
| `docs/screenshots/` | 可选；如果新案或首页变动明显，更新 README 截图 |
| `skills/foglight-case-writer/` | 如果本次新增了字段、触发器或流程，更新技能参考文档；安装版也要同步复制 |

### 测试里的数字

- `homeFresh` 的案卷数、印章数、预告数现在用 `FOGLIGHT_CASES.length` / `FOGLIGHT_INCOMING.length` 动态比较，不再写死 2 / 3。
- 但 E2E 只实际游玩 `clocktower` 和 `gallery` 两案；它不会自动加载新案。加新案一般不会让现有 E2E 失败；如果新案插入到数组最前面导致首页“开始探案”指向改变，需要更新测试或把新案放回末尾。
- 测试中的 `solvedCards === 2`、`solvedEntries === 2` 表示“E2E 只结了两案”，不是“网站总共只有两案”；不要误改成 `caseTotal`。
- 如果你要求新案也有自动化通关，参照现有 `runHotspotWalkthrough`、`runInterrogationWalkthrough` 和新案内容增加对应步骤；至少先保证 `validate.js` 通过。

## 5. 校验命令

推荐在项目目录执行：

```powershell
node --check js\data.js
node --check js\app.js
node tests\validate.js
node tests\e2e.mjs
```

当前机器的运行时 Node 也可以（如 PATH 没有 node）：

```powershell
& "C:\Users\季永静\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" tests\validate.js
```

`tests/e2e.mjs` 需要本机 Edge；在受限环境中可能需要放宽权限。若 E2E 因环境失败，要区分“权限/浏览器问题”和“案件数据问题”，不能直接说你完成了全部校验。

## 6. 交付前自查

- [ ] 所有用户提供的核心事实都保留，没有为了模板改写凶手/手法/动机/结局。
- [ ] 所有缺失项都通过提问或明确确认补全；确认单中注明了 AI 补充的部分。
- [ ] 新案结构与现有案件一致，没有占位符。
- [ ] 每个时间证言的高亮原句都出现在嫌疑人对话中。
- [ ] 每个谎言有且只有合适的破解证物；非凶手谎言也合理。
- [ ] 关键证物都有提示；证物、话题、调查点全部可达。
- [ ] 四种指认反馈 + 两种指认结果 + 林渡的夸奖 + 真凶自白 + 被冤枉者哭诉/群众指责 + 四格漫画完整。
- [ ] 如果用户要求彩蛋，它们已按支持的 `trigger` 写入。
- [ ] 如果占用了预告位，`FOGLIGHT_INCOMING` 已处理。
- [ ] `index.html` 版本号已递增。
- [ ] `README.md` 更新。
- [ ] `validate.js` 实际通过；`e2e.mjs` 的结果如实报告。
- [ ] 已默认提交并推送到 GitHub（除非用户明确说先不发布）；`git status` 确认没有未推送提交。

## 7. 自动提交与推送

在用户确认定稿且校验通过后，默认执行：

```powershell
git status --short
# 只 add 本次任务涉及的文件
git add <本次相关文件>
git commit -m "feat: 新增案件《案件标题》"
git push origin main
git status --short --branch
```

- 不要把用户遗留的无关改动一起暂存/推送。
- 不要 force push；不要改写远程历史。
- 如果 `git push` 失败（权限、网络、non-fast-forward 等），保留本地提交，向用户如实报告错误，不要谎称已上线。
- 推送成功后告诉用户 GitHub Pages 地址；Pages 重新构建通常需要 1–3 分钟。
- 如果用户在本次对话中明确说“先别发布”，则跳过 commit/push，并说明改动只留在本地。

## 8. 告诉用户的交付摘要

用简短中文说明：

1. 新增/修改了哪些文件（含新案标题与 ID）；
2. 哪些内容来自用户原文，哪些是助手补充并已确认的；
3. `node tests/validate.js` 是否通过；`node tests/e2e.mjs` 是否通过（如未运行说明原因）；
4. 本地怎么打开预览；
5. 是否已经推送到 GitHub；如果推送失败，具体原因是什么；
6. 如果后续还要改台词/新增彩蛋，直接在这个新对话里继续说明即可。
