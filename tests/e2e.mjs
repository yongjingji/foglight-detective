/* End-to-end walkthrough against a real Edge (headless) via the Chrome DevTools Protocol.
 *
 * Run with Node 22+:
 *   node tests/e2e.mjs
 *
 * The script starts its own static file server, opens Edge headless, plays both
 * cases through the real UI, and saves screenshots under tests/shots/.
 * On Windows, Edge may need to run outside a restricted sandbox because it
 * creates named pipes for its renderer processes.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });

const PORT = 8877;
const DEBUG_PORT = 9223;
const BASE = `http://127.0.0.1:${PORT}`;
const EDGE =
  process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PROFILE = path.join(__dirname, "e2e-profile");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const requestPath = decodeURIComponent((req.url || "/").split("?")[0]);
        const relative = requestPath === "/" ? "/index.html" : requestPath;
        const filePath = path.normalize(path.join(ROOT, relative));
        if (!filePath.startsWith(ROOT)) {
          res.writeHead(403);
          res.end("forbidden");
          return;
        }
        fs.readFile(filePath, (err, data) => {
          if (err) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("not found: " + relative);
            return;
          }
          res.writeHead(200, {
            "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
            "Cache-Control": "no-store"
          });
          res.end(data);
        });
      } catch (error) {
        res.writeHead(500);
        res.end(String(error));
      }
    });
    server.on("error", reject);
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.errors = [];
    this.loadWaiters = [];
    this.viewport = { width: 1440, height: 1000, mobile: false };
    this.connected = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.id) {
        const waiter = this.pending.get(message.id);
        if (!waiter) return;
        this.pending.delete(message.id);
        if (message.error) waiter.reject(new Error(JSON.stringify(message.error)));
        else waiter.resolve(message.result);
        return;
      }
      this.handleEvent(message);
    });
    this.ws.addEventListener("close", () => {
      for (const waiter of this.pending.values()) {
        waiter.reject(new Error("CDP socket closed"));
      }
      this.pending.clear();
    });
  }

  handleEvent(message) {
    const { method, params } = message;
    if (method === "Page.loadEventFired") {
      const waiters = this.loadWaiters.splice(0);
      waiters.forEach((fn) => fn());
      return;
    }
    if (method === "Runtime.exceptionThrown") {
      const details = params.exceptionDetails || {};
      const text = details.exception?.description || details.text || "Unknown exception";
      this.errors.push("[exception] " + text);
      return;
    }
    if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      this.errors.push(
        "[console.error] " + (params.args || []).map((arg) => arg.value ?? arg.description ?? "").join(" ")
      );
      return;
    }
    if (method === "Log.entryAdded" && params.entry?.level === "error") {
      this.errors.push("[log] " + params.entry.text + " " + (params.entry.url || ""));
      return;
    }
    if (method === "Network.loadingFailed" && !params.canceled) {
      this.errors.push("[network] " + params.errorText + " " + (params.type || ""));
    }
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForLoad(timeout = 12000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Page load timed out")), timeout);
      this.loadWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  async navigate(url) {
    const loaded = this.waitForLoad();
    await this.send("Page.navigate", { url });
    await loaded;
    await sleep(350);
  }

  async reload() {
    const loaded = this.waitForLoad();
    await this.send("Page.reload", { ignoreCache: true });
    await loaded;
    await sleep(350);
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(
        "Page evaluation failed: " +
          (details.exception?.description || details.text || JSON.stringify(details))
      );
    }
    return result.result?.value;
  }

  async metrics(width, height, mobile = false) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile
    });
    this.viewport = { width, height, mobile };
    await sleep(250);
  }

  async screenshot(name, fullPage = false) {
    if (fullPage) {
      const height = await this.evaluate(
        "Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight)"
      );
      const viewport = this.viewport;
      const width = viewport.width;
      await this.metrics(width, Math.min(height, 16000), viewport.mobile);
      await sleep(500);
      const shot = await this.send("Page.captureScreenshot", { format: "png", fromSurface: true });
      fs.writeFileSync(path.join(SHOTS, name), Buffer.from(shot.data, "base64"));
      await this.metrics(viewport.width, viewport.height, viewport.mobile);
      return;
    }
    const shot = await this.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(shot.data, "base64"));
  }
}

const saveReadHelper = `
  const readSave = () => {
    try {
      return JSON.parse(localStorage.getItem("foglight_files_save_v1")) || { cases: {} };
    } catch {
      return { cases: {} };
    }
  };
`;

async function runHotspotWalkthrough(cdp, caseId) {
  const script = `
    (async () => {
      ${saveReadHelper}
      const caseId = ${JSON.stringify(caseId)};
      const c = window.FOGLIGHT_CASE_MAP[caseId];
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const qa = (selector) => Array.from(document.querySelectorAll(selector));
      const click = async (el, ms = 20) => {
        if (!el) throw new Error("Missing clickable element");
        el.click();
        await sleep(ms);
      };
      if (q(".modal") && q(".paper-actions [data-action='close-modal']")) {
        await click(q(".paper-actions [data-action='close-modal']"));
      }
      if (!q(".scene-switch")) {
        await click(q(".nav-item[data-tab='scene']"), 40);
      }
      const all = c.scenes.flatMap((scene) =>
        scene.hotspots.map((hotspot) => ({
          sceneId: scene.id,
          id: hotspot.id,
          requires: hotspot.requiresEvidence || []
        }))
      );
      const done = new Set();
      for (let guard = 0; guard < 80; guard += 1) {
        const save = readSave();
        const evidence = save.cases[caseId]?.evidence || [];
        const next = all.find(
          (hotspot) =>
            !done.has(hotspot.id) && hotspot.requires.every((id) => evidence.includes(id))
        );
        if (!next) break;
        await click(q(".scene-tab[data-scene='" + next.sceneId + "']"));
        const button = q(".hotspot[data-hotspot='" + next.id + "']");
        if (!button) throw new Error("Hotspot is missing from the DOM: " + next.id);
        await click(button, 30);
        if (!q(".modal .paper-actions [data-action='close-modal']")) {
          throw new Error("Hotspot note did not open for " + next.id);
        }
        await click(q(".modal .paper-actions [data-action='close-modal']"));
        done.add(next.id);
      }
      const save = readSave();
      return {
        clicked: done.size,
        total: all.length,
        evidence: (save.cases[caseId]?.evidence || []).length,
        expectedEvidence: c.evidence.length
      };
    })()
  `;
  return cdp.evaluate(script);
}

async function runInterrogationWalkthrough(cdp, caseId) {
  const script = `
    (async () => {
      ${saveReadHelper}
      const caseId = ${JSON.stringify(caseId)};
      const c = window.FOGLIGHT_CASE_MAP[caseId];
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const qa = (selector) => Array.from(document.querySelectorAll(selector));
      const click = async (el, ms = 18) => {
        if (!el) throw new Error("Missing clickable element in interrogation");
        el.click();
        await sleep(ms);
      };
      await click(q(".nav-item[data-tab='suspects']"), 40);
      let asks = 0;
      let presents = 0;
      let guard = 0;
      async function processSuspect(id) {
        let changed = false;
        for (let inner = 0; inner < 160; inner += 1) {
          guard += 1;
          if (guard > 700) throw new Error("Interrogation walkthrough guard tripped");
          await click(q(".suspect-card[data-suspect='" + id + "']"), 12);
          let chip;
          while ((chip = q(".topic-chip.is-open:not(.is-asked)"))) {
            await click(chip, 12);
            asks += 1;
            changed = true;
          }
          await click(q(".ask-actions [data-action='open-evidence-picker']"), 18);
          const pick = q(".picker-item:not(:disabled)");
          if (pick) {
            await click(pick, 18);
            presents += 1;
            changed = true;
            continue;
          }
          await click(q(".modal .modal-close"), 12);
          break;
        }
        return changed;
      }
      for (let round = 0; round < 4; round += 1) {
        let any = false;
        for (const suspect of c.suspects) {
          if (await processSuspect(suspect.id)) any = true;
        }
        if (!any) break;
      }
      const save = readSave();
      const cs = save.cases[caseId] || {};
      const allEvidence = c.evidence.map((ev) => ev.id);
      const topicsTotal = c.suspects.reduce((sum, s) => sum + s.topics.length, 0);
      const missingPresentation = [];
      c.suspects.forEach((suspect) => {
        allEvidence.forEach((evId) => {
          if (!(cs.presented || []).includes(suspect.id + ":" + evId)) {
            missingPresentation.push(suspect.id + ":" + evId);
          }
        });
      });
      return {
        asks,
        presents,
        evidence: (cs.evidence || []).length,
        expectedEvidence: c.evidence.length,
        topics: (cs.topics || []).length,
        expectedTopics: topicsTotal,
        missingPresentation
      };
    })()
  `;
  return cdp.evaluate(script);
}

async function openTab(cdp, tab) {
  await cdp.evaluate(
    `(() => { const el = document.querySelector(".nav-item[data-tab='${tab}']"); if (!el) throw new Error("Missing tab ${tab}"); el.click(); return true; })()`
  );
  await sleep(150);
}

async function clearToasts(cdp) {
  await cdp.evaluate(
    "(() => { const root = document.getElementById('toast-root'); if (root) root.innerHTML = ''; return true; })()"
  );
}

async function submitWrongThenRight(cdp, caseId, phase = "all") {
  const script = `
    (async () => {
      const caseId = ${JSON.stringify(caseId)};
      const c = window.FOGLIGHT_CASE_MAP[caseId];
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const qa = (selector) => Array.from(document.querySelectorAll(selector));
      const click = async (el, ms = 25) => {
        if (!el) throw new Error("Missing clickable element in deduction");
        el.click();
        await sleep(ms);
      };
      const phase = ${JSON.stringify(phase)};
      if (phase === "all" || phase === "prepare") {
        await click(q(".nav-item[data-tab='deduction']"), 45);
        const wrong = c.suspects.find((suspect) => suspect.id !== c.solution.culprit).id;
        await click(q(".suspect-option[data-value='" + wrong + "']"));
        await click(q(".option-row[data-question='method'][data-value='" + c.solution.method + "']"));
        await click(q(".option-row[data-question='motive'][data-value='" + c.solution.motive + "']"));
        if (phase === "prepare") return { prepared: true, wrong };
        const submit = q(".draft-card .btn-block");
        if (!submit || submit.disabled) throw new Error("Submit button should be enabled");
        await click(submit, 40);
        const errorCards = qa(".question-card.has-error");
        if (errorCards.length !== 1) {
          throw new Error("Expected exactly one rejected question, got " + errorCards.length);
        }
        if (q(".modal .report")) throw new Error("Report should not open after a wrong answer");
        await click(q(".suspect-option[data-value='" + c.solution.culprit + "']"));
        if (qa(".question-card.has-error").length !== 0) {
          throw new Error("Error card was not cleared after correcting the culprit");
        }
        return { wrong, errorCards: errorCards.length };
      }
      if (phase === "solve") {
        const submit = q(".draft-card .btn-block");
        if (!submit || submit.disabled) throw new Error("Submit button should be enabled for solve phase");
        await click(submit, 80);
        return { solved: true };
      }
      return {};
    })()
  `;
  return cdp.evaluate(script);
}

async function readReport(cdp) {
  return cdp.evaluate(`(() => {
    const report = document.querySelector(".modal .report");
    if (!report) return null;
    return {
      title: report.querySelector(".report-head h2")?.textContent || "",
      stamp: report.querySelector(".report-stamp span")?.textContent || "",
      grade: report.querySelector(".rating-grade")?.textContent || "",
      hasEpilogue: !!report.querySelector(".report-epilogue"),
      truthParagraphs: report.querySelectorAll(".report-main p").length,
      timelineItems: report.querySelectorAll(".report-timeline li").length,
      rewardText: report.querySelector(".report-reward")?.innerText || "",
      rewardChips: Array.from(report.querySelectorAll(".reward-chip")).map((el) => el.innerText).join(" | ")
    };
  })()`);
}

async function closeReportAndCheckSolvedTab(cdp) {
  return cdp.evaluate(`(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const q = (selector) => document.querySelector(selector);
    const close = q(".report-actions [data-action='close-modal']");
    if (!close) throw new Error("Report close button missing");
    close.click();
    await sleep(60);
    const dossier = q(".solved-dossier");
    if (!dossier) throw new Error("Solved dossier not visible after closing report");
    q(".solved-actions [data-action='open-result']").click();
    await sleep(80);
    const reopened = !!q(".modal .report");
    if (!reopened) throw new Error("Report did not reopen from solved dossier");
    q(".report-actions [data-action='close-modal']").click();
    await sleep(40);
    return { solvedDossier: true, reopened };
  })()`);
}

async function main() {
  const server = await startServer();
  fs.rmSync(PROFILE, { recursive: true, force: true });
  fs.mkdirSync(PROFILE, { recursive: true });
  const edge = spawn(
    EDGE,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--disable-extensions",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=" + DEBUG_PORT,
      "--remote-allow-origins=*",
      "--user-data-dir=" + PROFILE,
      "--window-size=1440,1000",
      "about:blank"
    ],
    { stdio: "ignore", windowsHide: true }
  );
  let cdp = null;
  const results = {};
  try {
    let pageInfo = null;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
        pageInfo = list.find((item) => item.type === "page" && item.webSocketDebuggerUrl);
        if (pageInfo) break;
      } catch {
        /* browser still starting */
      }
      await sleep(150);
    }
    if (!pageInfo) throw new Error("Could not connect to Edge DevTools");
    cdp = new CDP(pageInfo.webSocketDebuggerUrl);
    await cdp.connected;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Network.enable");
    await cdp.metrics(1440, 1000);
    await cdp.navigate(BASE + "/index.html");
    await cdp.evaluate("localStorage.clear(); true");
    await cdp.reload();
    await cdp.evaluate("window.scrollTo(0, 0); true");
    await cdp.evaluate(
      "document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible')); true"
    );
    await sleep(1300);
    await cdp.screenshot("01-home-fresh.png", true);
    await cdp.screenshot("02-home-hero.png");
    results.homeFresh = await cdp.evaluate(
      "({ title: document.title, cases: document.querySelectorAll('.case-card').length, h1: document.querySelector('.hero h1')?.innerText, primaryHref: document.querySelector('.hero-actions .btn-primary')?.getAttribute('href') || '', profileExists: !!document.querySelector('#profile .profile-card'), profileRank: document.querySelector('.profile-id h3')?.innerText || '', fame: document.querySelector('.fame-top strong')?.innerText || '', emptySeals: document.querySelectorAll('.seal-badge.is-empty').length, lockedIncoming: document.querySelectorAll('.incoming-card.is-locked').length, incomingCount: document.querySelectorAll('.incoming-card').length })"
    );

    /* ------------------------------ Case 1 ------------------------------ */
    await cdp.evaluate("document.querySelector('.site-nav .btn-nav').click(); true");
    await sleep(700);
    results.navigation = await cdp.evaluate(
      "({ hash: location.hash, storyOpen: !!document.querySelector('.story-layer'), storyLabel: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', title: document.title })"
    );
    await sleep(1000);
    await cdp.screenshot("03-case1-story.png");
    results.case1StoryAdvance = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const before = q(".story-progress")?.textContent.trim() || "";
      const beforeLength = (q(".story-text")?.textContent || "").length;
      q(".story-next").click();
      await sleep(70);
      if ((q(".story-progress")?.textContent.trim() || "") === before) {
        q(".story-next").click();
        await sleep(280);
      }
      return {
        before,
        after: q(".story-progress")?.textContent.trim() || "",
        stillStory: !!q(".story-layer"),
        speaker: q(".story-speaker strong")?.textContent || "",
        beforeLength
      };
    })()`);
    await sleep(1000);
    await cdp.screenshot("03b-case1-story-line2.png");
    await cdp.evaluate("document.querySelector('.story-skip').click(); true");
    await sleep(250);
    results.briefing = await cdp.evaluate(
      "({ open: !!document.querySelector('.modal'), label: document.querySelector('.modal')?.getAttribute('aria-label') })"
    );
    await cdp.screenshot("03c-case1-briefing.png");
    await cdp.evaluate(
      "document.querySelector('.paper-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(120);
    results.case1Hotspots = await runHotspotWalkthrough(cdp, "clocktower");
    await sleep(300);
    await clearToasts(cdp);
    await cdp.screenshot("04-case1-scene-all-found.png");
    results.case1Interrogation = await runInterrogationWalkthrough(cdp, "clocktower");
    await sleep(250);
    await clearToasts(cdp);
    await cdp.screenshot("05-case1-suspects.png");
    await openTab(cdp, "evidence");
    results.case1EvidenceTab = await cdp.evaluate(
      "({ foundCards: document.querySelectorAll('.ev-card:not(.is-locked)').length, total: window.FOGLIGHT_CASE_MAP.clocktower.evidence.length })"
    );
    await clearToasts(cdp);
    await cdp.screenshot("06-case1-evidence.png");
    await cdp.evaluate("document.querySelector('.ev-card:not(.is-locked)').click(); true");
    await sleep(130);
    await cdp.screenshot("07-case1-evidence-detail.png");
    await cdp.evaluate("document.querySelector('.modal .paper-actions [data-action=\"close-modal\"]').click(); true");
    await sleep(80);
    await openTab(cdp, "deduction");
    results.case1WrongAttempt = await submitWrongThenRight(cdp, "clocktower", "all");
    await sleep(150);
    await clearToasts(cdp);
    await cdp.screenshot("08-case1-deduction-error.png");
    // After the wrong attempt, the helper already corrected the culprit. Solve now.
    await submitWrongThenRight(cdp, "clocktower", "solve");
    await sleep(250);
    results.case1Report = await readReport(cdp);
    await cdp.screenshot("09-case1-report.png");
    results.case1SolvedTab = await closeReportAndCheckSolvedTab(cdp);
    await cdp.screenshot("10-case1-solved-tab.png");

    /* ------------------------------ Case 2 ------------------------------ */
    await cdp.evaluate("location.hash = '#/case/gallery'; true");
    await sleep(500);
    results.case2Story = await cdp.evaluate(
      "({ open: !!document.querySelector('.story-layer'), chapter: document.querySelector('.story-chapter')?.textContent || '' })"
    );
    await sleep(800);
    await cdp.screenshot("10b-case2-story.png");
    await cdp.evaluate("document.querySelector('.story-skip').click(); true");
    await sleep(250);
    results.case2Briefing = await cdp.evaluate(
      "({ open: !!document.querySelector('.modal'), label: document.querySelector('.modal')?.getAttribute('aria-label') })"
    );
    await cdp.screenshot("10c-case2-briefing.png");
    await cdp.evaluate(
      "document.querySelector('.paper-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(120);
    await cdp.evaluate(
      "document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible')); true"
    );
    results.case2Hotspots = await runHotspotWalkthrough(cdp, "gallery");
    await sleep(250);
    await clearToasts(cdp);
    await cdp.screenshot("11-case2-scene-all-found.png");
    await openTab(cdp, "suspects");
    results.case2Interrogation = await runInterrogationWalkthrough(cdp, "gallery");
    await sleep(250);
    await openTab(cdp, "evidence");
    results.case2EvidenceTab = await cdp.evaluate(
      "({ foundCards: document.querySelectorAll('.ev-card:not(.is-locked)').length, total: window.FOGLIGHT_CASE_MAP.gallery.evidence.length })"
    );
    await clearToasts(cdp);
    await cdp.screenshot("12-case2-evidence.png");
    await openTab(cdp, "deduction");
    results.case2WrongAttempt = await submitWrongThenRight(cdp, "gallery", "all");
    await submitWrongThenRight(cdp, "gallery", "solve");
    await sleep(250);
    results.case2Report = await readReport(cdp);
    await cdp.screenshot("13-case2-report.png");
    results.case2SolvedTab = await closeReportAndCheckSolvedTab(cdp);

    /* --------------------------- Back to home --------------------------- */
    await cdp.evaluate("document.querySelector('.solved-actions a[href=\"#/\"]').click(); true");
    await sleep(550);
    results.homeNavigation = await cdp.evaluate(
      "({ hash: location.hash, home: !!document.querySelector('.home-page'), solvedCards: document.querySelectorAll('.case-card.is-solved').length })"
    );
    await cdp.evaluate(
      "document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible')); true"
    );
    await sleep(1300);
    results.homeSolved = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      const profile = save.profile || { solved: {} };
      const reputation = Object.values(profile.solved).reduce((sum, item) => sum + (item.reputation || 0), 0);
      return {
        solvedCards: document.querySelectorAll(".case-card.is-solved").length,
        savedSolved: Object.values(save.cases).filter((item) => item.solved).map((item) => item.rating?.grade),
        cta: document.querySelector(".hero-actions .btn-primary")?.innerText || "",
        reputation,
        solvedEntries: Object.keys(profile.solved).length,
        profileRank: document.querySelector(".profile-id h3")?.innerText || "",
        earnedSeals: document.querySelectorAll(".seal-badge.is-earned").length,
        emptySeals: document.querySelectorAll(".seal-badge.is-empty").length,
        incomingUnlocked: document.querySelectorAll(".incoming-card.is-unlocked").length,
        incomingLocked: document.querySelectorAll(".incoming-card.is-locked").length,
        profileFriend: document.querySelector(".profile-friend p")?.innerText || "",
        firstCaseReward: save.cases.clocktower.reward || null,
        secondCaseReward: save.cases.gallery.reward || null
      };
    })()`);
    await cdp.evaluate("window.scrollTo(0, 0); true");
    await cdp.screenshot("14-home-solved.png", true);
    await cdp.screenshot("15-home-solved-hero.png");
    await cdp.evaluate("document.getElementById('profile').scrollIntoView({ block: 'start' }); true");
    await sleep(450);
    await cdp.screenshot("15b-home-profile.png");

    /* ------------------- Rank perk: free first hint --------------------- */
    await cdp.evaluate(`(() => {
      const key = "foglight_files_save_v1";
      const save = JSON.parse(localStorage.getItem(key));
      const cs = save.cases.gallery;
      cs.evidence = [];
      cs.hotspots = [];
      cs.topics = [];
      cs.presented = [];
      cs.logs = {};
      cs.verdict = { culprit: "", method: "", motive: "" };
      cs.wrongSubmits = 0;
      cs.hintsUsed = 0;
      cs.freeHintUsed = false;
      cs.solved = false;
      cs.rating = null;
      cs.reward = null;
      cs.completedAt = null;
      cs.briefingSeen = true;
      cs.storySeen = true;
      cs.lastTab = "scene";
      cs.activeScene = null;
      cs.activeSuspect = null;
      save.lastCase = "gallery";
      localStorage.setItem(key, JSON.stringify(save));
      return true;
    })()`);
    const reloaded = cdp.waitForLoad();
    await cdp.evaluate("location.reload(); true");
    await reloaded;
    await sleep(450);
    await cdp.evaluate(
      "document.querySelector('.case-card .case-cover[href=\"#/case/gallery\"]').click(); true"
    );
    await sleep(650);
    results.freeHintEntry = await cdp.evaluate(
      "({ hash: location.hash, tab: document.querySelector('.tab-panel')?.getAttribute('data-tab') || '', modalOpen: !!document.querySelector('.modal'), storyOpen: !!document.querySelector('.story-layer') })"
    );
    await cdp.evaluate("document.querySelector('.icon-btn[data-action=\"open-hint\"]').click(); true");
    await sleep(180);
    results.freeHint = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      const cs = save.cases.gallery;
      return {
        open: !!document.querySelector(".modal .hint-card"),
        hintsUsed: cs.hintsUsed,
        freeHintUsed: cs.freeHintUsed,
        note: document.querySelector(".hint-note")?.innerText || ""
      };
    })()`);
    await cdp.screenshot("15c-free-hint.png");
    await cdp.evaluate(
      "document.querySelector('.modal-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(80);
    await cdp.evaluate("document.querySelector('.side-link-danger').click(); true");
    await sleep(100);
    results.resetSolvedDialogText = await cdp.evaluate(
      "document.querySelector('.confirm-text')?.innerText || ''"
    );
    await cdp.evaluate(
      "document.querySelector('.modal-actions [data-action=\"confirm-reset\"]').click(); true"
    );
    await sleep(200);
    results.resetSolvedCase = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      const profile = save.profile || { solved: {} };
      const reputation = Object.values(profile.solved).reduce((sum, item) => sum + (item.reputation || 0), 0);
      return {
        solvedKeys: Object.keys(profile.solved),
        reputation,
        evidence: save.cases.gallery.evidence.length,
        solved: save.cases.gallery.solved,
        modalClosed: !document.querySelector(".modal")
      };
    })()`);

    /* ------------------------- Mobile spot checks ------------------------ */
    await cdp.evaluate("localStorage.clear(); location.hash = '#/'; true");
    await sleep(300);
    await cdp.reload();
    await cdp.metrics(390, 844, true);
    await cdp.evaluate(
      "window.scrollTo(0, 0); document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible')); true"
    );
    await sleep(1300);
    await cdp.screenshot("16-mobile-home.png", true);
    await cdp.evaluate("window.scrollTo(0, 0); true");
    await cdp.screenshot("17-mobile-home-hero.png");
    results.mobileHome = await cdp.evaluate(
      "({ width: window.innerWidth, height: window.innerHeight, horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1, cards: document.querySelectorAll('.case-card').length, profileExists: !!document.querySelector('#profile .profile-card'), navVisible: getComputedStyle(document.querySelector('.nav-links')).display !== 'none' })"
    );

    await cdp.evaluate("location.hash = '#/case/clocktower'; true");
    await sleep(500);
    results.mobileStory = await cdp.evaluate(
      "({ open: !!document.querySelector('.story-layer'), hasNext: !!document.querySelector('.story-next'), storyOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await sleep(800);
    await cdp.screenshot("17a-mobile-story.png");
    await cdp.evaluate("document.querySelector('.story-skip').click(); true");
    await sleep(250);
    results.mobileBriefing = await cdp.evaluate(
      "({ open: !!document.querySelector('.modal'), label: document.querySelector('.modal')?.getAttribute('aria-label') || '' })"
    );
    await cdp.evaluate(
      "document.querySelector('.paper-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(120);
    results.mobileBriefingClosed = await cdp.evaluate("!document.querySelector('.modal')");
    await cdp.screenshot("18-mobile-scene.png");
    await cdp.evaluate(
      "document.querySelector('.hotspot[data-hotspot=\"h_workshop_cabinet\"]').click(); true"
    );
    await sleep(150);
    await cdp.screenshot("19-mobile-hotspot-note.png");
    await cdp.evaluate(
      "document.querySelector('.paper-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(100);
    await clearToasts(cdp);
    await cdp.evaluate(
      "document.querySelector('.mobile-nav-item[data-tab=\"suspects\"]').click(); true"
    );
    await sleep(180);
    await cdp.evaluate(
      "document.querySelector('.topic-chip.is-open:not(.is-asked)').click(); true"
    );
    await sleep(180);
    await clearToasts(cdp);
    await cdp.screenshot("20-mobile-suspects.png");
    results.mobileSuspects = await cdp.evaluate(
      "({ activeTab: document.querySelector('.mobile-nav-item.is-active')?.getAttribute('data-tab'), bubbles: document.querySelectorAll('.dialogue-log .bubble').length, horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await cdp.evaluate(
      "document.querySelector('.ask-actions [data-action=\"open-evidence-picker\"]').click(); true"
    );
    await sleep(150);
    await cdp.screenshot("21-mobile-evidence-picker.png");
    results.mobilePicker = await cdp.evaluate(
      "({ items: document.querySelectorAll('.picker-item').length, enabled: document.querySelectorAll('.picker-item:not(:disabled)').length, modalLabel: document.querySelector('.modal')?.getAttribute('aria-label') })"
    );
    await cdp.evaluate("document.querySelector('.modal .modal-close').click(); true");
    await sleep(80);
    await cdp.evaluate(
      "document.querySelector('.mobile-nav-item[data-tab=\"evidence\"]').click(); true"
    );
    await sleep(180);
    await cdp.screenshot("22-mobile-evidence.png");
    results.mobileEvidence = await cdp.evaluate(
      "({ foundCards: document.querySelectorAll('.ev-card:not(.is-locked)').length, lockedCards: document.querySelectorAll('.ev-card.is-locked').length, horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await cdp.evaluate(
      "document.querySelector('.mobile-nav-item[data-tab=\"deduction\"]').click(); true"
    );
    await sleep(180);
    await cdp.screenshot("23-mobile-deduction.png");
    results.mobileDeduction = await cdp.evaluate(
      "({ activeTab: document.querySelector('.mobile-nav-item.is-active')?.getAttribute('data-tab'), questionCards: document.querySelectorAll('.question-card').length, submitDisabled: document.querySelector('.draft-card .btn-block')?.disabled, horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );

    /* -------------------- Hints, reset and sound toggle ------------------- */
    await cdp.evaluate(
      "document.querySelector('.draft-card .text-link[data-action=\"open-hint\"]').click(); true"
    );
    await sleep(150);
    results.mobileHint = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      return {
        open: !!document.querySelector(".modal .hint-card"),
        hintsUsed: save.cases.clocktower.hintsUsed,
        title: document.querySelector(".hint-card-top span")?.textContent || "",
        hasNext: !!document.querySelector(".modal-actions [data-action='next-hint']")
      };
    })()`);
    await cdp.screenshot("24-mobile-hint.png");
    await cdp.evaluate(
      "document.querySelector('.modal-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(80);

    await cdp.evaluate(
      "document.querySelector('.side-link-danger').click(); true"
    );
    await sleep(100);
    results.resetDialog = await cdp.evaluate(
      "({ label: document.querySelector('.modal')?.getAttribute('aria-label'), hasCancel: !!document.querySelector('.modal-actions [data-action=\"close-modal\"]'), hasConfirm: !!document.querySelector('.modal-actions [data-action=\"confirm-reset\"]') })"
    );
    await cdp.evaluate(
      "document.querySelector('.modal-actions [data-action=\"close-modal\"]').click(); true"
    );
    await sleep(80);
    results.resetCancelKeepsProgress = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      return {
        modalClosed: !document.querySelector(".modal"),
        evidence: save.cases.clocktower.evidence.length
      };
    })()`);
    await cdp.evaluate(
      "document.querySelector('.side-link-danger').click(); true"
    );
    await sleep(80);
    await cdp.evaluate(
      "document.querySelector('.modal-actions [data-action=\"confirm-reset\"]').click(); true"
    );
    await sleep(150);
    results.mobileReset = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v1"));
      const cs = save.cases.clocktower;
      return {
        modalClosed: !document.querySelector(".modal"),
        heading: document.querySelector(".tab-head h1")?.textContent || "",
        evidence: cs.evidence.length,
        hotspots: cs.hotspots.length,
        topics: cs.topics.length,
        solved: cs.solved,
        activeTab: document.querySelector(".mobile-nav-item.is-active")?.getAttribute("data-tab")
      };
    })()`);
    results.soundBefore = await cdp.evaluate(
      "JSON.parse(localStorage.getItem('foglight_files_save_v1')).settings.sound"
    );
    await cdp.evaluate(
      "document.querySelector('.icon-btn[data-action=\"toggle-sound\"]').click(); true"
    );
    await sleep(120);
    results.soundAfterOn = await cdp.evaluate(
      "JSON.parse(localStorage.getItem('foglight_files_save_v1')).settings.sound"
    );
    await cdp.evaluate(
      "document.querySelector('.icon-btn[data-action=\"toggle-sound\"]').click(); true"
    );
    await sleep(120);
    results.soundAfterOff = await cdp.evaluate(
      "JSON.parse(localStorage.getItem('foglight_files_save_v1')).settings.sound"
    );

    results.pageErrors = cdp.errors;
    results.screenshots = fs
      .readdirSync(SHOTS)
      .filter((name) => name.endsWith(".png"))
      .sort();
    console.log(JSON.stringify(results, null, 2));

    const failures = [];
    const check = (condition, message) => {
      if (!condition) failures.push(message);
    };
    check(results.homeFresh?.cases === 2, "home should render 2 case cards");
    check(results.homeFresh?.profileExists === true, "home should render the detective profile section");
    check(results.homeFresh?.profileRank?.includes("无名档案员"), "fresh profile should start as 无名档案员");
    check(results.homeFresh?.fame === "0", "fresh profile should start with 0 reputation");
    check(results.homeFresh?.emptySeals === 2, "fresh profile should show 2 locked seals");
    check(results.homeFresh?.incomingCount === 3 && results.homeFresh?.lockedIncoming === 3, "fresh profile should show 3 locked incoming previews");
    check(results.navigation?.hash === "#/case/clocktower" && results.navigation?.storyOpen === true, "real click on the hero CTA should navigate and open the opening story");
    check(results.case1StoryAdvance?.before === "01 / 12" && results.case1StoryAdvance?.after === "02 / 12" && results.case1StoryAdvance?.speaker === "林渡", "story should advance from line 1 to line 2 (Lin Du)");
    check(results.case1Hotspots?.clicked === 14 || results.case1Hotspots?.clicked === results.case1Hotspots?.total, "case 1 hotspots not all clicked");
    check(results.case1Interrogation?.missingPresentation?.length === 0, "case 1 has evidence not presented to every suspect");
    check(results.case1Interrogation?.topics === results.case1Interrogation?.expectedTopics, "case 1 topics not all asked");
    check(results.case1EvidenceTab?.foundCards === 19, "case 1 evidence tab should show 19 found cards");
    check(results.case1Report?.stamp === "已结案", "case 1 report stamp missing");
    check(results.case1Report?.hasEpilogue, "case 1 report epilogue missing");
    check((results.case1Report?.rewardText || "").includes("旧案读者") && (results.case1Report?.rewardText || "").includes("钟楼夜话"), "case 1 report should show reputation, title and seal rewards");
    check(results.briefing?.label === "案情简报", "briefing should open after skipping the case 1 story");
    check(results.case2Story?.open === true && results.case2Briefing?.label === "案情简报", "case 2 story should open first and then lead to the briefing");
    check(results.case2Hotspots?.clicked === results.case2Hotspots?.total, "case 2 hotspots not all clicked");
    check(results.case2Interrogation?.missingPresentation?.length === 0, "case 2 has evidence not presented to every suspect");
    check(results.case2Interrogation?.topics === results.case2Interrogation?.expectedTopics, "case 2 topics not all asked");
    check(results.case2EvidenceTab?.foundCards === 15, "case 2 evidence tab should show 15 found cards");
    check(results.case2Report?.stamp === "已结案", "case 2 report stamp missing");
    check((results.case2Report?.rewardText || "").includes("雾港新锐侦探") && (results.case2Report?.rewardText || "").includes("林渡的协查"), "case 2 report should show the new title and free-hint perk");
    check(results.homeNavigation?.home === true && results.homeNavigation?.hash === "#/" && results.homeNavigation?.solvedCards === 2, "solved-tab home link should navigate back to the home page");
    check(results.homeSolved?.solvedCards === 2, "home should show 2 solved cards");
    check(results.homeSolved?.reputation === 240, "two A-rated solved cases should grant 240 reputation");
    check(results.homeSolved?.solvedEntries === 2, "profile should record both solved cases");
    check((results.homeSolved?.profileRank || "").includes("雾港新锐侦探"), "profile should rank up to 雾港新锐侦探");
    check(results.homeSolved?.earnedSeals === 2 && results.homeSolved?.emptySeals === 0, "profile should show both earned seals");
    check(results.homeSolved?.incomingUnlocked === 2 && results.homeSolved?.incomingLocked === 1, "profile should unlock the first two incoming previews");
    check((results.homeSolved?.profileFriend || "").includes("门禁卡"), "profile should show Lin Du's latest note from case 2");
    check(results.freeHintEntry?.hash === "#/case/gallery" && results.freeHintEntry?.tab === "scene" && results.freeHintEntry?.modalOpen === false && results.freeHintEntry?.storyOpen === false, "clicking a case cover should navigate directly when story and briefing were already seen");
    check(results.freeHint?.open === true && results.freeHint?.hintsUsed === 0 && results.freeHint?.freeHintUsed === true && (results.freeHint?.note || "").includes("不扣评级"), "rank perk should make the first hint in a fresh case free");
    check((results.resetSolvedDialogText || "").includes("名望") && (results.resetSolvedDialogText || "").includes("案卷印章"), "reset dialog should warn that reputation and seals roll back");
    check(JSON.stringify(results.resetSolvedCase?.solvedKeys) === '["clocktower"]' && results.resetSolvedCase?.reputation === 120 && results.resetSolvedCase?.evidence === 0 && results.resetSolvedCase?.solved === false && results.resetSolvedCase?.modalClosed === true, "resetting a solved case should remove its profile entry and roll reputation back");
    check(results.mobileHome?.width === 390, "mobile viewport should be 390 CSS px");
    check(results.mobileHome?.horizontalOverflow === false, "mobile home has horizontal overflow");
    check(results.mobileHome?.navVisible === false, "mobile desktop nav should be hidden");
    check(results.mobileHome?.profileExists === true, "mobile home should render the detective profile");
    check(results.mobileStory?.open === true && results.mobileStory?.storyOverflow === false, "mobile story should render without horizontal overflow");
    check(results.mobileBriefing?.open === true && results.mobileBriefing?.label === "案情简报", "mobile story skip should lead to the briefing");
    check(results.mobileBriefingClosed === true, "mobile briefing should close");
    check(results.mobileSuspects?.activeTab === "suspects", "mobile suspects tab should be active");
    check(results.mobileSuspects?.bubbles > 0, "mobile suspect dialogue should render bubbles");
    check(results.mobileSuspects?.horizontalOverflow === false, "mobile suspects has horizontal overflow");
    check(results.mobileEvidence?.horizontalOverflow === false, "mobile evidence has horizontal overflow");
    check(results.mobilePicker?.modalLabel === "向沈知微出示证物", "mobile evidence picker should open for the active suspect");
    check(results.mobilePicker?.items >= 1, "mobile evidence picker should list collected evidence");
    check(results.mobileDeduction?.activeTab === "deduction", "mobile deduction tab should be active");
    check(results.mobileDeduction?.questionCards === 3, "mobile deduction should show 3 questions");
    check(results.mobileDeduction?.horizontalOverflow === false, "mobile deduction has horizontal overflow");
    check(results.mobileHint?.open === true, "hint modal should open");
    check(results.mobileHint?.hintsUsed === 1, "hint usage should be persisted");
    check(results.resetDialog?.label === "重置本案", "reset dialog should open");
    check(results.resetCancelKeepsProgress?.modalClosed === true, "reset cancel should close the dialog");
    check(results.resetCancelKeepsProgress?.evidence === 1, "reset cancel should keep progress");
    check(results.mobileReset?.modalClosed === true, "confirm reset should close the dialog");
    check(results.mobileReset?.evidence === 0 && results.mobileReset?.hotspots === 0 && results.mobileReset?.topics === 0 && results.mobileReset?.solved === false, "confirm reset should clear the case save");
    check(results.mobileReset?.activeTab === "scene", "reset should return to the scene tab");
    check(results.soundBefore === false && results.soundAfterOn === true && results.soundAfterOff === false, "sound toggle should persist settings");
    check((results.pageErrors || []).length === 0, "page logged errors: " + JSON.stringify(results.pageErrors));
    if (failures.length) {
      console.error("\nE2E FAILURES:\n - " + failures.join("\n - "));
      process.exitCode = 1;
    } else {
      console.log("\nE2E walkthrough passed.");
    }
  } finally {
    try {
      if (cdp) cdp.ws.close();
    } catch {
      /* ignore */
    }
    if (edge.pid) {
      spawnSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" });
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  process.exit(1);
});
