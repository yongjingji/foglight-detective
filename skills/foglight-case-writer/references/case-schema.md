# 《雾灯档案》案件数据与玩法结构

本文件是编写新案时的结构参考。**最终以项目里的 `js/data.js`、`js/app.js` 和 `tests/validate.js` 为准**；编写前先读当前代码。新案放在 `js/data.js` 的 `FOGLIGHT_CASES` 数组里。

## 一、案件顶层字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 英文小写/下划线唯一 ID，如 `clocktower`、`gallery` |
| `order` | 是 | 数字序号，如 3 |
| `label` | 是 | 中文案卷号，如 `第三案` |
| `title` | 是 | 案件标题 |
| `subtitle` | 是 | 副标题，如 `雾港大饭店 · 失踪` |
| `genre` | 是 | 类型标签，如 `密室失踪 · 调包` |
| `tagline` | 是 | 案卷卡上的一句话钩子 |
| `summary` | 是 | 首页案卷卡上的较长案情简介 |
| `cover` | 是 | 案卷封面图路径，如 `assets/scenes/xxx.svg` |
| `story` | 是 | 林渡来访的开场剧情，至少 4 句 |
| `reward` | 是 | 结案印章与林渡留言 |
| `timeClaims` | 是 | 可记入小本本的时间证言，至少 4 条 |
| `challenges` | 是 | 可被证据戳穿的谎言，至少 1 条 |
| `easterEggs` | 否 | 用户自写彩蛋，可为空或省略 |
| `difficulty` | 是 | 如 `入门`、`进阶` |
| `duration` | 是 | 如 `25–35 分钟` |
| `warning` | 是 | 内容提示，如 `悬疑氛围 · 无血腥 · 无跳吓` |
| `briefing` | 是 | 案情简报弹窗 |
| `scenes` | 是 | 现场、调查点与现场插画 |
| `suspects` | 是 | 嫌疑人、话题、证物反应 |
| `evidence` | 是 | 全部证物（至少 1 件关键证物） |
| `solution` | 是 | 真相、结局、结局演出、漫画 |
| `hints` | 是 | 关键证物提示与各环节提示 |

## 二、`story` 开场剧情

```js
story: {
  label: "开场 · 雨夜来客",
  location: "雾灯档案室 · 23:40",
  background: "assets/scenes/archive-office.svg",
  lines: [
    { speaker: "narrator", text: "旁白" },
    { speaker: "lin", text: "“林渡的台词。”" },
    { speaker: "you", text: "“你的台词。”" }
  ]
}
```

- `speaker` 只能是 `narrator`、`lin`、`you`。
- 至少 4 句；通常 7–12 句。
- 第一案、第二案的背景都用 `assets/scenes/archive-office.svg`；没有特殊原因继续用它。

## 三、`reward` 结案奖励

```js
reward: {
  badgeId: "seal_xxx",
  badgeName: "案卷印章名",
  badgeIcon: "clock",          // 可用：clock / mail / eye 等现有图标
  badgeLine: "印章上的一句话",
  friendNote: "结案后林渡留在档案室的便签"
}
```

名望由评级自动计算，不需要在这里写。

## 四、时间证言 `timeClaims`

```js
timeClaims: [
  {
    id: "c_xxx",
    time: "23:20",
    minutes: 1400,             // 排序用，从午夜起算；次日 00:03 写成 1443
    suspectId: "suspect-id",
    text: "小本本中显示的短证言",
    highlights: ["嫌疑人原话里的绿色连续片段"]
  }
]
```

- 玩家在问询里看到嫌疑人原话中的绿色片段，点一下直接记入小本本；不弹长文。
- `highlights` 至少 1 条，且必须是该嫌疑人对话原文里**逐字出现**的连续片段；校验脚本会检查。可以给同一条证言多个出现位置。
- 话题或证物反应通过 `timeline: ["c_xxx"]` 让这句证言“被听到”；质疑成功后通过 `unlockClaims` 补充新证言。
- 每条证言归属于一个 `suspectId`。

## 五、谎言 `challenges`

```js
challenges: [
  {
    id: "ch_xxx",
    claimId: "c_xxx",
    core: true,
    acceptEvidence: ["e_xxx"],
    q: "侦探的质疑台词",
    truthLines: ["对方改口后的真话"],
    note: "可选旁白",
    unlockEvidence: ["e_yyy"],
    unlockClaims: ["c_yyy"]
  }
]
```

- 只给**真正的谎言**写 challenge。真话不需要在 `challenges` 里登记；玩家质疑真话时，引擎会自动显示“质疑无效 → 嫌疑人嘲讽 → 林渡维护”的反馈。
- `acceptEvidence` 必须是现有证物 ID；`unlockEvidence`、`unlockClaims`、`claimId` 全部要存在。
- `core: true` 的质疑点用于判断“是否查清关键证言”，影响指认反馈、提示和界面计数；**不会锁住指认按钮**。
- 每案至少安排 1 条核心谎言；推荐安排 1 名非凶手说谎者（如守钟人、修复师），让“说谎的不一定是凶手”成立。
- 每名嫌疑人应至少有一句 `mockLines`（在 `suspects` 里），用于无效质疑时嘲讽侦探。

