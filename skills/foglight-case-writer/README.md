# foglight-case-writer 使用说明

这是一个 DSH 技能（Skill），用于在**全新的对话**里把原创故事写成《雾灯档案》的新案件。

## 怎么用

1. 新开一个对话，最好打开这个工作区：
   `C:\Users\季永静\Documents\deepseek-harness\default-workspace`
2. 对助手说：

   > 用 foglight-case-writer 技能，帮我加一个案子。下面是故事全文：

   然后把整个故事发过去即可。助手会自动加载技能，按问卷用表格问你缺的信息，在改代码前给你一份“定稿确认单”。
3. 你只需要回答问题、确认设定；写代码、接入网站、校验由助手完成。
4. 完成后助手会告诉你怎么本地预览；是否提交/发布到 GitHub，由你决定。

## 这个技能会做什么

- 读取真实的 `foglight-detective` 项目，不复制网站。
- 用表格/问卷收集：案件真相、人物、时间证言、谎言与破解证物、现场、指认结局台词、四格漫画、用户自写彩蛋等。
- 把故事写进 `js/data.js` 的 `FOGLIGHT_CASES`，必要时处理 `FOGLIGHT_INCOMING`。
- 支持可选彩蛋（标题、解锁触发条件、正文）。
- 运行 `tests/validate.js` 检查新案是否能从空存档走到全部证物，并在条件允许时跑浏览器回归。
- 不自动 `git push`，除非你明确要求。

## 文件

- `SKILL.md`：助手加载的主说明
- `references/`：结构、问卷、接入清单、项目地图
- `templates/case-object.js`：新案件骨架

## 安装位置

当前安装版在：

```text
C:\Users\季永静\.dsh\skills\foglight-case-writer
```

项目内同时保存一份：

```text
C:\Users\季永静\Documents\deepseek-harness\default-workspace\foglight-detective\skills\foglight-case-writer
```

如果改了项目内副本，把整个文件夹复制覆盖到用户技能目录即可生效；目录监控会让新对话看到最新版本。

## 如果以后网站结构改变

先改 `references/case-schema.md`、`references/integration-checklist.md` 等说明，再同步安装版。实际写案时始终以当前 `js/data.js`、`js/app.js`、`tests/validate.js` 为准。
