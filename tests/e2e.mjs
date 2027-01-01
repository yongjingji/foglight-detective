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
      return JSON.parse(localStorage.getItem("foglight_files_save_v3")) || { cases: {} };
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
          x: hotspot.x,
          y: hotspot.y,
          requires: hotspot.requiresEvidence || []
        }))
      );
      /* 先点一处确定没有线索的角落，验证“自己找线索”的提示。 */
      const firstScene = c.scenes[0];
      const firstCanvas = q(".scene-canvas[data-scene='" + firstScene.id + "']");
      if (!firstCanvas) throw new Error("Scene canvas missing for miss-click test");
      const missPoint = { x: 2, y: 98 };
      const firstRect = firstCanvas.getBoundingClientRect();
      firstCanvas.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: firstRect.left + (firstRect.width * missPoint.x) / 100,
          clientY: firstRect.top + (firstRect.height * missPoint.y) / 100
        })
      );
      await sleep(45);
      const missMessage = q("#scene-search-status")?.textContent || "";
      if (q(".modal")) throw new Error("Miss-click unexpectedly opened a hotspot modal");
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
        const canvas = q(".scene-canvas[data-scene='" + next.sceneId + "']");
        if (!canvas) throw new Error("Scene canvas missing for hotspot: " + next.id);
        const rect = canvas.getBoundingClientRect();
        canvas.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: rect.left + (rect.width * next.x) / 100,
            clientY: rect.top + (rect.height * next.y) / 100
          })
        );
        await sleep(40);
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
        expectedEvidence: c.evidence.length,
        missMessage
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
      async function openHistory(id) {
        await click(q(".suspect-card[data-suspect='" + id + "']"), 12);
        await click(q(".history-link[data-action='open-history']"), 28);
        if (!q(".history-log")) throw new Error("History modal did not open for " + id);
        await sleep(25);
      }
      function findSuspectBubbleByText(text) {
        return qa(".history-log .msg-suspect").find((node) => {
          const bubble = node.querySelector(".bubble");
          return bubble && (bubble.textContent || "").indexOf(text) !== -1;
        });
      }
      async function recordClaimsForSuspect(id) {
        await openHistory(id);
        for (let inner = 0; inner < 40; inner += 1) {
          const record = q(".history-log .time-link[data-action='record-claim']");
          if (!record) break;
          await click(record, 16);
        }
        if (q(".modal")) await click(q(".modal .modal-close"), 20);
      }
      let challengeErrorChecked = false;
      let challengesSolved = 0;
      for (const challenge of c.challenges || []) {
        const claim = c.timeClaims.find((item) => item.id === challenge.claimId);
        if (!claim) throw new Error("Challenge claim missing: " + challenge.id);
        const suspect = c.suspects.find((item) => item.id === claim.suspectId);
        await openHistory(claim.suspectId);
        const highlight = (claim.highlights || []).find((phrase) => findSuspectBubbleByText(phrase));
        const bubble = highlight ? findSuspectBubbleByText(highlight) : null;
        if (!bubble) {
          throw new Error("No history line found for challenge " + challenge.id + " using claim highlights");
        }
        const challengeButton = bubble.querySelector(".challenge-link");
        if (!challengeButton) {
          throw new Error("Challenge button missing in line for " + challenge.id);
        }
        await click(challengeButton, 35);
        if (!q(".modal .picker-item")) {
          throw new Error("Challenge picker did not open for " + challenge.id);
        }
        if (!challengeErrorChecked) {
          const wrongItem = qa(".modal .picker-item").find(
            (item) => !challenge.acceptEvidence.includes(item.getAttribute("data-id"))
          );
          if (wrongItem) {
            await click(wrongItem, 45);
            const feedback = q(".modal .challenge-feedback");
            if (
              !feedback ||
              (feedback.textContent || "").indexOf(suspect.name) === -1 ||
              (feedback.textContent || "").indexOf("林渡") === -1
            ) {
              throw new Error("Invalid challenge should show the suspect's mock and Lin Du's defense");
            }
            challengeErrorChecked = true;
          }
        }
        const rightItem = q(
          ".modal .picker-item[data-id='" + challenge.acceptEvidence[0] + "']"
        );
        if (!rightItem) {
          throw new Error(
            "Challenge evidence not found in picker for " + challenge.id + ": " + challenge.acceptEvidence[0]
          );
        }
        await click(rightItem, 80);
        if (q(".modal")) throw new Error("Challenge modal should close after a correct challenge");
        challengesSolved += 1;
      }
      /* 对一句真话提出质疑：应当质疑无效，嫌疑人嘲讽，林渡护着侦探。 */
      let trueStatementTested = false;
      const truthfulClaim = (c.timeClaims || []).find(
        (claim) => !(c.challenges || []).some((challenge) => challenge.claimId === claim.id)
      );
      if (truthfulClaim) {
        const truthfulSuspect = c.suspects.find((item) => item.id === truthfulClaim.suspectId);
        await openHistory(truthfulClaim.suspectId);
        const trueHighlight = (truthfulClaim.highlights || []).find((phrase) =>
          findSuspectBubbleByText(phrase)
        );
        const trueBubble = trueHighlight ? findSuspectBubbleByText(trueHighlight) : null;
        if (trueBubble) {
          const before = readSave().cases[caseId].challenges.length;
          await click(trueBubble.querySelector(".challenge-link"), 35);
          await click(q(".modal .picker-item"), 45);
          const feedback = q(".modal .challenge-feedback");
          const after = readSave().cases[caseId].challenges.length;
          if (
            !feedback ||
            (feedback.textContent || "").indexOf(truthfulSuspect.name) === -1 ||
            (feedback.textContent || "").indexOf("林渡") === -1 ||
            after !== before
          ) {
            throw new Error("Challenging a true statement should fail with mock + Lin defense and no progress");
          }
          if (q(".modal")) await click(q(".modal .modal-close"), 20);
          trueStatementTested = true;
        }
      }
      for (const suspect of c.suspects) {
        await recordClaimsForSuspect(suspect.id);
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
        missingPresentation,
        challengesSolved,
        expectedChallenges: (c.challenges || []).length,
        challengeErrorChecked,
        trueStatementTested,
        recordedClaims: (cs.timeline || []).length,
        heardClaims: (cs.claimsHeard || []).length,
        expectedClaims: (c.timeClaims || []).length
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
      rewardChips: Array.from(report.querySelectorAll(".reward-chip")).map((el) => el.innerText).join(" | "),
      hasComic: !!report.querySelector(".report-comic"),
      comicPanels: report.querySelectorAll(".comic-panel").length,
      comicCaptions: Array.from(report.querySelectorAll(".comic-panel figcaption p")).map((el) => el.textContent).join(" "),
      eggs: Array.from(report.querySelectorAll(".report-egg")).map((el) => el.innerText).join(" | ")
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

async function playCutscene(cdp, guardLimit = 40) {
  return cdp.evaluate(`(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const q = (selector) => document.querySelector(selector);
    const seen = [];
    let guard = 0;
    while (q(".story-layer") && guard < ${guardLimit}) {
      guard += 1;
      await sleep(650);
      const layer = q(".story-layer");
      if (!layer) break;
      const item = {
        label: layer.getAttribute("aria-label") || "",
        speaker: q(".story-speaker strong")?.textContent || "",
        text: q(".story-text")?.textContent || ""
      };
      seen.push(item);
      q(".story-next")?.click();
      await sleep(420);
      if (
        q(".story-layer") &&
        (q(".story-text")?.textContent || "").trim() === item.text.trim() &&
        (q(".story-speaker strong")?.textContent || "") === item.speaker
      ) {
        q(".story-next")?.click();
        await sleep(420);
      }
    }
    return {
      seen,
      guard,
      endingClosed: !q(".story-layer"),
      reportOpen: !!q(".modal .report"),
      joinedText: seen.map((item) => item.speaker + "：" + item.text).join(" | ")
    };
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
      "({ title: document.title, cases: document.querySelectorAll('.case-card').length, caseTotal: window.FOGLIGHT_CASES.length, incomingTotal: (window.FOGLIGHT_INCOMING || []).length, h1: document.querySelector('.hero h1')?.innerText, primaryHref: document.querySelector('.hero-actions .btn-primary')?.getAttribute('href') || '', profileExists: !!document.querySelector('#profile .profile-card'), profileRank: document.querySelector('.profile-id h3')?.innerText || '', fame: document.querySelector('.fame-top strong')?.innerText || '', emptySeals: document.querySelectorAll('.seal-badge.is-empty').length, lockedIncoming: document.querySelectorAll('.incoming-card.is-locked').length, incomingCount: document.querySelectorAll('.incoming-card').length })"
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
    await openTab(cdp, "deduction");
    results.case1EarlyAccusation = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const beforeBtn = q(".draft-card .btn-block");
      const beforeDisabled = beforeBtn ? beforeBtn.disabled : null;
      q(".suspect-option").click();
      await sleep(80);
      const afterBtn = q(".draft-card .btn-block");
      return {
        beforeDisabled,
        afterDisabled: afterBtn ? afterBtn.disabled : null,
        label: afterBtn ? afterBtn.innerText : "",
        lockedChips: document.querySelectorAll(".truth-chip.is-locked").length,
        pendingChips: document.querySelectorAll(".truth-chip.is-pending").length
      };
    })()`);
    await cdp.screenshot("04b-case1-accusation-early.png");
    await openTab(cdp, "scene");
    await cdp.screenshot("04-case1-scene-search.png");
    results.case1Hotspots = await runHotspotWalkthrough(cdp, "clocktower");
    await sleep(300);
    await clearToasts(cdp);
    await cdp.screenshot("04-case1-scene-all-found.png");
    results.case1Interrogation = await runInterrogationWalkthrough(cdp, "clocktower");
    await sleep(1100);
    await clearToasts(cdp);
    await cdp.screenshot("05-case1-suspects.png");
    results.case1History = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      q(".history-link[data-action='open-history']").click();
      await sleep(80);
      const info = {
        label: q(".modal")?.getAttribute("aria-label") || "",
        bubbles: document.querySelectorAll(".history-log .bubble").length
      };
      q(".modal-actions [data-action='close-modal']").click();
      await sleep(60);
      return info;
    })()`);
    await cdp.evaluate("document.querySelector('.suspect-card[data-suspect=\"shen\"]').click(); true");
    await sleep(100);
    await cdp.evaluate("document.querySelector('.history-link[data-action=\"open-history\"]').click(); true");
    await sleep(100);
    results.case1ChallengeFeedback = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const saveBefore = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      const before = saveBefore.cases.clocktower.challenges.length;
      q(".history-log .msg-suspect .challenge-link").click();
      await sleep(80);
      q(".modal .picker-item").click();
      await sleep(100);
      const feedback = q(".challenge-feedback");
      const text = feedback ? feedback.innerText : "";
      const saveAfter = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      return {
        open: !!feedback,
        text,
        hasSuspect: text.includes("小钟"),
        hasLin: text.includes("林渡"),
        challengesBefore: before,
        challengesAfter: saveAfter.cases.clocktower.challenges.length
      };
    })()`);
    await cdp.screenshot("05d-case1-challenge-feedback.png");
    await cdp.evaluate("document.querySelector('.modal .modal-close').click(); true");
    await sleep(80);
    await openTab(cdp, "notebook");
    results.case1Notebook = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      const cs = save.cases.clocktower;
      const c = window.FOGLIGHT_CASE_MAP.clocktower;
      const entries = Array.from(document.querySelectorAll(".notebook-entry"));
      const times = entries.map((el) => el.querySelector(".notebook-time")?.textContent.trim() || "");
      const expectedTimes = c.timeClaims
        .filter((claim) => (cs.timeline || []).includes(claim.id))
        .sort((a, b) => a.minutes - b.minutes)
        .map((claim) => claim.time);
      return {
        entries: entries.length,
        recorded: (cs.timeline || []).length,
        busted: document.querySelectorAll(".notebook-entry.is-busted").length,
        ordered: JSON.stringify(times) === JSON.stringify(expectedTimes),
        empty: !!document.querySelector(".notebook-empty"),
        heardUnrecorded: (cs.claimsHeard || []).filter((id) => !(cs.timeline || []).includes(id)).length,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
    await cdp.screenshot("05b-case1-notebook.png");
    await cdp.evaluate("document.querySelector('.notebook-fab').click(); true");
    await sleep(100);
    results.case1FloatNotebook = await cdp.evaluate(
      "({ open: !!document.querySelector('.floating-notebook'), entries: document.querySelectorAll('.floating-notebook .float-nb-entry').length, zoom: document.querySelector('.float-nb-zoom')?.textContent || '', zoomVar: getComputedStyle(document.querySelector('.floating-notebook')).getPropertyValue('--nb-zoom').trim(), fabVisible: !!document.querySelector('.notebook-fab'), horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await cdp.screenshot("05c-case1-floating-notebook.png");
    await cdp.evaluate("document.querySelector('[data-action=\"notebook-zoom-in\"]').click(); true");
    await sleep(80);
    results.case1FloatZoomIn = await cdp.evaluate(
      "({ zoom: document.querySelector('.float-nb-zoom')?.textContent || '', open: !!document.querySelector('.floating-notebook') })"
    );
    await cdp.evaluate("document.querySelector('[data-action=\"notebook-zoom-out\"]').click(); true");
    await sleep(80);
    await cdp.evaluate("document.querySelector('[data-action=\"close-notebook\"]').click(); true");
    await sleep(80);
    results.case1FloatClosed = await cdp.evaluate(
      "({ open: !!document.querySelector('.floating-notebook'), fabVisible: !!document.querySelector('.notebook-fab') })"
    );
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
    const case1Ids = await cdp.evaluate(
      "(() => { const c = window.FOGLIGHT_CASE_MAP.clocktower; return { wrong: c.suspects.find((s) => s.id !== c.solution.culprit).id, culprit: c.solution.culprit }; })()"
    );
    results.case1AccusationReady = await cdp.evaluate(`(() => {
      const btn = document.querySelector(".draft-card .btn-block");
      return {
        buttonDisabled: btn ? btn.disabled : null,
        exposedChips: document.querySelectorAll(".truth-chip.is-exposed").length,
        pendingChips: document.querySelectorAll(".truth-chip.is-pending").length,
        lockedChips: document.querySelectorAll(".truth-chip.is-locked").length,
        questionCards: document.querySelectorAll(".question-card").length
      };
    })()`);
    await cdp.screenshot("08-case1-accusation.png");
    await cdp.evaluate(
      "document.querySelector(\".suspect-option[data-value='" + case1Ids.wrong + "']\").click(); true"
    );
    await sleep(120);
    await cdp.evaluate("document.querySelector('[data-action=\"submit-accusation\"]').click(); true");
    await sleep(1900);
    results.case1BadEndingStart = await cdp.evaluate(
      "({ label: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '', reportOpen: !!document.querySelector('.modal .report') })"
    );
    await cdp.screenshot("08a-case1-bad-ending.png");
    results.case1BadEnding = await playCutscene(cdp);
    results.case1AfterBad = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      return {
        modalClosed: !document.querySelector(".story-layer") && !document.querySelector(".modal"),
        wrongAccusations: save.cases.clocktower.wrongAccusations,
        solved: save.cases.clocktower.solved
      };
    })()`);
    await cdp.evaluate(
      "document.querySelector(\".suspect-option[data-value='" + case1Ids.culprit + "']\").click(); true"
    );
    await sleep(120);
    await cdp.evaluate("document.querySelector('[data-action=\"submit-accusation\"]').click(); true");
    await sleep(1900);
    results.case1GoodEndingStart = await cdp.evaluate(
      "({ label: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '' })"
    );
    await cdp.screenshot("08b-case1-good-ending.png");
    await cdp.evaluate("document.querySelector('.story-next').click(); true");
    await sleep(160);
    await cdp.evaluate("document.querySelector('.story-next')?.click(); true");
    await sleep(2000);
    results.case1Confession = await cdp.evaluate(
      "({ speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '' })"
    );
    await cdp.screenshot("08c-case1-confession.png");
    results.case1GoodEnding = await playCutscene(cdp);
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
    await openTab(cdp, "deduction");
    const earlyWrong = await cdp.evaluate(
      "(() => { const c = window.FOGLIGHT_CASE_MAP.gallery; return c.suspects.find((s) => s.id !== c.solution.culprit).id; })()"
    );
    results.case2EarlyButton = await cdp.evaluate(
      "(() => { const btn = document.querySelector('.draft-card .btn-block'); return { beforeDisabled: btn ? btn.disabled : null }; })()"
    );
    await cdp.evaluate(
      "document.querySelector(\".suspect-option[data-value='" + earlyWrong + "']\").click(); true"
    );
    await sleep(100);
    results.case2EarlyButton.afterDisabled = await cdp.evaluate(
      "document.querySelector('.draft-card .btn-block')?.disabled"
    );
    await cdp.evaluate("document.querySelector('[data-action=\"submit-accusation\"]').click(); true");
    await sleep(1900);
    results.case2EarlyStart = await cdp.evaluate(
      "({ label: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '' })"
    );
    await cdp.screenshot("11a-case2-early-bad-ending.png");
    results.case2EarlyBadEnding = await playCutscene(cdp);
    results.case2EarlyBadState = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      return {
        wrongAccusations: save.cases.gallery.wrongAccusations,
        prematureAccusations: save.cases.gallery.prematureAccusations,
        solved: save.cases.gallery.solved,
        modalClosed: !document.querySelector(".story-layer") && !document.querySelector(".modal")
      };
    })()`);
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
    await clearToasts(cdp);
    await cdp.screenshot("11-case2-suspects.png");
    await openTab(cdp, "notebook");
    results.case2Notebook = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      const cs = save.cases.gallery;
      const c = window.FOGLIGHT_CASE_MAP.gallery;
      const entries = Array.from(document.querySelectorAll(".notebook-entry"));
      const times = entries.map((el) => el.querySelector(".notebook-time")?.textContent.trim() || "");
      const expectedTimes = c.timeClaims
        .filter((claim) => (cs.timeline || []).includes(claim.id))
        .sort((a, b) => a.minutes - b.minutes)
        .map((claim) => claim.time);
      return {
        entries: entries.length,
        recorded: (cs.timeline || []).length,
        busted: document.querySelectorAll(".notebook-entry.is-busted").length,
        ordered: JSON.stringify(times) === JSON.stringify(expectedTimes),
        heardUnrecorded: (cs.claimsHeard || []).filter((id) => !(cs.timeline || []).includes(id)).length
      };
    })()`);
    await cdp.screenshot("11b-case2-notebook.png");
    await openTab(cdp, "evidence");
    results.case2EvidenceTab = await cdp.evaluate(
      "({ foundCards: document.querySelectorAll('.ev-card:not(.is-locked)').length, total: window.FOGLIGHT_CASE_MAP.gallery.evidence.length })"
    );
    await clearToasts(cdp);
    await cdp.screenshot("12-case2-evidence.png");
    await openTab(cdp, "deduction");
    const case2Culprit = await cdp.evaluate(
      "window.FOGLIGHT_CASE_MAP.gallery.solution.culprit"
    );
    results.case2AccusationReady = await cdp.evaluate(`(() => {
      const btn = document.querySelector(".draft-card .btn-block");
      return {
        buttonDisabled: btn ? btn.disabled : null,
        exposedChips: document.querySelectorAll(".truth-chip.is-exposed").length,
        lockedChips: document.querySelectorAll(".truth-chip.is-locked").length
      };
    })()`);
    await cdp.evaluate(
      "document.querySelector(\".suspect-option[data-value='" + case2Culprit + "']\").click(); true"
    );
    await sleep(100);
    await cdp.evaluate("document.querySelector('[data-action=\"submit-accusation\"]').click(); true");
    await sleep(1900);
    results.case2GoodEndingStart = await cdp.evaluate(
      "({ label: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '' })"
    );
    await cdp.screenshot("12b-case2-good-ending.png");
    results.case2GoodEnding = await playCutscene(cdp);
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
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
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
        caseTotal: window.FOGLIGHT_CASES.length,
        incomingTotal: (window.FOGLIGHT_INCOMING || []).length,
        expectedIncomingUnlocked: (window.FOGLIGHT_INCOMING || []).filter(
          (item) => item.unlockReputation <= reputation
        ).length,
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
      const key = "foglight_files_save_v3";
      const save = JSON.parse(localStorage.getItem(key));
      const cs = save.cases.gallery;
      cs.evidence = [];
      cs.hotspots = [];
      cs.topics = [];
      cs.presented = [];
      cs.logs = {};
      cs.claimsHeard = [];
      cs.timeline = [];
      cs.challenges = [];
      cs.wrongAccusations = 0;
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
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      const cs = save.cases.gallery;
      return {
        open: !!document.querySelector(".modal .hint-card"),
        hintsUsed: cs.hintsUsed,
        freeHintUsed: cs.freeHintUsed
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
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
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

    /* -------- 未调查就指认，但猜对了：林渡惊讶地夸“竟然成功猜对” -------- */
    await openTab(cdp, "deduction");
    await cdp.evaluate(
      "document.querySelector(\".suspect-option[data-value='" + case2Culprit + "']\").click(); true"
    );
    await sleep(100);
    results.earlyCorrectButton = await cdp.evaluate(
      "({ disabled: document.querySelector('.draft-card .btn-block')?.disabled })"
    );
    await cdp.evaluate("document.querySelector('[data-action=\"submit-accusation\"]').click(); true");
    await sleep(1900);
    results.earlyCorrectStart = await cdp.evaluate(
      "({ label: document.querySelector('.story-layer')?.getAttribute('aria-label') || '', speaker: document.querySelector('.story-speaker strong')?.textContent || '', text: document.querySelector('.story-text')?.textContent || '' })"
    );
    await cdp.screenshot("15d-case2-early-correct-ending.png");
    results.earlyCorrectEnding = await playCutscene(cdp);
    results.earlyCorrectReport = await readReport(cdp);
    await sleep(200);
    if (await cdp.evaluate("!!document.querySelector('.report-actions [data-action=\"close-modal\"]')")) {
      await cdp.evaluate(
        "document.querySelector('.report-actions [data-action=\"close-modal\"]').click(); true"
      );
      await sleep(80);
    }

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
    results.mobileSceneSearch = await cdp.evaluate(
      "({ visibleHotspotMarkers: document.querySelectorAll('.hotspot').length, status: document.querySelector('#scene-search-status')?.textContent || '' })"
    );
    await cdp.screenshot("18-mobile-scene.png");
    await cdp.evaluate(`(() => {
      const canvas = document.querySelector(".scene-canvas");
      const rect = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: rect.left + rect.width * 0.45,
        clientY: rect.top + rect.height * 0.325
      }));
      return true;
    })()`);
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
    await sleep(900);
    await clearToasts(cdp);
    await cdp.screenshot("20-mobile-suspects.png");
    results.mobileSuspects = await cdp.evaluate(
      "({ activeTab: document.querySelector('.mobile-nav-item.is-active')?.getAttribute('data-tab'), bubbles: document.querySelectorAll('.dialogue-log .bubble').length, timeLinks: document.querySelectorAll('.dialogue-log .time-link[data-action=\"record-claim\"]').length, challengeButtons: document.querySelectorAll('.dialogue-log .challenge-link').length, horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    results.mobileInlineRecord = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const link = q(".dialogue-log .time-link[data-action='record-claim']");
      if (!link) return { clicked: false };
      const firstMessage = q(".dialogue-log .msg");
      link.click();
      await sleep(150);
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
      return {
        clicked: true,
        timeline: (save.cases.clocktower.timeline || []).length,
        recordedSpans: document.querySelectorAll(".dialogue-log .time-link.is-recorded").length,
        toastText: (document.getElementById("toast-root")?.innerText || "").trim(),
        sameDialogueNodes: !!firstMessage && document.contains(firstMessage) && q(".dialogue-log .msg") === firstMessage,
        fabCount: q(".notebook-fab em")?.textContent || ""
      };
    })()`);
    await sleep(100);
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
      "document.querySelector('.mobile-nav-item[data-tab=\"notebook\"]').click(); true"
    );
    await sleep(180);
    results.mobileNotebook = await cdp.evaluate(
      "({ activeTab: document.querySelector('.mobile-nav-item.is-active')?.getAttribute('data-tab'), empty: !!document.querySelector('.notebook-empty'), entries: document.querySelectorAll('.notebook-entry').length, heardUnrecorded: (() => { const save = JSON.parse(localStorage.getItem('foglight_files_save_v3')); const cs = save.cases.clocktower; return (cs.claimsHeard || []).filter((id) => !(cs.timeline || []).includes(id)).length; })(), horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await cdp.screenshot("22b-mobile-notebook.png");
    await cdp.evaluate("document.querySelector('.notebook-fab').click(); true");
    await sleep(100);
    results.mobileFloatNotebook = await cdp.evaluate(
      "({ open: !!document.querySelector('.floating-notebook'), entries: document.querySelectorAll('.floating-notebook .float-nb-entry').length, zoom: document.querySelector('.float-nb-zoom')?.textContent || '', horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 })"
    );
    await cdp.screenshot("22c-mobile-floating-notebook.png");
    await cdp.evaluate("document.querySelector('[data-action=\"notebook-zoom-in\"]').click(); true");
    await sleep(80);
    results.mobileFloatZoom = await cdp.evaluate(
      "({ zoom: document.querySelector('.float-nb-zoom')?.textContent || '', open: !!document.querySelector('.floating-notebook') })"
    );
    await cdp.evaluate("document.querySelector('[data-action=\"close-notebook\"]').click(); true");
    await sleep(80);
    results.mobileFloatClosed = await cdp.evaluate(
      "({ open: !!document.querySelector('.floating-notebook'), fabVisible: !!document.querySelector('.notebook-fab') })"
    );
    await cdp.evaluate(
      "document.querySelector('.mobile-nav-item[data-tab=\"deduction\"]').click(); true"
    );
    await sleep(180);
    results.mobileDeduction = await cdp.evaluate(`(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const q = (selector) => document.querySelector(selector);
      const before = q(".draft-card .btn-block")?.disabled;
      q(".suspect-option").click();
      await sleep(90);
      return {
        activeTab: q(".mobile-nav-item.is-active")?.getAttribute("data-tab"),
        questionCards: document.querySelectorAll(".question-card").length,
        chainCards: document.querySelectorAll(".chain-card").length,
        truthChips: document.querySelectorAll(".truth-chip").length,
        lockedChips: document.querySelectorAll(".truth-chip.is-locked").length,
        beforeSelectDisabled: before,
        afterSelectDisabled: q(".draft-card .btn-block")?.disabled,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
    await cdp.screenshot("23-mobile-deduction.png");

    /* -------------------- Hints, reset and sound toggle ------------------- */
    await cdp.evaluate(
      "document.querySelector('.icon-btn[data-action=\"open-hint\"]').click(); true"
    );
    await sleep(150);
    results.mobileHint = await cdp.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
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
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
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
      const save = JSON.parse(localStorage.getItem("foglight_files_save_v3"));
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
      "JSON.parse(localStorage.getItem('foglight_files_save_v3')).settings.sound"
    );
    await cdp.evaluate(
      "document.querySelector('.icon-btn[data-action=\"toggle-sound\"]').click(); true"
    );
    await sleep(120);
    results.soundAfterOn = await cdp.evaluate(
      "JSON.parse(localStorage.getItem('foglight_files_save_v3')).settings.sound"
    );
    await cdp.evaluate(
      "document.querySelector('.icon-btn[data-action=\"toggle-sound\"]').click(); true"
    );
    await sleep(120);
    results.soundAfterOff = await cdp.evaluate(
      "JSON.parse(localStorage.getItem('foglight_files_save_v3')).settings.sound"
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
    check(results.homeFresh?.cases === results.homeFresh?.caseTotal, "home should render one card per playable case");
    check(results.homeFresh?.profileExists === true, "home should render the detective profile section");
    check(results.homeFresh?.profileRank?.includes("无名档案员"), "fresh profile should start as 无名档案员");
    check(results.homeFresh?.fame === "0", "fresh profile should start with 0 reputation");
    check(results.homeFresh?.emptySeals === results.homeFresh?.caseTotal, "fresh profile should show one locked seal per case");
    check(results.homeFresh?.incomingCount === results.homeFresh?.incomingTotal && results.homeFresh?.lockedIncoming === results.homeFresh?.incomingTotal, "fresh profile should show all incoming previews locked");
    check(results.navigation?.hash === "#/case/clocktower" && results.navigation?.storyOpen === true, "real click on the top start button should navigate and open the opening story");
    check(results.case1StoryAdvance?.before === "01 / 12" && results.case1StoryAdvance?.after === "02 / 12" && results.case1StoryAdvance?.speaker === "林渡", "story should advance from line 1 to line 2 (Lin Du)");
    check(results.case1Hotspots?.clicked === 14 || results.case1Hotspots?.clicked === results.case1Hotspots?.total, "case 1 hotspots not all clicked");
    check((results.case1Hotspots?.missMessage || "").includes("应该还有些我们没注意到的线索"), "missed scene search should hint that more clues remain");
    check(
      results.case1EarlyAccusation?.beforeDisabled === true &&
        results.case1EarlyAccusation?.afterDisabled === false &&
        results.case1EarlyAccusation?.lockedChips === 1,
      "accusation should be available as soon as a suspect is selected, even before clues are found"
    );
    check(results.case1Interrogation?.missingPresentation?.length === 0, "case 1 has evidence not presented to every suspect");
    check(results.case1Interrogation?.topics === results.case1Interrogation?.expectedTopics, "case 1 topics not all asked");
    check(results.case1Interrogation?.challengesSolved === results.case1Interrogation?.expectedChallenges && results.case1Interrogation?.challengeErrorChecked === true && results.case1Interrogation?.trueStatementTested === true, "case 1 lies should be challengeable, wrong/true challenges should fail with mock + Lin, and only the right evidence should break a lie");
    check(results.case1Interrogation?.recordedClaims === 9 && results.case1Interrogation?.heardClaims === 9 && results.case1Interrogation?.expectedClaims === 9, "case 1 time claims should all be heard and recorded");
    check((results.case1History?.label || "").startsWith("问询完整记录 · ") && results.case1History?.bubbles > 0, "history modal should list the full interrogation record");
    check(
      results.case1ChallengeFeedback?.open === true &&
        results.case1ChallengeFeedback?.hasSuspect === true &&
        results.case1ChallengeFeedback?.hasLin === true &&
        results.case1ChallengeFeedback?.challengesBefore === results.case1ChallengeFeedback?.challengesAfter,
      "challenging a true statement with evidence should be rejected with a suspect mock and Lin Du's defense"
    );
    check(results.case1Notebook?.entries === 9 && results.case1Notebook?.busted === 2 && results.case1Notebook?.ordered === true && results.case1Notebook?.empty === false && results.case1Notebook?.heardUnrecorded === 0 && results.case1Notebook?.horizontalOverflow === false, "notebook should show a complete, time-sorted timeline with busted lies");
    check(results.case1FloatNotebook?.open === true && results.case1FloatNotebook?.entries === 9 && results.case1FloatNotebook?.zoom === "100%" && results.case1FloatNotebook?.fabVisible === false && results.case1FloatNotebook?.horizontalOverflow === false, "floating notebook should overlay the page with the recorded timeline");
    check(results.case1FloatZoomIn?.zoom === "110%" && results.case1FloatZoomIn?.open === true, "floating notebook should zoom in");
    check(results.case1FloatClosed?.open === false && results.case1FloatClosed?.fabVisible === true, "floating notebook should close back to its floating button");
    check(results.case1EvidenceTab?.foundCards === 19, "case 1 evidence tab should show 19 found cards");
    check(results.case1AccusationReady?.buttonDisabled === false && results.case1AccusationReady?.exposedChips === 2 && results.case1AccusationReady?.lockedChips === 0, "case 1 accusation button should be enabled when a suspect is selected");
    check(results.case1BadEndingStart?.label === "误判剧情", "wrong accusation should open the bad-ending cutscene");
    check(results.case1BadEnding?.endingClosed === true && results.case1BadEnding?.reportOpen === false, "bad ending should close back to the accusation tab without a report");
    check((results.case1BadEnding?.joinedText || "").includes("不是我") && (results.case1BadEnding?.joinedText || "").includes("小钟") && (results.case1BadEnding?.joinedText || "").includes("陆老板"), "bad ending should show the wrongly accused crying and the real culprit gloating");
    check((results.case1BadEnding?.joinedText || "").includes("真相就在眼前，你还没有找到凶手") && (results.case1BadEnding?.joinedText || "").includes("围观群众"), "complete-investigation wrong accusation should be told that the truth is right in front of them");
    check(results.case1AfterBad?.wrongAccusations === 1 && results.case1AfterBad?.solved === false && results.case1AfterBad?.modalClosed === true, "bad accusation should be recorded without solving the case");
    check(results.case1GoodEndingStart?.label === "结案剧情", "correct accusation should open the good-ending cutscene");
    check(results.case1Confession?.speaker === "陆老板" && (results.case1Confession?.text || "").includes("钟心是我换的"), "good ending should show the culprit's face and full confession");
    check(results.case1GoodEnding?.reportOpen === true && (results.case1GoodEnding?.joinedText || "").includes("钟心是我换的") && (results.case1GoodEnding?.joinedText || "").includes("林渡"), "good ending should contain the culprit confession and Lin Du taking them away before the report");
    check((results.case1GoodEnding?.joinedText || "").includes("干得漂亮"), "complete-investigation correct accusation should earn Lin Du's '干得漂亮'");
    check(results.case1Report?.stamp === "已结案", "case 1 report stamp missing");
    check(results.case1Report?.grade === "A", "case 1 with one wrong accusation should be rated A");
    check(results.case1Report?.hasEpilogue, "case 1 report epilogue missing");
    check(results.case1Report?.hasComic === true && results.case1Report?.comicPanels === 4, "case 1 report should include the 4-panel truth comic");
    check((results.case1Report?.eggs || "").includes("守钟人的残局"), "case 1 all-evidence easter egg should unlock in the report");
    check((results.case1Report?.rewardText || "").includes("旧案读者") && (results.case1Report?.rewardText || "").includes("钟楼夜话"), "case 1 report should show reputation, title and seal rewards");
    check(results.briefing?.label === "案情简报", "briefing should open after skipping the case 1 story");
    check(results.case2Story?.open === true && results.case2Briefing?.label === "案情简报", "case 2 story should open first and then lead to the briefing");
    check(results.case2EarlyButton?.beforeDisabled === true && results.case2EarlyButton?.afterDisabled === false, "case 2 accusation should be selectable right after entering the case");
    check(results.case2EarlyStart?.label === "误判剧情", "early wrong accusation should open the bad-ending cutscene");
    check(results.case2EarlyBadEnding?.endingClosed === true && results.case2EarlyBadEnding?.reportOpen === false, "early bad ending should close without producing a report");
    check(
      (results.case2EarlyBadEnding?.joinedText || "").includes("太自信") &&
        (results.case2EarlyBadEnding?.joinedText || "").includes("乱指认凶手") &&
        (results.case2EarlyBadEnding?.joinedText || "").includes("围观群众"),
      "early wrong accusation should be criticised for overconfidence and random accusation"
    );
    check(results.case2EarlyBadState?.wrongAccusations === 1 && results.case2EarlyBadState?.prematureAccusations === 1 && results.case2EarlyBadState?.solved === false && results.case2EarlyBadState?.modalClosed === true, "early wrong accusation should add a score penalty and not solve the case");
    check(results.case2Hotspots?.clicked === results.case2Hotspots?.total, "case 2 hotspots not all clicked");
    check((results.case2Hotspots?.missMessage || "").includes("应该还有些我们没注意到的线索"), "case 2 missed scene search should hint that more clues remain");
    check(results.case2Interrogation?.missingPresentation?.length === 0, "case 2 has evidence not presented to every suspect");
    check(results.case2Interrogation?.topics === results.case2Interrogation?.expectedTopics, "case 2 topics not all asked");
    check(results.case2Interrogation?.challengesSolved === results.case2Interrogation?.expectedChallenges && results.case2Interrogation?.challengeErrorChecked === true && results.case2Interrogation?.trueStatementTested === true, "case 2 lies should be challengeable, wrong/true challenges should fail with mock + Lin, and only the right evidence should break a lie");
    check(results.case2Interrogation?.recordedClaims === 7 && results.case2Interrogation?.heardClaims === 7 && results.case2Interrogation?.expectedClaims === 7, "case 2 time claims should all be heard and recorded");
    check(results.case2Notebook?.entries === 7 && results.case2Notebook?.busted === 3 && results.case2Notebook?.ordered === true && results.case2Notebook?.heardUnrecorded === 0, "case 2 notebook should show its complete sorted timeline");
    check(results.case2EvidenceTab?.foundCards === 15, "case 2 evidence tab should show 15 found cards");
    check(results.case2AccusationReady?.buttonDisabled === false && results.case2AccusationReady?.exposedChips === 3 && results.case2AccusationReady?.lockedChips === 0, "case 2 accusation button should be enabled when a suspect is selected");
    check(results.case2GoodEndingStart?.label === "结案剧情", "case 2 correct accusation should open the good-ending cutscene");
    check(results.case2GoodEnding?.reportOpen === true && (results.case2GoodEnding?.joinedText || "").includes("真画在车库") && (results.case2GoodEnding?.joinedText || "").includes("林渡"), "case 2 good ending should contain confession and Lin Du");
    check((results.case2GoodEnding?.joinedText || "").includes("干得漂亮"), "case 2 complete correct accusation should earn Lin Du's '干得漂亮'");
    check(results.case2Report?.stamp === "已结案", "case 2 report stamp missing");
    check(results.case2Report?.grade === "B", "case 2 after one premature wrong accusation should be rated B");
    check(results.case2Report?.hasComic === true && results.case2Report?.comicPanels === 4, "case 2 report should include the 4-panel truth comic");
    check((results.case2Report?.rewardText || "").includes("雾港新锐侦探") && (results.case2Report?.rewardText || "").includes("林渡的协查"), "case 2 report should show the new title and free-hint perk");
    check(results.homeNavigation?.home === true && results.homeNavigation?.hash === "#/" && results.homeNavigation?.solvedCards === 2, "solved-tab home link should navigate back to the home page");
    check(results.homeSolved?.solvedCards === 2, "home should show 2 solved cards");
    check((results.homeSolved?.savedSolved || []).join(",") === "A,B", "case ratings should be remembered as A and B");
    check(results.homeSolved?.reputation === 220, "an A case and a B case with an early wrong accusation should grant 220 reputation");
    check(results.homeSolved?.solvedEntries === 2, "profile should record both solved cases");
    check((results.homeSolved?.profileRank || "").includes("雾港新锐侦探"), "profile should rank up to 雾港新锐侦探");
    check(results.homeSolved?.earnedSeals === 2 && results.homeSolved?.emptySeals === results.homeSolved?.caseTotal - 2, "profile should show earned seals and leave the other cases unsolved");
    check(results.homeSolved?.incomingUnlocked === results.homeSolved?.expectedIncomingUnlocked && results.homeSolved?.incomingLocked === results.homeSolved?.incomingTotal - results.homeSolved?.expectedIncomingUnlocked, "profile should unlock previews according to reputation");
    check((results.homeSolved?.profileFriend || "").includes("门禁卡"), "profile should show Lin Du's latest note from case 2");
    check(results.freeHintEntry?.hash === "#/case/gallery" && results.freeHintEntry?.tab === "scene" && results.freeHintEntry?.modalOpen === false && results.freeHintEntry?.storyOpen === false, "clicking a case cover should navigate directly when story and briefing were already seen");
    check(results.freeHint?.open === true && results.freeHint?.hintsUsed === 0 && results.freeHint?.freeHintUsed === true, "rank perk should make the first hint in a fresh case free");
    check((results.resetSolvedDialogText || "").includes("名望") && (results.resetSolvedDialogText || "").includes("案卷印章"), "reset dialog should warn that reputation and seals roll back");
    check(JSON.stringify(results.resetSolvedCase?.solvedKeys) === '["clocktower"]' && results.resetSolvedCase?.reputation === 120 && results.resetSolvedCase?.evidence === 0 && results.resetSolvedCase?.solved === false && results.resetSolvedCase?.modalClosed === true, "resetting a solved case should remove its profile entry and roll reputation back");
    check(results.earlyCorrectButton?.disabled === false, "accusation should be clickable immediately after a reset");
    check(results.earlyCorrectStart?.label === "结案剧情", "correct accusation without investigation should still open the good-ending cutscene");
    check(
      (results.earlyCorrectEnding?.joinedText || "").includes("竟然成功猜对") &&
        (results.earlyCorrectEnding?.joinedText || "").includes("林渡") &&
        (results.earlyCorrectEnding?.joinedText || "").includes("真画在车库") &&
        !(results.earlyCorrectEnding?.joinedText || "").includes("干得漂亮"),
      "a lucky guess should be praised by Lin Du with '竟然成功猜对', not '干得漂亮'"
    );
    check(results.earlyCorrectReport?.stamp === "已结案" && results.earlyCorrectReport?.grade === "C", "an uninformed correct guess should solve the case with a low C rating");
    check(results.mobileHome?.width === 390, "mobile viewport should be 390 CSS px");
    check(results.mobileHome?.horizontalOverflow === false, "mobile home has horizontal overflow");
    check(results.mobileHome?.navVisible === false, "mobile desktop nav should be hidden");
    check(results.mobileHome?.profileExists === true, "mobile home should render the detective profile");
    check(results.mobileStory?.open === true && results.mobileStory?.storyOverflow === false, "mobile story should render without horizontal overflow");
    check(results.mobileBriefing?.open === true && results.mobileBriefing?.label === "案情简报", "mobile story skip should lead to the briefing");
    check(results.mobileBriefingClosed === true, "mobile briefing should close");
    check(results.mobileSceneSearch?.visibleHotspotMarkers === 0, "mobile scene should hide unfound clue markers");
    check(results.mobileSuspects?.activeTab === "suspects", "mobile suspects tab should be active");
    check(results.mobileSuspects?.bubbles > 0, "mobile suspect dialogue should render bubbles");
    check(results.mobileSuspects?.timeLinks >= 1 && results.mobileSuspects?.challengeButtons >= 1, "mobile interrogation should render green time links and a challenge control on suspect lines");
    check(results.mobileSuspects?.horizontalOverflow === false, "mobile suspects has horizontal overflow");
    check(
      results.mobileInlineRecord?.clicked === true &&
        results.mobileInlineRecord?.timeline === 1 &&
        results.mobileInlineRecord?.recordedSpans >= 1 &&
        results.mobileInlineRecord?.toastText === "" &&
        results.mobileInlineRecord?.sameDialogueNodes === true &&
        results.mobileInlineRecord?.fabCount === "1",
      "clicking a green time phrase should only dim it in place, with no dialogue restart, popup or toast"
    );
    check(results.mobileEvidence?.horizontalOverflow === false, "mobile evidence has horizontal overflow");
    check(results.mobileNotebook?.activeTab === "notebook" && results.mobileNotebook?.empty === false && results.mobileNotebook?.entries === 1 && results.mobileNotebook?.heardUnrecorded >= 1 && results.mobileNotebook?.horizontalOverflow === false, "mobile notebook should show the directly recorded claim and remaining unheard claims");
    check(results.mobileFloatNotebook?.open === true && results.mobileFloatNotebook?.entries === 1 && results.mobileFloatNotebook?.zoom === "100%" && results.mobileFloatNotebook?.horizontalOverflow === false, "mobile floating notebook should overlay the page with its recorded timeline");
    check(results.mobileFloatZoom?.zoom === "110%" && results.mobileFloatZoom?.open === true, "mobile floating notebook should zoom in");
    check(results.mobileFloatClosed?.open === false && results.mobileFloatClosed?.fabVisible === true, "mobile floating notebook should close back to its floating button");
    check(results.mobilePicker?.modalLabel === "向小钟出示证物", "mobile evidence picker should open for the active suspect");
    check(results.mobilePicker?.items >= 1, "mobile evidence picker should list collected evidence");
    check(results.mobileDeduction?.activeTab === "deduction", "mobile deduction tab should be active");
    check(
      results.mobileDeduction?.questionCards === 1 &&
        results.mobileDeduction?.chainCards === 2 &&
        results.mobileDeduction?.truthChips === 1 &&
        results.mobileDeduction?.lockedChips === 1 &&
        results.mobileDeduction?.beforeSelectDisabled === true &&
        results.mobileDeduction?.afterSelectDisabled === false,
      "mobile accusation should allow selecting and accusing immediately, while still showing pending clues as a generic (not per-line) hint"
    );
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
