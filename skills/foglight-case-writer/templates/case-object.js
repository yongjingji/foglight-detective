/* 新案件骨架：复制到 FOGLIGHT_CASES 中后替换所有 <...> 占位内容。
   字段说明见 ../references/case-schema.md；以当前 js/data.js 的实际结构为准。 */
{
  id: "<case-id>",
  order: 0,
  label: "<第 N 案>",
  title: "<案件标题>",
  subtitle: "<地点 · 类型>",
  genre: "<类型标签>",
  tagline: "<案卷卡上的一句话钩子>",
  summary: "<案情简介，2–3 句>",
  cover: "assets/scenes/<cover>.svg",
  story: {
    label: "开场 · <小标题>",
    location: "雾灯档案室 · <时间>",
    background: "assets/scenes/archive-office.svg",
    lines: [
      { speaker: "narrator", text: "<旁白>" },
      { speaker: "lin", text: "“<林渡的台词>”" },
      { speaker: "you", text: "“<你的台词>”" },
      { speaker: "lin", text: "“<林渡的台词>”" }
    ]
  },
  reward: {
    badgeId: "seal_<id>",
    badgeName: "<印章名>",
    badgeIcon: "clock",
    badgeLine: "<印章上的一句话>",
    friendNote: "<林渡留在档案室的便签>"
  },
  timeClaims: [
    {
      id: "c_<id>_1",
      time: "23:20",
      minutes: 1400,
      suspectId: "<suspect-id>",
      text: "<小本本上的短说法>",
      highlights: ["<嫌疑人原话中的绿色片段>"]
    }
  ],
  challenges: [
    {
      id: "ch_<id>_1",
      claimId: "c_<id>_1",
      core: true,
      acceptEvidence: ["e_<id>_1"],
      q: "<侦探的质疑台词>",
      truthLines: ["（<旁白>）", "“<被戳穿后的真话>”"],
      note: "<可选旁白>",
      unlockEvidence: ["e_<id>_2"],
      unlockClaims: ["c_<id>_2"]
    }
  ],
  easterEggs: [
    {
      id: "egg_<id>_1",
      title: "<彩蛋标题>",
      trigger: "solve",
      text: "<彩蛋正文；没有彩蛋时整个 easterEggs 可省略>"
    }
  ],
  difficulty: "入门",
  duration: "25–35 分钟",
  warning: "悬疑氛围 · 无血腥 · 无跳吓",
  briefing: {
    from: "<委托方>",
    date: "<日期 · 时间>",
    paragraphs: ["<简报段落 1>", "<简报段落 2>"],
    facts: [
      { label: "地点", value: "<地点>" },
      { label: "涉案人", value: "<人物列表>" }
    ],
    mission: "<调查任务>",
    keyNote: "<规则提示>"
  },
  scenes: [
    {
      id: "scene_<id>_1",
      name: "<现场名>",
      meta: "<时间 · 场景>",
      time: "<时间>",
      intro: "<现场初勘>",
      art: "assets/scenes/<scene>.svg",
      alt: "<画面替代文字>",
      hotspots: [
        {
          id: "h_<id>_1",
          title: "<调查点标题>",
          x: 50,
          y: 50,
          requiresEvidence: [],
          observation: "<现场笔记>",
          evidence: ["e_<id>_1"]
        }
      ]
    }
  ],
  suspects: [
    {
      id: "suspect-id",
      name: "<名字>",
      role: "<职业身份>",
      age: 0,
      avatar: "assets/portraits/<portrait>.svg",
      traits: ["<特征 1>", "<特征 2>"],
      mockLines: ["“<质疑无效时的嘲讽>”"],
      intro: ["（<开场动作>）", "“<开场白>”"],
      defaultReaction: ["“<对无关证物的通用反应>”"],
      topics: [
        {
          id: "t_<id>_1",
          label: "<话题标签>",
          q: "<侦探的问题>",
          timeline: ["c_<id>_1"],
          requiresEvidence: [],
          requiresTopics: [],
          lines: ["（<旁白>）", "“<嫌疑人回答>”"],
          note: "<可选旁白>",
          unlockEvidence: []
        }
      ],
      reactions: {
        "e_<id>_1": {
          timeline: [],
          lines: ["“<对证物的反应>”"],
          note: "<可选旁白>",
          unlockEvidence: []
        }
      }
    }
  ],
  evidence: [
    {
      id: "e_<id>_1",
      title: "<证物名>",
      category: "物证",
      key: true,
      source: "<来源>",
      short: "<短说明>",
      look: "<观察记录>",
      insight: "<推论>"
    }
  ],
  solution: {
    culprit: "suspect-id",
    method: "m_<id>",
    motive: "mt_<id>",
    methodQuestion: "<手法问题（旧字段，保留）>",
    methods: [
      { id: "m_<id>", label: "<完整手法>", short: "<手法短标签>" }
    ],
    motives: [
      { id: "mt_<id>", label: "<完整动机>", short: "<动机短标签>" }
    ],
    truthTitle: "<结案报告标题>",
    truth: ["<真相段落 1>", "<真相段落 2>", "<真相段落 3>", "<真相段落 4>"],
    timeline: [
      { time: "23:10", text: "<时间线事件 1>" },
      { time: "23:20", text: "<时间线事件 2>" },
      { time: "23:40", text: "<时间线事件 3>" },
      { time: "00:05", text: "<时间线事件 4>" }
    ],
    epilogue: "<后日谈>",
    ending: {
      praiseComplete: "<查清后猜对的夸奖>",
      praiseIncomplete: "<没查清却猜对的夸奖>",
      good: [
        { speaker: "narrator", text: "<旁白>" },
        { speaker: "culprit", text: "“<真凶自白>”" },
        { speaker: "lin", text: "“<林渡的台词>”" },
        { speaker: "narrator", text: "<收束>" }
      ],
      bad: {
        intro: "你指向了{wrong}。",
        wrongCry: ["“不是我……”"],
        middle: "{wrong}的声音发抖。",
        prematureWrongLine: "<没查清且指认错误时，被冤枉者的话>",
        prematureCrowdLine: "<没查清且指认错误时，群众的话>",
        completeWrongLine: "<查清后仍指认错误时，被冤枉者的话>",
        completeCrowdLine: "<查清后仍指认错误时，群众的话>",
        culpritGloat: ["“<真凶得意时的台词>”"],
        outro: "<收束旁白>"
      }
    },
    comic: [
      { art: "assets/scenes/<scene>.svg", position: "50% 50%", caption: "<第 1 格>" },
      { art: "assets/scenes/<scene>.svg", position: "50% 50%", caption: "<第 2 格>" },
      { art: "assets/scenes/<scene>.svg", position: "50% 50%", caption: "<第 3 格>" },
      { art: "assets/scenes/<scene>.svg", position: "50% 50%", caption: "<第 4 格>" }
    ]
  },
  hints: {
    byEvidence: {
      "e_<id>_1": "<如何找到这件关键证物的提示>"
    },
    ready: "<关键线索齐了但卡住时的提示>",
    tabs: {
      scene: "<现场环节提示>",
      suspects: "<问询环节提示>",
      evidence: "<证物环节提示>",
      deduction: "<指认环节提示>"
    }
  }
}