## 六、彩蛋 `easterEggs`

```js
easterEggs: [
  {
    id: "egg_xxx",
    title: "彩蛋标题",
    trigger: "allEvidence",
    text: "彩蛋正文，可换行。"
  }
]
```

当前支持的 `trigger`：

| 值 | 解锁条件 |
|---|---|
| `solve` | 结案后 |
| `allEvidence` | 找齐全部证物 |
| `allKeyEvidence` | 找齐全部关键线索 |
| `allChallenges` | 戳穿全部关键谎言 |
| `sRank` | 评级为 S |
| `wrongAccusation` | 结案前至少误判过一次 |
| `prematureAccusation` | 结案前至少冒进指认过一次 |

已解锁彩蛋显示在结案报告的“档案室彩蛋”区域。用户没要求时不要强行添加；用户要求时逐个询问标题、解锁条件、正文。

## 七、`briefing` 案情简报

```js
briefing: {
  from: "委托方",
  date: "十一月十七日 · 凌晨 00:40",
  paragraphs: ["段落 1", "段落 2"],
  facts: [
    { label: "地点", value: "雾港老城 · 钟楼工坊" },
    { label: "失踪者", value: "沈怀钟，58 岁，守钟匠" }
  ],
  mission: "本案任务",
  keyNote: "规则提示"
}
```

## 八、现场 `scenes`

```js
scenes: [
  {
    id: "scene-id",
    name: "场景名",
    meta: "时间段 · 场景",
    time: "00:35",
    intro: "场景初勘文字",
    art: "assets/scenes/xxx.svg",
    alt: "画面替代文字",
    hotspots: [
      {
        id: "h_xxx",
        title: "调查点标题",
        x: 45, y: 32.5,                    // 0–100 的百分比坐标
        requiresEvidence: [],              // 可选：前置证物
        observation: "点击后的现场笔记",
        evidence: ["e_xxx"]                // 至少关联一件证物
      }
    ]
  }
]
```

- 新案建议 1–2 个现场；现有案件通常各 2 个。
- 流程中每个调查点最终都要能被前置条件解锁；校验脚本会模拟。
- 不需要写“高亮光点”，现场搜证由玩家自己在画面上寻找。

## 九、嫌疑人 `suspects`

```js
suspects: [
  {
    id: "suspect-id",
    name: "名字（建议与职业相关或小名/外号）",
    role: "职业身份 · 补充身份",
    age: 26,
    avatar: "assets/portraits/xxx.svg",
    traits: ["特征 1", "特征 2"],
    mockLines: ["质疑无效时用来嘲讽侦探的台词"],
    intro: ["开场白或（舞台指示）"],
    defaultReaction: ["对无关证物的通用反应"],
    topics: [
      {
        id: "t_xxx",
        label: "话题标签",
        q: "可选：侦探的问题",
        timeline: ["c_xxx"],             // 这个回答里出现的时间证言
        requiresEvidence: [],            // 可选：需要相关证物
        requiresTopics: ["other-id:topic-id"], // 可选：需要先问过的话题
        lines: ["（括号表示旁白）", "“嫌疑人台词。”"],
        note: "可选旁白",
        unlockEvidence: ["e_xxx"]        // 可选：问完获得证物
      }
    ],
    reactions: {
      e_xxx: {
        timeline: ["c_yyy"],             // 可选
        lines: ["“对这件证物的反应。”"],
        note: "可选旁白",
        unlockEvidence: ["e_zzz"]        // 可选
      }
    }
  }
]
```

- 当前作品默认 3 名嫌疑人（1 名真凶，另外 2 名提供错误方向或非凶手谎言）；新增更多嫌疑人前先确认布局能容纳。
- 姓名优先由用户原文决定；用户没有指定且希望好记时，可使用“陆老板、顾策展、苏修复、贺保安”这类职业化姓名，但不要擅自改用户已经给的名字。
- `lines` 里以 `（` 开头并整体以 `）` 结尾的内容会渲染为居中旁白，其余作为嫌疑人对话。
- `requiresTopics` 格式为 `嫌疑人ID:话题ID`；每个话题必须最终可达。
- 证物反应（`reactions`）的键必须是现有证物 ID。

## 十、证物 `evidence`

```js
evidence: [
  {
    id: "e_xxx",
    title: "证物名",
    category: "物证",          // 物证 / 书证 / 证言 / 观察
    key: true,                 // 至少一件关键证物
    source: "获取来源或问询来源",
    short: "卡片短说明",
    look: "观察记录",
    insight: "推论：它能证明什么，还不能证明什么"
  }
]
```

- 所有 `key: true` 的证物必须在 `hints.byEvidence` 里有对应提示。
- 所有证物都必须能通过现场、话题或证物反应获得；校验脚本会模拟。

## 十一、真相与结局 `solution`

