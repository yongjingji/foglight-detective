/* 雾灯档案 · 互动探案前端
 * 纯原生 JavaScript，无构建步骤、无外部依赖。
 */
(function () {
  "use strict";

  var CASES = window.FOGLIGHT_CASES || [];
  var CASE_MAP = window.FOGLIGHT_CASE_MAP || {};
  var INCOMING = window.FOGLIGHT_INCOMING || [];
  var STORAGE_KEY = "foglight_files_save_v3";
  var CATEGORY_ORDER = ["物证", "书证", "证言", "观察"];
  var CATEGORY_ICON = {
    物证: "fingerprint",
    书证: "file",
    证言: "quote",
    观察: "eye"
  };
  var TAB_META = {
    scene: { label: "现场勘查", icon: "search", mobileLabel: "现场" },
    suspects: { label: "嫌疑人问询", icon: "user", mobileLabel: "问询" },
    notebook: { label: "侦探小本本", icon: "book", mobileLabel: "小本" },
    evidence: { label: "证物档案", icon: "fingerprint", mobileLabel: "证物" },
    deduction: { label: "指认真凶", icon: "scales", mobileLabel: "指认" }
  };
  var GRADE_META = {
    S: { label: "明察秋毫", line: "每一处细节都没有逃过你的眼睛。" },
    A: { label: "洞若观火", line: "你把散落的线索，拼成了一条完整的链。" },
    B: { label: "初露锋芒", line: "真相已经写下，还有几处角落值得回看。" },
    C: { label: "真相迟到，但没有缺席", line: "雾散得慢了一点，好在你还是走到了最后。" }
  };
  var REPUTATION_BY_GRADE = { S: 140, A: 120, B: 100, C: 80 };
  var RANKS = [
    {
      id: "novice",
      min: 0,
      title: "无名档案员",
      tagline: "案卷刚翻开第一页，雾港还没记住你的名字。",
      rewardTitle: "调查员证",
      rewardLine: "从一页旧案卷开始。"
    },
    {
      id: "reader",
      min: 80,
      title: "旧案读者",
      tagline: "街坊开始说，档案室的灯亮得有点道理。",
      rewardTitle: "称号「旧案读者」",
      rewardLine: "解锁未来案卷的先行预告。"
    },
    {
      id: "rising",
      min: 160,
      title: "雾港新锐侦探",
      tagline: "警署的人开始记住你的名字，林渡也乐意替你跑腿。",
      rewardTitle: "称号「雾港新锐侦探」",
      rewardLine: "林渡的协查：每桩案件第一次使用提示不扣评级。",
      freeHint: true
    },
    {
      id: "famous",
      min: 320,
      title: "雾港名侦探",
      tagline: "报童在街口喊你的名字，连旧城外的委托都寄到了档案室。",
      rewardTitle: "称号「雾港名侦探」",
      rewardLine: "名望带来的先行预告，会提前摆上你的书架。"
    },
    {
      id: "chief",
      min: 500,
      title: "警署首席顾问",
      tagline: "雾港警署的档案室，从此对你全天开放。",
      rewardTitle: "称号「警署首席顾问」",
      rewardLine: "最高名望称号；等新案卷装订完成，第一个送到你桌上。"
    }
  ];
  var DEFAULT_FRIEND_NOTE =
    "“灯先别关。”林渡说，“雾港的怪案子，总爱在亮着灯的地方敲门。”";

  var appEl = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");
  var toastRoot = document.getElementById("toast-root");

  var storageOK = true;
  var save = loadSave();
  var revealObserver = null;
  var audioCtx = null;
  var storyTimer = null;
  var lastRouteKey = null;
  var logEntrySeq = 0;

  var state = {
    view: "home",
    caseId: null,
    tab: "scene",
    sceneId: null,
    suspectId: null,
    evidenceFilter: "all",
    modal: null,
    hintIndex: 0,
    hintFree: false,
    verdictErrors: {},
    previousFocus: null,
    tabEnterKey: 0,
    notebookOpen: false,
    notebookZoom: 1
  };

  /* ------------------------------------------------------------------ */
  /* 基础工具                                                            */
  /* ------------------------------------------------------------------ */

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function icon(name, extraClass) {
    return (
      '<svg class="icon ' +
      (extraClass || "") +
      '" aria-hidden="true" focusable="false"><use href="#i-' +
      name +
      '"></use></svg>'
    );
  }

  function pad2(number) {
    return String(number).padStart(2, "0");
  }

  function clamp(number, min, max) {
    return Math.min(max, Math.max(min, number));
  }

  function getCase(caseId) {
    return CASE_MAP[caseId] || null;
  }

  function getEvidence(c, evidenceId) {
    return c.evidence.find(function (item) {
      return item.id === evidenceId;
    });
  }

  function getScene(c, sceneId) {
    return c.scenes.find(function (item) {
      return item.id === sceneId;
    });
  }

  function getSuspect(c, suspectId) {
    return c.suspects.find(function (item) {
      return item.id === suspectId;
    });
  }

  function categoryIcon(category) {
    return CATEGORY_ICON[category] || "file";
  }

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  /* ------------------------------------------------------------------ */
  /* 存档                                                                */
  /* ------------------------------------------------------------------ */

  function freshCaseSave() {
    return {
      evidence: [],
      hotspots: [],
      topics: [],
      presented: [],
      claimsHeard: [],
      timeline: [],
      challenges: [],
      wrongAccusations: 0,
      prematureAccusations: 0,
      logs: {},
      verdict: { culprit: "", method: "", motive: "" },
      wrongSubmits: 0,
      hintsUsed: 0,
      solved: false,
      rating: null,
      startedAt: null,
      completedAt: null,
      briefingSeen: false,
      storySeen: false,
      freeHintUsed: false,
      reward: null,
      activeScene: null,
      activeSuspect: null,
      lastTab: "scene"
    };
  }

  function freshSave() {
    return {
      version: 1,
      lastCase: null,
      settings: { sound: false },
      profile: { solved: {} },
      cases: {}
    };
  }

  function uniqueArray(value) {
    return Array.isArray(value)
      ? value.filter(function (item, index, list) {
          return typeof item === "string" && list.indexOf(item) === index;
        })
      : [];
  }

  function normalizeCaseSave(caseId, raw) {
    var base = freshCaseSave();
    if (!raw || typeof raw !== "object") return base;
    var c = getCase(caseId);
    var evidenceIds = c
      ? c.evidence.map(function (item) {
          return item.id;
        })
      : [];
    var hotspotIds = c
      ? c.scenes.reduce(function (all, scene) {
          return all.concat(
            scene.hotspots.map(function (item) {
              return item.id;
            })
          );
        }, [])
      : [];
    var topicKeys = c
      ? c.suspects.reduce(function (all, suspect) {
          return all.concat(
            suspect.topics.map(function (topic) {
              return suspect.id + ":" + topic.id;
            })
          );
        }, [])
      : [];
    var presentedKeys = [];
    if (c) {
      c.suspects.forEach(function (suspect) {
        c.evidence.forEach(function (ev) {
          presentedKeys.push(suspect.id + ":" + ev.id);
        });
      });
    }
    var logs = {};
    if (raw.logs && typeof raw.logs === "object") {
      Object.keys(raw.logs).forEach(function (suspectId) {
        if (Array.isArray(raw.logs[suspectId])) {
          logs[suspectId] = raw.logs[suspectId].filter(function (entry) {
            return entry && typeof entry === "object" && typeof entry.kind === "string";
          });
        }
      });
    }
    Object.keys(logs).forEach(function (suspectId) {
      logs[suspectId].forEach(function (entry) {
        if (entry.kind === "suspect" && !entry.uid) entry.uid = nextLineUid();
      });
    });
    var out = Object.assign(base, raw);
    out.evidence = uniqueArray(raw.evidence).filter(function (id) {
      return evidenceIds.indexOf(id) !== -1;
    });
    out.hotspots = uniqueArray(raw.hotspots).filter(function (id) {
      return hotspotIds.indexOf(id) !== -1;
    });
    out.topics = uniqueArray(raw.topics).filter(function (key) {
      return topicKeys.indexOf(key) !== -1;
    });
    out.presented = uniqueArray(raw.presented).filter(function (key) {
      return presentedKeys.indexOf(key) !== -1;
    });
    var claimIds = c
      ? c.timeClaims.map(function (claim) {
          return claim.id;
        })
      : [];
    var challengeIds = c
      ? c.challenges.map(function (challenge) {
          return challenge.id;
        })
      : [];
    out.claimsHeard = uniqueArray(raw.claimsHeard).filter(function (id) {
      return claimIds.indexOf(id) !== -1;
    });
    out.timeline = uniqueArray(raw.timeline).filter(function (id) {
      return claimIds.indexOf(id) !== -1;
    });
    out.challenges = uniqueArray(raw.challenges).filter(function (id) {
      return challengeIds.indexOf(id) !== -1;
    });
    out.wrongAccusations = Math.max(0, parseInt(raw.wrongAccusations, 10) || 0);
    out.prematureAccusations = Math.max(0, parseInt(raw.prematureAccusations, 10) || 0);
    out.logs = logs;
    out.verdict = Object.assign({ culprit: "", method: "", motive: "" }, raw.verdict || {});
    out.wrongSubmits = Math.max(0, parseInt(raw.wrongSubmits, 10) || 0);
    out.hintsUsed = Math.max(0, parseInt(raw.hintsUsed, 10) || 0);
    out.solved = Boolean(raw.solved);
    out.rating = raw.rating && typeof raw.rating === "object" ? raw.rating : null;
    out.startedAt = typeof raw.startedAt === "string" ? raw.startedAt : null;
    out.completedAt = typeof raw.completedAt === "string" ? raw.completedAt : null;
    out.briefingSeen = Boolean(raw.briefingSeen);
    out.storySeen = Boolean(raw.storySeen);
    out.freeHintUsed = Boolean(raw.freeHintUsed);
    out.reward = raw.reward && typeof raw.reward === "object" ? raw.reward : null;
    out.lastTab = TAB_META[raw.lastTab] ? raw.lastTab : "scene";
    out.activeScene = typeof raw.activeScene === "string" ? raw.activeScene : null;
    out.activeSuspect = typeof raw.activeSuspect === "string" ? raw.activeSuspect : null;
    return out;
  }

  function loadSave() {
    var base = freshSave();
    try {
      var raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
      if (!raw || typeof raw !== "object") return base;
      base.lastCase = getCase(raw.lastCase) ? raw.lastCase : null;
      base.settings = Object.assign({ sound: false }, raw.settings || {});
      base.settings.sound = Boolean(base.settings.sound);
      if (raw.cases && typeof raw.cases === "object") {
        CASES.forEach(function (c) {
          if (raw.cases[c.id]) {
            base.cases[c.id] = normalizeCaseSave(c.id, raw.cases[c.id]);
          }
        });
      }
      base.profile = normalizeProfile(raw.profile, base.cases);
      return base;
    } catch (error) {
      storageOK = false;
      return base;
    }
  }

  function persist() {
    if (!storageOK) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
      return true;
    } catch (error) {
      storageOK = false;
      return false;
    }
  }

  function getCaseSave(caseId, create) {
    if (!getCase(caseId)) return null;
    if (!save.cases[caseId] && create !== false) {
      save.cases[caseId] = freshCaseSave();
    }
    return save.cases[caseId] || null;
  }

  /* ------------------------------------------------------------------ */
  /* 调查员档案、名望与奖励                                              */
  /* ------------------------------------------------------------------ */

  function normalizeProfile(raw, cases) {
    var profile = { solved: {} };
    if (raw && typeof raw === "object" && raw.solved && typeof raw.solved === "object") {
      Object.keys(raw.solved).forEach(function (caseId) {
        if (!getCase(caseId)) return;
        var entry = raw.solved[caseId];
        if (!entry || typeof entry !== "object") return;
        var grade = GRADE_META[entry.grade] ? entry.grade : "A";
        var stored = parseInt(entry.reputation, 10);
        profile.solved[caseId] = {
          grade: grade,
          reputation: Number.isFinite(stored) && stored >= 0 ? stored : REPUTATION_BY_GRADE[grade],
          solvedAt: typeof entry.solvedAt === "string" ? entry.solvedAt : null
        };
      });
    }
    /* 兼容旧存档：案件已经结案，但 profile 里还没有登记记录。 */
    if (cases && typeof cases === "object") {
      CASES.forEach(function (c) {
        var cs = cases[c.id];
        if (cs && cs.solved && !profile.solved[c.id]) {
          var grade = cs.rating && GRADE_META[cs.rating.grade] ? cs.rating.grade : "A";
          profile.solved[c.id] = {
            grade: grade,
            reputation: REPUTATION_BY_GRADE[grade],
            solvedAt: cs.completedAt || null
          };
        }
      });
    }
    return profile;
  }

  function ensureProfile() {
    if (!save.profile || typeof save.profile !== "object") save.profile = { solved: {} };
    if (!save.profile.solved || typeof save.profile.solved !== "object") {
      save.profile.solved = {};
    }
    return save.profile;
  }

  function profileReputation() {
    var profile = ensureProfile();
    return Object.keys(profile.solved).reduce(function (total, caseId) {
      var entry = profile.solved[caseId];
      return total + Math.max(0, parseInt(entry && entry.reputation, 10) || 0);
    }, 0);
  }

  function findRankIndex(reputation) {
    var index = 0;
    RANKS.forEach(function (rank, i) {
      if (reputation >= rank.min) index = i;
    });
    return index;
  }

  function getProfile() {
    var profile = ensureProfile();
    var solvedIds = CASES.filter(function (c) {
      return Boolean(profile.solved[c.id]);
    });
    var reputation = profileReputation();
    var rankIndex = findRankIndex(reputation);
    var rank = RANKS[rankIndex];
    var nextRank = RANKS[rankIndex + 1] || null;
    var progress = nextRank
      ? clamp((reputation - rank.min) / Math.max(1, nextRank.min - rank.min), 0, 1)
      : 1;
    var badges = solvedIds.map(function (c) {
      var reward = c.reward || {};
      return {
        caseId: c.id,
        caseTitle: c.title,
        badgeId: reward.badgeId || "seal_" + c.id,
        badgeName: reward.badgeName || c.title,
        badgeIcon: reward.badgeIcon || "medal",
        badgeLine: reward.badgeLine || "",
        grade: profile.solved[c.id].grade,
        solvedAt: profile.solved[c.id].solvedAt
      };
    });
    var latestCase = null;
    solvedIds.forEach(function (c) {
      if (!latestCase) {
        latestCase = c;
        return;
      }
      var a = profile.solved[latestCase.id].solvedAt || "";
      var b = profile.solved[c.id].solvedAt || "";
      if (b >= a) latestCase = c;
    });
    var freeRank = RANKS.find(function (item) {
      return item.freeHint;
    });
    return {
      reputation: reputation,
      rankIndex: rankIndex,
      rank: rank,
      nextRank: nextRank,
      progress: progress,
      solvedIds: solvedIds,
      solvedCount: solvedIds.length,
      solvedMap: profile.solved,
      badges: badges,
      latestCase: latestCase,
      unlockedIncoming: INCOMING.filter(function (item) {
        return reputation >= item.unlockReputation;
      }),
      hasFreeHint: Boolean(freeRank && reputation >= freeRank.min)
    };
  }

  function grantCaseReward(c, cs) {
    var profile = ensureProfile();
    var before = profileReputation();
    var grade = cs.rating && GRADE_META[cs.rating.grade] ? cs.rating.grade : "A";
    var gained = REPUTATION_BY_GRADE[grade] || 100;
    if (!profile.solved[c.id]) {
      profile.solved[c.id] = {
        grade: grade,
        reputation: gained,
        solvedAt: cs.completedAt || new Date().toISOString()
      };
    }
    var after = profileReputation();
    var newlyUnlockedRanks = RANKS.filter(function (rank) {
      return rank.min > before && rank.min <= after;
    });
    var highestNewRank = newlyUnlockedRanks.length
      ? newlyUnlockedRanks[newlyUnlockedRanks.length - 1]
      : null;
    var rankAfter = RANKS[findRankIndex(after)];
    var incomingUnlocked = INCOMING.filter(function (item) {
      return item.unlockReputation > before && item.unlockReputation <= after;
    }).map(function (item) {
      return { id: item.id, label: item.label, title: item.title };
    });
    var reward = c.reward || {};
    return {
      reputationGained: gained,
      reputationBefore: before,
      reputationAfter: after,
      rankIdAfter: rankAfter.id,
      rankTitleAfter: rankAfter.title,
      newRankId: highestNewRank ? highestNewRank.id : null,
      newRankTitle: highestNewRank ? highestNewRank.title : null,
      newRankRewardTitle: highestNewRank ? highestNewRank.rewardTitle : null,
      newRankRewardLine: highestNewRank ? highestNewRank.rewardLine : null,
      badgeId: reward.badgeId || "seal_" + c.id,
      badgeName: reward.badgeName || c.title,
      badgeLine: reward.badgeLine || "",
      unlockedIncoming: incomingUnlocked
    };
  }

  /* ------------------------------------------------------------------ */
  /* 进度与统计                                                          */
  /* ------------------------------------------------------------------ */

  function allHotspots(c) {
    var list = [];
    c.scenes.forEach(function (scene) {
      scene.hotspots.forEach(function (hotspot) {
        list.push({ scene: scene, hotspot: hotspot });
      });
    });
    return list;
  }

  function allTopicEntries(c) {
    var list = [];
    c.suspects.forEach(function (suspect) {
      suspect.topics.forEach(function (topic) {
        list.push({ suspect: suspect, topic: topic, key: suspect.id + ":" + topic.id });
      });
    });
    return list;
  }

  function keyEvidenceList(c) {
    return c.evidence.filter(function (item) {
      return item.key;
    });
  }

  function missingKeyEvidence(c, cs) {
    return keyEvidenceList(c).filter(function (item) {
      return cs.evidence.indexOf(item.id) === -1;
    });
  }

  function foundHotspotCount(c, cs) {
    return allHotspots(c).filter(function (entry) {
      return cs.hotspots.indexOf(entry.hotspot.id) !== -1;
    }).length;
  }

  function countAskedTopics(c, cs) {
    return allTopicEntries(c).filter(function (entry) {
      return cs.topics.indexOf(entry.key) !== -1;
    }).length;
  }

  function countSuspectAsked(suspect, cs) {
    return suspect.topics.filter(function (topic) {
      return cs.topics.indexOf(suspect.id + ":" + topic.id) !== -1;
    }).length;
  }

  function computeOverallProgress(c, cs) {
    var hotspotsTotal = allHotspots(c).length || 1;
    var evidenceTotal = c.evidence.length || 1;
    var topicsTotal = allTopicEntries(c).length || 1;
    var score =
      (foundHotspotCount(c, cs) / hotspotsTotal) * 0.4 +
      (cs.evidence.length / evidenceTotal) * 0.3 +
      (countAskedTopics(c, cs) / topicsTotal) * 0.3;
    return Math.round(clamp(score, 0, 1) * 100);
  }

  function hasProgress(cs) {
    return (
      !!cs &&
      (cs.evidence.length > 0 ||
        cs.hotspots.length > 0 ||
        cs.topics.length > 0 ||
        cs.presented.length > 0)
    );
  }

  function isHotspotAvailable(hotspot, cs) {
    return (hotspot.requiresEvidence || []).every(function (evidenceId) {
      return cs.evidence.indexOf(evidenceId) !== -1;
    });
  }

  function topicLockReason(topic, cs) {
    var missingEvidence = (topic.requiresEvidence || []).some(function (evidenceId) {
      return cs.evidence.indexOf(evidenceId) === -1;
    });
    var missingTopics = (topic.requiresTopics || []).some(function (topicKey) {
      return cs.topics.indexOf(topicKey) === -1;
    });
    if (missingEvidence && missingTopics) return "需要相关证物，并先问清其他问题";
    if (missingEvidence) return "需要相关证物";
    if (missingTopics) return "需要先问清其他问题";
    return "";
  }

  function isSuspectPresented(cs, suspectId, evidenceId) {
    return cs.presented.indexOf(suspectId + ":" + evidenceId) !== -1;
  }

  function getSiteStats() {
    var scenes = 0;
    var hotspots = 0;
    var suspects = 0;
    var evidence = 0;
    CASES.forEach(function (c) {
      scenes += c.scenes.length;
      suspects += c.suspects.length;
      evidence += c.evidence.length;
      hotspots += allHotspots(c).length;
    });
    return { cases: CASES.length, scenes: scenes, hotspots: hotspots, suspects: suspects, evidence: evidence };
  }

  function getHomeCta() {
    if (!CASES.length) {
      return { href: "#cases", primaryLabel: "查看案卷", navLabel: "开始探案" };
    }
    var lastCase = getCase(save.lastCase);
    var lastSave = lastCase ? save.cases[lastCase.id] : null;
    var resume = null;
    if (
      lastCase &&
      lastSave &&
      lastSave.startedAt &&
      !lastSave.solved &&
      hasProgress(lastSave)
    ) {
      resume = { c: lastCase, cs: lastSave };
    }
    if (!resume) {
      var started = CASES.filter(function (c) {
        var cs = save.cases[c.id];
        return cs && cs.startedAt && !cs.solved && hasProgress(cs);
      });
      if (started.length) {
        var c = started[0];
        resume = { c: c, cs: save.cases[c.id] };
      }
    }
    if (resume) {
      return {
        href: "#/case/" + resume.c.id,
        primaryLabel: "继续调查 · " + resume.c.title,
        navLabel: "继续探案",
        shortLabel: "继续调查",
        caseItem: resume.c
      };
    }
    var unsolved = CASES.find(function (c) {
      var cs = save.cases[c.id];
      return !cs || !cs.solved;
    });
    if (unsolved) {
      return {
        href: "#/case/" + unsolved.id,
        primaryLabel: "翻开" + unsolved.label + " · " + unsolved.title,
        navLabel: "开始探案",
        shortLabel: "翻开案卷",
        caseItem: unsolved
      };
    }
    var first = CASES[0];
    return {
      href: "#/case/" + first.id,
      primaryLabel: "重温第一案 · " + first.title,
      navLabel: "重读案卷",
      shortLabel: "重温案卷",
      caseItem: first
    };
  }

  function formatReportDate(iso) {
    if (!iso) return "今日";
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "今日";
    return date.getFullYear() + "." + pad2(date.getMonth() + 1) + "." + pad2(date.getDate());
  }

  /* ------------------------------------------------------------------ */
  /* 路由与视图切换                                                      */
  /* ------------------------------------------------------------------ */

  function parseRoute() {
    var match = (window.location.hash || "").match(/^#\/case\/([a-z0-9-]+)/i);
    if (match && getCase(match[1])) return { view: "play", caseId: match[1] };
    return { view: "home" };
  }

  function handleRoute(force) {
    var route = parseRoute();
    var key = route.view === "play" ? "case:" + route.caseId : "home";
    if (!force && key === lastRouteKey) return;
    lastRouteKey = key;
    if (route.view === "play") enterCase(route.caseId);
    else enterHome();
  }

  /* 统一的站内跳转：真实点击与脚本导航都走这里，不依赖 hashchange 一定触发。 */
  function navigateTo(path) {
    if (!path || path.charAt(0) !== "#") {
      window.location.href = path;
      return;
    }
    var same = window.location.hash === path;
    lastRouteKey = null;
    if (!same) {
      try {
        window.history.pushState(null, "", path);
      } catch (error) {
        window.location.hash = path;
      }
    }
    handleRoute(true);
  }

  function enterHome() {
    closeModal(true);
    state.view = "home";
    state.caseId = null;
    state.modal = null;
    state.notebookOpen = false;
    state.verdictErrors = {};
    document.title = "雾灯档案 · 原创互动探案";
    document.body.classList.remove("is-playing");
    renderApp();
    window.scrollTo(0, 0);
  }

  function enterCase(caseId) {
    var c = getCase(caseId);
    if (!c) {
      enterHome();
      return;
    }
    closeModal(true);
    var cs = getCaseSave(caseId, true);
    state.view = "play";
    state.caseId = caseId;
    state.tab = TAB_META[cs.lastTab] ? cs.lastTab : "scene";
    state.sceneId =
      c.scenes.find(function (item) {
        return item.id === cs.activeScene;
      }) && cs.activeScene
        ? cs.activeScene
        : c.scenes[0].id;
    state.suspectId =
      c.suspects.find(function (item) {
        return item.id === cs.activeSuspect;
      }) && cs.activeSuspect
        ? cs.activeSuspect
        : c.suspects[0].id;
    state.evidenceFilter = "all";
    state.hintIndex = 0;
    state.hintFree = false;
    state.verdictErrors = {};
    state.tabEnterKey += 1;
    if (!cs.startedAt) cs.startedAt = new Date().toISOString();
    if (!cs.activeScene) cs.activeScene = state.sceneId;
    if (!cs.activeSuspect) cs.activeSuspect = state.suspectId;
    save.lastCase = caseId;
    cs.lastTab = state.tab;
    persist();
    document.title = c.title + " · 雾灯档案";
    document.body.classList.add("is-playing");
    renderApp();
    window.scrollTo(0, 0);
    if (!cs.storySeen && !cs.solved && c.story) {
      openModal({ type: "story", caseId: caseId, index: 0, firstTime: true });
    } else if (!cs.briefingSeen) {
      openModal({ type: "briefing", firstTime: true });
    }
  }

  function renderApp(options) {
    var opts = options || {};
    var scrollY = window.scrollY;
    if (state.view === "play") {
      appEl.innerHTML = renderPlay();
      afterPlayRender(opts);
    } else {
      appEl.innerHTML = renderHome();
      initHomeEnhancements();
    }
    if (opts.keepScroll) {
      window.scrollTo(0, scrollY);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 首页                                                                */
  /* ------------------------------------------------------------------ */

  function renderSiteNav(cta) {
    return (
      '<header class="site-nav" data-nav>' +
      '<div class="nav-inner">' +
      '<a class="brand" href="#/" aria-label="雾灯档案首页">' +
      '<span class="brand-mark">' +
      icon("logo") +
      "</span>" +
      '<span class="brand-text"><strong>雾灯档案</strong><small>FOGLIGHT FILES</small></span>' +
      "</a>" +
      '<nav class="nav-links" aria-label="页面导航">' +
      '<button type="button" data-action="scroll-to" data-target="profile">侦探档案</button>' +
      '<button type="button" data-action="scroll-to" data-target="cases">案卷大厅</button>' +
      '<button type="button" data-action="scroll-to" data-target="how-to">玩法说明</button>' +
      '<button type="button" data-action="scroll-to" data-target="about">关于档案</button>' +
      "</nav>" +
      '<a class="btn btn-primary btn-nav" href="' +
      cta.href +
      '">' +
      esc(cta.navLabel) +
      icon("arrow-right") +
      "</a>" +
      "</div>" +
      "</header>"
    );
  }

  function renderHeroStage(heroCase) {
    var suspects = heroCase.suspects.slice(0, 3);
    var polaroidClasses = ["hero-p1", "hero-p2", "hero-p3"];
    return (
      '<div class="hero-stage reveal" style="--delay:220ms" aria-hidden="true">' +
      '<div class="stage-glow"></div>' +
      '<div class="stage-ring stage-ring-a"></div>' +
      '<div class="stage-ring stage-ring-b"></div>' +
      '<span class="stage-time">00 : 00</span>' +
      '<svg class="hero-threads" viewBox="0 0 620 640" preserveAspectRatio="none">' +
      '<path d="M352 86 C432 86 462 100 506 132"/>' +
      '<path d="M378 300 C420 300 446 290 492 276"/>' +
      '<path d="M318 478 C366 514 408 524 468 508"/>' +
      '<path d="M296 80 C250 54 188 66 152 100"/>' +
      '<path d="M76 540 C160 570 260 570 348 552"/>' +
      '<circle cx="352" cy="86" r="5"/>' +
      '<circle cx="506" cy="132" r="6"/>' +
      '<circle cx="378" cy="300" r="5"/>' +
      '<circle cx="492" cy="276" r="6"/>' +
      '<circle cx="318" cy="478" r="5"/>' +
      '<circle cx="468" cy="508" r="6"/>' +
      "</svg>" +
      '<article class="hero-file">' +
      '<span class="file-tape"></span>' +
      '<div class="file-top"><span>雾港钟楼修复行会</span><span class="file-no">NO. 013</span></div>' +
      '<div class="file-kicker">CASE FILE · 第一案</div>' +
      '<div class="file-cover"><img src="' +
      esc(heroCase.cover) +
      '" alt=""></div>' +
      '<div class="file-body">' +
      "<h2>钟楼里的<br>第十三声</h2>" +
      "<p>失踪 · 密室 · 一只从里面反锁的门</p>" +
      '<div class="file-meta"><span>' +
      icon("clock") +
      " 00:00</span><span>" +
      icon("pin") +
      " 雾港老城</span><span>" +
      icon("user") +
      " 3 名涉案人</span></div>" +
      "</div>" +
      '<div class="file-bottom"><span>FOGLIGHT FILES</span><span>第 013 号档案</span></div>' +
      "</article>" +
      suspects
        .map(function (suspect, index) {
          return (
            '<div class="hero-polaroid ' +
            polaroidClasses[index] +
            '">' +
            '<span class="mini-pin"></span>' +
            '<img src="' +
            esc(suspect.avatar) +
            '" alt="">' +
            "<span>" +
            esc(suspect.name) +
            "</span><small>" +
            esc(suspect.role.split(" · ")[0]) +
            "</small>" +
            "</div>"
          );
        })
        .join("") +
      '<div class="hero-tag"><span class="tag-icon">' +
      icon("fingerprint") +
      "</span><span><small>证物 · 07</small><strong>第十三声，不是鬼。</strong></span></div>" +
      '<div class="hero-lens">' +
      icon("search") +
      "</div>" +
      '<div class="hero-clockchip">' +
      icon("clock") +
      " 距天亮还有 6 小时</div>" +
      "</div>"
    );
  }

  function renderProfileSection() {
    var profile = getProfile();
    var rank = profile.rank;
    var next = profile.nextRank;
    var pct = Math.round(profile.progress * 100);
    var nextText = next
      ? "距「" + next.title + "」还差 " + Math.max(0, next.min - profile.reputation) + " 名望"
      : "你已经站上雾港名望的最高一档";
    var nextReward = next
      ? "名望 " +
        next.min +
        " · " +
        next.rewardTitle +
        "<br><span>" +
        esc(next.rewardLine) +
        "</span>"
      : "你已经是雾港警署最信任的调查员。";
    var latest = profile.latestCase;
    var friendNote = latest && latest.reward && latest.reward.friendNote
      ? latest.reward.friendNote
      : DEFAULT_FRIEND_NOTE;
    var friendLabel = latest ? "林渡的留言 · " + esc(latest.label) : "林渡的留言";
    var sealsHtml = CASES.map(function (c) {
      var entry = profile.solvedMap[c.id];
      var reward = c.reward || {};
      if (entry) {
        return (
          '<div class="seal-badge is-earned"><span class="seal-icon">' +
          icon(reward.badgeIcon || "medal") +
          '</span><div><strong>' +
          esc(reward.badgeName || c.title) +
          "</strong><small>" +
          esc(c.label) +
          " · 评级 " +
          esc(entry.grade) +
          "</small></div></div>"
        );
      }
      return (
        '<div class="seal-badge is-empty"><span class="seal-icon">' +
        icon("lock") +
        '</span><div><strong>待解锁的案卷印章</strong><small>完成' +
        esc(c.label) +
        "后盖在这里</small></div></div>"
      );
    }).join("");
    var rankDots = RANKS.map(function (item) {
      return (
        '<span class="rank-step' +
        (profile.reputation >= item.min ? " is-reached" : "") +
        '" title="' +
        esc(item.title + " · 名望 " + item.min) +
        '"></span>'
      );
    }).join("");
    return (
      '<section class="section profile-section" id="profile" aria-labelledby="profile-title">' +
      '<div class="section-head">' +
      '<div><div class="eyebrow reveal"><i class="eyebrow-dot"></i>DETECTIVE PROFILE</div><h2 class="reveal" id="profile-title" style="--delay:60ms">侦探档案</h2></div>' +
      '<p class="section-note reveal" style="--delay:110ms">每结一案，雾港就多记住你一分。名望会换来称号、案卷印章，以及提前阅览未来案卷的资格。</p>' +
      "</div>" +
      '<div class="profile-card reveal">' +
      '<div class="profile-main">' +
      '<div class="profile-id"><span class="profile-emblem">' +
      icon("search") +
      '</span><div><span class="eyebrow"><i class="eyebrow-dot"></i>雾港 · 调查员</span><h3>调查员 <em>Lv.' +
      (profile.rankIndex + 1) +
      " " +
      esc(rank.title) +
      "</em></h3><p>" +
      esc(rank.tagline) +
      "</p></div></div>" +
      '<div class="profile-fame"><div class="fame-top"><span>名望</span><strong>' +
      profile.reputation +
      "</strong><em>" +
      esc(nextText) +
      '</em></div><div class="fame-bar"><i style="width:' +
      pct +
      '%"></i></div><div class="fame-scale"><span>' +
      esc(rank.title) +
      "</span><span>" +
      (next ? esc(next.title) : "最高名望") +
      '</span></div><div class="rank-dots" aria-hidden="true">' +
      rankDots +
      "</div></div>" +
      '<div class="profile-stats"><div><strong>' +
      profile.solvedCount +
      "<small>/" +
      CASES.length +
      "</small></strong><span>已结案卷</span></div><div><strong>" +
      profile.badges.length +
      "</strong><span>案卷印章</span></div><div><strong>" +
      profile.unlockedIncoming.length +
      "<small>/" +
      INCOMING.length +
      "</small></strong><span>预告解锁</span></div></div>" +
      "</div>" +
      '<div class="profile-side"><div class="profile-side-block"><span class="mini-label">案卷印章</span><div class="seal-list">' +
      sealsHtml +
      '</div></div><div class="profile-next"><span class="mini-label">下一档奖励</span><p>' +
      nextReward +
      "</p></div></div>" +
      '<div class="profile-friend"><span class="friend-avatar"><img src="assets/portraits/lin-du.svg" alt="林渡"></span><div><span class="mini-label">' +
      friendLabel +
      "</span><p>" +
      esc(friendNote) +
      "</p></div></div>" +
      "</div>" +
      "</section>"
    );
  }

  function renderIncomingShelf() {
    if (!INCOMING.length) return "";
    var profile = getProfile();
    var cards = INCOMING.map(function (item, index) {
      var unlocked = profile.reputation >= item.unlockReputation;
      if (!unlocked) {
        return (
          '<article class="incoming-card is-locked reveal" style="--delay:' +
          index * 70 +
          'ms" aria-label="尚未解锁的未来案卷预告"><div class="incoming-top"><span class="incoming-label">' +
          esc(item.label) +
          '</span><span class="incoming-lock">' +
          icon("lock") +
          '</span></div><div class="incoming-lockmark">' +
          icon("lock") +
          "</div><h3>预告尚未解锁</h3><p>名望达到 <strong>" +
          item.unlockReputation +
          "</strong> 后，可提前阅览这一卷的先行预告。</p><div class=\"incoming-foot\"><span>" +
          esc(item.previewNote || "整理中") +
          "</span><em>尚未开放</em></div></article>"
        );
      }
      return (
        '<article class="incoming-card is-unlocked reveal" style="--delay:' +
        index * 70 +
        'ms"><div class="incoming-top"><span class="incoming-label">' +
        esc(item.label) +
        '</span><span class="incoming-unlocked">' +
        icon("check") +
        ' 预告已解锁</span></div><div class="incoming-icon">' +
        icon(item.icon || "file") +
        '</div><span class="incoming-genre">' +
        esc(item.genre) +
        "</span><h3>" +
        esc(item.title) +
        "</h3><p>" +
        esc(item.blurb) +
        '</p><div class="incoming-foot"><span>' +
        icon("lock") +
        " " +
        esc(item.previewNote || "案卷整理中") +
        "</span><em>尚未开放</em></div></article>"
      );
    }).join("");
    return (
      '<div class="incoming-block"><div class="incoming-head"><div><span class="mini-label">未来案卷 · 先行预告</span><p>案子还在整理，但名望够高的人可以先看到下一卷的目录。每解锁一档名望，书架就会多亮一盏灯。</p></div><span class="incoming-count">' +
      icon("lock") +
      " 已解锁 " +
      profile.unlockedIncoming.length +
      " / " +
      INCOMING.length +
      '</span></div><div class="incoming-grid">' +
      cards +
      "</div></div>"
    );
  }

  function renderHome() {
    if (!CASES.length) {
      return '<div class="home-page"><main class="empty-home"><h1>案卷正在整理中</h1><p>请稍后再来。</p></main></div>';
    }
    var cta = getHomeCta();
    var stats = getSiteStats();
    var heroCase = CASES[0];
    var marqueeItems = [
      "雾港档案",
      "原创互动探案",
      "没有超自然",
      "只有还没被看见的人心",
      "无血腥",
      "无跳吓",
      "只考验观察与逻辑"
    ];
    var marquee =
      marqueeItems
        .map(function (text) {
          return "<span>" + text + "</span><i></i>";
        })
        .join("") + "";
    var steps = [
      {
        icon: "search",
        title: "勘察现场",
        text: "点击画面里的琥珀色光点，把看见的一切收进证物夹。有些位置，要找到前置线索才会出现。"
      },
      {
        icon: "user",
        title: "询问嫌疑人",
        text: "同一件事，不同的人有不同的说法。试着把证物摆到桌上——真正让谎言松动的，往往不是追问。"
      },
      {
        icon: "fingerprint",
        title: "比对证物",
        text: "关键证物带金色标记。翻开卡片看看「推论」：它证明了什么，又还不能证明什么。"
      },
      {
        icon: "scales",
        title: "提交结案",
        text: "选清责任人、手法与动机。证据链不完整，报告不会被受理；推理对不上，报告会被退回。"
      }
    ];
    var casesHtml = CASES.map(renderCaseCard).join("");
    return (
      '<div class="home-page">' +
      renderSiteNav(cta) +
      "<main>" +
      '<section class="hero" aria-labelledby="hero-title">' +
      '<div class="hero-bg" aria-hidden="true"><span class="hero-blob blob-a"></span><span class="hero-blob blob-b"></span><span class="hero-grid-lines"></span></div>' +
      '<div class="hero-inner">' +
      '<div class="hero-copy">' +
      '<div class="eyebrow reveal"><i class="eyebrow-dot"></i>FOGLIGHT FILES · 互动探案档案</div>' +
      '<h1 class="hero-title reveal" id="hero-title" style="--delay:70ms">雾起时，<br><span class="hero-title-accent">真相还醒着。</span></h1>' +
      '<p class="hero-lead reveal" style="--delay:140ms">有些案子没有尸检报告，只有一只从里面反锁的门、一口多响了一声的钟，和三个说法各异的当事人。你是被请来翻案卷的人——在雾散之前，把真相拼完整。</p>' +
      '<div class="hero-actions reveal" style="--delay:200ms">' +
      '<a class="btn btn-primary btn-lg" href="' +
      cta.href +
      '">' +
      esc(cta.primaryLabel) +
      icon("arrow-right") +
      "</a>" +
      '<button type="button" class="btn btn-ghost btn-lg" data-action="scroll-to" data-target="cases">查看案卷大厅</button>' +
      "</div>" +
      '<div class="hero-notice reveal" style="--delay:250ms">' +
      icon("eye") +
      " 含悬疑氛围与轻微紧张感 · 无血腥画面 · 无突然惊吓" +
      "</div>" +
      '<div class="hero-proof reveal" style="--delay:300ms">' +
      '<div class="proof-item"><strong>' +
      stats.cases +
      '</strong><span>桩完整案件</span></div>' +
      '<div class="proof-item"><strong>' +
      stats.suspects +
      '</strong><span>位涉案人</span></div>' +
      '<div class="proof-item"><strong>' +
      stats.evidence +
      '</strong><span>份可查证物</span></div>' +
      "</div>" +
      "</div>" +
      renderHeroStage(heroCase) +
      "</div>" +
      '<div class="hero-scroll" aria-hidden="true"><span>向下翻阅</span><i></i></div>' +
      "</section>" +
      '<div class="marquee" aria-hidden="true"><div class="marquee-track">' +
      marquee +
      marquee +
      "</div></div>" +
      renderProfileSection() +
      '<section class="section cases" id="cases" aria-labelledby="cases-title">' +
      '<div class="section-head">' +
      '<div><div class="eyebrow reveal"><i class="eyebrow-dot"></i>THE CASE FILES</div><h2 class="reveal" id="cases-title" style="--delay:60ms">待翻开的案卷</h2></div>' +
      '<p class="section-note reveal" style="--delay:110ms">每一桩案子都可以独立游玩。进度只保存在这台设备的浏览器里，关掉页面也不会丢。</p>' +
      "</div>" +
      '<div class="case-grid">' +
      casesHtml +
      "</div>" +
      renderIncomingShelf() +
      "</section>" +
      '<section class="interlude" aria-label="档案摘录"><div class="interlude-inner reveal">' +
      '<span class="interlude-mark">' +
      icon("quote") +
      "</span>" +
      "<blockquote>没有超自然。<br>只有还没被看见的人心。</blockquote>" +
      "<cite>——《雾灯档案》编辑手记</cite>" +
      "</div></section>" +
      '<section class="section howto" id="how-to" aria-labelledby="howto-title">' +
      '<div class="section-head">' +
      '<div><div class="eyebrow reveal"><i class="eyebrow-dot"></i>HOW TO PLAY</div><h2 class="reveal" id="howto-title" style="--delay:60ms">一场调查，四步结案</h2></div>' +
      '<p class="section-note reveal" style="--delay:110ms">不需要记笔记，也不用背设定。你只需要看懂每个人在隐藏什么。</p>' +
      "</div>" +
      '<div class="steps-grid">' +
      steps
        .map(function (step, index) {
          return (
            '<article class="step-card reveal" style="--delay:' +
            index * 80 +
            'ms">' +
            '<div class="step-top"><span class="step-no">0' +
            (index + 1) +
            '</span><span class="step-icon">' +
            icon(step.icon) +
            "</span></div>" +
            "<h3>" +
            step.title +
            "</h3><p>" +
            step.text +
            "</p></article>"
          );
        })
        .join("") +
      "</div>" +
      "</section>" +
      '<section class="about-section" id="about" aria-labelledby="about-title">' +
      '<div class="about-card reveal">' +
      '<div class="about-left"><span class="about-mark">' +
      icon("book") +
      '</span><div><div class="eyebrow"><i class="eyebrow-dot"></i>ABOUT THE ARCHIVE</div><h2 id="about-title">关于这份档案</h2></div></div>' +
      '<div class="about-copy"><p>《雾灯档案》里的案件、人物与地点均为原创虚构，灵感来自黄金时代推理与密室谜题，但故事不依附于任何已有作品。如与现实人物、机构或事件雷同，纯属巧合。</p>' +
      '<p>这里没有血腥画面、突然惊吓或恐怖音效。你面对的只是几间安静的屋子、几个体面的人，以及他们各自不肯说出口的那半句话。</p></div>' +
      '<div class="about-stamp" aria-hidden="true"><span>原创</span><small>ORIGINAL CASES</small></div>' +
      "</div>" +
      "</section>" +
      "</main>" +
      renderFooter() +
      "</div>"
    );
  }

  function renderCaseCard(c, index) {
    var cs = save.cases[c.id];
    var started = Boolean(cs && cs.startedAt);
    var solved = Boolean(cs && cs.solved);
    var progress = started ? (solved ? 100 : computeOverallProgress(c, cs)) : 0;
    var ctaLabel = solved ? "重读案卷" : started ? "继续调查" : "翻开案卷";
    var coverBadge = solved
      ? '<span class="case-solved-stamp">已结案</span>'
      : '<span class="case-unopened">' +
        (started ? "调查中 " + progress + "%" : "未启封") +
        "</span>";
    var progressHtml = started
      ? '<div class="case-progress"><div class="case-progress-top"><span>' +
        (solved ? "调查完成" : "当前进度") +
        "</span><strong>" +
        progress +
        '%</strong></div><div class="bar"><i style="width:' +
        progress +
        '%"></i></div></div>'
      : "";
    var gradeHtml =
      solved && cs.rating && cs.rating.grade
        ? '<span class="grade-chip">评级 ' + esc(cs.rating.grade) + "</span>"
        : "";
    return (
      '<article class="case-card reveal' +
      (solved ? " is-solved" : "") +
      '" style="--delay:' +
      (index * 90 + 60) +
      'ms">' +
      '<a class="case-cover" href="#/case/' +
      c.id +
      '" aria-label="打开案卷：' +
      esc(c.title) +
      '">' +
      '<img src="' +
      esc(c.cover) +
      '" alt="' +
      esc(c.scenes[0].alt) +
      '" loading="lazy">' +
      '<span class="case-cover-shade"></span>' +
      '<span class="case-cover-top"><span class="case-no">CASE 0' +
      c.order +
      "</span>" +
      coverBadge +
      "</span>" +
      '<span class="case-cover-tags">' +
      c.genre
        .split(" · ")
        .map(function (tag) {
          return "<span>" + esc(tag) + "</span>";
        })
        .join("") +
      "</span>" +
      '<span class="case-wax" aria-hidden="true">雾</span>' +
      "</a>" +
      '<div class="case-body">' +
      '<div class="case-kicker"><span>' +
      esc(c.label) +
      '</span><i></i><span>' +
      esc(c.genre) +
      "</span></div>" +
      "<h3><a href=\"#/case/" +
      c.id +
      '">' +
      esc(c.title) +
      "</a></h3>" +
      '<p class="case-tagline">' +
      esc(c.tagline) +
      "</p>" +
      '<div class="case-meta"><span>' +
      icon("clock") +
      esc(c.duration) +
      "</span><span>" +
      icon("user") +
      c.suspects.length +
      " 位涉案人</span><span>" +
      icon("pin") +
      c.scenes.length +
      " 处现场</span></div>" +
      progressHtml +
      '<div class="case-foot">' +
      '<a class="btn btn-seal" href="#/case/' +
      c.id +
      '">' +
      ctaLabel +
      gradeHtml +
      icon("arrow-right") +
      "</a>" +
      '<span class="case-foot-note">' +
      (started ? (solved ? "案卷已归档" : "进度自动保存") : "约 " + esc(c.duration)) +
      "</span>" +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function renderFooter() {
    return (
      '<footer class="site-footer">' +
      '<div class="footer-inner">' +
      '<div class="footer-brand"><a class="brand" href="#/" aria-label="雾灯档案首页"><span class="brand-mark">' +
      icon("logo") +
      '</span><span class="brand-text"><strong>雾灯档案</strong><small>FOGLIGHT FILES</small></span></a>' +
      '<p>把案卷翻到最后一页，<br>再把灯留给下一位调查员。</p></div>' +
      '<div class="footer-col"><span class="footer-title">档案室</span><button type="button" data-action="scroll-to" data-target="profile">侦探档案</button><button type="button" data-action="scroll-to" data-target="cases">案卷大厅</button><button type="button" data-action="scroll-to" data-target="how-to">玩法说明</button><button type="button" data-action="scroll-to" data-target="about">关于档案</button></div>' +
      '<div class="footer-col"><span class="footer-title">调查须知</span><span>进度保存在本机浏览器</span><span>无需登录 · 无需联网</span><span>原创虚构 · 无血腥跳吓</span></div>' +
      "</div>" +
      '<div class="footer-bottom"><span>© ' +
      new Date().getFullYear() +
      " 雾灯档案 · 原创互动探案</span><span>FOGLIGHT FILES / 雾港市 · 虚构档案</span></div>" +
      "</footer>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* 探案界面外壳                                                        */
  /* ------------------------------------------------------------------ */

  function renderPlay() {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs) return "";
    var progress = computeOverallProgress(c, cs);
    var keyList = keyEvidenceList(c);
    var keyFound = keyList.filter(function (item) {
      return cs.evidence.indexOf(item.id) !== -1;
    }).length;
    var missingKeys = keyList.length - keyFound;
    var hotspotsFound = foundHotspotCount(c, cs);
    var hotspotsTotal = allHotspots(c).length;
    var askedTopics = countAskedTopics(c, cs);
    var topicsTotal = allTopicEntries(c).length;
    var foundEvidence = cs.evidence.length;
    var evidenceTotal = c.evidence.length;
    var claimsTotal = c.timeClaims.length;
    var gate = getAccusationGate(c, cs);
    var radius = 37;
    var circumference = 2 * Math.PI * radius;
    var dash = (clamp(progress, 0, 100) / 100) * circumference;
    var navItems = [
      {
        tab: "scene",
        icon: "search",
        label: "现场勘查",
        mobile: "现场",
        count: hotspotsFound + "/" + hotspotsTotal,
        countLabel: "已勘"
      },
      {
        tab: "suspects",
        icon: "user",
        label: "嫌疑人问询",
        mobile: "问询",
        count: askedTopics + "/" + topicsTotal,
        countLabel: "已问"
      },
      {
        tab: "notebook",
        icon: "book",
        label: "侦探小本本",
        mobile: "小本",
        count: cs.timeline.length + "/" + claimsTotal,
        countLabel: "已记"
      },
      {
        tab: "evidence",
        icon: "fingerprint",
        label: "证物档案",
        mobile: "证物",
        count: foundEvidence + "/" + evidenceTotal,
        countLabel: "已收"
      },
      {
        tab: "deduction",
        icon: "scales",
        label: "指认真凶",
        mobile: "指认",
        count: cs.solved ? "已结案" : gate.ready ? "证据齐备" : "可随时指认",
        countLabel: ""
      }
    ];
    var sidebar = (
      '<aside class="sidebar" aria-label="调查导航">' +
      '<div class="side-case"><span class="eyebrow"><i class="eyebrow-dot"></i>' +
      esc(c.label) +
      " · CASE 0" +
      c.order +
      '</span><h2>' +
      esc(c.title) +
      '</h2><p>' +
      esc(c.genre) +
      " · " +
      esc(c.duration) +
      "</p></div>" +
      '<div class="side-progress"><div class="ring-wrap"><svg class="ring" viewBox="0 0 92 92" aria-hidden="true"><circle class="ring-track" cx="46" cy="46" r="' +
      radius +
      '"/><circle class="ring-fill" cx="46" cy="46" r="' +
      radius +
      '" stroke-dasharray="' +
      dash.toFixed(1) +
      " " +
      circumference.toFixed(1) +
      '" transform="rotate(-90 46 46)"/></svg><div class="ring-label"><strong>' +
      progress +
      '<small>%</small></strong><span>调查进度</span></div></div><div class="side-progress-copy"><span class="mini-label">自动存档</span><p>' +
      (storageOK
        ? "证物与证言都记在这台设备的浏览器里。"
        : "当前浏览器不允许本地存档，关闭页面后进度不会保留。") +
      "</p></div></div>" +
      '<nav class="side-nav" aria-label="调查环节">' +
      navItems
        .map(function (item) {
          var active = state.tab === item.tab;
          return (
            '<button type="button" class="nav-item' +
            (active ? " is-active" : "") +
            '" data-action="switch-tab" data-tab="' +
            item.tab +
            '"' +
            (active ? ' aria-current="page"' : "") +
            ">" +
            '<span class="nav-icon">' +
            icon(item.icon) +
            "</span>" +
            '<span class="nav-text"><strong>' +
            item.label +
            "</strong><small>" +
            (item.tab === "deduction"
              ? cs.solved
                ? "已归档"
                : gate.ready
                ? "证据与真话都已齐备"
                : "尚缺 " + gate.remainingCount + " 项 · 可随时指认"
              : item.countLabel + " " + item.count) +
            "</small></span>" +
            '<span class="nav-dot" aria-hidden="true"></span>' +
            "</button>"
          );
        })
        .join("") +
      "</nav>" +
      '<div class="side-tip"><span class="side-tip-icon">' +
      icon("bulb") +
      '</span><div><strong>调查手记</strong><p>' +
      (cs.solved
        ? "案子已经合上。你可以回读任何一个现场，或者再翻一次结案报告。"
        : "绿色时间句点一下就能记进小本本；每一句证言都可以质疑，但质疑要拿证据。") +
      "</p></div></div>" +
      '<div class="side-actions">' +
      (c.story
        ? '<button type="button" class="side-link" data-action="open-story">' +
          icon("book") +
          " 重看开场剧情</button>"
        : "") +
      '<button type="button" class="side-link" data-action="open-briefing">' +
      icon("file") +
      " 重读案情简报</button><button type=\"button\" class=\"side-link side-link-danger\" data-action=\"open-reset\">" +
      icon("refresh") +
      " 重置本案</button></div>" +
      "</aside>"
    );
    var topbar = (
      '<header class="play-topbar">' +
      '<div class="play-topbar-inner">' +
      '<a class="topbar-brand" href="#/" aria-label="返回案卷大厅">' +
      '<span class="brand-mark">' +
      icon("logo") +
      "</span>" +
      '<span class="topbar-brand-text"><strong>雾灯档案</strong><small>返回案卷大厅</small></span>' +
      "</a>" +
      '<span class="topbar-divider" aria-hidden="true"></span>' +
      '<div class="topbar-case"><span>' +
      esc(c.label) +
      " · " +
      esc(c.genre) +
      "</span><strong>" +
      esc(c.title) +
      "</strong></div>" +
      '<div class="topbar-actions">' +
      '<span class="save-chip' +
      (storageOK ? "" : " is-warn") +
      '" title="' +
      (storageOK ? "进度自动保存在本机浏览器" : "浏览器不允许本地存档") +
      '">' +
      icon(storageOK ? "check" : "info") +
      "<span>" +
      (storageOK ? "已自动存档" : "本次进度不会保留") +
      "</span></span>" +
      '<button type="button" class="icon-btn" data-action="open-hint" aria-label="查看提示" title="查看提示">' +
      icon("bulb") +
      '<span class="btn-label">提示</span></button>' +
      '<button type="button" class="icon-btn" data-action="open-briefing" aria-label="重读案情简报" title="重读案情简报">' +
      icon("file") +
      '<span class="btn-label">简报</span></button>' +
      '<button type="button" class="icon-btn' +
      (save.settings.sound ? " is-on" : "") +
      '" data-action="toggle-sound" aria-label="' +
      (save.settings.sound ? "关闭音效" : "打开音效") +
      '" aria-pressed="' +
      (save.settings.sound ? "true" : "false") +
      '" title="' +
      (save.settings.sound ? "关闭音效" : "打开音效") +
      '">' +
      icon(save.settings.sound ? "volume" : "mute") +
      '<span class="btn-label">' +
      (save.settings.sound ? "音效开" : "音效关") +
      "</span></button>" +
      "</div>" +
      "</div>" +
      "</header>"
    );
    var mobileNav = (
      '<nav class="mobile-nav" aria-label="调查环节">' +
      navItems
        .map(function (item) {
          var active = state.tab === item.tab;
          return (
            '<button type="button" class="mobile-nav-item' +
            (active ? " is-active" : "") +
            '" data-action="switch-tab" data-tab="' +
            item.tab +
            '"' +
            (active ? ' aria-current="page"' : "") +
            ">" +
            icon(item.icon) +
            "<span>" +
            item.mobile +
            "</span>" +
            (item.tab === "deduction" && missingKeys === 0 && !cs.solved
              ? '<i class="mobile-nav-dot" aria-hidden="true"></i>'
              : "") +
            "</button>"
          );
        })
        .join("") +
      "</nav>"
    );
    return (
      '<div class="play-shell">' +
      topbar +
      '<div class="play-layout">' +
      sidebar +
      '<main class="play-main" id="play-main"><div class="tab-panel" data-tab="' +
      state.tab +
      '" data-enter="' +
      state.tabEnterKey +
      '">' +
      renderTabContent(c, cs) +
      "</div></main>" +
      "</div>" +
      mobileNav +
      renderNotebookOverlay(c, cs) +
      "</div>"
    );
  }

  function renderTabHead(eyebrow, title, desc, iconName) {
    return (
      '<header class="tab-head">' +
      '<div><div class="eyebrow"><i class="eyebrow-dot"></i>' +
      eyebrow +
      "</div><h1>" +
      title +
      "</h1><p>" +
      desc +
      "</p></div>" +
      '<div class="tab-emblem" aria-hidden="true">' +
      icon(iconName) +
      "</div>" +
      "</header>"
    );
  }

  function renderTabContent(c, cs) {
    switch (state.tab) {
      case "suspects":
        return renderSuspectsTab(c, cs);
      case "notebook":
        return renderNotebookTab(c, cs);
      case "evidence":
        return renderEvidenceTab(c, cs);
      case "deduction":
        return renderAccusationTab(c, cs);
      case "scene":
      default:
        return renderSceneTab(c, cs);
    }
  }

  function getSceneSearchStatus(c, cs, scene, missed) {
    var found = scene.hotspots.filter(function (hotspot) {
      return cs.hotspots.indexOf(hotspot.id) !== -1;
    }).length;
    if (found >= scene.hotspots.length) return "这一处现场已经看完了。";
    var available = scene.hotspots.filter(function (hotspot) {
      return cs.hotspots.indexOf(hotspot.id) === -1 && isHotspotAvailable(hotspot, cs);
    }).length;
    if (!available) {
      return "能看的地方都看过了，应该还有些我们没注意到的线索——也许得先弄明白别的事。";
    }
    return missed
      ? "这里没有发现异常。应该还有些我们没注意到的线索。"
      : "仔细观察：点击画面中任何你觉得可疑的地方。";
  }

  function renderSceneTab(c, cs) {
    var scene = getScene(c, state.sceneId) || c.scenes[0];
    var sceneFound = scene.hotspots.filter(function (hotspot) {
      return cs.hotspots.indexOf(hotspot.id) !== -1;
    }).length;
    var sceneTabs = c.scenes
      .map(function (item, index) {
        var found = item.hotspots.filter(function (hotspot) {
          return cs.hotspots.indexOf(hotspot.id) !== -1;
        }).length;
        return (
          '<button type="button" class="scene-tab' +
          (item.id === scene.id ? " is-active" : "") +
          '" role="tab" aria-selected="' +
          (item.id === scene.id ? "true" : "false") +
          '" data-action="switch-scene" data-scene="' +
          item.id +
          '"><span class="scene-tab-no">0' +
          (index + 1) +
          "</span><span>" +
          esc(item.name) +
          '</span><em class="scene-tab-count">' +
          found +
          "/" +
          item.hotspots.length +
          "</em></button>"
        );
      })
      .join("");
    /* 未发现的调查点不再渲染任何高亮标记，玩家需要自己看画面。 */
    var hotspotsHtml = scene.hotspots
      .filter(function (hotspot) {
        return cs.hotspots.indexOf(hotspot.id) !== -1;
      })
      .map(function (hotspot) {
        var labelClasses = "";
        if (hotspot.x > 78) labelClasses += " label-left";
        if (hotspot.x < 22) labelClasses += " label-right";
        if (hotspot.y < 18) labelClasses += " label-bottom";
        return (
          '<button type="button" class="hotspot' +
          " is-found" +
          labelClasses +
          '" style="left:' +
          hotspot.x +
          "%;top:" +
          hotspot.y +
          '%" data-action="hotspot" data-scene="' +
          scene.id +
          '" data-hotspot="' +
          hotspot.id +
          '" aria-label="' +
          "回看：" +
          esc(hotspot.title) +
          '"><span class="hotspot-dot">' +
          icon("check") +
          '</span><span class="hotspot-label">' +
          esc(hotspot.title) +
          "</span></button>"
        );
      })
      .join("");
    var sceneEvidence = [];
    scene.hotspots.forEach(function (hotspot) {
      if (cs.hotspots.indexOf(hotspot.id) === -1) return;
      (hotspot.evidence || []).forEach(function (evidenceId) {
        if (
          cs.evidence.indexOf(evidenceId) !== -1 &&
          sceneEvidence.indexOf(evidenceId) === -1
        ) {
          sceneEvidence.push(evidenceId);
        }
      });
    });
    var foundHtml = sceneEvidence.length
      ? sceneEvidence
          .map(function (evidenceId) {
            var ev = getEvidence(c, evidenceId);
            if (!ev) return "";
            return (
              '<button type="button" class="found-chip" data-action="open-evidence-detail" data-id="' +
              ev.id +
              '"><span>' +
              icon(categoryIcon(ev.category)) +
              "</span><strong>" +
              esc(ev.title) +
              "</strong>" +
              (ev.key ? '<em>关键</em>' : "") +
              "</button>"
            );
          })
          .join("")
      : '<p class="found-empty">还没有发现。点击画面里你觉得可疑的地方，从最显眼的物件开始。</p>';
    var searchStatus = getSceneSearchStatus(c, cs, scene, false);
    return (
      renderTabHead(
        "现场勘查 · SCENE",
        "先看现场，再听人言",
        "现场不会替你标出答案。观察画面，点击你觉得可疑的地方；找到的角落会留下小标记，方便你回头再看。",
        "search"
      ) +
      '<div class="scene-switch" role="tablist" aria-label="切换现场">' +
      sceneTabs +
      "</div>" +
      '<div class="scene-frame">' +
      '<div class="scene-canvas" data-action="search-scene" data-scene="' +
      scene.id +
      '" tabindex="0" role="group" aria-label="' +
      esc(scene.name) +
      '现场画面：点击你觉得可疑的地方寻找线索">' +
      '<img src="' +
      esc(scene.art) +
      '" alt="' +
      esc(scene.alt) +
      '" draggable="false">' +
      '<span class="scene-shade" aria-hidden="true"></span>' +
      '<div class="scene-overlay-top"><span class="scene-chip">' +
      icon("pin") +
      " " +
      esc(scene.name) +
      " · " +
      esc(scene.time) +
      '</span><span class="scene-chip"><span class="chip-dot"></span>已勘察 ' +
      sceneFound +
      " / " +
      scene.hotspots.length +
      "</span></div>" +
      hotspotsHtml +
      '<div class="scene-overlay-bottom"><span class="scene-tip">' +
      icon("search") +
      ' <span class="scene-tip-text">搜查模式 · 点击画面寻找线索</span></span></div>' +
      "</div>" +
      "</div>" +
      '<div class="scene-search-bar"><div class="scene-search-status" id="scene-search-status" role="status">' +
      icon("search") +
      "<span>" +
      esc(searchStatus) +
      '</span></div><button type="button" class="text-link scene-hint-link" data-action="open-hint">' +
      icon("bulb") +
      " 找不到？看提示</button></div>" +
      '<div class="scene-info-grid">' +
      '<section class="panel-soft scene-brief"><span class="mini-label">现场初勘</span><p>' +
      esc(scene.intro) +
      '</p><div class="scene-brief-meta">' +
      icon("pin") +
      " " +
      esc(scene.meta) +
      " · " +
      esc(scene.time) +
      "</div></section>" +
      '<section class="panel-soft scene-found"><div class="panel-head"><span class="mini-label">此处发现</span><span class="mini-count">' +
      sceneFound +
      " / " +
      scene.hotspots.length +
      " 处</span></div><div class=\"found-chips\">" +
      foundHtml +
      "</div></section>" +
      "</div>"
    );
  }

  function getLatestExchangeEntries(log) {
    if (!log || !log.length) return [];
    var start = 0;
    for (var i = log.length - 1; i >= 0; i -= 1) {
      if (log[i].kind === "action") {
        start = i;
        break;
      }
    }
    return log.slice(start).filter(function (entry) {
      return entry.kind !== "action";
    });
  }

  function nextLineUid() {
    logEntrySeq += 1;
    return "ln-" + Date.now().toString(36) + "-" + logEntrySeq;
  }

  function claimMatchesText(claim, text) {
    return (claim.highlights || []).some(function (phrase) {
      return phrase && text.indexOf(phrase) !== -1;
    });
  }

  var LIN_CHALLENGE_DEFENSE = [
    "“说话客气点。”林渡往前半步，挡在桌边，“他是我请来查案的，轮不到你这么挖苦。”",
    "“别理他，继续问。我就在这儿。”"
  ];

  function getSuspectLogEntry(cs, suspectId, lineUid) {
    var log = cs.logs && cs.logs[suspectId];
    if (!Array.isArray(log)) return null;
    return (
      log.find(function (entry) {
        return entry && entry.kind === "suspect" && entry.uid === lineUid;
      }) || null
    );
  }

  function getLineChallengeState(c, cs, text) {
    var solved = [];
    var unresolved = [];
    (c.challenges || []).forEach(function (challenge) {
      var claim = getClaim(c, challenge.claimId);
      if (!claim || !claimMatchesText(claim, text)) return;
      if (cs.challenges.indexOf(challenge.id) !== -1) solved.push(challenge.id);
      else unresolved.push(challenge.id);
    });
    return { solved: solved, unresolved: unresolved };
  }

  function renderSuspectText(text, c, cs) {
    var matches = [];
    (c.timeClaims || []).forEach(function (claim) {
      if (cs.claimsHeard.indexOf(claim.id) === -1) return;
      (claim.highlights || []).forEach(function (phrase) {
        if (!phrase) return;
        var from = 0;
        var index;
        while ((index = text.indexOf(phrase, from)) !== -1) {
          matches.push({ start: index, end: index + phrase.length, claim: claim });
          from = index + phrase.length;
        }
      });
    });
    matches.sort(function (a, b) {
      return a.start - b.start || b.end - b.start - (a.end - a.start);
    });
    var chosen = [];
    var lastEnd = 0;
    matches.forEach(function (match) {
      if (match.start >= lastEnd) {
        chosen.push(match);
        lastEnd = match.end;
      }
    });
    var html = "";
    var position = 0;
    chosen.forEach(function (match) {
      html += esc(text.slice(position, match.start));
      var snippet = esc(text.slice(match.start, match.end));
      if (cs.timeline.indexOf(match.claim.id) !== -1) {
        html += '<span class="time-link is-recorded" title="已记入小本本">' + snippet + "</span>";
      } else {
        html +=
          '<button type="button" class="time-link" data-action="record-claim" data-claim="' +
          esc(match.claim.id) +
          '" title="点一下，记入小本本">' +
          snippet +
          "</button>";
      }
      position = match.end;
    });
    html += esc(text.slice(position));
    return html;
  }

  function renderDialogueEntries(c, cs, suspect, entries, animate) {
    return entries
      .map(function (entry, index) {
        if (entry.kind === "action") return "";
        var delay = animate
          ? ' style="animation-delay:' +
            (entry.kind === "suspect" ? 140 + index * 120 : entry.kind === "evidence" ? 30 : index * 50) +
            'ms"'
          : "";
        if (entry.kind === "detective") {
          return (
            '<div class="msg msg-detective"' +
            delay +
            '><div class="bubble">' +
            esc(entry.text) +
            "</div></div>"
          );
        }
        if (entry.kind === "suspect") {
          var challengeState = getLineChallengeState(c, cs, entry.text);
          var challengeControl =
            challengeState.solved.length > 0 && challengeState.unresolved.length === 0
              ? '<span class="challenge-done">已戳穿</span>'
              : '<button type="button" class="challenge-link" data-action="open-challenge" data-suspect="' +
                esc(suspect.id) +
                '" data-line="' +
                esc(entry.uid || "") +
                '">质疑</button>';
          return (
            '<div class="msg msg-suspect"' +
            delay +
            '><span class="msg-avatar"><img src="' +
            esc(suspect.avatar) +
            '" alt=""></span><div class="msg-suspect-body"><div class="bubble">' +
            renderSuspectText(entry.text, c, cs) +
            "</div>" +
            challengeControl +
            "</div></div>"
          );
        }
        if (entry.kind === "evidence") {
          var ev = getEvidence(c, entry.evidenceId);
          if (!ev) return "";
          return (
            '<div class="msg-evidence"' +
            delay +
            '><span class="msg-evidence-icon">' +
            icon(categoryIcon(ev.category)) +
            '</span><span class="msg-evidence-copy"><small>证物已出示</small><strong>' +
            esc(ev.title) +
            "</strong></span>" +
            (ev.key ? '<em class="ev-key-badge">关键</em>' : "") +
            "</div>"
          );
        }
        return (
          '<div class="msg-note"' + delay + ">" + esc(entry.text) + "</div>"
        );
      })
      .join("");
  }

  function renderDialogueLog(c, cs, suspect, options) {
    var log = cs.logs[suspect.id] || [];
    var full = options && options.full;
    return renderDialogueEntries(
      c,
      cs,
      suspect,
      full ? log : getLatestExchangeEntries(log),
      !full
    );
  }

  function getClaim(c, id) {
    return (c.timeClaims || []).find(function (claim) {
      return claim.id === id;
    });
  }

  function getClaimChallenge(c, claimId) {
    return (c.challenges || []).find(function (challenge) {
      return challenge.claimId === claimId;
    });
  }

  function renderNotebookTab(c, cs) {
    var claims = (c.timeClaims || []).filter(function (claim) {
      return cs.timeline.indexOf(claim.id) !== -1;
    });
    claims.sort(function (a, b) {
      return a.minutes - b.minutes;
    });
    var heardUnrecorded = cs.claimsHeard.filter(function (id) {
      return cs.timeline.indexOf(id) === -1;
    }).length;
    var exposedCount = cs.challenges.length;
    var timelineHtml = claims.length
      ? '<ol class="notebook-timeline">' +
        claims
          .map(function (claim) {
            var suspect = getSuspect(c, claim.suspectId);
            var challenge = getClaimChallenge(c, claim.id);
            var busted = !!challenge && cs.challenges.indexOf(challenge.id) !== -1;
            return (
              '<li class="notebook-entry' +
              (busted ? " is-busted" : "") +
              '"><div class="notebook-time"><strong>' +
              esc(claim.time) +
              '</strong></div><span class="notebook-node" aria-hidden="true">' +
              icon(busted ? "close" : "clock") +
              '</span><div class="notebook-card"><div class="notebook-card-top"><span class="notebook-source">' +
              (suspect
                ? '<img src="' +
                  esc(suspect.avatar) +
                  '" alt="">' +
                  esc(suspect.name) +
                  " · " +
                  esc(suspect.role)
                : "") +
              "</span>" +
              (busted ? '<em class="busted-stamp">已戳穿</em>' : "") +
              "</div><p>" +
              esc(claim.text) +
              "</p></div></li>"
            );
          })
          .join("") +
        "</ol>"
      : '<div class="notebook-empty"><span class="notebook-empty-icon">' +
        icon("pencil") +
        "</span><strong>小本本还是空的</strong><p>去问嫌疑人“昨晚几点、在哪里”。他们说出具体时间时，话里的时间句会变成绿色，点一下就会按时间排在这里。</p>" +
        (heardUnrecorded
          ? '<button type="button" class="btn btn-primary" data-action="switch-tab" data-tab="suspects">去问询室记下它们</button>'
          : "") +
        "</div>";
    return (
      renderTabHead(
        "侦探小本本 · NOTEBOOK",
        "谁，在什么时候，做了什么",
        "把听来的时间排成一条线。问询时点绿色的时间句就能记下来；被戳穿的证言会留下记号。",
        "book"
      ) +
      '<section class="notebook-board"><div class="notebook-top"><div><span class="mini-label">证言时间轴</span><h2>你的时间线</h2></div><div class="notebook-count"><strong>' +
      cs.timeline.length +
      "<small>/" +
      (c.timeClaims || []).length +
      "</small></strong><span>已记录证言</span></div></div>" +
      '<div class="notebook-summary"><span class="notebook-chip">' +
      icon("clock") +
      (heardUnrecorded
        ? "还有 " + heardUnrecorded + " 条听到的证言没有记入"
        : "听到的时间证言都已记下") +
      '</span><span class="notebook-chip">' +
      icon("scales") +
      "已戳穿 " +
      exposedCount +
      " 条谎话</span>" +
      (heardUnrecorded
        ? '<button type="button" class="text-link notebook-go" data-action="switch-tab" data-tab="suspects">回问询室去记 →</button>'
        : "") +
      "</div>" +
      timelineHtml +
      "</section>"
    );
  }

  function renderNotebookOverlay(c, cs) {
    var claims = (c.timeClaims || [])
      .filter(function (claim) {
        return cs.timeline.indexOf(claim.id) !== -1;
      })
      .sort(function (a, b) {
        return a.minutes - b.minutes;
      });
    var total = (c.timeClaims || []).length;
    var heardUnrecorded = cs.claimsHeard.filter(function (id) {
      return cs.timeline.indexOf(id) === -1;
    }).length;
    if (!state.notebookOpen) {
      return (
        '<button type="button" class="notebook-fab" data-action="toggle-notebook" aria-label="打开悬浮侦探小本本" title="打开侦探小本本">' +
        '<span class="notebook-fab-icon">' +
        icon("book") +
        '</span><span class="notebook-fab-text">小本本</span><em>' +
        cs.timeline.length +
        "</em></button>"
      );
    }
    var entries = claims.length
      ? claims
          .map(function (claim) {
            var suspect = getSuspect(c, claim.suspectId);
            var challenge = getClaimChallenge(c, claim.id);
            var busted = !!challenge && cs.challenges.indexOf(challenge.id) !== -1;
            return (
              '<li class="float-nb-entry' +
              (busted ? " is-busted" : "") +
              '"><span class="float-nb-time">' +
              esc(claim.time) +
              '</span><div class="float-nb-copy"><p>' +
              esc(claim.text) +
              "</p><small>" +
              esc(suspect ? suspect.name + " · " + suspect.role : "") +
              (busted ? " · 已戳穿" : "") +
              "</small></div></li>"
            );
          })
          .join("")
      : '<p class="float-nb-empty">还没有记下时间证言。<br>问询时，点绿色的时间句就会记到这里。</p>';
    return (
      '<aside class="floating-notebook" aria-label="侦探小本本" style="--nb-zoom:' +
      state.notebookZoom +
      '"><header class="float-nb-head"><div class="float-nb-title">' +
      icon("book") +
      '<div><span class="mini-label">侦探小本本</span><strong>证言时间轴</strong></div></div>' +
      '<div class="float-nb-controls"><button type="button" class="float-nb-btn" data-action="notebook-zoom-out" aria-label="缩小">−</button><span class="float-nb-zoom">' +
      Math.round(state.notebookZoom * 100) +
      '%</span><button type="button" class="float-nb-btn" data-action="notebook-zoom-in" aria-label="放大">＋</button><button type="button" class="float-nb-btn float-nb-close" data-action="close-notebook" aria-label="关闭小本本">×</button></div></header>' +
      '<div class="float-nb-meta"><span>已记录 <strong>' +
      cs.timeline.length +
      "</strong> / " +
      total +
      " 条</span>" +
      (heardUnrecorded
        ? '<span class="float-nb-pending">还有 ' + heardUnrecorded + " 条没记入</span>"
        : '<span class="float-nb-ok">' +
          icon("check") +
          " 听到的时间句都记下了</span>") +
      '</div><ol class="float-nb-list">' +
      entries +
      '</ol><footer class="float-nb-foot">被戳穿的证言会留下记号 <span aria-hidden="true">·</span> 可以用右上角按钮放大 / 缩小</footer></aside>'
    );
  }

  function renderSuspectsTab(c, cs) {
    var suspect = getSuspect(c, state.suspectId) || c.suspects[0];
    ensureSuspectLog(c, cs, suspect);
    var asked = countSuspectAsked(suspect, cs);
    var total = suspect.topics.length;
    var roster = c.suspects
      .map(function (item) {
        var itemAsked = countSuspectAsked(item, cs);
        var active = item.id === suspect.id;
        return (
          '<button type="button" class="suspect-card' +
          (active ? " is-active" : "") +
          '" data-action="switch-suspect" data-suspect="' +
          item.id +
          '" aria-pressed="' +
          (active ? "true" : "false") +
          '"><span class="suspect-avatar"><img src="' +
          esc(item.avatar) +
          '" alt="' +
          esc(item.name) +
          '"></span><span class="suspect-copy"><strong>' +
          esc(item.name) +
          "</strong><small>" +
          esc(item.role) +
          '</small><em><span class="status-dot' +
          (itemAsked === item.topics.length ? " is-done" : "") +
          '"></span>已问 ' +
          itemAsked +
          " / " +
          item.topics.length +
          "</em></span></button>"
        );
      })
      .join("");
    var topicsHtml = suspect.topics
      .map(function (topic) {
        var key = suspect.id + ":" + topic.id;
        var topicAsked = cs.topics.indexOf(key) !== -1;
        var lock = topicAsked ? "" : topicLockReason(topic, cs);
        var stateText = topicAsked ? "已问询" : lock ? lock : "可追问";
        return (
          '<button type="button" class="topic-chip' +
          (topicAsked ? " is-asked" : lock ? " is-locked" : " is-open") +
          '" data-action="ask-topic" data-suspect="' +
          suspect.id +
          '" data-topic="' +
          topic.id +
          '" title="' +
          esc(topic.label) +
          '"><span class="topic-mark">' +
          (topicAsked ? icon("check") : lock ? icon("lock") : '<span class="plus">+</span>') +
          '</span><span class="topic-text"><span class="topic-label">' +
          esc(topic.label) +
          '</span><span class="topic-state">' +
          stateText +
          "</span></span></button>"
        );
      })
      .join("");
    var heardClaims = (c.timeClaims || [])
      .filter(function (claim) {
        return claim.suspectId === suspect.id && cs.claimsHeard.indexOf(claim.id) !== -1;
      })
      .sort(function (a, b) {
        return a.minutes - b.minutes;
      });
    var claimsHtml = heardClaims
      .map(function (claim) {
        var recorded = cs.timeline.indexOf(claim.id) !== -1;
        var challenge = getClaimChallenge(c, claim.id);
        var busted = !!challenge && cs.challenges.indexOf(challenge.id) !== -1;
        return (
          '<div class="claim-row' +
          (busted ? " is-busted" : "") +
          '"><span class="claim-time">' +
          esc(claim.time) +
          '</span><span class="claim-copy">' +
          esc(claim.text) +
          (busted ? '<em class="claim-busted">已戳穿</em>' : "") +
          '</span><span class="claim-actions">' +
          (recorded
            ? '<button type="button" class="claim-btn is-recorded" data-action="switch-tab" data-tab="notebook">' +
              icon("check") +
              "已记入</button>"
            : '<button type="button" class="claim-btn" data-action="record-claim" data-claim="' +
              claim.id +
              '">' +
              icon("pencil") +
              "记入小本</button>") +
          (challenge && !busted
            ? '<button type="button" class="claim-btn claim-challenge" data-action="open-challenge" data-claim="' +
              claim.id +
              '">' +
              icon("scales") +
              "质疑</button>"
            : "") +
          "</span></div>"
        );
      })
      .join("");
    var claimTray =
      '<div class="claim-tray"><div class="claim-tray-head"><span class="mini-label">' +
      icon("clock") +
      ' 听到的时间线</span><span class="mini-count">点一下，记进小本本</span></div>' +
      (claimsHtml ||
        '<p class="claim-empty">对话里出现具体时间时，可以在这里把证言记进小本本；如果哪句话和证物对不上，还可以当场“质疑”。</p>') +
      "</div>";
    return (
      renderTabHead(
        "嫌疑人问询 · INTERROGATION",
        "听他们怎么说",
        "同一件事，三个人有三种说法。点绿色时间句可以记进小本本；每一句话都可以质疑，但质疑必须拿出证物。",
        "user"
      ) +
      '<div class="interrogate-grid">' +
      '<div class="roster" role="group" aria-label="涉案人">' +
      roster +
      '<div class="roster-note">' +
      icon("info") +
      " 带锁的话题需要相关证物，或先问清别的事。</div>" +
      "</div>" +
      '<section class="interrogation" aria-label="问询对话">' +
      '<header class="suspect-hero"><span class="portrait-lg"><img src="' +
      esc(suspect.avatar) +
      '" alt="' +
      esc(suspect.name) +
      '"></span><div class="suspect-hero-copy"><div class="suspect-hero-kicker">' +
      esc(suspect.role) +
      " · " +
      suspect.age +
      ' 岁</div><h2>' +
      esc(suspect.name) +
      '</h2><div class="trait-row">' +
      suspect.traits
        .map(function (trait) {
          return "<span>" + esc(trait) + "</span>";
        })
        .join("") +
      '</div></div><div class="suspect-count"><strong>' +
      asked +
      "<small>/" +
      total +
      '</small></strong><span>已问询</span><button type="button" class="history-link" data-action="open-history">' +
      icon("file") +
      "完整记录</button></div></header>" +
      '<div class="exchange-head"><span class="mini-label">当前对话</span><span class="exchange-hint">绿色时间句可点进小本本</span></div>' +
      '<div class="dialogue-log exchange-stage" id="dialogue-log" tabindex="0" aria-label="' +
      esc(suspect.name) +
      ' 的问询记录">' +
      renderDialogueLog(c, cs, suspect) +
      "</div>" +
      '<div class="topic-section"><div class="topic-head"><span class="mini-label">可以追问的话题</span><span class="mini-count">' +
      asked +
      " / " +
      total +
      ' 已问</span></div><div class="topic-list">' +
      topicsHtml +
      "</div></div>" +
      '<div class="ask-actions"><button type="button" class="btn btn-primary btn-sm" data-action="open-evidence-picker">' +
      icon("fingerprint") +
      " 出示证物</button><span class=\"ask-note\">把证物直接放到" +
      esc(suspect.name) +
      "面前，或对任何一句证言提出质疑。</span></div>" +
      "</section>" +
      "</div>"
    );
  }

  function filterLabel(filter) {
    if (filter === "all") return "全部";
    if (filter === "key") return "关键线索";
    return filter;
  }

  function evidenceMatchesFilter(ev, filter) {
    if (filter === "all") return true;
    if (filter === "key") return Boolean(ev.key);
    return ev.category === filter;
  }

  function renderEvidenceTab(c, cs) {
    var categories = CATEGORY_ORDER.filter(function (category) {
      return c.evidence.some(function (ev) {
        return ev.category === category;
      });
    });
    var filters = ["all", "key"].concat(categories);
    var currentFilter = filters.indexOf(state.evidenceFilter) !== -1 ? state.evidenceFilter : "all";
    var keyList = keyEvidenceList(c);
    var keyFound = keyList.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) !== -1;
    }).length;
    var filtersHtml = filters
      .map(function (filter) {
        var total = c.evidence.filter(function (ev) {
          return evidenceMatchesFilter(ev, filter);
        }).length;
        var found = c.evidence.filter(function (ev) {
          return evidenceMatchesFilter(ev, filter) && cs.evidence.indexOf(ev.id) !== -1;
        }).length;
        return (
          '<button type="button" class="filter-chip' +
          (filter === currentFilter ? " is-active" : "") +
          '" data-action="set-filter" data-filter="' +
          filter +
          '" aria-pressed="' +
          (filter === currentFilter ? "true" : "false") +
          '">' +
          filterLabel(filter) +
          "<em>" +
          found +
          "/" +
          total +
          "</em></button>"
        );
      })
      .join("");
    var foundList = cs.evidence
      .map(function (id) {
        return getEvidence(c, id);
      })
      .filter(function (ev) {
        return ev && evidenceMatchesFilter(ev, currentFilter);
      });
    foundList.sort(function (a, b) {
      return c.evidence.indexOf(a) - c.evidence.indexOf(b);
    });
    var missingList = c.evidence.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) === -1 && evidenceMatchesFilter(ev, currentFilter);
    });
    var cardsHtml =
      foundList
        .map(function (ev) {
          return (
            '<button type="button" class="ev-card" data-action="open-evidence-detail" data-id="' +
            ev.id +
            '"><span class="ev-top"><span class="ev-type">' +
            icon(categoryIcon(ev.category)) +
            " " +
            esc(ev.category) +
            "</span>" +
            (ev.key ? '<span class="ev-key-badge">关键</span>' : "") +
            "</span><h3>" +
            esc(ev.title) +
            "</h3><p>" +
            esc(ev.short) +
            '</p><span class="ev-foot"><span class="source">' +
            esc(ev.source) +
            '</span><span class="ev-more">查看 ' +
            icon("arrow-right") +
            "</span></span></button>"
          );
        })
        .join("") +
      missingList
        .map(function (ev) {
          return (
            '<div class="ev-card is-locked" aria-label="尚未发现的证物"><span class="lock-ring">' +
            icon("lock") +
            "</span><strong>尚未发现</strong><span>" +
            (currentFilter === "key" ? "关键线索" : ev.key ? "关键线索 · " + esc(ev.category) : esc(ev.category)) +
            " · 等待收入证物夹</span></div>"
          );
        })
        .join("");
    var keyPips = keyList
      .map(function (ev) {
        return (
          '<i class="key-pip' +
          (cs.evidence.indexOf(ev.id) !== -1 ? " is-on" : "") +
          '" title="' +
          (cs.evidence.indexOf(ev.id) !== -1 ? esc(ev.title) : "尚未找到") +
          '"></i>'
        );
      })
      .join("");
    return (
      renderTabHead(
        "证物档案 · EVIDENCE",
        "把线索摊开来看",
        "证物不会自己说话。读一读卡片上的「推论」，再想一想：它证明了什么，又还不能证明什么？",
        "fingerprint"
      ) +
      '<div class="evidence-toolbar"><div class="filter-chips" role="group" aria-label="筛选证物">' +
      filtersHtml +
      '</div><div class="key-progress"><span>关键线索</span><span class="key-pips">' +
      keyPips +
      "</span><strong>" +
      keyFound +
      "/" +
      keyList.length +
      "</strong></div></div>" +
      '<div class="evidence-grid">' +
      (cardsHtml || '<div class="empty-state">这一类证物还没有找到。换个现场看看？</div>') +
      "</div>" +
      '<div class="evidence-footnote">' +
      icon("info") +
      " 已收入 " +
      cs.evidence.length +
      " / " +
      c.evidence.length +
      " 份证物。未发现的证物会留在原位，等待下一次勘察。</div>"
    );
  }

  function verdictOption(c, question, value) {
    if (question === "culprit") return getSuspect(c, value);
    if (question === "method") {
      return c.solution.methods.find(function (item) {
        return item.id === value;
      });
    }
    return c.solution.motives.find(function (item) {
      return item.id === value;
    });
  }

  function renderSolvedDossier(c, cs) {
    var rating = cs.rating || { grade: "A", score: 0, stats: {} };
    var grade = GRADE_META[rating.grade] || GRADE_META.A;
    var culprit = getSuspect(c, c.solution.culprit);
    var method = verdictOption(c, "method", c.solution.method);
    var motive = verdictOption(c, "motive", c.solution.motive);
    return (
      '<section class="solved-dossier">' +
      '<div class="solved-stamp" aria-hidden="true">已结案</div>' +
      '<span class="eyebrow ink"><i class="eyebrow-dot ink"></i>结案报告 · 已归档</span>' +
      "<h2>" +
      esc(c.solution.truthTitle) +
      "</h2>" +
      '<p class="solved-verdict">你写下的结论：<strong>' +
      esc(culprit.name) +
      "</strong> · " +
      esc(method.short) +
      " · " +
      esc(motive.short) +
      "</p>" +
      '<div class="solved-rating"><span class="rating-grade">' +
      esc(rating.grade || "A") +
      '</span><div><strong>' +
      esc(grade.label) +
      "</strong><span>侦探评级 · " +
      esc(rating.score || 0) +
      " 分</span></div></div>" +
      '<div class="solved-actions"><button type="button" class="btn btn-ink" data-action="open-result">' +
      icon("file") +
      ' 重读结案报告</button><a class="btn btn-outline-ink" href="#/">返回案卷大厅</a></div>' +
      "</section>"
    );
  }

  function draftValue(c, cs, question) {
    var value = cs.verdict[question];
    if (!value) return "";
    var option = verdictOption(c, question, value);
    if (!option) return "";
    if (question === "culprit") return option.name;
    return option.short;
  }

  function getAccusationGate(c, cs) {
    var keyList = keyEvidenceList(c);
    var missingKeys = keyList.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) === -1;
    });
    var core = (c.challenges || []).filter(function (challenge) {
      return challenge.core !== false;
    });
    var exposed = core.filter(function (challenge) {
      return cs.challenges.indexOf(challenge.id) !== -1;
    });
    var unexposed = core.filter(function (challenge) {
      return cs.challenges.indexOf(challenge.id) === -1;
    });
    var unheard = unexposed.filter(function (challenge) {
      return cs.claimsHeard.indexOf(challenge.claimId) === -1;
    });
    return {
      keyList: keyList,
      missingKeys: missingKeys,
      missingKeyCount: missingKeys.length,
      core: core,
      exposed: exposed,
      unexposed: unexposed,
      unheard: unheard,
      unexposedCount: unexposed.length,
      unheardCount: unheard.length,
      ready: missingKeys.length === 0 && unexposed.length === 0,
      remainingCount: missingKeys.length + unexposed.length
    };
  }

  function renderAccusationTab(c, cs) {
    if (cs.solved) {
      return (
        renderTabHead(
          "推理结案 · CASE CLOSED",
          "案子已经合上",
          "真相已经写下，证物也已归档。你还可以重读结案报告，或者回到案卷大厅翻开下一桩案卷。",
          "flag"
        ) + renderSolvedDossier(c, cs)
      );
    }
    var gate = getAccusationGate(c, cs);
    var keyPips = gate.keyList
      .map(function (ev) {
        return '<i class="key-pip' + (cs.evidence.indexOf(ev.id) !== -1 ? " is-on" : "") + '"></i>';
      })
      .join("");
    var chainList = gate.keyList
      .map(function (ev) {
        var found = cs.evidence.indexOf(ev.id) !== -1;
        if (found) {
          return (
            '<button type="button" class="chain-chip is-found" data-action="open-evidence-detail" data-id="' +
            ev.id +
            '">' +
            icon("check") +
            " " +
            esc(ev.title) +
            "</button>"
          );
        }
        return (
          '<span class="chain-chip is-missing" aria-label="尚未找到的关键线索">' +
          icon("lock") +
          " 尚未找到</span>"
        );
      })
      .join("");
    var truthList = gate.exposed
      .map(function (challenge) {
        var claim = getClaim(c, challenge.claimId);
        if (!claim) return "";
        return (
          '<span class="truth-chip is-exposed">' +
          icon("check") +
          " 已戳穿：" +
          esc(claim.time) +
          " · " +
          esc(claim.text) +
          "</span>"
        );
      })
      .join("");
    if (gate.unexposed.length > 0) {
      truthList +=
        '<button type="button" class="truth-chip is-locked" data-action="switch-tab" data-tab="suspects">' +
        icon("lock") +
        " 还有 " +
        gate.unexposed.length +
        " 句关键证言没有被戳穿——回问询室，凭证据质疑</button>";
    } else if (gate.core.length > 0) {
      truthList +=
        '<span class="truth-chip is-summary">' +
        icon("check") +
        " 所有关键证言都已戳穿</span>";
    }
    var culpritOptions = c.suspects
      .map(function (suspect) {
        var selected = cs.verdict.culprit === suspect.id;
        return (
          '<button type="button" class="suspect-option' +
          (selected ? " is-selected" : "") +
          '" role="radio" aria-checked="' +
          (selected ? "true" : "false") +
          '" data-action="set-verdict" data-question="culprit" data-value="' +
          suspect.id +
          '"><span class="opt-avatar"><img src="' +
          esc(suspect.avatar) +
          '" alt=""></span><span class="opt-body"><strong>' +
          esc(suspect.name) +
          "</strong><small>" +
          esc(suspect.role) +
          '</small></span><span class="opt-radio">' +
          (selected ? icon("check") : "") +
          "</span></button>"
        );
      })
      .join("");
    var selectedSuspect = cs.verdict.culprit ? getSuspect(c, cs.verdict.culprit) : null;
    var canSubmit = Boolean(selectedSuspect);
    var submitLabel = selectedSuspect
      ? "正式指认 · " + selectedSuspect.name
      : "先选一个你确信的人";
    var chainNote = gate.ready
      ? '<div class="chain-status is-ready"><span>' +
        icon("check") +
        " 关键线索与真话都已齐备。写下你的最终指认。</span></div>"
      : '<div class="chain-status is-warn"><span>' +
        icon("info") +
        " 还差 " +
        gate.missingKeyCount +
        " 项关键线索、" +
        gate.unexposedCount +
        " 句关键谎言没有解决。</span><button type=\"button\" class=\"text-link\" data-action=\"open-hint\">" +
        icon("bulb") +
        " 要一点提示吗？</button></div>";
    return (
      renderTabHead(
        "指认真凶 · ACCUSATION",
        "你确信是谁？",
        "随时都可以指认。线索没查全就开口，可能会被当成太过自信；线索齐了再指错，真相就在眼前却会被质问。",
        "scales"
      ) +
      '<div class="deduction-layout">' +
      '<div class="deduction-main">' +
      '<section class="chain-card"><div class="chain-head"><div><span class="mini-label">证据链</span><h2>关键线索 ' +
      (gate.keyList.length - gate.missingKeyCount) +
      " / " +
      gate.keyList.length +
      '</h2></div><div class="key-progress"><span class="key-pips">' +
      keyPips +
      "</span></div></div><div class=\"chain-list\">" +
      chainList +
      "</div></section>" +
      '<section class="chain-card"><div class="chain-head"><div><span class="mini-label">真话链</span><h2>已戳穿 ' +
      gate.exposed.length +
      " / " +
      gate.core.length +
      '</h2></div></div><div class="truth-list">' +
      (truthList || "") +
      "</div>" +
      chainNote +
      "</section>" +
      '<section class="question-card" data-question="culprit"><div class="q-head"><span class="q-no">?</span><div><h2>谁是真凶？</h2><p>这里没有手法和动机的选择题。你只需要回答：是谁。</p></div></div><div class="suspect-options" role="radiogroup" aria-label="真凶">' +
      culpritOptions +
      "</div></section>" +
      "</div>" +
      '<aside class="draft-card accuse-card" aria-label="最终指认"><div class="draft-top"><span class="eyebrow ink"><i class="eyebrow-dot ink"></i>最终指认</span>' +
      icon("scales") +
      "</div><h3>" +
      (selectedSuspect ? esc(selectedSuspect.name) + "，是你吗？" : "你确信是谁？") +
      "</h3><dl><div><dt>直接指认</dt><dd" +
      (selectedSuspect ? "" : ' class="is-empty"') +
      ">" +
      (selectedSuspect ? esc(selectedSuspect.name) : "尚未选择") +
      "</dd></div></dl>" +
      '<div class="draft-key"><span>关键线索</span><span class="key-pips">' +
      keyPips +
      "</span><strong>" +
      (gate.keyList.length - gate.missingKeyCount) +
      "/" +
      gate.keyList.length +
      "</strong></div>" +
      '<div class="draft-key"><span>已戳穿谎言</span><strong>' +
      gate.exposed.length +
      "/" +
      gate.core.length +
      "</strong></div>" +
      '<button type="button" class="btn btn-seal btn-block" data-action="submit-accusation"' +
      (canSubmit ? "" : " disabled") +
      ">" +
      esc(submitLabel) +
      icon("arrow-right") +
      "</button>" +
      '<p class="draft-note">' +
      (gate.ready
        ? "证据和真话都齐了。指认正确，林渡会赞你有理有据；指认错误，被冤枉的人和围观者会质问你“真相就在眼前”。"
        : "你现在就可以指认，但还缺 " +
          gate.remainingCount +
          " 项条件。猜对了，林渡会惊讶地说你竟然成功猜对；猜错了，会被指责太过自信、乱指认，并扣侦探分数。") +
      "</p>" +
      '<button type="button" class="text-link" data-action="open-hint">' +
      icon("bulb") +
      " 需要一点提示？</button></aside>" +
      "</div>"
    );
  }

  function renderDeductionTab(c, cs) {
    if (cs.solved) {
      return (
        renderTabHead(
          "推理结案 · CASE CLOSED",
          "案子已经合上",
          "真相已经写下，证物也已归档。你还可以重读结案报告，或者回到案卷大厅翻开下一桩案卷。",
          "flag"
        ) + renderSolvedDossier(c, cs)
      );
    }
    var keyList = keyEvidenceList(c);
    var missingKeys = keyList.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) === -1;
    });
    var keyFound = keyList.length - missingKeys.length;
    var errors = state.verdictErrors || {};
    var selections = cs.verdict;
    var canSubmit =
      Boolean(selections.culprit && selections.method && selections.motive) &&
      missingKeys.length === 0;
    var keyPips = keyList
      .map(function (ev) {
        return '<i class="key-pip' + (cs.evidence.indexOf(ev.id) !== -1 ? " is-on" : "") + '"></i>';
      })
      .join("");
    var chainList = keyList
      .map(function (ev) {
        var found = cs.evidence.indexOf(ev.id) !== -1;
        if (found) {
          return (
            '<button type="button" class="chain-chip is-found" data-action="open-evidence-detail" data-id="' +
            ev.id +
            '">' +
            icon("check") +
            " " +
            esc(ev.title) +
            "</button>"
          );
        }
        return (
          '<span class="chain-chip is-missing" aria-label="尚未找到的关键线索">' +
          icon("lock") +
          " 尚未找到</span>"
        );
      })
      .join("");
    var culpritOptions = c.suspects
      .map(function (suspect) {
        var selected = selections.culprit === suspect.id;
        return (
          '<button type="button" class="suspect-option' +
          (selected ? " is-selected" : "") +
          '" role="radio" aria-checked="' +
          (selected ? "true" : "false") +
          '" data-action="set-verdict" data-question="culprit" data-value="' +
          suspect.id +
          '"><span class="opt-avatar"><img src="' +
          esc(suspect.avatar) +
          '" alt=""></span><span class="opt-body"><strong>' +
          esc(suspect.name) +
          "</strong><small>" +
          esc(suspect.role) +
          '</small></span><span class="opt-radio">' +
          (selected ? icon("check") : "") +
          "</span></button>"
        );
      })
      .join("");
    var methodOptions = c.solution.methods
      .map(function (option) {
        var selected = selections.method === option.id;
        return (
          '<button type="button" class="option-row' +
          (selected ? " is-selected" : "") +
          '" role="radio" aria-checked="' +
          (selected ? "true" : "false") +
          '" data-action="set-verdict" data-question="method" data-value="' +
          option.id +
          '"><span class="opt-radio">' +
          (selected ? icon("check") : "") +
          '</span><span class="option-label">' +
          esc(option.label) +
          "</span></button>"
        );
      })
      .join("");
    var motiveOptions = c.solution.motives
      .map(function (option) {
        var selected = selections.motive === option.id;
        return (
          '<button type="button" class="option-row' +
          (selected ? " is-selected" : "") +
          '" role="radio" aria-checked="' +
          (selected ? "true" : "false") +
          '" data-action="set-verdict" data-question="motive" data-value="' +
          option.id +
          '"><span class="opt-radio">' +
          (selected ? icon("check") : "") +
          '</span><span class="option-label">' +
          esc(option.label) +
          "</span></button>"
        );
      })
      .join("");
    var chainNote =
      missingKeys.length > 0
        ? '<div class="chain-status is-warn"><span>' +
          icon("info") +
          " 还缺 " +
          missingKeys.length +
          " 项关键线索，结案报告暂时无法提交。</span><button type=\"button\" class=\"text-link\" data-action=\"open-hint\">" +
          icon("bulb") +
          " 要一点提示吗？</button></div>"
        : '<div class="chain-status is-ready"><span>' +
          icon("check") +
          " 证据链已闭合，可以提交结案报告。</span></div>";
    var submitLabel = canSubmit
      ? "提交结案报告"
      : missingKeys.length > 0
      ? "关键证据未齐"
      : "请先补全三项推理";
    var draftLabels = {
      culprit: draftValue(c, cs, "culprit"),
      method: draftValue(c, cs, "method"),
      motive: draftValue(c, cs, "motive")
    };
    return (
      renderTabHead(
        "推理结案 · DEDUCTION",
        "把真相写下来",
        "选清责任人、手法与动机。证据链不完整，报告不会被受理；有一处对不上，报告会被退回。",
        "scales"
      ) +
      '<div class="deduction-layout">' +
      '<div class="deduction-main">' +
      '<section class="chain-card"><div class="chain-head"><div><span class="mini-label">证据链</span><h2>关键线索 ' +
      keyFound +
      " / " +
      keyList.length +
      '</h2></div><div class="key-progress"><span class="key-pips">' +
      keyPips +
      "</span></div></div><div class=\"chain-list\">" +
      chainList +
      "</div>" +
      chainNote +
      "</section>" +
      '<section class="question-card' +
      (errors.culprit ? " has-error" : "") +
      '" data-question="culprit"><div class="q-head"><span class="q-no">01</span><div><h2>谁设计了这一切？</h2><p>选择你要在结案报告上写下的人名。</p></div></div><div class="suspect-options" role="radiogroup" aria-label="责任人">' +
      culpritOptions +
      "</div>" +
      (errors.culprit
        ? '<div class="q-error">' + icon("alert") + " " + esc(errors.culprit) + "</div>"
        : "") +
      "</section>" +
      '<section class="question-card' +
      (errors.method ? " has-error" : "") +
      '" data-question="method"><div class="q-head"><span class="q-no">02</span><div><h2>' +
      esc(c.solution.methodQuestion || "Ta 是怎样做到的？") +
      '</h2><p>选择与现场物证最吻合的一种手法。</p></div></div><div class="option-list" role="radiogroup" aria-label="手法">' +
      methodOptions +
      "</div>" +
      (errors.method
        ? '<div class="q-error">' + icon("alert") + " " + esc(errors.method) + "</div>"
        : "") +
      "</section>" +
      '<section class="question-card' +
      (errors.motive ? " has-error" : "") +
      '" data-question="motive"><div class="q-head"><span class="q-no">03</span><div><h2>Ta 为什么要这么做？</h2><p>选择能解释所有关键线索的动机。</p></div></div><div class="option-list" role="radiogroup" aria-label="动机">' +
      motiveOptions +
      "</div>" +
      (errors.motive
        ? '<div class="q-error">' + icon("alert") + " " + esc(errors.motive) + "</div>"
        : "") +
      "</section>" +
      "</div>" +
      '<aside class="draft-card" aria-label="结案报告草稿"><div class="draft-top"><span class="eyebrow ink"><i class="eyebrow-dot ink"></i>结案报告 · 草稿</span>' +
      icon("scales") +
      "</div><h3>" +
      (draftLabels.culprit ? esc(draftLabels.culprit) + " 的结案报告" : "真相还没写完") +
      "</h3><dl><div><dt>责任人</dt><dd" +
      (draftLabels.culprit ? "" : ' class="is-empty"') +
      ">" +
      esc(draftLabels.culprit || "待选择") +
      "</dd></div><div><dt>手法</dt><dd" +
      (draftLabels.method ? "" : ' class="is-empty"') +
      ">" +
      esc(draftLabels.method || "待选择") +
      "</dd></div><div><dt>动机</dt><dd" +
      (draftLabels.motive ? "" : ' class="is-empty"') +
      ">" +
      esc(draftLabels.motive || "待选择") +
      "</dd></div></dl>" +
      '<div class="draft-key"><span>关键线索</span><span class="key-pips">' +
      keyPips +
      "</span><strong>" +
      keyFound +
      "/" +
      keyList.length +
      "</strong></div>" +
      '<button type="button" class="btn btn-seal btn-block" data-action="submit-verdict"' +
      (canSubmit ? "" : " disabled") +
      ">" +
      esc(submitLabel) +
      icon("arrow-right") +
      "</button>" +
      '<p class="draft-note">' +
      (missingKeys.length > 0
        ? "你仍可先写下推理。补齐关键线索后，报告才能提交。"
        : "提交后仍可修改。只要有一处与证据不符，报告就会被退回。") +
      "</p>" +
      '<button type="button" class="text-link" data-action="open-hint">' +
      icon("bulb") +
      " 需要一点提示？</button></aside>" +
      "</div>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* 游戏操作：证物、问询、推理                                          */
  /* ------------------------------------------------------------------ */

  function addLineToLog(log, line) {
    if (typeof line === "string") {
      var text = line.trim();
      if (!text) return;
      if (/^（[\s\S]*）$/.test(text)) log.push({ kind: "note", text: text });
      else log.push({ kind: "suspect", text: text, uid: nextLineUid() });
    } else if (line && typeof line === "object" && line.kind) {
      if (line.kind === "suspect" && !line.uid) line.uid = nextLineUid();
      log.push(line);
    }
  }

  function ensureSuspectLog(c, cs, suspect) {
    if (!Array.isArray(cs.logs[suspect.id])) cs.logs[suspect.id] = [];
    if (cs.logs[suspect.id].length === 0) {
      (suspect.intro || []).forEach(function (line) {
        addLineToLog(cs.logs[suspect.id], line);
      });
      persist();
    }
  }

  function addEvidence(c, cs, evidenceId) {
    if (!getEvidence(c, evidenceId)) return false;
    if (cs.evidence.indexOf(evidenceId) !== -1) return false;
    cs.evidence.push(evidenceId);
    return true;
  }

  function addUnlockedEvidence(c, cs, log, ids) {
    var newlyFound = [];
    (ids || []).forEach(function (evidenceId) {
      if (addEvidence(c, cs, evidenceId)) {
        newlyFound.push(evidenceId);
        var ev = getEvidence(c, evidenceId);
        if (ev) {
          log.push({ kind: "note", text: "【新证物】" + ev.title + " 已收入证物夹。" });
        }
      }
    });
    return newlyFound;
  }

  function afterPlayRender(options) {
    var opts = options || {};
    if (opts.scrollLog) {
      var log = $("#dialogue-log");
      if (log) log.scrollTop = 0;
    }
  }

  function resetCurrentCase() {
    var c = getCase(state.caseId);
    if (!c) return;
    var now = new Date().toISOString();
    var fresh = freshCaseSave();
    fresh.startedAt = now;
    fresh.briefingSeen = true;
    fresh.storySeen = true;
    fresh.activeScene = c.scenes[0].id;
    fresh.activeSuspect = c.suspects[0].id;
    fresh.lastTab = "scene";
    save.cases[state.caseId] = fresh;
    /* 重置意味着本案的结案记录也一并回退，避免“案卷未结、名望仍在”的矛盾。 */
    var profile = ensureProfile();
    if (profile.solved[state.caseId]) delete profile.solved[state.caseId];
    save.lastCase = state.caseId;
    state.tab = "scene";
    state.sceneId = c.scenes[0].id;
    state.suspectId = c.suspects[0].id;
    state.evidenceFilter = "all";
    state.verdictErrors = {};
    state.tabEnterKey += 1;
    closeModal(true);
    persist();
    renderApp();
    window.scrollTo(0, 0);
    showToast("本案记录已清空，可以重新开始调查。", "refresh");
    playSound("refresh");
  }

  function switchTab(tab) {
    if (!TAB_META[tab] || state.view !== "play") return;
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs) return;
    if (state.tab === tab) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      return;
    }
    state.tab = tab;
    state.verdictErrors = {};
    cs.lastTab = tab;
    if (tab === "scene") {
      state.sceneId =
        (getScene(c, state.sceneId) && state.sceneId) || c.scenes[0].id;
      cs.activeScene = state.sceneId;
    }
    if (tab === "suspects") {
      state.suspectId =
        (getSuspect(c, state.suspectId) && state.suspectId) || c.suspects[0].id;
      cs.activeSuspect = state.suspectId;
      ensureSuspectLog(c, cs, getSuspect(c, state.suspectId));
    }
    state.tabEnterKey += 1;
    persist();
    renderApp();
    window.scrollTo(0, 0);
    playSound("click");
  }

  function switchScene(sceneId) {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs || !getScene(c, sceneId)) return;
    if (state.sceneId === sceneId) return;
    state.sceneId = sceneId;
    cs.activeScene = sceneId;
    persist();
    renderApp({ keepScroll: true });
    playSound("click");
  }

  function switchSuspect(suspectId) {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs || !getSuspect(c, suspectId)) return;
    if (state.suspectId === suspectId) return;
    state.suspectId = suspectId;
    cs.activeSuspect = suspectId;
    ensureSuspectLog(c, cs, getSuspect(c, suspectId));
    persist();
    renderApp({ keepScroll: true, scrollLog: true });
    playSound("click");
  }

  function setEvidenceFilter(filter) {
    var c = getCase(state.caseId);
    if (!c) return;
    var allowed = ["all", "key"].concat(CATEGORY_ORDER);
    if (allowed.indexOf(filter) === -1) return;
    if (state.evidenceFilter === filter) return;
    state.evidenceFilter = filter;
    renderApp({ keepScroll: true });
    playSound("click");
  }

  function setVerdict(question, value) {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs || cs.solved) return;
    if (["culprit", "method", "motive"].indexOf(question) === -1) return;
    if (!verdictOption(c, question, value)) return;
    if (cs.verdict[question] === value) return;
    cs.verdict[question] = value;
    if (state.verdictErrors && state.verdictErrors[question]) {
      delete state.verdictErrors[question];
    }
    persist();
    renderApp({ keepScroll: true });
    playSound("click");
  }

  function computeRating(c, cs) {
    var totalEvidence = c.evidence.length || 1;
    var foundEvidence = cs.evidence.length;
    var totalHotspots = allHotspots(c).length || 1;
    var foundHotspots = foundHotspotCount(c, cs);
    var totalTopics = allTopicEntries(c).length || 1;
    var askedTopics = countAskedTopics(c, cs);
    var keyList = keyEvidenceList(c);
    var keyFound = keyList.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) !== -1;
    }).length;
    var score =
      58 +
      (foundEvidence / totalEvidence) * 16 +
      (foundHotspots / totalHotspots) * 12 +
      (askedTopics / totalTopics) * 14;
    score -=
      cs.wrongSubmits * 8 +
      cs.hintsUsed * 3 +
      (cs.wrongAccusations || 0) * 12 +
      (cs.prematureAccusations || 0) * 8;
    score = Math.round(clamp(score, 0, 100));
    var grade = score >= 94 ? "S" : score >= 84 ? "A" : score >= 70 ? "B" : "C";
    return {
      grade: grade,
      score: score,
      stats: {
        evidenceFound: foundEvidence,
        evidenceTotal: c.evidence.length,
        hotspotsFound: foundHotspots,
        hotspotsTotal: allHotspots(c).length,
        topicsFound: askedTopics,
        topicsTotal: allTopicEntries(c).length,
        keyFound: keyFound,
        keyTotal: keyList.length,
        wrongSubmits: cs.wrongSubmits,
        wrongAccusations: cs.wrongAccusations || 0,
        prematureAccusations: cs.prematureAccusations || 0,
        hintsUsed: cs.hintsUsed
      }
    };
  }

  function rememberClaims(cs, ids) {
    (ids || []).forEach(function (id) {
      if (cs.claimsHeard.indexOf(id) === -1) cs.claimsHeard.push(id);
    });
  }

  function askTopic(c, cs, suspect, topic) {
    ensureSuspectLog(c, cs, suspect);
    var log = cs.logs[suspect.id];
    var key = suspect.id + ":" + topic.id;
    if (cs.topics.indexOf(key) !== -1) {
      showToast("这个问题已经问过了，换个角度试试。", "info");
      return;
    }
    var lock = topicLockReason(topic, cs);
    if (lock) {
      showToast("这个问题暂时问不出口：" + lock + "。", "lock");
      return;
    }
    cs.topics.push(key);
    cs.activeSuspect = suspect.id;
    log.push({ kind: "action" });
    log.push({ kind: "detective", text: topic.q || topic.label });
    (topic.lines || []).forEach(function (line) {
      addLineToLog(log, line);
    });
    if (topic.note) log.push({ kind: "note", text: topic.note });
    var newlyFound = addUnlockedEvidence(c, cs, log, topic.unlockEvidence);
    rememberClaims(cs, topic.timeline);
    persist();
    renderApp({ keepScroll: true, scrollLog: true });
    if (newlyFound.length) {
      var ev = getEvidence(c, newlyFound[0]);
      showToast("新证物已收入证物夹：" + (ev ? ev.title : ""), "clue");
      playSound("clue");
    } else {
      playSound("click");
    }
  }

  function presentEvidence(c, cs, suspect, evidenceId) {
    var ev = getEvidence(c, evidenceId);
    if (!ev) return;
    if (cs.evidence.indexOf(evidenceId) === -1) {
      showToast("这件证物还没有收入证物夹。", "info");
      return;
    }
    if (isSuspectPresented(cs, suspect.id, evidenceId)) {
      showToast("这件证物已经向" + suspect.name + "出示过了。", "info");
      return;
    }
    ensureSuspectLog(c, cs, suspect);
    var log = cs.logs[suspect.id];
    cs.presented.push(suspect.id + ":" + evidenceId);
    log.push({ kind: "action" });
    log.push({ kind: "evidence", evidenceId: evidenceId });
    var reaction =
      (suspect.reactions && suspect.reactions[evidenceId]) || {
        lines: suspect.defaultReaction || ["……"]
      };
    (reaction.lines || []).forEach(function (line) {
      addLineToLog(log, line);
    });
    if (reaction.note) log.push({ kind: "note", text: reaction.note });
    var newlyFound = addUnlockedEvidence(c, cs, log, reaction.unlockEvidence);
    rememberClaims(cs, reaction.timeline);
    state.suspectId = suspect.id;
    state.tab = "suspects";
    state.verdictErrors = {};
    cs.activeSuspect = suspect.id;
    cs.lastTab = "suspects";
    closeModal(true);
    persist();
    renderApp({ keepScroll: true, scrollLog: true });
    if (newlyFound.length) {
      var unlocked = getEvidence(c, newlyFound[0]);
      showToast("新证物已收入证物夹：" + (unlocked ? unlocked.title : ""), "clue");
      playSound("clue");
    } else {
      playSound("click");
    }
  }

  function submitVerdict() {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs || cs.solved) return;
    if (
      !cs.verdict.culprit ||
      !cs.verdict.method ||
      !cs.verdict.motive
    ) {
      showToast("请先补全责任人、手法与动机。", "info");
      return;
    }
    if (missingKeyEvidence(c, cs).length > 0) {
      showToast("关键线索还没找齐，结案报告不会被受理。", "info");
      return;
    }
    var errors = {};
    if (cs.verdict.culprit !== c.solution.culprit) {
      errors.culprit =
        "责任人另有其人：再想想谁从这场局里得到最多，又是谁在证言里改了口。";
    }
    if (cs.verdict.method !== c.solution.method) {
      errors.method =
        "这个手法与现场物证对不上：重新核对出入口、时间，以及那件只有真凶才做得出的事。";
    }
    if (cs.verdict.motive !== c.solution.motive) {
      errors.motive =
        "这个动机还解释不了那些被特意留下的东西：再读一遍关键证物的「推论」。";
    }
    if (Object.keys(errors).length > 0) {
      cs.wrongSubmits += 1;
      state.verdictErrors = errors;
      persist();
      renderApp({ keepScroll: true });
      playSound("error");
      showToast("结案报告被退回：有一处推理与证据对不上。", "warn");
      window.requestAnimationFrame(function () {
        var target = $(".question-card.has-error");
        if (target) {
          target.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "center"
          });
        }
      });
      return;
    }
    cs.solved = true;
    cs.completedAt = new Date().toISOString();
    cs.rating = computeRating(c, cs);
    cs.reward = grantCaseReward(c, cs);
    cs.lastTab = "deduction";
    save.lastCase = state.caseId;
    state.verdictErrors = {};
    persist();
    renderApp();
    window.scrollTo(0, 0);
    openModal({ type: "result" });
    playSound("solve");
  }

  function openGoodEnding(c, cs, complete) {
    var ending = c.solution.ending || {};
    var lines = (ending.good || []).map(function (line) {
      return { speaker: line.speaker, text: line.text };
    });
    var praise = complete ? ending.praiseComplete : ending.praiseIncomplete;
    if (praise) {
      var lastLinIndex = -1;
      lines.forEach(function (line, index) {
        if (line.speaker === "lin") lastLinIndex = index;
      });
      var praiseLine = { speaker: "lin", text: praise };
      if (lastLinIndex !== -1) lines.splice(lastLinIndex + 1, 0, praiseLine);
      else lines.push(praiseLine);
    }
    openModal({
      type: "ending",
      endingKind: "good",
      caseId: state.caseId,
      index: 0,
      script: {
        label: "结案现场 · 真凶落网",
        location: "雾灯档案室 · 结案之后",
        background: c.cover,
        footerNote: "雾灯档案 · 结案现场",
        finalLabel: "查看结案报告",
        lines: lines
      }
    });
  }

  function openBadEnding(c, cs, wrongId, complete) {
    var bad = (c.solution.ending && c.solution.ending.bad) || null;
    var wrong = getSuspect(c, wrongId);
    var culprit = getSuspect(c, c.solution.culprit);
    if (!bad || !wrong || !culprit) return;
    var lines = [
      { speaker: "narrator", text: bad.intro.replace(/\{wrong\}/g, wrong.name) }
    ];
    (bad.wrongCry || []).forEach(function (text) {
      lines.push({ speaker: "wrong", text: text });
    });
    lines.push({
      speaker: "narrator",
      text: bad.middle.replace(/\{wrong\}/g, wrong.name)
    });
    if (complete) {
      lines.push({ speaker: "wrong", text: bad.completeWrongLine });
      lines.push({ speaker: "crowd", text: bad.completeCrowdLine });
    } else {
      lines.push({ speaker: "wrong", text: bad.prematureWrongLine });
      lines.push({ speaker: "crowd", text: bad.prematureCrowdLine });
    }
    (bad.culpritGloat || []).forEach(function (text) {
      lines.push({ speaker: "culprit", text: text });
    });
    lines.push({
      speaker: "narrator",
      text: bad.outro.replace(/\{wrong\}/g, wrong.name)
    });
    openModal({
      type: "ending",
      endingKind: "bad",
      caseId: state.caseId,
      wrongId: wrongId,
      index: 0,
      script: {
        label: "误判 · 错误的指认",
        location: "案发现场 · 指认之后",
        background: c.cover,
        footerNote: "雾灯档案 · 指认现场",
        finalLabel: "重新指认",
        lines: lines
      }
    });
  }

  function submitAccusation() {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs || cs.solved) return;
    var gate = getAccusationGate(c, cs);
    var complete = gate.ready;
    var chosen = cs.verdict.culprit;
    if (!chosen) {
      showToast("先选一个你确信的人。", "info");
      return;
    }
    if (chosen === c.solution.culprit) {
      cs.solved = true;
      cs.completedAt = new Date().toISOString();
      cs.rating = computeRating(c, cs);
      cs.reward = grantCaseReward(c, cs);
      cs.lastTab = "deduction";
      save.lastCase = state.caseId;
      state.verdictErrors = {};
      persist();
      renderApp();
      window.scrollTo(0, 0);
      openGoodEnding(c, cs, complete);
      playSound("solve");
    } else {
      cs.wrongAccusations = (cs.wrongAccusations || 0) + 1;
      if (!complete) cs.prematureAccusations = (cs.prematureAccusations || 0) + 1;
      persist();
      renderApp({ keepScroll: true });
      playSound("error");
      openBadEnding(c, cs, chosen, complete);
    }
  }

  function openHotspot(c, cs, scene, hotspot) {
    if (!isHotspotAvailable(hotspot, cs)) {
      showToast("这里似乎还没有显露出什么。", "info");
      return;
    }
    if (cs.hotspots.indexOf(hotspot.id) !== -1) {
      openModal({
        type: "hotspot",
        sceneId: scene.id,
        hotspotId: hotspot.id,
        newEvidence: [],
        wasFound: true,
        unlockedHotspots: []
      });
      playSound("click");
      return;
    }
    var beforeAvailable = allHotspots(c)
      .filter(function (entry) {
        return (
          cs.hotspots.indexOf(entry.hotspot.id) === -1 &&
          isHotspotAvailable(entry.hotspot, cs)
        );
      })
      .map(function (entry) {
        return entry.hotspot.id;
      });
    cs.hotspots.push(hotspot.id);
    cs.activeScene = scene.id;
    var newlyFound = [];
    (hotspot.evidence || []).forEach(function (evidenceId) {
      if (addEvidence(c, cs, evidenceId)) newlyFound.push(evidenceId);
    });
    var newlyAvailable = allHotspots(c)
      .filter(function (entry) {
        return (
          cs.hotspots.indexOf(entry.hotspot.id) === -1 &&
          isHotspotAvailable(entry.hotspot, cs) &&
          beforeAvailable.indexOf(entry.hotspot.id) === -1
        );
      })
      .map(function (entry) {
        return entry.hotspot.title;
      });
    persist();
    renderApp({ keepScroll: true });
    openModal({
      type: "hotspot",
      sceneId: scene.id,
      hotspotId: hotspot.id,
      newEvidence: newlyFound,
      wasFound: false,
      unlockedHotspots: newlyAvailable
    });
    if (newlyFound.length > 0) {
      var ev = getEvidence(c, newlyFound[0]);
      showToast("新证物已收入证物夹：" + (ev ? ev.title : ""), "clue");
      playSound("clue");
    }
    if (newlyAvailable.length > 0) {
      showToast("你注意到现场似乎还有别的地方值得再看一眼。", "search");
    }
  }

  function sceneSearchCandidates(scene, cs) {
    return scene.hotspots.filter(function (hotspot) {
      return cs.hotspots.indexOf(hotspot.id) === -1 && isHotspotAvailable(hotspot, cs);
    });
  }

  function findSceneHotspot(scene, cs, px, py, rect) {
    var best = null;
    var bestDistance = Infinity;
    sceneSearchCandidates(scene, cs).forEach(function (hotspot) {
      var dx = px - (rect.width * hotspot.x) / 100;
      var dy = py - (rect.height * hotspot.y) / 100;
      var distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = hotspot;
      }
    });
    return { hotspot: best, distance: bestDistance };
  }

  function showSceneMiss(c, cs, scene, canvasEl, px, py, rect) {
    $$(".search-ripple", canvasEl).forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    var ripple = document.createElement("span");
    ripple.className = "search-ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.left = (px / rect.width) * 100 + "%";
    ripple.style.top = (py / rect.height) * 100 + "%";
    canvasEl.appendChild(ripple);
    window.setTimeout(function () {
      if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
    }, 720);
    var status = document.getElementById("scene-search-status");
    if (status) {
      status.classList.add("is-miss");
      status.innerHTML =
        icon("search") +
        "<span>" +
        esc(getSceneSearchStatus(c, cs, scene, true)) +
        "</span>";
    }
  }

  function handleSceneSearch(c, cs, scene, event, canvasEl) {
    if (state.modal || state.view !== "play") return;
    var rect = canvasEl.getBoundingClientRect();
    var px = event.clientX - rect.left;
    var py = event.clientY - rect.top;
    if (px < 0 || py < 0 || px > rect.width || py > rect.height) return;
    var result = findSceneHotspot(scene, cs, px, py, rect);
    var coarse =
      window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    var threshold = coarse ? 56 : Math.max(48, Math.min(88, rect.width * 0.065));
    if (result.hotspot && result.distance <= threshold) {
      openHotspot(c, cs, scene, result.hotspot);
      return;
    }
    showSceneMiss(c, cs, scene, canvasEl, px, py, rect);
  }

  function keyboardSceneSearch() {
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    var scene = c && getScene(c, state.sceneId);
    if (!c || !cs || !scene || state.modal || state.view !== "play") return;
    var candidates = sceneSearchCandidates(scene, cs);
    if (candidates.length) {
      openHotspot(c, cs, scene, candidates[0]);
      return;
    }
    showToast(getSceneSearchStatus(c, cs, scene, true), "info");
  }

  function recordClaim(c, cs, claimId) {
    var claim = getClaim(c, claimId);
    if (!claim) return;
    if (cs.timeline.indexOf(claimId) !== -1) {
      showToast("这条时间证言已经记在小本本上了。", "info");
      return;
    }
    if (cs.claimsHeard.indexOf(claimId) === -1) {
      showToast("你还没有听到这句证言。", "info");
      return;
    }
    cs.timeline.push(claimId);
    var historyEl = $(".history-log");
    var historyScroll = historyEl ? historyEl.scrollTop : 0;
    persist();
    renderApp({ keepScroll: true });
    if (state.modal) {
      renderModal();
      var nextHistory = $(".history-log");
      if (nextHistory) nextHistory.scrollTop = historyScroll;
    }
    showToast("已记入小本本 · " + claim.time, "clue");
    playSound("clue");
  }

  function submitChallenge(c, cs, suspectId, lineUid, evidenceId) {
    if (!state.modal || state.modal.type !== "challenge") return;
    var suspect = getSuspect(c, suspectId);
    var entry = getSuspectLogEntry(cs, suspectId, lineUid);
    var ev = getEvidence(c, evidenceId);
    if (!suspect || !entry || !ev) return;
    if (cs.evidence.indexOf(evidenceId) === -1) {
      state.modal.feedback = null;
      showToast("这件证物还没有收入证物夹。", "info");
      return;
    }
    var lineState = getLineChallengeState(c, cs, entry.text);
    var challenge = null;
    (c.challenges || []).forEach(function (item) {
      if (
        !challenge &&
        lineState.unresolved.indexOf(item.id) !== -1 &&
        item.acceptEvidence.indexOf(evidenceId) !== -1
      ) {
        challenge = item;
      }
    });
    if (!challenge) {
      /* 真话、或者证据对不上：质疑无效。嫌疑人不改口，林渡出来挡回去。 */
      state.modal.feedback = { evidenceId: evidenceId };
      renderModal();
      window.requestAnimationFrame(focusModalFirst);
      playSound("error");
      return;
    }
    cs.challenges.push(challenge.id);
    rememberClaims(cs, challenge.unlockClaims);
    ensureSuspectLog(c, cs, suspect);
    var log = cs.logs[suspect.id];
    log.push({ kind: "action" });
    log.push({ kind: "detective", text: challenge.q || "你说的和这个对不上，怎么解释？" });
    log.push({ kind: "evidence", evidenceId: evidenceId });
    (challenge.truthLines || []).forEach(function (line) {
      addLineToLog(log, line);
    });
    if (challenge.note) log.push({ kind: "note", text: challenge.note });
    var newlyFound = addUnlockedEvidence(c, cs, log, challenge.unlockEvidence);
    state.suspectId = suspect.id;
    state.tab = "suspects";
    cs.activeSuspect = suspect.id;
    cs.lastTab = "suspects";
    state.verdictErrors = {};
    closeModal(true);
    persist();
    renderApp({ keepScroll: true, scrollLog: true });
    if (newlyFound.length) {
      var unlocked = getEvidence(c, newlyFound[0]);
      showToast("质疑成功，新证物已收入证物夹：" + (unlocked ? unlocked.title : ""), "clue");
      playSound("clue");
    } else {
      showToast("质疑成功：对方终于改口了。", "clue");
      playSound("clue");
    }
  }

  function getHintList(c, cs) {
    var list = [];
    var missing = missingKeyEvidence(c, cs);
    if (missing.length > 0) {
      missing.forEach(function (ev) {
        var text = c.hints && c.hints.byEvidence ? c.hints.byEvidence[ev.id] : "";
        if (text) list.push({ title: "关于「" + ev.title + "」", text: text });
      });
    } else if (!cs.solved) {
      var gate = getAccusationGate(c, cs);
      if (gate.unexposed.length > 0) {
        list.push({
          title: "还有关键证言没有戳穿",
          text:
            "关键线索已经齐了，但还有 " +
            gate.unexposed.length +
            " 句关键证言没有解释。去问询室，对每一句你觉得不对的证言点“质疑”，用证物反驳。不是每一句都是谎话，但真正的谎话只有对得上的证据能戳穿。"
        });
      } else {
        list.push({ title: "证据与真话都齐了", text: c.hints.ready });
      }
    }
    var tabText = c.hints && c.hints.tabs ? c.hints.tabs[state.tab] : "";
    if (tabText) list.push({ title: TAB_META[state.tab].label + "的小提示", text: tabText });
    if (list.length === 0) {
      list.push({
        title: "本案已结案",
        text: "可以重读结案报告，或者回到案卷大厅翻开下一桩案卷。"
      });
    }
    return list;
  }

  function openHint() {
    if (state.view !== "play") return;
    var cs = getCaseSave(state.caseId, true);
    if (!cs) return;
    var useFreeHint = getProfile().hasFreeHint && !cs.freeHintUsed;
    if (useFreeHint) {
      cs.freeHintUsed = true;
    } else {
      cs.hintsUsed = (cs.hintsUsed || 0) + 1;
    }
    state.hintFree = useFreeHint;
    state.hintIndex = 0;
    persist();
    openModal({ type: "hint" });
  }

  /* ------------------------------------------------------------------ */
  /* 音效与轻提示                                                        */
  /* ------------------------------------------------------------------ */

  function playSound(kind) {
    if (!save.settings.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var now = audioCtx.currentTime;
      var tone = function (freq, start, duration, type, volume) {
        var oscillator = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        oscillator.type = type || "sine";
        oscillator.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.linearRampToValueAtTime(volume || 0.03, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
        oscillator.connect(gain);
        gain.connect(audioCtx.destination);
        oscillator.start(now + start);
        oscillator.stop(now + start + duration + 0.03);
      };
      if (kind === "click") {
        tone(520, 0, 0.07, "sine", 0.02);
      } else if (kind === "clue") {
        tone(659.25, 0, 0.2, "sine", 0.03);
        tone(880, 0.09, 0.22, "sine", 0.03);
        tone(1174.66, 0.19, 0.34, "sine", 0.026);
      } else if (kind === "solve") {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, index) {
          tone(freq, index * 0.13, 0.72, "triangle", 0.028);
        });
      } else if (kind === "error") {
        tone(196, 0, 0.18, "sawtooth", 0.016);
        tone(155.56, 0.12, 0.24, "sawtooth", 0.014);
      } else if (kind === "refresh") {
        tone(440, 0, 0.12, "sine", 0.022);
        tone(329.63, 0.1, 0.18, "sine", 0.018);
      }
    } catch (error) {
      /* 音效是锦上添花；浏览器不支持时静默忽略。 */
    }
  }

  function showToast(text, kind) {
    if (!toastRoot) return;
    var iconName =
      kind === "clue"
        ? "spark"
        : kind === "warn"
        ? "alert"
        : kind === "lock"
        ? "lock"
        : kind === "refresh"
        ? "refresh"
        : kind === "search"
        ? "search"
        : "check";
    var toast = document.createElement("div");
    toast.className = "toast" + (kind ? " toast-" + kind : "");
    toast.innerHTML = icon(iconName) + "<span>" + esc(text) + "</span>";
    toastRoot.appendChild(toast);
    while (toastRoot.children.length > 3) {
      toastRoot.removeChild(toastRoot.firstElementChild);
    }
    window.setTimeout(function () {
      toast.classList.add("is-leaving");
      window.setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 260);
    }, 3200);
  }

  /* ------------------------------------------------------------------ */
  /* 弹层：简报、现场笔记、证物、出示、提示、结案报告                    */
  /* ------------------------------------------------------------------ */

  function modalShell(content, options) {
    var opts = options || {};
    var tone = opts.tone === "dark" ? "modal-dark" : "modal-paper";
    var size = opts.size ? " " + opts.size : "";
    return (
      '<div class="modal-layer">' +
      '<div class="modal-backdrop" data-action="close-modal"></div>' +
      '<section class="modal ' +
      tone +
      size +
      '" role="dialog" aria-modal="true" aria-label="' +
      esc(opts.label || "对话框") +
      '">' +
      '<button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">' +
      icon("close") +
      "</button>" +
      content +
      "</section>" +
      "</div>"
    );
  }

  function renderBriefingModal(c, cs, modal) {
    var b = c.briefing;
    var paragraphs = b.paragraphs
      .map(function (text, index) {
        return '<p class="' + (index === 0 ? "briefing-salute" : "") + '">' + esc(text) + "</p>";
      })
      .join("");
    var facts = b.facts
      .map(function (fact) {
        return (
          '<div class="fact"><span>' +
          esc(fact.label) +
          "</span><strong>" +
          esc(fact.value) +
          "</strong></div>"
        );
      })
      .join("");
    return modalShell(
      '<div class="paper-top"><span class="paper-from">' +
        icon("mail") +
        " " +
        esc(b.from) +
        '</span><span class="paper-date">' +
        esc(b.date) +
        "</span></div>" +
        '<div class="paper-rule"></div>' +
        '<div class="briefing-body">' +
        paragraphs +
        "</div>" +
        '<div class="fact-grid">' +
        facts +
        "</div>" +
        '<div class="mission-box"><span class="mini-label">你的任务</span><p>' +
        esc(b.mission) +
        '</p><p class="mission-note">' +
        icon("info") +
        " " +
        esc(b.keyNote) +
        "</p></div>" +
        '<div class="paper-actions"><button type="button" class="btn btn-ink" data-action="close-modal" data-autofocus>' +
        (modal.firstTime ? "推门进去" : "收起简报") +
        icon("arrow-right") +
        '</button><span class="paper-footnote">' +
        icon("check") +
        " 调查进度会自动保存</span></div>",
      { tone: "paper", size: "modal-wide", label: "案情简报" }
    );
  }

  function renderHotspotModal(c, cs, modal) {
    var scene = getScene(c, modal.sceneId);
    var hotspot =
      scene &&
      scene.hotspots.find(function (item) {
        return item.id === modal.hotspotId;
      });
    if (!scene || !hotspot) return "";
    var newSet = modal.newEvidence || [];
    var evidenceHtml = (hotspot.evidence || [])
      .map(function (evidenceId) {
        var ev = getEvidence(c, evidenceId);
        if (!ev) return "";
        var isNew = newSet.indexOf(evidenceId) !== -1;
        return (
          '<div class="found-card' +
          (isNew ? " is-new" : "") +
          '"><span class="found-card-icon">' +
          icon(categoryIcon(ev.category)) +
          '</span><div class="found-card-copy"><small>' +
          esc(ev.category) +
          (ev.key ? " · 关键线索" : "") +
          "</small><strong>" +
          esc(ev.title) +
          "</strong><p>" +
          esc(ev.short) +
          "</p></div>" +
          (isNew ? '<em class="new-badge">新发现</em>' : "") +
          "</div>"
        );
      })
      .join("");
    var unlocked = modal.unlockedHotspots || [];
    var revealHtml =
      unlocked.length > 0
        ? '<div class="reveal-note">' +
          icon("search") +
          "<span>你注意到别处似乎也有异样。收起笔记后，回现场再仔细找找。</span></div>"
        : "";
    return modalShell(
      '<div class="paper-top"><span class="paper-from">' +
        icon("pin") +
        " 现场发现 · " +
        esc(scene.name) +
        '</span><span class="paper-date">' +
        esc(scene.time) +
        "</span></div>" +
        '<div class="paper-rule"></div>' +
        '<h2 class="sheet-title">' +
        esc(hotspot.title) +
        '</h2><p class="sheet-lede">' +
        esc(hotspot.observation) +
        "</p>" +
        '<div class="found-card-list">' +
        evidenceHtml +
        "</div>" +
        revealHtml +
        '<div class="paper-actions"><button type="button" class="btn btn-ink" data-action="close-modal" data-autofocus>' +
        (modal.wasFound ? "收起记录" : "继续勘察") +
        icon("arrow-right") +
        '</button><span class="paper-footnote">' +
        (newSet.length > 0
          ? "新证物已自动收入证物夹"
          : "这条线索已经在证物夹里了") +
        "</span></div>",
      { tone: "paper", label: hotspot.title + " · 现场发现" }
    );
  }

  function renderEvidenceDetailModal(c, modal) {
    var ev = getEvidence(c, modal.evidenceId);
    if (!ev) return "";
    return modalShell(
      '<div class="paper-top"><span class="paper-from">' +
        icon(categoryIcon(ev.category)) +
        " " +
        esc(ev.category) +
        (ev.key ? " · 关键线索" : "") +
        '</span><span class="paper-date">' +
        esc(ev.source) +
        "</span></div>" +
        '<div class="paper-rule"></div>' +
        '<h2 class="sheet-title">' +
        esc(ev.title) +
        '</h2><div class="evidence-look"><span class="mini-label">观察记录</span><p>' +
        esc(ev.look) +
        '</p></div><div class="insight-box"><span class="mini-label">推论</span><p>' +
        esc(ev.insight) +
        '</p></div><div class="paper-actions"><button type="button" class="btn btn-ink" data-action="close-modal" data-autofocus>收好证物' +
        icon("check") +
        '</button><span class="paper-footnote">' +
        icon("info") +
        " 想把它出示给谁？去问询室打开「出示证物」。</span></div>",
      { tone: "paper", label: ev.title + " · 证物详情" }
    );
  }

  function renderEvidencePickerModal(c, cs, modal) {
    var suspect = getSuspect(c, state.suspectId);
    if (!suspect) return "";
    var available = c.evidence.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) !== -1;
    });
    var firstAvailableMarked = false;
    var items = available
      .map(function (ev) {
        var presented = isSuspectPresented(cs, suspect.id, ev.id);
        var auto = "";
        if (!presented && !firstAvailableMarked) {
          firstAvailableMarked = true;
          auto = " data-autofocus";
        }
        return (
          '<button type="button" class="picker-item' +
          (presented ? " is-presented" : "") +
          '" data-action="present-evidence" data-id="' +
          ev.id +
          '"' +
          (presented ? " disabled" : auto) +
          '><span class="picker-cat">' +
          icon(categoryIcon(ev.category)) +
          " " +
          esc(ev.category) +
          (ev.key ? " · 关键" : "") +
          "</span><strong>" +
          esc(ev.title) +
          "</strong><small>" +
          esc(ev.short) +
          '</small><span class="picker-state">' +
          (presented
            ? icon("check") + " 已出示"
            : "出示这件 " + icon("arrow-right")) +
          "</span></button>"
        );
      })
      .join("");
    return modalShell(
      '<div class="modal-head"><span class="eyebrow"><i class="eyebrow-dot"></i>出示证物</span><h2>把哪一件放到桌上？</h2><p>你正在面对 <strong>' +
        esc(suspect.name) +
        "</strong>（" +
        esc(suspect.role) +
        "）。已经出示过的证物不会重复记录。</p></div>" +
        (items
          ? '<div class="picker-grid">' + items + "</div>"
          : '<div class="empty-state dark">证物夹还是空的。先去现场看看，或者问问嫌疑人。</div>') +
        '<div class="modal-foot"><span class="modal-footnote">' +
        icon("info") +
        " 相关的证物可能撬开新的话题；无关的证物，对方也只会礼貌地看一眼。</span></div>",
      { tone: "dark", size: "modal-picker", label: "向" + suspect.name + "出示证物" }
    );
  }

  function renderHistoryModal(c, cs, modal) {
    var suspect = getSuspect(c, modal.suspectId);
    if (!suspect) return "";
    ensureSuspectLog(c, cs, suspect);
    return modalShell(
      '<div class="modal-head"><span class="eyebrow"><i class="eyebrow-dot"></i>问询完整记录</span><h2>' +
        esc(suspect.name) +
        '</h2><p>' +
        esc(suspect.role) +
        '。这里保留全部问答；主界面只显示最近一轮，以免对话越滚越长。</p></div>' +
        '<div class="history-log" tabindex="0" aria-label="' +
        esc(suspect.name) +
        ' 的完整问询记录">' +
        renderDialogueLog(c, cs, suspect, { full: true }) +
        '</div><div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal" data-autofocus>收起记录' +
        icon("check") +
        "</button></div>",
      { tone: "dark", size: "modal-picker", label: "问询完整记录 · " + suspect.name }
    );
  }

  function renderChallengeModal(c, cs, modal) {
    var suspect = getSuspect(c, modal.suspectId);
    var entry = getSuspectLogEntry(cs, modal.suspectId, modal.lineUid);
    if (!suspect || !entry) return "";
    var available = c.evidence.filter(function (ev) {
      return cs.evidence.indexOf(ev.id) !== -1;
    });
    var firstMarked = false;
    var items = available
      .map(function (ev) {
        var auto = "";
        if (!firstMarked) {
          firstMarked = true;
          auto = " data-autofocus";
        }
        return (
          '<button type="button" class="picker-item" data-action="submit-challenge" data-id="' +
          ev.id +
          '"' +
          auto +
          '><span class="picker-icon">' +
          icon(categoryIcon(ev.category)) +
          '</span><span class="picker-copy"><strong>' +
          esc(ev.title) +
          "</strong><small>" +
          esc(ev.category) +
          " · " +
          esc(ev.short) +
          '</small></span><span class="picker-state">用它质疑 ' +
          icon("arrow-right") +
          "</span></button>"
        );
      })
      .join("");
    var feedbackHtml = "";
    if (modal.feedback) {
      var usedEvidence = getEvidence(c, modal.feedback.evidenceId);
      var mockLines = suspect.mockLines || ["“这能说明什么？”"];
      feedbackHtml =
        '<div class="challenge-feedback"><div class="challenge-feedback-head"><span class="mini-label">质疑无效</span><p>' +
        (usedEvidence
          ? "“" + esc(usedEvidence.title) + "”并没有推翻这句话。"
          : "这句话没有被撼动。") +
        "</p></div>" +
        mockLines
          .map(function (line) {
            return (
              '<div class="challenge-quote is-suspect"><span class="challenge-quote-avatar"><img src="' +
              esc(suspect.avatar) +
              '" alt=""></span><div><strong>' +
              esc(suspect.name) +
              "</strong><p>" +
              esc(line) +
              "</p></div></div>"
            );
          })
          .join("") +
        LIN_CHALLENGE_DEFENSE.map(function (line) {
          return (
            '<div class="challenge-quote is-lin"><span class="challenge-quote-avatar"><img src="assets/portraits/lin-du.svg" alt=""></span><div><strong>林渡</strong><p>' +
            esc(line) +
            "</p></div></div>"
          );
        }).join("") +
        '<p class="challenge-feedback-hint">' +
        icon("info") +
        " 换一件证物再试，或者收起记录，回去再找找。</p></div>";
    }
    return modalShell(
      '<div class="modal-head"><span class="eyebrow"><i class="eyebrow-dot"></i>提出质疑</span><h2>你凭什么质疑这句话？</h2><p>' +
        esc(suspect.name) +
        "说：</p><blockquote class=\"challenge-statement\">" +
        esc(entry.text) +
        "</blockquote></div>" +
        feedbackHtml +
        (feedbackHtml
          ? '<div class="challenge-pick-label"><span class="mini-label">换一件证物再试</span><span class="mini-count">已收集 ' +
            available.length +
            " 件</span></div>"
          : '<div class="challenge-pick-label"><span class="mini-label">拿出证物</span><span class="mini-count">已收集 ' +
            available.length +
            " 件</span></div>") +
        (items
          ? '<div class="picker-grid">' + items + "</div>"
          : '<div class="empty-state dark">证物夹还是空的，先去现场找找能推翻这句话的东西。</div>') +
        '<div class="modal-foot"><span class="modal-footnote">' +
        icon("info") +
        " 每一句证言都可以质疑。证据对不上，对方不会改口；真正的谎话，只有对得上的证据能戳穿。</span></div>",
      { tone: "dark", size: "modal-picker", label: "质疑 " + suspect.name + " 的这句话" }
    );
  }

  function renderHintModal(c, cs) {
    var list = getHintList(c, cs);
    var index = clamp(state.hintIndex, 0, list.length - 1);
    var hint = list[index];
    var nextHtml =
      index < list.length - 1
        ? '<button type="button" class="btn btn-dark-ghost" data-action="next-hint">再看一条' +
          icon("refresh") +
          "</button>"
        : "";
    return modalShell(
      '<div class="hint-head"><span class="hint-icon">' +
        icon("bulb") +
        '</span><div><span class="eyebrow"><i class="eyebrow-dot"></i>调查提示</span><h2>卡住了吗？</h2></div></div>' +
        '<div class="hint-card"><div class="hint-card-top"><span>' +
        esc(hint.title) +
        "</span><em>" +
        (index + 1) +
        " / " +
        list.length +
        "</em></div><p>" +
        esc(hint.text) +
        "</p></div>" +
        '<p class="hint-note">' +
        icon("info") +
        (state.hintFree
          ? " 这一次提示由林渡协查，不扣评级。"
          : " 每看一条提示，结案评级会轻微下降；当前已使用 " +
            cs.hintsUsed +
            " 次。") +
        "</p>" +
        '<div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal" data-autofocus>知道了' +
        icon("check") +
        "</button>" +
        nextHtml +
        "</div>",
      { tone: "dark", label: "调查提示" }
    );
  }

  function renderResetModal() {
    return modalShell(
      '<div class="confirm-head"><span class="confirm-icon">' +
        icon("alert") +
        '</span><div><span class="eyebrow"><i class="eyebrow-dot"></i>清空记录</span><h2>把这一案翻回第一页？</h2></div></div>' +
        '<p class="confirm-text">现场笔记、证物夹、问询记录和推理草稿都会被清空，已使用的提示次数与评级也会一并归零；如果本案已经结案，本案对应的名望、称号进度与案卷印章也会一并回退。此操作无法撤销。</p>' +
        '<div class="modal-actions"><button type="button" class="btn btn-dark-ghost" data-action="close-modal" data-autofocus>再想想</button><button type="button" class="btn btn-danger" data-action="confirm-reset">' +
        icon("refresh") +
        " 清空本案</button></div>",
      { tone: "dark", label: "重置本案" }
    );
  }

  function renderResultModal(c, cs) {
    var solution = c.solution;
    var culprit = getSuspect(c, solution.culprit);
    var method = verdictOption(c, "method", solution.method);
    var motive = verdictOption(c, "motive", solution.motive);
    var rating = cs.rating || computeRating(c, cs);
    var stats = rating.stats || {};
    var grade = GRADE_META[rating.grade] || GRADE_META.A;
    var truth = solution.truth
      .map(function (paragraph) {
        return "<p>" + esc(paragraph) + "</p>";
      })
      .join("");
    var timeline = solution.timeline
      .map(function (item) {
        return (
          '<li><time>' +
          esc(item.time) +
          "</time><p>" +
          esc(item.text) +
          "</p></li>"
        );
      })
      .join("");
    var keyTags = keyEvidenceList(c)
      .map(function (ev) {
        var found = cs.evidence.indexOf(ev.id) !== -1;
        return (
          '<span class="report-tag' +
          (found ? " is-found" : "") +
          '">' +
          icon(found ? "check" : "lock") +
          " " +
          esc(ev.title) +
          "</span>"
        );
      })
      .join("");
    var statItems = [
      {
        value: (stats.evidenceFound != null ? stats.evidenceFound : cs.evidence.length) +
          '<small>/' +
          (stats.evidenceTotal != null ? stats.evidenceTotal : c.evidence.length) +
          "</small>",
        label: "证物"
      },
      {
        value: stats.hotspotsFound != null ? stats.hotspotsFound : foundHotspotCount(c, cs),
        label: "调查点",
        small: "/" + (stats.hotspotsTotal || allHotspots(c).length)
      },
      {
        value: stats.topicsFound != null ? stats.topicsFound : countAskedTopics(c, cs),
        label: "问询",
        small: "/" + (stats.topicsTotal || allTopicEntries(c).length)
      },
      {
        value:
          stats.wrongAccusations != null ? stats.wrongAccusations : cs.wrongAccusations || 0,
        label: "误判次数"
      },
      {
        value:
          stats.prematureAccusations != null
            ? stats.prematureAccusations
            : cs.prematureAccusations || 0,
        label: "冒进指认"
      },
      { value: stats.hintsUsed != null ? stats.hintsUsed : cs.hintsUsed, label: "使用提示" }
    ];
    var statHtml = statItems
      .map(function (item) {
        if (typeof item.value === "string") {
          return (
            '<div><strong>' +
            item.value +
            "</strong><span>" +
            esc(item.label) +
            "</span></div>"
          );
        }
        return (
          "<div><strong>" +
          esc(item.value) +
          (item.small ? "<small>" + esc(item.small) + "</small>" : "") +
          "</strong><span>" +
          esc(item.label) +
          "</span></div>"
        );
      })
      .join("");
    var reward = cs.reward;
    var rewardHtml = "";
    if (reward) {
      var unlockedLines = [];
      if (reward.newRankRewardTitle) {
        unlockedLines.push(
          reward.newRankRewardTitle +
            (reward.newRankRewardLine ? "：" + reward.newRankRewardLine : "")
        );
      }
      (reward.unlockedIncoming || []).forEach(function (item) {
        unlockedLines.push("先行预告《" + item.title + "》");
      });
      rewardHtml =
        '<section class="report-reward"><div class="reward-head"><span class="mini-label ink">本次结案奖励</span><div class="reward-headline"><strong>名望 +' +
        esc(reward.reputationGained) +
        "</strong><em>当前 " +
        esc(reward.reputationAfter) +
        " · " +
        esc(reward.rankTitleAfter) +
        '</em></div></div><div class="reward-chips"><span class="reward-chip"><i>名望</i><strong>+' +
        esc(reward.reputationGained) +
        '</strong></span><span class="reward-chip"><i>案卷印章</i><strong>' +
        esc(reward.badgeName || c.reward.badgeName || c.title) +
        "</strong></span>" +
        (reward.newRankTitle
          ? '<span class="reward-chip is-new"><i>新称号</i><strong>' +
            esc(reward.newRankTitle) +
            "</strong></span>"
          : '<span class="reward-chip"><i>当前称号</i><strong>' +
            esc(reward.rankTitleAfter) +
            "</strong></span>") +
        "</div>" +
        (unlockedLines.length
          ? '<div class="reward-unlocks"><span class="mini-label ink">新解锁</span><ul>' +
            unlockedLines
              .map(function (line) {
                return "<li>" + icon("spark") + "<span>" + esc(line) + "</span></li>";
              })
              .join("") +
            "</ul></div>"
          : "") +
        (reward.badgeLine
          ? '<p class="reward-quote">“' + esc(reward.badgeLine) + "”</p>"
          : "") +
        "</section>";
    } else if (cs.solved) {
      var currentProfile = getProfile();
      rewardHtml =
        '<section class="report-reward"><div class="reward-head"><span class="mini-label ink">调查员档案</span><div class="reward-headline"><em>当前名望 ' +
        currentProfile.reputation +
        " · " +
        esc(currentProfile.rank.title) +
        "</em></div></div></section>";
    }
    var comic = solution.comic || [];
    var comicHtml = comic.length
      ? '<section class="report-comic"><div class="comic-head"><span class="mini-label ink">案件还原</span><span class="comic-tag">四格漫画 · 那天晚上发生了什么</span></div><div class="comic-grid">' +
        comic
          .map(function (panel, index) {
            return (
              '<figure class="comic-panel"><div class="comic-img"><img src="' +
              esc(panel.art) +
              '" alt="" style="object-position:' +
              esc(panel.position || "50% 50%") +
              '"></div><figcaption><span>0' +
              (index + 1) +
              "</span><p>" +
              esc(panel.caption) +
              "</p></figcaption></figure>"
            );
          })
          .join("") +
        "</div></section>"
      : "";
    return modalShell(
      '<article class="report">' +
        '<header class="report-head"><div><span class="eyebrow ink"><i class="eyebrow-dot ink"></i>结案报告 · CASE CLOSED</span><h2>' +
        esc(solution.truthTitle) +
        '</h2><p class="report-sub">' +
        esc(c.title) +
        " · " +
        esc(c.genre) +
        '</p></div><div class="report-stamp" aria-label="已结案"><span>已结案</span><small>' +
        formatReportDate(cs.completedAt) +
        "</small></div></header>" +
        '<div class="report-verdict"><span>责任人</span><strong>' +
        esc(culprit.name) +
        "</strong><i></i><span>" +
        esc(method.short) +
        "</span><i></i><span>" +
        esc(motive.short) +
        "</span></div>" +
        rewardHtml +
        comicHtml +
        '<div class="report-grid"><div class="report-main"><h3>真相</h3>' +
        truth +
        '<h3>后日谈</h3><p class="report-epilogue">' +
        esc(solution.epilogue) +
        '</p></div><aside class="report-side"><div class="rating-box"><span class="rating-caption">侦探评级</span><div class="rating-main"><span class="rating-grade">' +
        esc(rating.grade) +
        "</span><div><strong>" +
        esc(grade.label) +
        "</strong><span>" +
        esc(rating.score) +
        " 分</span></div></div><p>" +
        esc(grade.line) +
        '</p></div><div class="report-section"><span class="mini-label ink">作案时间线</span><ol class="report-timeline">' +
        timeline +
        '</ol></div><div class="report-section"><span class="mini-label ink">关键证物</span><div class="report-tags">' +
        keyTags +
        '</div></div><div class="report-stats">' +
        statHtml +
        "</div></aside></div>" +
        '<footer class="report-actions"><button type="button" class="btn btn-ink" data-action="close-modal">继续看看案卷' +
        icon("arrow-right") +
        '</button><a class="btn btn-outline-ink" href="#/">返回案卷大厅</a></footer>' +
        "</article>",
      { tone: "paper", size: "modal-report", label: "结案报告" }
    );
  }

  /* ------------------------------------------------------------------ */
  /* 开场剧情（与警察朋友林渡的对话）                                    */
  /* ------------------------------------------------------------------ */

  function clearStoryTimer() {
    if (storyTimer) {
      window.clearTimeout(storyTimer);
      storyTimer = null;
    }
  }

  function storySpeakerInfo(speaker) {
    if (speaker === "lin") {
      return { name: "林渡", role: "雾港警署 · 刑侦警员", avatar: "assets/portraits/lin-du.svg" };
    }
    if (speaker === "you") {
      return { name: "你", role: "雾灯档案室 · 调查员", avatar: null };
    }
    return { name: "旁白", role: "", avatar: null, narrator: true };
  }

  function getModalCutscene(c, modal) {
    if (modal && modal.type === "ending") return modal.script;
    return c && c.story;
  }

  function resolveCutsceneSpeaker(c, modal, speaker) {
    if (speaker === "culprit") {
      var culprit = getSuspect(c, c.solution.culprit);
      return culprit
        ? { name: culprit.name, role: culprit.role, avatar: culprit.avatar }
        : { name: "真凶", role: "", avatar: null };
    }
    if (speaker === "wrong") {
      var wrong = getSuspect(c, modal && modal.wrongId);
      return wrong
        ? { name: wrong.name, role: wrong.role, avatar: wrong.avatar }
        : { name: "被指认的人", role: "", avatar: null };
    }
    if (speaker === "crowd") {
      return { name: "围观群众", role: "", avatar: null };
    }
    return storySpeakerInfo(speaker);
  }

  function renderStoryModal(c, cs, modal) {
    var story = getModalCutscene(c, modal);
    if (!story || !Array.isArray(story.lines) || story.lines.length === 0) return "";
    var index = clamp(parseInt(modal.index, 10) || 0, 0, story.lines.length - 1);
    var line = story.lines[index];
    var who = resolveCutsceneSpeaker(c, modal, line.speaker);
    var isLast = index >= story.lines.length - 1;
    var isEnding = modal.type === "ending";
    var isGoodEnding = isEnding && modal.endingKind === "good";
    var ariaLabel = isEnding ? (isGoodEnding ? "结案剧情" : "误判剧情") : "开场剧情";
    var skipLabel = isEnding ? (isGoodEnding ? "跳过自白" : "跳过") : "跳过剧情";
    var finalLabel = isLast ? story.finalLabel || "翻开案卷" : story.nextLabel || "继续";
    var portraitHtml = "";
    if (who.avatar) {
      portraitHtml =
        '<div class="story-portrait is-lin"><img src="' +
        esc(who.avatar) +
        '" alt="' +
        esc(who.name) +
        '"><span class="story-portrait-name">' +
        esc(who.name) +
        "</span></div>";
    } else if (line.speaker === "you") {
      portraitHtml =
        '<div class="story-portrait is-you"><span class="story-silhouette">' +
        icon("user") +
        '</span><span class="story-portrait-name">你</span></div>';
    } else {
      portraitHtml =
        '<div class="story-portrait is-narrator"><span class="story-silhouette">' +
        icon("quote") +
        "</span></div>";
    }
    var dots = story.lines
      .map(function (_, i) {
        return (
          '<i class="' +
          (i === index ? "is-active" : i < index ? "is-past" : "") +
          '"></i>'
        );
      })
      .join("");
    return (
      '<div class="story-layer' +
      (isEnding ? " is-ending" : "") +
      '" role="dialog" aria-modal="true" aria-label="' +
      ariaLabel +
      '" data-action="story-next">' +
      '<div class="story-backdrop"><img src="' +
      esc(story.background || "assets/scenes/archive-office.svg") +
      '" alt=""></div>' +
      '<div class="story-vignette" aria-hidden="true"></div>' +
      '<div class="story-rain" aria-hidden="true"></div>' +
      '<header class="story-top"><div class="story-meta"><span class="story-chapter">' +
      esc(story.label || "开场") +
      '</span><span class="story-location">' +
      icon("pin") +
      " " +
      esc(story.location || "") +
      '</span></div><button type="button" class="story-skip" data-action="story-skip" aria-label="' +
      skipLabel +
      '">' +
      skipLabel +
      " " +
      icon("arrow-right") +
      "</button></header>" +
      '<div class="story-stage">' +
      portraitHtml +
      '<section class="story-dialogue' +
      (who.narrator ? " is-narrator" : "") +
      '" aria-label="' +
      esc(who.name + "：" + line.text) +
      '"><div class="story-speaker"><strong>' +
      esc(who.name) +
      "</strong>" +
      (who.role ? "<span>" + esc(who.role) + "</span>" : "") +
      '</div><p class="story-text" id="story-text">' +
      esc(line.text) +
      '</p><div class="story-foot"><span class="story-progress">' +
      pad2(index + 1) +
      " / " +
      pad2(story.lines.length) +
      '</span><div class="story-controls"><span class="story-click-hint">点击任意处继续</span><button type="button" class="story-next" data-action="story-next" data-autofocus>' +
      finalLabel +
      " " +
      icon(isLast ? "arrow-right" : "chevron-right") +
      "</button></div></div></section></div>" +
      '<footer class="story-footer"><div class="story-dots" aria-hidden="true">' +
      dots +
      '</div><span class="story-foot-note">' +
      esc(story.footerNote || "雾灯档案 · 开场剧情") +
      "</span></footer>" +
      "</div>"
    );
  }

  function startStoryTyping() {
    clearStoryTimer();
    var el = document.getElementById("story-text");
    if (!el) return;
    var full = el.textContent || "";
    var layer = $(".story-layer", modalRoot);
    if (prefersReducedMotion() || full.length === 0) {
      if (layer) layer.classList.add("is-ready");
      return;
    }
    el.textContent = "";
    var shown = 0;
    if (layer) layer.classList.remove("is-ready");
    var tick = function () {
      shown += 1;
      el.textContent = full.slice(0, shown);
      if (shown < full.length) {
        var ch = full.charAt(shown - 1);
        var delay = "。！？…".indexOf(ch) !== -1 ? 150 : "，、；：".indexOf(ch) !== -1 ? 75 : 26;
        storyTimer = window.setTimeout(tick, delay);
      } else {
        storyTimer = null;
        if (layer) layer.classList.add("is-ready");
      }
    };
    storyTimer = window.setTimeout(tick, 180);
  }

  function advanceStory() {
    if (!state.modal || (state.modal.type !== "story" && state.modal.type !== "ending")) return;
    var c = getCase(state.modal.caseId || state.caseId);
    var story = getModalCutscene(c, state.modal);
    if (!story || !story.lines || story.lines.length === 0) return;
    /* 打字中：第一次点击先把当前句补完。 */
    if (storyTimer) {
      clearStoryTimer();
      var el = document.getElementById("story-text");
      var layer = $(".story-layer", modalRoot);
      if (el) {
        /* textContent 在打字过程中只会增长，不会丢失原文；从 DOM 无法直接得到全文时用 data 不可行，
           因此用当前行数据还原全文。 */
        var line = story.lines[clamp(parseInt(state.modal.index, 10) || 0, 0, story.lines.length - 1)];
        if (line) el.textContent = line.text;
      }
      if (layer) layer.classList.add("is-ready");
      return;
    }
    var next = (parseInt(state.modal.index, 10) || 0) + 1;
    if (next >= story.lines.length) {
      finishStory(false);
      return;
    }
    state.modal.index = next;
    renderModal();
    startStoryTyping();
    window.requestAnimationFrame(focusModalFirst);
    playSound("click");
  }

  function finishStory(skipped) {
    if (!state.modal || (state.modal.type !== "story" && state.modal.type !== "ending")) return;
    clearStoryTimer();
    var modal = state.modal;
    if (modal.type === "ending") {
      if (modal.endingKind === "good") {
        closeModal(true);
        openModal({ type: "result" });
      } else {
        closeModal(false);
        renderApp({ keepScroll: true });
        playSound(skipped ? "click" : "refresh");
      }
      return;
    }
    var firstTime = Boolean(modal.firstTime);
    var cs = getCaseSave(state.caseId, true);
    if (cs) {
      cs.storySeen = true;
      persist();
    }
    var shouldOpenBriefing = Boolean(firstTime && cs && !cs.briefingSeen);
    if (shouldOpenBriefing) {
      closeModal(true);
      openModal({ type: "briefing", firstTime: true });
    } else {
      closeModal(false);
      if (skipped) playSound("click");
    }
  }

  function renderModal() {
    if (!state.modal || state.view !== "play") {
      modalRoot.innerHTML = "";
      return;
    }
    var c = getCase(state.caseId);
    var cs = getCaseSave(state.caseId, true);
    if (!c || !cs) {
      modalRoot.innerHTML = "";
      return;
    }
    var modal = state.modal;
    var html = "";
    if (modal.type === "story" || modal.type === "ending") html = renderStoryModal(c, cs, modal);
    else if (modal.type === "briefing") html = renderBriefingModal(c, cs, modal);
    else if (modal.type === "hotspot") html = renderHotspotModal(c, cs, modal);
    else if (modal.type === "evidenceDetail") html = renderEvidenceDetailModal(c, modal);
    else if (modal.type === "evidencePicker") html = renderEvidencePickerModal(c, cs, modal);
    else if (modal.type === "hint") html = renderHintModal(c, cs);
    else if (modal.type === "reset") html = renderResetModal();
    else if (modal.type === "history") html = renderHistoryModal(c, cs, modal);
    else if (modal.type === "challenge") html = renderChallengeModal(c, cs, modal);
    else if (modal.type === "result") html = renderResultModal(c, cs);
    modalRoot.innerHTML = html;
  }

  function focusModalFirst() {
    var modal = $(".modal, .story-layer", modalRoot);
    if (!modal) return;
    var target = $("[data-autofocus]", modal);
    if (!target || target.disabled) target = $(".modal-close", modal);
    if (!target) target = modal;
    try {
      target.focus({ preventScroll: true });
    } catch (error) {
      target.focus();
    }
    modal.scrollTop = 0;
  }

  function openModal(modal) {
    if (!state.modal) state.previousFocus = document.activeElement;
    if (modal.type === "result" && toastRoot) {
      toastRoot.innerHTML = "";
    }
    state.modal = modal;
    document.body.classList.add("modal-open");
    renderModal();
    if (modal.type === "story" || modal.type === "ending") startStoryTyping();
    window.requestAnimationFrame(focusModalFirst);
  }

  function closeModal(silent) {
    if (!state.modal) return;
    clearStoryTimer();
    if (state.modal.type === "briefing") {
      var cs = getCaseSave(state.caseId, true);
      if (cs) {
        cs.briefingSeen = true;
        persist();
      }
    }
    var previous = state.previousFocus;
    state.modal = null;
    state.hintIndex = 0;
    state.hintFree = false;
    modalRoot.innerHTML = "";
    document.body.classList.remove("modal-open");
    state.previousFocus = null;
    if (!silent && previous && document.contains(previous) && typeof previous.focus === "function") {
      try {
        previous.focus({ preventScroll: true });
      } catch (error) {
        /* 忽略无法恢复焦点的情况 */
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 事件处理                                                            */
  /* ------------------------------------------------------------------ */

  function handleClick(event) {
    /* 所有站内路由链接都走显式导航，避免某些内嵌预览环境不触发 hashchange。 */
    var link =
      event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (link) {
      var href = link.getAttribute("href") || "";
      if (href === "#/" || href.indexOf("#/case/") === 0) {
        event.preventDefault();
        navigateTo(href);
        return;
      }
    }
    var target =
      event.target && event.target.closest
        ? event.target.closest("[data-action]")
        : null;
    if (!target) return;
    var action = target.getAttribute("data-action");
    if (action === "scroll-to") {
      var section = document.getElementById(target.getAttribute("data-target"));
      if (section) {
        section.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start"
        });
      }
      return;
    }
    if (action === "close-modal") {
      closeModal(false);
      return;
    }
    var c = getCase(state.caseId);
    if (!c) return;
    var cs = getCaseSave(state.caseId, true);
    if (!cs) return;

    switch (action) {
      case "switch-tab":
        switchTab(target.getAttribute("data-tab"));
        break;
      case "switch-scene":
        switchScene(target.getAttribute("data-scene"));
        break;
      case "switch-suspect":
        switchSuspect(target.getAttribute("data-suspect"));
        break;
      case "set-filter":
        setEvidenceFilter(target.getAttribute("data-filter"));
        break;
      case "hotspot": {
        var scene = getScene(c, target.getAttribute("data-scene"));
        var hotspot =
          scene &&
          scene.hotspots.find(function (item) {
            return item.id === target.getAttribute("data-hotspot");
          });
        if (scene && hotspot) openHotspot(c, cs, scene, hotspot);
        break;
      }
      case "search-scene": {
        var searchScene = getScene(c, target.getAttribute("data-scene"));
        if (searchScene) handleSceneSearch(c, cs, searchScene, event, target);
        break;
      }
      case "ask-topic": {
        var suspect = getSuspect(c, target.getAttribute("data-suspect"));
        var topic =
          suspect &&
          suspect.topics.find(function (item) {
            return item.id === target.getAttribute("data-topic");
          });
        if (suspect && topic) askTopic(c, cs, suspect, topic);
        break;
      }
      case "open-evidence-picker": {
        if (cs.evidence.length === 0) {
          showToast("证物夹还是空的，先去现场看看。", "info");
          break;
        }
        openModal({ type: "evidencePicker" });
        playSound("click");
        break;
      }
      case "present-evidence": {
        var activeSuspect = getSuspect(c, state.suspectId);
        if (activeSuspect) {
          presentEvidence(c, cs, activeSuspect, target.getAttribute("data-id"));
        }
        break;
      }
      case "record-claim":
        recordClaim(c, cs, target.getAttribute("data-claim"));
        break;
      case "open-history": {
        var historySuspect = getSuspect(c, state.suspectId);
        if (historySuspect) openModal({ type: "history", suspectId: historySuspect.id });
        break;
      }
      case "open-challenge": {
        var challengeSuspect = getSuspect(c, target.getAttribute("data-suspect"));
        var challengeLine = target.getAttribute("data-line");
        if (challengeSuspect && challengeLine) {
          openModal({
            type: "challenge",
            suspectId: challengeSuspect.id,
            lineUid: challengeLine
          });
          playSound("click");
        }
        break;
      }
      case "submit-challenge": {
        if (state.modal && state.modal.type === "challenge") {
          submitChallenge(
            c,
            cs,
            state.modal.suspectId,
            state.modal.lineUid,
            target.getAttribute("data-id")
          );
        }
        break;
      }
      case "toggle-notebook":
        state.notebookOpen = true;
        renderApp({ keepScroll: true });
        playSound("click");
        break;
      case "close-notebook":
        state.notebookOpen = false;
        renderApp({ keepScroll: true });
        playSound("click");
        break;
      case "notebook-zoom-in":
        state.notebookZoom = Math.min(1.4, Math.round((state.notebookZoom + 0.1) * 10) / 10);
        renderApp({ keepScroll: true });
        playSound("click");
        break;
      case "notebook-zoom-out":
        state.notebookZoom = Math.max(0.8, Math.round((state.notebookZoom - 0.1) * 10) / 10);
        renderApp({ keepScroll: true });
        playSound("click");
        break;
      case "open-evidence-detail": {
        var evidence = getEvidence(c, target.getAttribute("data-id"));
        if (evidence) {
          openModal({ type: "evidenceDetail", evidenceId: evidence.id });
          playSound("click");
        }
        break;
      }
      case "set-verdict":
        setVerdict(target.getAttribute("data-question"), target.getAttribute("data-value"));
        break;
      case "submit-verdict":
        submitVerdict();
        break;
      case "submit-accusation":
        submitAccusation();
        break;
      case "open-hint":
        openHint();
        break;
      case "next-hint": {
        if (!state.modal || state.modal.type !== "hint") break;
        cs.hintsUsed += 1;
        state.hintFree = false;
        state.hintIndex += 1;
        persist();
        renderModal();
        window.requestAnimationFrame(focusModalFirst);
        playSound("click");
        break;
      }
      case "open-briefing":
        openModal({ type: "briefing", firstTime: false });
        playSound("click");
        break;
      case "open-story":
        if (c.story) {
          openModal({ type: "story", caseId: state.caseId, index: 0, firstTime: false });
          playSound("click");
        }
        break;
      case "story-next":
        advanceStory();
        break;
      case "story-skip":
        finishStory(true);
        break;
      case "open-reset":
        openModal({ type: "reset" });
        playSound("click");
        break;
      case "confirm-reset":
        resetCurrentCase();
        break;
      case "open-result":
        if (cs.solved) openModal({ type: "result" });
        break;
      case "toggle-sound": {
        save.settings.sound = !save.settings.sound;
        persist();
        var nowOn = save.settings.sound;
        renderApp({ keepScroll: true });
        if (nowOn) playSound("click");
        break;
      }
      default:
        break;
    }
  }

  function handleKeydown(event) {
    if (!state.modal) {
      if (state.notebookOpen && event.key === "Escape") {
        event.preventDefault();
        state.notebookOpen = false;
        renderApp({ keepScroll: true });
        return;
      }
      if (
        state.view === "play" &&
        (event.key === "Enter" || event.key === " ") &&
        event.target &&
        event.target.classList &&
        event.target.classList.contains("scene-canvas")
      ) {
        event.preventDefault();
        keyboardSceneSearch();
      }
      return;
    }
    if (state.modal.type === "story" || state.modal.type === "ending") {
      if (event.key === "Escape") {
        event.preventDefault();
        finishStory(true);
        return;
      }
      var onButton =
        event.target && event.target.closest ? event.target.closest("button, a") : null;
      if (
        !onButton &&
        (event.key === "Enter" || event.key === " " || event.key === "ArrowRight")
      ) {
        event.preventDefault();
        advanceStory();
        return;
      }
      if (event.key !== "Tab") return;
    } else {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal(false);
        return;
      }
      if (event.key !== "Tab") return;
    }
    var modal = $(".modal, .story-layer", modalRoot);
    if (!modal) return;
    var focusables = $$(
      "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      modal
    ).filter(function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
    if (focusables.length === 0) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !modal.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !modal.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 首页入场动画与导航状态                                              */
  /* ------------------------------------------------------------------ */

  function initHomeEnhancements() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    var items = $$(".reveal");
    if (items.length === 0) return;
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("is-visible");
      });
      return;
    }
    revealObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -36px 0px" }
    );
    items.forEach(function (el) {
      revealObserver.observe(el);
    });
  }

  function onWindowScroll() {
    var nav = $(".site-nav");
    if (nav) nav.classList.toggle("is-scrolled", window.scrollY > 24);
  }

  function init() {
    window.addEventListener("hashchange", function () {
      handleRoute(false);
    });
    window.addEventListener("popstate", function () {
      handleRoute(false);
    });
    document.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    handleRoute();
    onWindowScroll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
