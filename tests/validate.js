/* Structural and reachability checks for the case data.
 * Run: node tests/validate.js
 */
const path = require("path");
const fs = require("fs");

global.window = {};
require(path.join(__dirname, "..", "js", "data.js"));

const cases = window.FOGLIGHT_CASES;
const PROJECT_ROOT = path.join(__dirname, "..");
const errors = [];
const warnings = [];
const CATEGORIES = ["物证", "书证", "证言", "观察"];
const EGG_TRIGGERS = [
  "solve",
  "allEvidence",
  "allKeyEvidence",
  "allChallenges",
  "sRank",
  "wrongAccusation",
  "prematureAccusation"
];

function fail(caseId, message) {
  errors.push(`[${caseId}] ${message}`);
}

function checkUnique(caseId, list, label) {
  const seen = new Set();
  list.forEach((item) => {
    if (seen.has(item)) fail(caseId, `重复的${label}: ${item}`);
    seen.add(item);
  });
}

function assetExists(relativePath) {
  return typeof relativePath === "string" && fs.existsSync(path.join(PROJECT_ROOT, relativePath));
}

if (!Array.isArray(cases) || cases.length === 0) {
  console.error("没有找到案件数据");
  process.exit(1);
}

cases.forEach((c) => {
  const cid = c.id;
  const evIds = new Set(c.evidence.map((e) => e.id));
  const suspectIds = new Set(c.suspects.map((s) => s.id));
  const allHotspots = c.scenes.flatMap((s) => s.hotspots.map((h) => ({ scene: s, hotspot: h })));
  const hotspotIds = allHotspots.map((entry) => entry.hotspot.id);
  const keyIds = c.evidence.filter((e) => e.key).map((e) => e.id);
  const claimIds = new Set((c.timeClaims || []).map((claim) => claim.id));
  const challengeIds = new Set((c.challenges || []).map((challenge) => challenge.id));

  checkUnique(cid, c.evidence.map((e) => e.id), "证物 ID");
  checkUnique(cid, suspectIds.size ? [...suspectIds] : [], "嫌疑人 ID");
  checkUnique(cid, hotspotIds, "调查点 ID");
  checkUnique(cid, c.scenes.map((s) => s.id), "现场 ID");

  if (!c.title || !c.subtitle || !c.tagline || !c.cover || !c.briefing) {
    fail(cid, "缺少案件基础信息");
  }
  if (!assetExists(c.cover)) fail(cid, `案卷封面文件不存在: ${c.cover}`);
  if (c.story) {
    if (!Array.isArray(c.story.lines) || c.story.lines.length < 4) {
      fail(cid, "开场剧情对话过少");
    }
    if (!assetExists(c.story.background)) {
      fail(cid, `开场剧情背景文件不存在: ${c.story.background}`);
    }
    (c.story.lines || []).forEach((line, index) => {
      if (!["narrator", "lin", "you"].includes(line.speaker)) {
        fail(cid, `开场剧情第 ${index + 1} 句的说话人未知: ${line.speaker}`);
      }
      if (typeof line.text !== "string" || line.text.length < 2) {
        fail(cid, `开场剧情第 ${index + 1} 句缺少文本`);
      }
    });
  } else {
    fail(cid, "缺少开场剧情 story");
  }
  if (!c.reward || !c.reward.badgeId || !c.reward.badgeName || !c.reward.friendNote) {
    fail(cid, "缺少结案奖励 reward");
  }
  if (!Array.isArray(c.timeClaims) || c.timeClaims.length < 4) {
    fail(cid, "可记入小本本的时间证言过少");
  }
  checkUnique(cid, (c.timeClaims || []).map((claim) => claim.id), "时间证言 ID");
  (c.timeClaims || []).forEach((claim) => {
    if (!claim.time || !claim.text || !Number.isFinite(claim.minutes)) {
      fail(cid, `时间证言 ${claim.id} 字段不完整`);
    }
    if (!Array.isArray(claim.highlights) || claim.highlights.length === 0) {
      fail(cid, `时间证言 ${claim.id} 缺少绿色高亮短语`);
    }
    if (!suspectIds.has(claim.suspectId)) {
      fail(cid, `时间证言 ${claim.id} 引用了未知嫌疑人 ${claim.suspectId}`);
    }
  });
  if (!Array.isArray(c.challenges) || c.challenges.length === 0) {
    fail(cid, "缺少可质疑的谎言 challenges");
  }
  checkUnique(cid, (c.challenges || []).map((challenge) => challenge.id), "质疑点 ID");
  (c.challenges || []).forEach((challenge) => {
    const claim = (c.timeClaims || []).find((item) => item.id === challenge.claimId);
    if (!claim) fail(cid, `质疑点 ${challenge.id} 引用了不存在的时间证言 ${challenge.claimId}`);
    if (!Array.isArray(challenge.acceptEvidence) || challenge.acceptEvidence.length === 0) {
      fail(cid, `质疑点 ${challenge.id} 没有可接受的证物`);
    }
    (challenge.acceptEvidence || []).forEach((id) => {
      if (!evIds.has(id)) fail(cid, `质疑点 ${challenge.id} 接受不存在的证物 ${id}`);
    });
    if (!Array.isArray(challenge.truthLines) || challenge.truthLines.length === 0) {
      fail(cid, `质疑点 ${challenge.id} 缺少真话台词`);
    }
    (challenge.unlockEvidence || []).forEach((id) => {
      if (!evIds.has(id)) fail(cid, `质疑点 ${challenge.id} 解锁不存在的证物 ${id}`);
    });
    (challenge.unlockClaims || []).forEach((id) => {
      if (!claimIds.has(id)) fail(cid, `质疑点 ${challenge.id} 解锁不存在的时间证言 ${id}`);
    });
  });
  if (c.easterEggs != null) {
    if (!Array.isArray(c.easterEggs)) {
      fail(cid, "easterEggs 必须是数组");
    } else {
      checkUnique(cid, c.easterEggs.map((egg) => egg.id), "彩蛋 ID");
      c.easterEggs.forEach((egg) => {
        if (!egg.id || !egg.title || !egg.text) {
          fail(cid, `彩蛋 ${egg.id || "(缺少 ID)"} 字段不完整`);
        }
        if (!EGG_TRIGGERS.includes(egg.trigger)) {
          fail(cid, `彩蛋 ${egg.id} 的解锁条件未知: ${egg.trigger}`);
        }
      });
    }
  }
  if (!c.scenes.length) fail(cid, "没有现场");
  c.scenes.forEach((scene) => {
    if (!scene.intro || !scene.art || !scene.alt) fail(cid, `现场 ${scene.id} 缺少介绍或插画`);
    if (!assetExists(scene.art)) fail(cid, `现场 ${scene.id} 的插画文件不存在: ${scene.art}`);
    scene.hotspots.forEach((h) => {
      if (!Number.isFinite(h.x) || h.x < 0 || h.x > 100 || !Number.isFinite(h.y) || h.y < 0 || h.y > 100) {
        fail(cid, `调查点 ${h.id} 坐标非法`);
      }
      if (!h.observation) fail(cid, `调查点 ${h.id} 缺少观察记录`);
      if (!Array.isArray(h.evidence) || h.evidence.length === 0) {
        fail(cid, `调查点 ${h.id} 没有关联证物`);
      }
      (h.evidence || []).forEach((id) => {
        if (!evIds.has(id)) fail(cid, `调查点 ${h.id} 引用了不存在的证物 ${id}`);
      });
      (h.requiresEvidence || []).forEach((id) => {
        if (!evIds.has(id)) fail(cid, `调查点 ${h.id} 的前置证物 ${id} 不存在`);
      });
    });
  });

  c.evidence.forEach((ev) => {
    if (!ev.title || !ev.short || !ev.look || !ev.insight || !ev.source) {
      fail(cid, `证物 ${ev.id} 字段不完整`);
    }
    if (!CATEGORIES.includes(ev.category)) fail(cid, `证物 ${ev.id} 分类未知: ${ev.category}`);
    if (ev.key && !(c.hints && c.hints.byEvidence && c.hints.byEvidence[ev.id])) {
      fail(cid, `关键证物 ${ev.id} 没有对应提示`);
    }
  });
  if (keyIds.length === 0) fail(cid, "没有关键证物");

  const topicKeys = new Set();
  const allTopicKeys = new Set();
  c.suspects.forEach((s) => {
    if (!s.name || !s.role || !s.avatar || !s.intro || !s.intro.length) {
      fail(cid, `嫌疑人 ${s.id} 信息不完整`);
    }
    if (!Array.isArray(s.mockLines) || s.mockLines.length === 0) {
      fail(cid, `嫌疑人 ${s.id} 缺少质疑失败时的嘲讽台词`);
    }
    if (!assetExists(s.avatar)) fail(cid, `嫌疑人 ${s.id} 的立绘文件不存在: ${s.avatar}`);
    s.topics.forEach((t) => {
      const key = `${s.id}:${t.id}`;
      if (topicKeys.has(key)) fail(cid, `重复话题 ${key}`);
      topicKeys.add(key);
      allTopicKeys.add(key);
    });
  });
  c.suspects.forEach((s) => {
    s.topics.forEach((t) => {
      const key = `${s.id}:${t.id}`;
      if (!t.label || !Array.isArray(t.lines) || t.lines.length === 0) {
        fail(cid, `话题 ${key} 不完整`);
      }
      (t.requiresEvidence || []).forEach((id) => {
        if (!evIds.has(id)) fail(cid, `话题 ${key} 需要不存在的证物 ${id}`);
      });
      (t.requiresTopics || []).forEach((other) => {
        if (!allTopicKeys.has(other)) fail(cid, `话题 ${key} 需要不存在的话题 ${other}`);
        if (other === key) fail(cid, `话题 ${key} 不能依赖自己`);
      });
      (t.unlockEvidence || []).forEach((id) => {
        if (!evIds.has(id)) fail(cid, `话题 ${key} 解锁不存在的证物 ${id}`);
      });
      (t.timeline || []).forEach((id) => {
        if (!claimIds.has(id)) fail(cid, `话题 ${key} 引用了不存在的时间证言 ${id}`);
      });
    });
    Object.entries(s.reactions || {}).forEach(([evidenceId, reaction]) => {
      if (!evIds.has(evidenceId)) fail(cid, `嫌疑人 ${s.id} 对不存在的证物 ${evidenceId} 有反应`);
      if (!reaction || !Array.isArray(reaction.lines) || reaction.lines.length === 0) {
        fail(cid, `嫌疑人 ${s.id} 对 ${evidenceId} 的反应不完整`);
      }
      (reaction.unlockEvidence || []).forEach((id) => {
        if (!evIds.has(id)) fail(cid, `反应 ${s.id}:${evidenceId} 解锁不存在的证物 ${id}`);
      });
      (reaction.timeline || []).forEach((id) => {
        if (!claimIds.has(id)) fail(cid, `反应 ${s.id}:${evidenceId} 引用了不存在的时间证言 ${id}`);
      });
    });
    if (!s.defaultReaction || !s.defaultReaction.length) fail(cid, `嫌疑人 ${s.id} 缺少通用反应`);
  });
  const dialogueBySuspect = {};
  c.suspects.forEach((s) => {
    const lines = [];
    s.topics.forEach((t) => lines.push(...(t.lines || [])));
    Object.values(s.reactions || {}).forEach((r) => lines.push(...(r.lines || [])));
    (c.challenges || []).forEach((challenge) => {
      const claim = (c.timeClaims || []).find((item) => item.id === challenge.claimId);
      if (claim && claim.suspectId === s.id) lines.push(...(challenge.truthLines || []));
    });
    dialogueBySuspect[s.id] = lines.join("\n");
  });
  (c.timeClaims || []).forEach((claim) => {
    const corpus = dialogueBySuspect[claim.suspectId] || "";
    const matched = (claim.highlights || []).some((phrase) => corpus.includes(phrase));
    if (!matched) fail(cid, `时间证言 ${claim.id} 的高亮短语没有出现在该嫌疑人的任何对话里`);
  });

  const solution = c.solution || {};
  if (!suspectIds.has(solution.culprit)) fail(cid, "真凶 ID 不存在");
  if (!(solution.methods || []).some((m) => m.id === solution.method)) fail(cid, "正确手法不存在");
  if (!(solution.motives || []).some((m) => m.id === solution.motive)) fail(cid, "正确动机不存在");
  solution.methods.forEach((m) => {
    if (!m.label || !m.short) fail(cid, `手法 ${m.id} 缺少文案`);
  });
  solution.motives.forEach((m) => {
    if (!m.label || !m.short) fail(cid, `动机 ${m.id} 缺少文案`);
  });
  (solution.truth || []).forEach((p, i) => {
    if (typeof p !== "string" || p.length < 20) fail(cid, `真相段落 ${i + 1} 文本过短`);
  });
  if (!solution.truth || solution.truth.length < 4) fail(cid, "真相段落过少");
  if (!solution.timeline || solution.timeline.length < 4) fail(cid, "时间线过短");
  (solution.timeline || []).forEach((item, i) => {
    if (!item.time || !item.text) fail(cid, `时间线第 ${i + 1} 项不完整`);
  });
  if (!solution.epilogue) fail(cid, "缺少后日谈");
  if (!solution.ending || !Array.isArray(solution.ending.good) || solution.ending.good.length < 4) {
    fail(cid, "缺少真凶自白 ending.good");
  } else {
    solution.ending.good.forEach((line, index) => {
      if (!["narrator", "culprit", "lin", "you"].includes(line.speaker) || !line.text) {
        fail(cid, `真凶自白第 ${index + 1} 句不完整`);
      }
    });
  }
  if (
    !solution.ending ||
    !solution.ending.bad ||
    !Array.isArray(solution.ending.bad.wrongCry) ||
    !solution.ending.bad.wrongCry.length ||
    !Array.isArray(solution.ending.bad.culpritGloat) ||
    !solution.ending.bad.culpritGloat.length
  ) {
    fail(cid, "缺少误判演出 ending.bad");
  }
  if (
    !solution.ending ||
    !solution.ending.praiseComplete ||
    !solution.ending.praiseIncomplete ||
    !solution.ending.bad ||
    !solution.ending.bad.prematureWrongLine ||
    !solution.ending.bad.prematureCrowdLine ||
    !solution.ending.bad.completeWrongLine ||
    !solution.ending.bad.completeCrowdLine
  ) {
    fail(cid, "缺少完整的四种指认反馈台词");
  }
  if (!Array.isArray(solution.comic) || solution.comic.length !== 4) {
    fail(cid, "案件还原漫画应为 4 格");
  } else {
    solution.comic.forEach((panel, index) => {
      if (!panel.caption || !panel.art) fail(cid, `漫画第 ${index + 1} 格不完整`);
      if (!assetExists(panel.art)) fail(cid, `漫画第 ${index + 1} 格插画不存在: ${panel.art}`);
    });
  }
  if (!c.hints || !c.hints.ready || !c.hints.tabs || !c.hints.byEvidence) fail(cid, "缺少提示数据");

  /* Reachability simulation: from an empty case save, apply every available
   * action until nothing new can happen. All evidence and topics must be found.
   */
  const state = {
    evidence: new Set(),
    hotspots: new Set(),
    topics: new Set(),
    presented: new Set()
  };
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 200) {
    changed = false;
    rounds += 1;
    allHotspots.forEach(({ hotspot }) => {
      if (state.hotspots.has(hotspot.id)) return;
      if ((hotspot.requiresEvidence || []).every((id) => state.evidence.has(id))) {
        state.hotspots.add(hotspot.id);
        changed = true;
        (hotspot.evidence || []).forEach((id) => {
          if (!state.evidence.has(id)) {
            state.evidence.add(id);
            changed = true;
          }
        });
      }
    });
    c.suspects.forEach((s) => {
      s.topics.forEach((t) => {
        const key = `${s.id}:${t.id}`;
        if (state.topics.has(key)) return;
        const okEvidence = (t.requiresEvidence || []).every((id) => state.evidence.has(id));
        const okTopics = (t.requiresTopics || []).every((other) => state.topics.has(other));
        if (okEvidence && okTopics) {
          state.topics.add(key);
          changed = true;
          (t.unlockEvidence || []).forEach((id) => {
            if (!state.evidence.has(id)) {
              state.evidence.add(id);
              changed = true;
            }
          });
        }
      });
      Object.keys(s.reactions || {}).forEach((evidenceId) => {
        const key = `${s.id}:${evidenceId}`;
        if (state.presented.has(key) || !state.evidence.has(evidenceId)) return;
        state.presented.add(key);
        changed = true;
        (s.reactions[evidenceId].unlockEvidence || []).forEach((id) => {
          if (!state.evidence.has(id)) {
            state.evidence.add(id);
            changed = true;
          }
        });
      });
    });
  }
  c.evidence.forEach((ev) => {
    if (!state.evidence.has(ev.id)) fail(cid, `证物 ${ev.id} 无法通过任何行动获得`);
  });
  c.suspects.forEach((s) => {
    s.topics.forEach((t) => {
      if (!state.topics.has(`${s.id}:${t.id}`)) {
        fail(cid, `话题 ${s.id}:${t.id} 在流程中永远无法解锁`);
      }
    });
  });
  const topicCount = c.suspects.reduce((sum, s) => sum + s.topics.length, 0);
  console.log(
    `${cid}: ${c.scenes.length} 现场 / ${allHotspots.length} 调查点 / ${c.suspects.length} 嫌疑人 / ${c.evidence.length} 证物（关键 ${keyIds.length}） / ${topicCount} 话题`
  );
});

if (!Array.isArray(window.FOGLIGHT_INCOMING)) {
  fail("incoming", "缺少未来案卷预告数据 FOGLIGHT_INCOMING");
} else {
  checkUnique("incoming", window.FOGLIGHT_INCOMING.map((item) => item.id), "未来案卷 ID");
  window.FOGLIGHT_INCOMING.forEach((item) => {
    if (!item.label || !item.title || !item.genre || !item.blurb) {
      fail("incoming", `未来案卷 ${item.id} 信息不完整`);
    }
    if (!Number.isFinite(item.unlockReputation) || item.unlockReputation < 0) {
      fail("incoming", `未来案卷 ${item.id} 的名望门槛非法`);
    }
  });
  console.log(
    `incoming: ${window.FOGLIGHT_INCOMING.length} 卷未来案卷预告（名望门槛 ${window.FOGLIGHT_INCOMING.map((item) => item.unlockReputation).join(" / ")}）`
  );
}

if (warnings.length) {
  console.log("\n提醒:");
  warnings.forEach((w) => console.log("  - " + w));
}

if (errors.length) {
  console.error("\n校验失败:");
  errors.forEach((e) => console.error("  - " + e));
  process.exit(1);
}
console.log("\n全部案卷数据校验通过。");