```js
solution: {
  culprit: "suspect-id",
  method: "m_xxx",
  motive: "mt_xxx",
  methodQuestion: "手法问题（旧字段，保留）",
  methods: [{ id: "m_xxx", label: "完整说明", short: "简报" }],
  motives: [{ id: "mt_xxx", label: "完整说明", short: "简报" }],
  truthTitle: "结案报告标题",
  truth: ["真相段落 1", "……至少 4 段"],
  timeline: [{ time: "23:10", text: "时间线事件" }],
  epilogue: "后日谈",
  ending: {
    praiseComplete: "查清后指认正确时林渡的夸奖",
    praiseIncomplete: "线索没查全却猜对时林渡的惊讶夸奖",
    good: [
      { speaker: "narrator", text: "……" },
      { speaker: "culprit", text: "“真凶自白。”" },
      { speaker: "lin", text: "“林渡的台词。”" }
    ],
    bad: {
      intro: "你指向了{wrong}。……",
      wrongCry: ["“不是我……”"],
      middle: "{wrong}的声音发抖，……",
      prematureWrongLine: "没查清就指认错误时，被冤枉者的话",
      prematureCrowdLine: "没查清就指认错误时，群众的指责",
      completeWrongLine: "查清后仍指认错误时，被冤枉者的话",
      completeCrowdLine: "查清后仍指认错误时，群众的话",
      culpritGloat: ["真凶得意时的台词"],
      outro: "收束旁白"
    }
  },
  comic: [
    { art: "assets/scenes/xxx.svg", position: "50% 50%", caption: "第一格" },
    { art: "assets/scenes/xxx.svg", position: "50% 50%", caption: "第二格" },
    { art: "assets/scenes/xxx.svg", position: "50% 50%", caption: "第三格" },
    { art: "assets/scenes/xxx.svg", position: "50% 50%", caption: "第四格" }
  ]
}
```

- `culprit` 必须是现有嫌疑人 ID；`method`、`motive` 必须分别存在于 `methods`、`motives` 中。虽然玩家现在不再做“手法 / 动机”选择题，这两个短标签仍用于结案报告的责任人栏。
- `truth` 至少 4 段，每段至少 20 个字符；`timeline` 至少 4 条。
- `ending.good` 至少 4 句；`speaker` 可以是 `narrator`、`culprit`、`lin`、`you`。
- `ending.bad` 必须有 `wrongCry`（被冤枉者哭诉，至少 1 句）、`culpritGloat`（真凶得意，至少 1 句），以及四个“查清/没查清 × 指认错”的台词字段；`{wrong}` 会替换为被冤枉者姓名。
- `praiseComplete`、`praiseIncomplete` 必须存在；分别用于“查清后指认正确”和“没查清却指认正确”的林渡台词。
- `comic` 必须正好 4 格，`art` 路径必须存在。
- 引擎自动负责：根据玩家是否查清（关键线索 + 核心谎言）和是否指对，选对应的结局台词。

## 十二、提示 `hints`

```js
hints: {
  byEvidence: {
    e_key_xxx: "如何找到这件关键证物的提示"
  },
  ready: "关键线索齐了但卡住时的总提示",
  tabs: {
    scene: "现场环节提示",
    suspects: "问询环节提示",
    evidence: "证物环节提示",
    deduction: "指认环节提示"
  }
}
```

- `byEvidence` 必须覆盖每件 `key: true` 证物；其他证物可选。
- `tabs` 可以按需写当前各环节的提示；不要写旧版的“琥珀色光点 / 选手法动机”等过时内容。

## 十三、校验脚本会检查的事

- 每个案件的基本信息、剧情、奖励、故事、漫画、结局字段完整。
- 每个 `timeClaim.highlights` 至少有一条，且在该嫌疑人的对话原文里逐字出现。
- 每个 `challenge` 的证物、证言、解锁字段都存在。
- 彩蛋的 `trigger` 在上面的允许列表内；`id` 不重复。
- 每个现场/调查点都有合法坐标、观察记录、至少一件关联证物。
- 所有证物与所有话题都能从空存档通过可用行动最终获得/解锁。
- 每件关键证物都有对应 `byEvidence` 提示。
- 真凶、手法、动机 ID 都存在；真相段落、时间线、后日谈、结局、四格漫画完整。

## 十四、与现有玩法的对应关系

- **绿色时间句**：数据里由 `timeClaims.highlights` 决定；只有被听到的证言才变绿。点击只原地变暗，不重绘对话。
- **质疑**：每条嫌疑人发言都有“质疑”按钮；真话的无效反馈由引擎自动生成，不需要配置。`challenges` 只配谎言。
- **指认**：任何时候都可以选人并按按钮；`core`、`evidence` 只决定提示和四种结局台词的选择，不锁按钮。
- **彩蛋**：按上面的 `trigger` 自动在结案报告中出现。

## 十五、写完后优先阅读的代码

- `js/data.js` 现有案件（照字段写最可靠）
- `js/app.js` 的 `getAccusationGate` / `submitAccusation` / `renderResultModal`（如要确认当前机制）
- `tests/validate.js`（当前硬性校验）

如果发现本文件与代码不一致，按代码改数据，并把差异记录在交付说明里，提醒用户更新技能文档。
