/* CET Word Lab — vanilla JavaScript study app */
(() => {
  "use strict";

  const DATA = window.CET_DATA;
  const STORAGE_KEY = "cetWordLab.v1";
  const PAGE_SIZE = 18;
  const LEVEL_NAMES = { cet4: "CET-4", cet6: "CET-6" };
  const TIERS = [
    { id: "bronze", name: "青铜", min: 0, max: 199, cls: "tier-bronze" },
    { id: "silver", name: "白银", min: 200, max: 499, cls: "tier-silver" },
    { id: "gold", name: "黄金", min: 500, max: 999, cls: "tier-gold" },
    { id: "platinum", name: "铂金", min: 1000, max: 1199, cls: "tier-platinum" },
    { id: "diamond", name: "钻石", min: 1200, max: 1499, cls: "tier-diamond" },
    { id: "star", name: "星耀", min: 1500, max: 1999, cls: "tier-star" },
    { id: "king", name: "王者", min: 2000, max: null, cls: "tier-king" },
  ];
  const BOT_NAMES = [
    "William", "Aurora", "陈默", "Luna", "林一", "Ethan", "苏晚", "Mia",
    "顾北", "Noah", "唐糖", "Ivy", "周屿", "Leo", "沈知夏", "Chloe",
    "陆川", "Ryan", "许星", "Nora", "程野", "Elena", "江晚", "Adam",
    "叶青", "Sophie", "何川", "Lucas", "温宁", "Zoe",
  ];

  const LONDON_PHOTOS = [
    { file: "bigben.jpg", name: "大本钟", credit: "Pho Tomass / Pexels" },
    { file: "londoneye.jpg", name: "伦敦眼", credit: "Sami Abdullah / Pexels" },
    { file: "thames.jpg", name: "泰晤士河与桥", credit: "Austin Caley / Pexels" },
  ];
  let londonPhotoIndex = 0;
  let londonPhotoTimer = null;

  function applyLondonPhoto(index) {
    const photo = LONDON_PHOTOS[index % LONDON_PHOTOS.length];
    const main = $(".main");
    if (!main) return;
    main.style.setProperty("--london-photo", `url("${photo.file}")`);
    const label = $("#photo-label");
    if (label) label.textContent = `背景 ${index % LONDON_PHOTOS.length + 1}/${LONDON_PHOTOS.length} · ${photo.name} · ${photo.credit}`;
  }

  function startLondonPhotoRotation() {
    LONDON_PHOTOS.forEach((photo) => { const img = new Image(); img.src = photo.file; });
    applyLondonPhoto(0);
    if (londonPhotoTimer) clearInterval(londonPhotoTimer);
    londonPhotoTimer = setInterval(() => {
      londonPhotoIndex = (londonPhotoIndex + 1) % LONDON_PHOTOS.length;
      applyLondonPhoto(londonPhotoIndex);
    }, 10000);
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));

  const localISO = (date = new Date()) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };
  const shiftISO = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return localISO(date);
  };

  const DEFAULT_STATE = {
    version: 1,
    level: "cet4",
    paperLevel: "cet4",
    theme: "light",
    progress: { cet4: {}, cet6: {} },
    daily: { date: localISO(), studied: 0, goal: 20 },
    streak: { lastGoal: "", count: 0 },
    points: 0,
    battle: { wins: 0, losses: 0, draws: 0, history: [] },
    papers: {},
    grammar: {},
    mistakes: [],
  };

  let state = loadState();
  const ui = {
    view: "study",
    queue: [],
    index: 0,
    revealed: false,
    filter: "all",
    search: "",
    page: 1,
    quiz: null,
    leaderboardTier: null,
    grammarId: null,
    grammarQuiz: null,
    paper: null,
    battle: null,
    mistakeFilter: "all",
    lastWrong: null,
    aiHistory: [],
  };
  let quizTimer = null;
  let toastTimer = null;

  /* ---------- persistence ---------- */
  function normalizeState(saved = {}) {
    const merged = {
      ...DEFAULT_STATE,
      ...saved,
      progress: {
        cet4: { ...(saved.progress?.cet4 || {}) },
        cet6: { ...(saved.progress?.cet6 || {}) },
      },
      daily: { ...DEFAULT_STATE.daily, ...(saved.daily || {}) },
      streak: { ...DEFAULT_STATE.streak, ...(saved.streak || {}) },
      points: Number.isFinite(saved.points) ? saved.points : 0,
      battle: { ...DEFAULT_STATE.battle, ...(saved.battle || {}) },
      papers: { ...(saved.papers || {}) },
      grammar: { ...(saved.grammar || {}) },
    };
    if (!DATA[merged.level]) merged.level = "cet4";
    if (!["cet4", "cet6"].includes(merged.paperLevel)) merged.paperLevel = "cet4";
    if (!Array.isArray(merged.mistakes)) merged.mistakes = [];
    if (!Number.isFinite(merged.daily.goal)) merged.daily.goal = 20;
    if (merged.daily.date !== localISO()) {
      merged.daily.date = localISO();
      merged.daily.studied = 0;
    }
    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return normalizeState(raw ? JSON.parse(raw) : {});
    } catch (error) {
      return normalizeState({});
    }
  }

  let syncTimer = null;
  function queueRemoteSync() {
    if (!window.CET_CURRENT_USER) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ state }),
      }).catch(() => {});
    }, 450);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      toast("浏览器阻止了本地存储，进度可能无法保存");
    }
    queueRemoteSync();
  }

  function logRemoteEvent(kind, question, selected, answer, correct, detail = "") {
    if (!window.CET_CURRENT_USER) return;
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ kind, question, selected, answer, correct, detail }),
    }).catch(() => {});
  }

  function records(level = state.level) {
    return state.progress[level] || (state.progress[level] = {});
  }

  function recordFor(word, level = state.level) {
    return records(level)[word] || null;
  }

  function statusOf(word, level = state.level) {
    return recordFor(word, level)?.status || "new";
  }

  function isFavorite(word, level = state.level) {
    return Boolean(recordFor(word, level)?.fav);
  }

  function ensureRecord(word, level = state.level) {
    const all = records(level);
    if (!all[word]) {
      all[word] = { status: "new", seen: 0, correct: 0, wrong: 0, last: "", fav: false };
    }
    return all[word];
  }

  function ensureToday() {
    const today = localISO();
    if (state.daily.date !== today) {
      state.daily.date = today;
      state.daily.studied = 0;
    }
  }

  function markWord(word, known, level = state.level) {
    ensureToday();
    const rec = ensureRecord(word, level);
    if (rec.last !== localISO()) {
      rec.last = localISO();
      state.daily.studied += 1;
    }
    rec.seen += 1;
    if (known) {
      rec.correct += 1;
      rec.status = "mastered";
    } else {
      rec.wrong += 1;
      rec.status = "learning";
    }
    checkGoal();
    saveState();
    renderMetrics();
  }

  function toggleFavorite(word, level = state.level) {
    const rec = ensureRecord(word, level);
    rec.fav = !rec.fav;
    saveState();
    renderMetrics();
    return rec.fav;
  }

  function checkGoal() {
    if (state.daily.studied < state.daily.goal) return;
    if (state.streak.lastGoal === localISO()) return;
    const continues = state.streak.lastGoal === shiftISO(-1);
    state.streak.count = continues ? state.streak.count + 1 : 1;
    state.streak.lastGoal = localISO();
    saveState();
    toast(`今日目标完成，连胜 ${state.streak.count} 天`);
  }

  /* ---------- rank / points ---------- */
  function tierFor(points) {
    for (let i = TIERS.length - 1; i >= 0; i -= 1) {
      if (points >= TIERS[i].min) return TIERS[i];
    }
    return TIERS[0];
  }

  function tierIndex(tier) {
    return TIERS.findIndex((item) => item.id === tier.id);
  }

  function nextTier(tier) {
    return TIERS[tierIndex(tier) + 1] || null;
  }

  function renderRank() {
    const tier = tierFor(state.points || 0);
    const next = nextTier(tier);
    const range = next ? next.min - tier.min : 1;
    const progress = next ? Math.max(0, Math.min(100, ((state.points - tier.min) / range) * 100)) : 100;
    const badge = $("#rank-badge");
    badge.textContent = tier.name;
    badge.className = `rank-badge ${tier.cls}`;
    $("#rank-points").textContent = state.points || 0;
    $("#rank-next").textContent = next ? `距${next.name} ${Math.max(0, next.min - state.points)} 分` : "已到最高段位";
    $("#rank-bar").style.width = `${progress}%`;
    $("#rank-bar").className = tier.cls;
    $("#top-points").textContent = state.points || 0;
    $("#top-tier").textContent = tier.name;
    document.querySelectorAll(".points-pill, .rank-summary").forEach((el) => {
      TIERS.forEach((item) => el.classList.remove(item.cls));
      el.classList.add(tier.cls);
    });
    $("#rank-bar").closest(".rank-summary")?.classList.add(tier.cls);
    return tier;
  }

  function addPoints(delta) {
    state.points = Math.max(0, (state.points || 0) + delta);
    saveState();
    renderRank();
  }

  /* ---------- word stats ---------- */
  function levelWords(level = state.level) {
    return DATA[level]?.words || [];
  }

  function countStats(level = state.level) {
    const words = levelWords(level);
    const all = records(level);
    let mastered = 0, learning = 0, fav = 0;
    words.forEach((word) => {
      const rec = all[word.word];
      if (rec?.status === "mastered") mastered += 1;
      else if (rec?.status === "learning") learning += 1;
      if (rec?.fav) fav += 1;
    });
    return { total: words.length, mastered, learning, new: words.length - mastered - learning, fav };
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* ---------- rendering: metrics ---------- */
  function renderMetrics() {
    ensureToday();
    const level = state.level;
    const stats = countStats(level);
    const goal = Math.max(1, state.daily.goal);
    const studied = state.daily.studied;
    const pct = Math.min(100, Math.round((studied / goal) * 100));

    $("#goal-count").textContent = studied;
    $("#goal-target").textContent = goal;
    $("#goal-ring").style.setProperty("--p", pct);
    $("#side-goal-text").textContent = `${studied} / ${goal}`;
    $("#side-goal-bar").style.width = `${pct}%`;
    $("#goal-message").textContent =
      studied >= goal
        ? "今天的目标完成了，复习一下更牢固。"
        : studied === 0
          ? "先背 1 个，进入状态。"
          : `还差 ${goal - studied} 个完成今日目标。`;
    $("#side-goal-note").textContent =
      studied >= goal ? "已完成今日目标，连胜继续累计。" : `每天 ${goal} 个，积少成多。`;

    $("#streak-count").textContent = state.streak.count;
    $("#stat-mastered").textContent = stats.mastered;
    $("#stat-learning").textContent = stats.learning;
    $("#stat-new").textContent = stats.new;
    $("#stat-fav").textContent = stats.fav;
    $("#rail-total").textContent = `${stats.total} 词`;

    $$("#goal-options button").forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.goal) === goal);
    });
  }

  /* ---------- study cards ---------- */
  function buildQueue({ shuffleQueue = false } = {}) {
    const priority = { learning: 0, new: 1, mastered: 2 };
    let words = levelWords().slice();
    words.sort((a, b) => {
      const diff = priority[statusOf(a.word, state.level)] - priority[statusOf(b.word, state.level)];
      return diff || a.word.localeCompare(b.word);
    });
    if (shuffleQueue) words = shuffle(words);
    ui.queue = words;
    ui.index = 0;
    ui.revealed = false;
  }

  function currentCard() {
    if (!ui.queue.length) buildQueue();
    return ui.queue[ui.index] || null;
  }

  function renderStudy() {
    syncLevelTabs();
    const word = currentCard();
    if (!word) return;
    const rec = recordFor(word.word);
    const status = rec?.status || "new";
    const statusText = { new: "未学习", learning: "学习中", mastered: "已掌握" }[status];

    $("#study-kicker").textContent = `${LEVEL_NAMES[state.level]} · ${DATA[state.level].band}`;
    $("#word-title").textContent = word.word;
    $("#word-phonetic").textContent = word.phonetic;
    $("#word-pos").textContent = word.pos;
    $("#word-meaning").textContent = word.meaning;
    $("#word-example").textContent = word.example ? `“${word.example}”` : "";
    $("#card-counter").textContent =
      `${String(ui.index + 1).padStart(2, "0")} / ${String(ui.queue.length).padStart(2, "0")}`;
    $("#card-progress").style.width = `${((ui.index + 1) / ui.queue.length) * 100}%`;

    const statusEl = $("#card-status");
    statusEl.textContent = statusText;
    statusEl.className = `status-chip ${status}`;

    const fav = $("#card-fav");
    fav.classList.toggle("is-fav", Boolean(rec?.fav));
    fav.setAttribute("aria-pressed", String(Boolean(rec?.fav)));

    const card = $("#word-card");
    card.classList.toggle("revealed", ui.revealed);
    $("#reveal-btn").setAttribute("aria-label", ui.revealed ? "隐藏释义" : "显示释义");
    $("#keyboard-hint").textContent = "空格翻面 · ← 不认识 · → 认识";

    renderMetrics();
  }

  function toggleReveal() {
    ui.revealed = !ui.revealed;
    $("#word-card").classList.toggle("revealed", ui.revealed);
    $("#reveal-btn").setAttribute("aria-label", ui.revealed ? "隐藏释义" : "显示释义");
  }

  function moveCard(direction = 1) {
    if (!ui.queue.length) return;
    ui.index = (ui.index + direction + ui.queue.length) % ui.queue.length;
    ui.revealed = false;
    const card = $("#word-card");
    card.classList.remove("card-pop");
    void card.offsetWidth;
    card.classList.add("card-pop");
    renderStudy();
  }

  function answerCard(known) {
    const word = currentCard();
    if (!word) return;
    markWord(word.word, known);
    logRemoteEvent(
      "card",
      word.word,
      known ? "认识了" : "还不认识",
      word.meaning,
      known,
      `${LEVEL_NAMES[state.level]} · 词卡自评`
    );
    toast(known ? `已掌握 · ${word.word}` : `加入复习 · ${word.word}`);
    moveCard(1);
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      toast("当前浏览器不支持朗读");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.82;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }

  /* ---------- mistake notebook ---------- */
  function addMistake(entry) {
    const type = entry.type === "grammar" ? "grammar" : "word";
    const keyText = type === "grammar" ? entry.question : entry.word;
    const key = `${type}:${String(keyText || "").toLowerCase()}`;
    state.mistakes = Array.isArray(state.mistakes) ? state.mistakes : [];
    const existing = state.mistakes.find((item) => `${item.type}:${String(item.type === "grammar" ? item.question : item.word || "").toLowerCase()}` === key);
    if (existing) {
      existing.count = (existing.count || 1) + 1;
      existing.selected = entry.selected;
      existing.answer = entry.answer;
      existing.source = entry.source;
      existing.at = localISO();
    } else {
      state.mistakes.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        word: entry.word || "",
        phonetic: entry.phonetic || "",
        pos: entry.pos || "",
        meaning: entry.meaning || "",
        example: entry.example || "",
        question: entry.question || "",
        options: entry.options || [],
        answer: entry.answer || "",
        selected: entry.selected || "",
        source: entry.source || "词汇测验",
        count: 1,
        at: localISO(),
      });
    }
    state.mistakes = state.mistakes.slice(0, 500);
    saveState();
    renderMistakeBadge();
    if (ui.view === "mistakes") renderMistakes();
  }

  function removeMistake(id) {
    state.mistakes = state.mistakes.filter((item) => item.id !== id);
    saveState();
    renderMistakeBadge();
    renderMistakes();
  }

  function renderMistakeBadge() {
    const badge = $("#mistake-count");
    if (!badge) return;
    const count = Array.isArray(state.mistakes) ? state.mistakes.length : 0;
    badge.textContent = count;
    badge.classList.toggle("is-empty", count === 0);
  }

  function renderMistakes() {
    const list = $("#mistake-list");
    if (!list) return;
    renderMistakeBadge();
    const mistakes = Array.isArray(state.mistakes) ? state.mistakes : [];
    const filtered = ui.mistakeFilter === "all" ? mistakes : mistakes.filter((item) => item.type === ui.mistakeFilter);
    $$("#mistake-filters button").forEach((button) => button.classList.toggle("is-active", button.dataset.mistakeFilter === ui.mistakeFilter));
    $("#mistake-summary").textContent = `${filtered.length} 道错题${mistakes.length !== filtered.length ? ` · 共 ${mistakes.length}` : ""}`;
    if (!filtered.length) {
      list.innerHTML = `<div class="mistake-empty"><b>${mistakes.length ? "还没有这类错题" : "错题本是空的"}</b><p>${mistakes.length ? "切换筛选看看其他类型。" : "去词汇测验、25 题检验或双人对战里练几题，答错的词会自动出现在这里。"}</p></div>`;
      return;
    }
    list.innerHTML = filtered.map((item) => {
      const isGrammar = item.type === "grammar";
      return `<article class="mistake-item">
        <div class="mistake-item-head">
          <span class="kind-pill ${isGrammar ? "grammar" : ""}">${isGrammar ? "语法" : "单词"}</span>
          <b>${escapeHTML(isGrammar ? item.question : item.word)}</b>
          <span class="mistake-source">${escapeHTML(item.source || "测验")}</span>
          <span class="mistake-count">错 ${item.count || 1} 次</span>
          <button class="mistake-remove" data-remove-mistake="${item.id}" aria-label="移除">×</button>
        </div>
        ${isGrammar ? `<p class="mistake-meaning">答案：${escapeHTML(item.answer)}</p><p class="mistake-answer">你的选择：<s>${escapeHTML(item.selected || "未选")}</s></p>` : `<p class="mistake-meaning">${escapeHTML(item.meaning)} ${item.phonetic ? `<span style="color:var(--muted)">${escapeHTML(item.phonetic)}</span>` : ""}</p><p class="mistake-answer">你的选择：<s>${escapeHTML(item.selected || "未选")}</s> · 正确：<b>${escapeHTML(item.answer)}</b></p>`}
      </article>`;
    }).join("");
    $$("#mistake-list [data-remove-mistake]").forEach((button) => {
      button.addEventListener("click", () => removeMistake(button.dataset.removeMistake));
    });
  }

  function clearMistakes() {
    if (!state.mistakes || !state.mistakes.length) return;
    if (!window.confirm("确定清空错题本吗？此操作不可撤销。")) return;
    state.mistakes = [];
    saveState();
    renderMistakeBadge();
    renderMistakes();
  }

  /* ---------- quiz ---------- */
  function buildQuiz(pool, count, title, review = false) {
    const selected = shuffle(pool).slice(0, Math.min(count, pool.length));
    const questions = selected.map((word) => {
      const candidates = shuffle(
        pool.filter((item) => item.word !== word.word && item.meaning !== word.meaning)
      );
      const meanings = [word.meaning];
      for (const candidate of candidates) {
        if (meanings.length >= 4) break;
        if (!meanings.includes(candidate.meaning)) meanings.push(candidate.meaning);
      }
      const options = shuffle(meanings);
      return {
        word,
        options,
        correct: options.indexOf(word.meaning),
        selected: null,
      };
    });
    return { questions, index: 0, score: 0, answered: false, result: false, wrong: [], title, review };
  }

  function startQuiz() {
    ui.quiz = buildQuiz(levelWords(), 10, `${LEVEL_NAMES[state.level]} 词汇测验`, false);
    if (quizTimer) clearTimeout(quizTimer);
    renderQuiz();
  }

  function learnedWordsForReview() {
    return levelWords().filter((word) => {
      const rec = recordFor(word.word);
      return rec && (rec.seen || 0) > 0;
    });
  }

  function startReviewQuiz() {
    const learned = learnedWordsForReview();
    if (learned.length < 25) {
      toast(`已背过 ${learned.length} 个词，至少需要 25 个才能开始检验`);
      return;
    }
    ui.quiz = buildQuiz(learned, 25, `${LEVEL_NAMES[state.level]} 25 题学完检验`, true);
    if (quizTimer) clearTimeout(quizTimer);
    switchView("quiz");
    renderQuiz();
  }

  function renderQuiz() {
    syncLevelTabs();
    const shell = $("#quiz-shell");
    const quiz = ui.quiz;
    $("#quiz-counter").textContent = quiz ? `${quiz.questions.length} 题` : "10 题";

    if (!quiz) {
      const learnedCount = learnedWordsForReview().length;
      shell.innerHTML = `
        <div class="quiz-start">
          <span class="quiz-badge"><svg><use href="#i-target"/></svg></span>
          <h3>用 10 道题，检查一下记忆</h3>
          <p>从 ${LEVEL_NAMES[state.level]} 词库随机抽取 10 个单词，选出正确的中文释义。答错的词会自动进入“学习中”和错题本。</p>
          <div class="quiz-start-actions">
            <button class="primary-btn" id="quiz-start-btn">开始 10 题测验 <svg><use href="#i-arrow-right"/></svg></button>
            <button class="soft-btn" id="review-start-btn">25 题学完检验</button>
          </div>
          <p class="quiz-review-note">学完检验只抽已经背过的词 · 当前已背 ${learnedCount} / 25</p>
        </div>`;
      $("#quiz-start-btn").addEventListener("click", startQuiz);
      $("#review-start-btn").addEventListener("click", startReviewQuiz);
      return;
    }

    if (quiz.result) {
      const total = quiz.questions.length;
      const pct = Math.round((quiz.score / total) * 100);
      const wrongHTML = quiz.wrong.length
        ? `<div class="wrong-list"><h4>需要再看一眼</h4>${quiz.wrong.map((word) => `
            <div class="wrong-item"><b>${escapeHTML(word.word)}</b><span>${escapeHTML(word.meaning)}</span></div>`).join("")}</div>`
        : `<p>全部答对，状态很好。</p>`;
      shell.innerHTML = `
        <div class="quiz-result">
          <div class="score-ring" style="--p:${pct}"><div><b>${quiz.score}</b><span>/ ${total}</span></div></div>
          <span class="eyebrow" style="display:block;text-align:center">${escapeHTML(quiz.title || "词汇测验")}</span>
          <h3>${pct >= 80 ? "很稳，继续保持" : pct >= 60 ? "基础不错，再巩固一下" : "错题就是明天的重点"}</h3>
          <p>本轮正确率 ${pct}% · 答对 ${quiz.score} 题 · 答错 ${quiz.wrong.length} 题</p>
          ${wrongHTML}
          <div class="result-actions">
            <button class="primary-btn" id="quiz-again">再来一组 <svg><use href="#i-arrow-right"/></svg></button>
            <button class="soft-btn" id="quiz-back">回到卡片</button>
          </div>
        </div>`;
      $("#quiz-again").addEventListener("click", quiz.review ? startReviewQuiz : startQuiz);
      $("#quiz-back").addEventListener("click", () => switchView("study"));
      return;
    }

    const question = quiz.questions[quiz.index];
    const feedback = quiz.answered
      ? question.selected === question.correct
        ? "答对了。"
        : `正确答案：${question.word.meaning}`
      : "选择一个最接近的中文释义。";
    shell.innerHTML = `
      <div class="quiz-topline">
        <div class="quiz-progress"><span style="width:${((quiz.index + (quiz.answered ? 1 : 0)) / quiz.questions.length) * 100}%"></span></div>
        <span class="counter">${escapeHTML(quiz.title || "词汇测验")} · ${quiz.index + 1} / ${quiz.questions.length}</span>
      </div>
      <div class="quiz-question">
        <div class="quiz-question-word">
          <h3>${escapeHTML(question.word.word)}</h3>
          <p>${escapeHTML(question.word.phonetic)} · ${escapeHTML(question.word.pos)}</p>
        </div>
        <div class="quiz-options">
          ${question.options.map((option, i) => {
            let className = "quiz-option";
            if (quiz.answered) {
              if (i === question.correct) className += " is-correct";
              else if (i === question.selected) className += " is-wrong";
            }
            return `<button class="${className}" data-option="${i}" ${quiz.answered ? "disabled" : ""}>
              <span class="key">${String.fromCharCode(65 + i)}</span><span>${escapeHTML(option)}</span>
            </button>`;
          }).join("")}
        </div>
        <div class="quiz-feedback">${escapeHTML(feedback)}</div>
        ${quiz.answered ? `<div class="quiz-next-row"><button class="primary-btn" id="quiz-next">${quiz.index + 1 === quiz.questions.length ? "看结果" : "下一题"} <svg><use href="#i-arrow-right"/></svg></button></div>` : ""}
      </div>`;

    $$("#quiz-shell [data-option]").forEach((button) => {
      button.addEventListener("click", () => answerQuiz(Number(button.dataset.option)));
    });
    if (quiz.answered) {
      $("#quiz-next").addEventListener("click", () => {
        if (quiz.index + 1 >= quiz.questions.length) {
          quiz.result = true;
          renderQuiz();
        } else {
          quiz.index += 1;
          quiz.answered = false;
          renderQuiz();
        }
      });
    }
  }

  function answerQuiz(optionIndex) {
    const quiz = ui.quiz;
    if (!quiz || quiz.answered) return;
    const question = quiz.questions[quiz.index];
    question.selected = optionIndex;
    const correct = optionIndex === question.correct;
    if (correct) quiz.score += 1;
    else {
      quiz.wrong.push(question.word);
      ui.lastWrong = { word: question.word.word, meaning: question.word.meaning, explain: `${question.word.word} 表示“${question.word.meaning}”。例句：${question.word.example}` };
      addMistake({
        type: "word",
        word: question.word.word,
        phonetic: question.word.phonetic,
        pos: question.word.pos,
        meaning: question.word.meaning,
        example: question.word.example,
        selected: question.options[optionIndex],
        answer: question.word.meaning,
        source: quiz.title || "词汇测验",
      });
    }
    markWord(question.word.word, correct);
    logRemoteEvent(
      quiz.review ? "review" : "quiz",
      question.word.word,
      question.options[optionIndex],
      question.word.meaning,
      correct,
      `${quiz.title || "词汇测验"} · ${LEVEL_NAMES[state.level]}`
    );
    quiz.answered = true;
    renderQuiz();
  }

  /* ---------- library ---------- */
  function libraryWords() {
    const query = ui.search.trim().toLowerCase();
    return levelWords()
      .filter((word) => {
        const status = statusOf(word.word);
        if (ui.filter === "new" && status !== "new") return false;
        if (ui.filter === "learning" && status !== "learning") return false;
        if (ui.filter === "mastered" && status !== "mastered") return false;
        if (ui.filter === "fav" && !isFavorite(word.word)) return false;
        if (!query) return true;
        return `${word.word} ${word.meaning} ${word.pos}`.toLowerCase().includes(query);
      })
      .sort((a, b) => a.word.localeCompare(b.word));
  }

  function renderLibrary() {
    syncLevelTabs();
    const words = libraryWords();
    const pages = Math.max(1, Math.ceil(words.length / PAGE_SIZE));
    if (ui.page > pages) ui.page = pages;
    const start = (ui.page - 1) * PAGE_SIZE;
    const pageWords = words.slice(start, start + PAGE_SIZE);
    $("#filter-count").textContent = `${words.length} 个词`;

    const list = $("#word-list");
    if (!pageWords.length) {
      list.innerHTML = `<div class="empty-state"><b>这里还没有词</b><span>换一个筛选条件，或去卡片里开始学习。</span></div>`;
    } else {
      list.innerHTML = pageWords.map((word) => {
        const status = statusOf(word.word);
        const statusText = { new: "未学习", learning: "学习中", mastered: "已掌握" }[status];
        return `
          <div class="word-row" data-word="${escapeHTML(word.word)}" tabindex="0" role="button">
            <div class="w"><b>${escapeHTML(word.word)}</b><span>${escapeHTML(word.phonetic)}</span></div>
            <div class="m meaning">${escapeHTML(word.meaning)}</div>
            <div class="m example">${escapeHTML(word.example)}</div>
            <span class="status-chip ${status}">${statusText}</span>
            <div class="row-actions">
              <button class="row-icon ${isFavorite(word.word) ? "is-fav" : ""}" data-fav="${escapeHTML(word.word)}" aria-label="收藏 ${escapeHTML(word.word)}"><svg><use href="#i-star"/></svg></button>
              <button class="row-icon" data-speak="${escapeHTML(word.word)}" aria-label="朗读 ${escapeHTML(word.word)}"><svg><use href="#i-volume"/></svg></button>
            </div>
          </div>`;
      }).join("");
    }

    const pagination = $("#pagination");
    if (pages <= 1) {
      pagination.innerHTML = "";
    } else {
      const buttons = [];
      buttons.push(`<button class="page-btn" data-page="${ui.page - 1}" ${ui.page === 1 ? "disabled" : ""}>‹</button>`);
      const startPage = Math.max(1, Math.min(ui.page - 2, pages - 4));
      const endPage = Math.min(pages, startPage + 4);
      for (let page = startPage; page <= endPage; page += 1) {
        buttons.push(`<button class="page-btn ${page === ui.page ? "is-active" : ""}" data-page="${page}">${page}</button>`);
      }
      buttons.push(`<button class="page-btn" data-page="${ui.page + 1}" ${ui.page === pages ? "disabled" : ""}>›</button>`);
      pagination.innerHTML = buttons.join("");
    }

    $$("#word-list .word-row").forEach((row) => {
      row.addEventListener("click", (event) => {
        if (event.target.closest("[data-fav], [data-speak]")) return;
        const word = levelWords().find((item) => item.word === row.dataset.word);
        if (word) openWordModal(word);
      });
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          const word = levelWords().find((item) => item.word === row.dataset.word);
          if (word) openWordModal(word);
        }
      });
    });
    $$("#word-list [data-fav]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const nowFav = toggleFavorite(button.dataset.fav);
        toast(nowFav ? "已加入收藏" : "已取消收藏");
        renderLibrary();
      });
    });
    $$("#word-list [data-speak]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        speak(button.dataset.speak);
      });
    });
    $$("#pagination [data-page]").forEach((button) => {
      button.addEventListener("click", () => {
        const page = Number(button.dataset.page);
        if (page >= 1 && page <= pages) {
          ui.page = page;
          renderLibrary();
        }
      });
    });
  }

  /* ---------- word modal ---------- */
  let modalWord = null;

  function openWordModal(word) {
    modalWord = word;
    $("#modal-level").textContent = `${LEVEL_NAMES[word.level]} · ${DATA[word.level].band}`;
    $("#modal-word").textContent = word.word;
    $("#modal-phonetic").textContent = word.phonetic;
    $("#modal-pos").textContent = word.pos;
    $("#modal-meaning").textContent = word.meaning;
    $("#modal-example").textContent = word.example ? `“${word.example}”` : "";
    const fav = $("#modal-fav");
    fav.classList.toggle("is-fav", isFavorite(word.word, word.level));
    fav.querySelector("span").textContent = isFavorite(word.word, word.level) ? "已收藏" : "收藏";
    $("#word-modal").classList.remove("is-hidden");
    document.body.classList.add("modal-open");
  }

  function closeModals() {
    $("#word-modal").classList.add("is-hidden");
    $("#settings-modal").classList.add("is-hidden");
    $("#password-change-modal").classList.add("is-hidden");
    document.body.classList.remove("modal-open");
  }

  /* ---------- navigation / chrome ---------- */
  function switchView(view) {
    if (ui.view === "battle" && view !== "battle" && ui.battle && !ui.battle.finished) {
      forfeitBattle();
    }
    ui.view = view;
    $$(".view").forEach((element) => element.classList.add("is-hidden"));
    $(`#view-${view}`).classList.remove("is-hidden");
    $$(".nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
    if (view === "library") renderLibrary();
    if (view === "mistakes") renderMistakes();
    if (view === "quiz") renderQuiz();
    if (view === "battle") renderBattle();
    if (view === "leaderboard") renderLeaderboard();
    if (view === "grammar") renderGrammar();
    if (view === "papers") renderPapers();
    if (view === "ai") renderAI();
    if (window.innerWidth <= 900) $("#sidebar").classList.remove("is-open");
  }

  function syncLevelTabs() {
    $$("[data-word-level]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.wordLevel === state.level);
    });
  }

  function paperLevel() {
    return state.paperLevel === "cet6" ? "cet6" : "cet4";
  }

  function switchPaperLevel(level) {
    if (!["cet4", "cet6"].includes(level)) return;
    if (state.paperLevel === level && !ui.paper) return;
    state.paperLevel = level;
    saveState();
    ui.paper = null;
    renderPapers();
  }

  function switchLevel(level) {
    if (!DATA[level] || state.level === level) return;
    state.level = level;
    saveState();
    $$(".level-btn").forEach((button) => button.classList.toggle("is-active", button.dataset.level === level));
    syncLevelTabs();
    ui.page = 1;
    ui.quiz = null;
    ui.battle = null;
    buildQueue({ shuffleQueue: false });
    renderStudy();
    if (ui.view === "library") renderLibrary();
    if (ui.view === "quiz") renderQuiz();
    if (ui.view === "battle") renderBattle();
    if (ui.view === "papers") renderPapers();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const button = $("#theme-toggle");
    const icon = button.querySelector("use");
    icon.setAttribute("href", state.theme === "dark" ? "#i-sun" : "#i-moon");
    button.querySelector("span").textContent = state.theme === "dark" ? "日间模式" : "夜间模式";
  }

  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("is-show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 1900);
  }


  /* ---------- leaderboard ---------- */
  function hashText(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 100000;
    return hash;
  }

  function botsForTier(tier) {
    const span = (tier.max ?? 3200) - tier.min;
    return Array.from({ length: 9 }, (_, i) => {
      const name = BOT_NAMES[(tierIndex(tier) * 7 + i * 3) % BOT_NAMES.length];
      const ratio = 0.12 + ((i + 1) / 10) * 0.82;
      const points = Math.round(tier.min + ratio * span + (hashText(name + tier.id) % 11));
      const capped = tier.max ? Math.min(tier.max, points) : points;
      return { name, points: capped, tier, isMe: false };
    });
  }

  function renderLeaderboard(tierId = ui.leaderboardTier) {
    const current = tierFor(state.points || 0);
    const selected = TIERS.find((item) => item.id === tierId) || current;
    ui.leaderboardTier = selected.id;
    $("#leaderboard-caption").textContent = `${selected.name}段位 · 每个段位独立排名`;

    $("#leaderboard-tabs").innerHTML = TIERS.map((tier) => `
      <button class="tier-tab ${tier.cls} ${tier.id === selected.id ? "is-active" : ""}" data-tier="${tier.id}">
        ${tier.name}
      </button>`).join("");

    const players = botsForTier(selected);
    if (selected.id === current.id) {
      players.push({ name: "你", points: state.points || 0, tier: current, isMe: true });
    }
    players.sort((a, b) => b.points - a.points);

    $("#leaderboard-list").innerHTML = players.map((player, index) => `
      <div class="leader-row ${player.isMe ? "is-me" : ""} ${player.tier.cls}">
        <span class="leader-rank">${index + 1}</span>
        <span class="leader-avatar">${escapeHTML(player.name.slice(0, 1))}</span>
        <span class="leader-name"><b>${escapeHTML(player.isMe ? "你（CET Learner）" : player.name)}</b><small>${player.tier.name} · ${player.isMe ? "当前账号" : "同段位对手"}</small></span>
        <span class="leader-points">${player.points}<small>分</small></span>
      </div>`).join("");

    const myBoard = botsForTier(current);
    myBoard.push({ name: "你", points: state.points || 0, tier: current, isMe: true });
    myBoard.sort((a, b) => b.points - a.points);
    const myRank = myBoard.findIndex((item) => item.isMe) + 1;
    const next = nextTier(current);
    $("#leaderboard-me").innerHTML = `
      <div class="my-rank-card ${current.cls}">
        <div class="rank-badge ${current.cls}">${current.name}</div>
        <div class="big-rank">#${myRank}</div>
        <h3>${current.name} · ${state.points || 0} 分</h3>
        <p>${next ? `距离${next.name}还差 ${Math.max(0, next.min - (state.points || 0))} 分` : "已到达最高段位"}</p>
        <div class="my-points">${state.points || 0}<small> 分</small></div>
      </div>
      <div class="rank-legend">
        <h4>段位门槛</h4>
        ${TIERS.map((tier) => `<div class="rank-legend-row ${tier.cls}"><span><i class="rank-legend-dot"></i>${tier.name}</span><b>${tier.id === "king" ? "2000+" : tier.min + " 分"}</b></div>`).join("")}
      </div>`;

    $$("#leaderboard-tabs [data-tier]").forEach((button) => {
      button.addEventListener("click", () => renderLeaderboard(button.dataset.tier));
    });
  }

  /* ---------- 1v1 battle ---------- */
  function randomOpponent() {
    const current = tierFor(state.points || 0);
    const names = BOT_NAMES.filter((name) => name);
    const name = names[Math.floor(Math.random() * names.length)];
    const accuracy = Math.min(0.88, 0.52 + tierIndex(current) * 0.055);
    return { name, tier: current, accuracy, points: state.points || 0 };
  }

  function vocabularyBattleQuestions() {
    const pool = levelWords();
    return shuffle(pool).slice(0, 20).map((word) => {
      const distractors = shuffle(pool.filter((item) => item.word !== word.word && item.meaning !== word.meaning)).slice(0, 3);
      const options = shuffle([word.meaning, ...distractors.map((item) => item.meaning)]);
      return {
        prompt: word.word,
        sub: `${word.phonetic} · ${word.pos}`,
        options,
        correct: options.indexOf(word.meaning),
        answerText: word.meaning,
        explain: `${word.word} 表示“${word.meaning}”。例句：${word.example}`,
        phonetic: word.phonetic,
        pos: word.pos,
        example: word.example,
        word: word.word,
        mode: "vocab",
        selected: null,
        botSelected: null,
      };
    });
  }

  function grammarBattleQuestions() {
    const pool = [];
    (window.GRAMMAR_DATA || []).forEach((topic) => {
      topic.quiz.forEach((item) => {
        pool.push({
          prompt: item.q,
          sub: `${topic.title} · 语法结构`,
          options: item.options.slice(),
          correct: item.answer,
          answerText: item.options[item.answer],
          explain: item.explain,
          mode: "grammar",
          selected: null,
          botSelected: null,
        });
      });
    });
    return shuffle(pool).slice(0, 20);
  }

  function battleQuestions(mode) {
    return mode === "grammar" ? grammarBattleQuestions() : vocabularyBattleQuestions();
  }

  let battleTimer = null;

  function formatBattleTime(seconds) {
    return `${Math.max(0, seconds).toFixed(1)}s`;
  }

  function simulateBotTime(opponent, questionCount) {
    const base = questionCount * (2.0 + (1 - opponent.accuracy) * 5.5);
    return Math.max(15, Math.round((base + (Math.random() * 8 - 4)) * 10) / 10);
  }

  function battleRawElapsed(battle, now = Date.now()) {
    return Math.max(0, (now - battle.startedAt) / 1000);
  }

  function battleMyTime(battle, now = Date.now()) {
    return battle.userFinished ? battle.userFinal : battleRawElapsed(battle, now) + battle.penalty;
  }

  function beginBattle(mode = "vocab") {
    const opponent = randomOpponent();
    const selectedMode = mode === "grammar" ? "grammar" : "vocab";
    const questions = battleQuestions(selectedMode);
    ui.battle = {
      opponent,
      mode: selectedMode,
      questions,
      index: 0,
      penalty: 0,
      startedAt: Date.now(),
      userFinished: false,
      userFinishedAt: null,
      userFinal: null,
      botFinished: false,
      botFinishedAt: null,
      finished: false,
      outcome: null,
      reason: "",
      delta: 0,
      startPoints: state.points || 0,
      bot: {
        ...opponent,
        total: simulateBotTime(opponent, questions.length),
      },
    };
    if (battleTimer) clearInterval(battleTimer);
    battleTimer = setInterval(updateBattleHud, 100);
    renderBattle();
  }

  function updateBattleHud() {
    const battle = ui.battle;
    if (!battle || battle.finished) return;
    const now = Date.now();
    const raw = battleRawElapsed(battle, now);
    const myTime = battleMyTime(battle, now);
    const my = $("#race-my");
    if (my) my.textContent = formatBattleTime(myTime);
    const penalty = $("#race-penalty");
    if (penalty) penalty.textContent = `+${battle.penalty}s`;
    const remaining = $("#race-remaining");
    if (remaining) remaining.textContent = Math.max(0, battle.questions.length - battle.index);
    const myProgress = $("#race-my-progress");
    if (myProgress) myProgress.style.width = `${Math.min(100, (battle.index / battle.questions.length) * 100)}%`;

    const botElapsed = Math.min(raw, battle.bot.total);
    const opp = $("#race-opp");
    if (opp) opp.textContent = formatBattleTime(botElapsed);
    const oppProgress = $("#race-opp-progress");
    if (oppProgress) oppProgress.style.width = `${Math.min(100, (botElapsed / battle.bot.total) * 100)}%`;
    const oppLabel = $("#race-opp-label");
    if (oppLabel) oppLabel.textContent = raw >= battle.bot.total ? "对手已完成" : "对手耗时";

    if (raw >= battle.bot.total && !battle.botFinished) {
      battle.botFinished = true;
      battle.botFinishedAt = battle.startedAt + battle.bot.total * 1000;
    }

    if (battle.userFinished && !battle.botFinished) {
      const botFinishAt = battle.startedAt + battle.bot.total * 1000;
      if (now >= botFinishAt) {
        battle.botFinished = true;
        battle.botFinishedAt = botFinishAt;
      } else if (now >= battle.userFinishedAt + 10000) {
        finishBattle("win", "timeout");
        return;
      }
    }
    if (battle.userFinished && battle.botFinished) {
      finishBattle();
      return;
    }
    if (!battle.userFinished && battle.botFinished) {
      const deadline = battle.botFinishedAt + 10000;
      if (now >= deadline) {
        finishBattle("loss", "timeout");
        return;
      }
    }

    const wait = $("#battle-wait");
    if (wait) {
      if (battle.userFinished) {
        if (battle.botFinished) {
          wait.textContent = "双方都已完成，正在结算…";
        } else {
          const botFinishAt = battle.startedAt + battle.bot.total * 1000;
          if (botFinishAt > battle.userFinishedAt + 10000) {
            wait.textContent = `你已先完成 · 对手若 ${Math.max(0, Math.ceil((battle.userFinishedAt + 10000 - now) / 1000))}s 内未完成，你将直接获胜`;
          } else {
            wait.textContent = "你已先完成 · 等待对手完成…";
          }
        }
      } else if (battle.botFinished) {
        wait.textContent = `对手已完成 · 你还有 ${Math.max(0, Math.ceil((battle.botFinishedAt + 10000 - now) / 1000))}s 完成，否则判负`;
      } else {
        wait.textContent = "";
      }
    }
  }

  function renderBattle() {
    const shell = $("#battle-shell");
    const battle = ui.battle;
    const record = state.battle || { wins: 0, losses: 0, draws: 0 };
    $("#battle-record").textContent = `${record.wins} 胜 / ${record.wins + record.losses + record.draws} 场`;

    if (!battle) {
      const current = tierFor(state.points || 0);
      const next = nextTier(current);
      shell.innerHTML = `
        <div class="battle-start">
          <div class="battle-heading">
            <span class="eyebrow">TOTAL TIME RACE · 20 QUESTIONS</span>
            <h3>选择玩法，比谁总用时更少</h3>
            <p>双方拿到同一组 20 道题。答对立刻进入下一题；答错 <b>+5 秒</b>，并且必须继续作答本题，直到答对为止。总耗时更少者获胜。</p>
          </div>
          <div class="battle-modes">
            <button class="battle-mode-card" data-battle-mode="vocab">
              <span class="battle-mode-icon"><svg><use href="#i-cards"/></svg></span>
              <span class="battle-mode-copy"><b>词汇对战</b><small>20 道四六级词义题</small><em>看单词，选中文释义</em></span>
              <span class="battle-mode-arrow">→</span>
            </button>
            <button class="battle-mode-card is-grammar" data-battle-mode="grammar">
              <span class="battle-mode-icon"><svg><use href="#i-book-open"/></svg></span>
              <span class="battle-mode-copy"><b>语法对战</b><small>20 道语法结构题</small><em>时态 / 从句 / 非谓语 / 虚拟</em></span>
              <span class="battle-mode-arrow">→</span>
            </button>
          </div>
          <div class="battle-rules">
            <span><svg><use href="#i-clock"/></svg>总耗时赛制</span>
            <span><svg><use href="#i-target"/></svg>答错 +5 秒</span>
            <span><svg><use href="#i-crown"/></svg>${next ? `胜利可向${next.name}靠近` : "王者段位对局"}</span>
          </div>
        </div>`;
      $$("#battle-shell [data-battle-mode]").forEach((button) => {
        button.addEventListener("click", () => beginBattle(button.dataset.battleMode));
      });
      return;
    }

    const modeName = battle.mode === "grammar" ? "语法对战" : "词汇对战";
    if (battle.finished) {
      const my = battle.userFinal ?? battleMyTime(battle);
      const bot = battle.bot.total;
      const outcome = battle.outcome;
      const tierNow = tierFor(state.points || 0);
      const reasonText = battle.reason === "forfeit"
        ? "你中途退出，本局判负。"
        : battle.reason === "timeout"
          ? outcome === "win"
            ? "你已先完成，对手超过 10 秒未完成，本局你获胜。"
            : "对手已先完成，你超过 10 秒未完成，本局判负。"
          : "";
      shell.innerHTML = `
        <div class="battle-result ${tierNow.cls}">
          <span class="eyebrow" style="text-align:center;display:block">TOTAL TIME RESULT · ${modeName}</span>
          <div class="battle-result-score battle-time-score">
            <b class="${outcome === "win" ? "winner" : ""}">${formatBattleTime(my)}</b><span>vs</span><b class="${outcome === "loss" ? "winner" : ""}">${formatBattleTime(bot)}</b>
          </div>
          <h3>${outcome === "win" ? "你赢了这场时间赛" : outcome === "draw" ? "两人总耗时相同" : "这一局对手更快"}</h3>
          <p>${modeName} · 对手 ${escapeHTML(battle.opponent.name)} · 你答错 ${Math.round(battle.penalty / 5)} 次，累计惩罚 +${battle.penalty}s</p>
          ${reasonText ? `<p class="battle-result-note">${reasonText}</p>` : ""}
          <div class="battle-delta">${battle.delta > 0 ? "+" : ""}${battle.delta} 积分 · ${tierNow.name}</div>
          <div class="result-actions">
            <button class="primary-btn" id="battle-again">再来一局 ${modeName} <svg><use href="#i-swords"/></svg></button>
            <button class="soft-btn" id="battle-switch-mode">换个玩法</button>
            <button class="soft-btn" id="battle-rank">查看排行榜</button>
          </div>
        </div>`;
      $("#battle-again").addEventListener("click", () => beginBattle(battle.mode));
      $("#battle-switch-mode").addEventListener("click", () => { ui.battle = null; renderBattle(); });
      $("#battle-rank").addEventListener("click", () => switchView("leaderboard"));
      return;
    }

    if (battle.userFinished) {
      shell.innerHTML = `
        <div class="battle-waiting">
          <span class="eyebrow">YOU FINISHED</span>
          <h3>你已完成全部 ${battle.questions.length} 题</h3>
          <p>你的总耗时：<b>${formatBattleTime(battle.userFinal)}</b> · 惩罚 +${battle.penalty}s</p>
          <p class="battle-wait" id="battle-wait"></p>
          <div class="battle-race-actions"><button class="soft-btn danger" id="battle-exit">退出对局</button></div>
        </div>`;
      $("#battle-exit").addEventListener("click", forfeitBattle);
      updateBattleHud();
      return;
    }

    const q = battle.questions[battle.index];
    const answered = false;
    const bot = battle.opponent;
    const feedback = q.wrongSelected !== undefined
      ? `答错 +5 秒，必须继续答对本题才能进入下一题。`
      : battle.mode === "grammar" ? "选出正确的语法选项；答错会 +5 秒。" : "选择正确的中文释义；答错会 +5 秒。";
    shell.innerHTML = `
      <div class="battle-arena">
        <div class="battle-race-hud">
          <div class="race-cell"><span>剩余题目</span><b id="race-remaining">${Math.max(0, battle.questions.length - battle.index)}</b></div>
          <div class="race-cell"><span>我的总耗时</span><b id="race-my">${formatBattleTime(battleMyTime(battle))}</b></div>
          <div class="race-cell opponent"><span id="race-opp-label">对手耗时</span><b id="race-opp">${formatBattleTime(Math.min(battleRawElapsed(battle), battle.bot.total))}</b></div>
          <div class="race-cell penalty"><span>惩罚时间</span><b id="race-penalty">+${battle.penalty}s</b></div>
        </div>
        <div class="race-bars">
          <div><span>你</span><div class="race-track"><i id="race-my-progress" style="width:${Math.min(100, (battle.index / battle.questions.length) * 100)}%"></i></div></div>
          <div><span>${escapeHTML(bot.name)}</span><div class="race-track opponent"><i id="race-opp-progress" style="width:0%"></i></div></div>
        </div>
        <div class="battle-live">
          <div class="battle-player is-me ${tierFor(state.points || 0).cls}">
            <span class="mini-avatar">你</span>
            <span class="bp-copy"><b>CET Learner</b><small>${tierFor(state.points || 0).name}</small></span>
          </div>
          <div class="battle-player ${bot.tier.cls}">
            <span class="mini-avatar">${escapeHTML(bot.name.slice(0, 1))}</span>
            <span class="bp-copy"><b>${escapeHTML(bot.name)}</b><small>${bot.tier.name} · 对手</small></span>
          </div>
          <button class="soft-btn danger battle-exit-inline" id="battle-exit">退出对局</button>
        </div>
        <div class="battle-question">
          <span class="round">${modeName} · 第 ${battle.index + 1} / ${battle.questions.length} 题</span>
          <h3 class="battle-prompt">${escapeHTML(q.prompt)}</h3>
          <p>${escapeHTML(q.sub)}</p>
        </div>
        <div class="battle-options">
          ${q.options.map((option, i) => {
            const cls = i === q.wrongSelected ? "battle-option is-wrong" : "battle-option";
            return `<button class="${cls}" data-battle-option="${i}"><span class="key">${String.fromCharCode(65 + i)}</span><span>${escapeHTML(option)}</span></button>`;
          }).join("")}
        </div>
        <div class="battle-feedback">${escapeHTML(feedback)}</div>
        <p class="battle-wait" id="battle-wait"></p>
      </div>`;
    $$("#battle-shell [data-battle-option]").forEach((button) => {
      button.addEventListener("click", () => answerBattle(Number(button.dataset.battleOption)));
    });
    $("#battle-exit").addEventListener("click", forfeitBattle);
    updateBattleHud();
  }

  function answerBattle(optionIndex) {
    const battle = ui.battle;
    if (!battle || battle.finished || battle.userFinished) return;
    const q = battle.questions[battle.index];
    const correct = optionIndex === q.correct;
    const modeName = battle.mode === "grammar" ? "语法对战" : "词汇对战";
    if (!correct) {
      battle.penalty += 5;
      q.wrongSelected = optionIndex;
      q.wrongCount = (q.wrongCount || 0) + 1;
      ui.lastWrong = { word: q.prompt, meaning: q.answerText, explain: q.explain };
      if (battle.mode === "grammar") {
        addMistake({
          type: "grammar",
          question: q.prompt,
          options: q.options,
          selected: q.options[optionIndex],
          answer: q.answerText,
          source: "语法对战",
        });
      } else {
        addMistake({
          type: "word",
          word: q.prompt,
          phonetic: q.phonetic || "",
          pos: q.pos || "",
          meaning: q.answerText,
          example: q.example || "",
          selected: q.options[optionIndex],
          answer: q.answerText,
          source: "词汇对战",
        });
      }
      logRemoteEvent(
        "battle",
        q.prompt,
        q.options[optionIndex],
        q.answerText,
        false,
        `${modeName} · 答错 +5s · 惩罚合计 +${battle.penalty}s · 对手：${battle.opponent.name}`
      );
      renderBattle();
      toast("答错 +5 秒，继续答对本题");
      return;
    }

    logRemoteEvent(
      "battle",
      q.prompt,
      q.options[optionIndex],
      q.answerText,
      true,
      `${modeName} · 第 ${battle.index + 1} 题答对 · 当前惩罚 +${battle.penalty}s`
    );
    if (battle.index + 1 >= battle.questions.length) {
      battle.userFinished = true;
      battle.userFinishedAt = Date.now();
      battle.userFinal = battleRawElapsed(battle) + battle.penalty;
      if (battle.botFinished) {
        finishBattle();
      } else {
        renderBattle();
        updateBattleHud();
      }
      return;
    }
    battle.index += 1;
    renderBattle();
    updateBattleHud();
  }

  function forfeitBattle() {
    const battle = ui.battle;
    if (!battle || battle.finished) return;
    if (!battle.userFinished) {
      battle.userFinal = battleRawElapsed(battle) + battle.penalty;
    }
    finishBattle("loss", "forfeit");
  }

  function finishBattle(forcedOutcome = null, reason = "") {
    const battle = ui.battle;
    if (!battle || battle.finished) return;
    const userTime = battle.userFinished ? battle.userFinal : battleRawElapsed(battle) + battle.penalty;
    const botTime = battle.bot.total;
    const outcome = forcedOutcome || (userTime < botTime ? "win" : userTime > botTime ? "loss" : "draw");
    const delta = outcome === "win" ? 30 : outcome === "draw" ? 0 : -20;
    battle.userFinal = userTime;
    battle.outcome = outcome;
    battle.reason = reason;
    battle.delta = delta;
    battle.finished = true;
    if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
    state.battle = state.battle || { wins: 0, losses: 0, draws: 0, history: [] };
    if (outcome === "win") state.battle.wins += 1;
    else if (outcome === "draw") state.battle.draws += 1;
    else state.battle.losses += 1;
    state.battle.history = [
      {
        at: localISO(),
        opponent: battle.opponent.name,
        myTime: Math.round(userTime * 10) / 10,
        botTime: Math.round(botTime * 10) / 10,
        penalty: battle.penalty,
        delta,
        outcome,
        mode: battle.mode,
      },
      ...(state.battle.history || []),
    ].slice(0, 20);
    state.points = (state.points || 0) + delta;
    saveState();
    renderRank();
    renderBattle();
    toast(`对战结束 · ${delta > 0 ? "+" : ""}${delta} 积分`);
  }

  /* ---------- grammar ---------- */
  function grammarTopic() {
    return (window.GRAMMAR_DATA || []).find((item) => item.id === ui.grammarId) || window.GRAMMAR_DATA[0];
  }

  function renderGrammar() {
    const topics = window.GRAMMAR_DATA || [];
    if (!ui.grammarId) ui.grammarId = topics[0]?.id;
    const topic = grammarTopic();
    const doneCount = topics.filter((item) => state.grammar[item.id]?.done).length;
    $("#grammar-progress-text").textContent = `${doneCount} / ${topics.length} 课已练习`;
    $("#grammar-topics").innerHTML = topics.map((item, index) => `
      <button class="grammar-topic ${item.id === topic.id ? "is-active" : ""}" data-grammar="${item.id}">
        <span class="gt-num">${String(index + 1).padStart(2, "0")}</span>
        <span class="gt-copy"><b>${escapeHTML(item.title)}</b><small>${escapeHTML(item.subtitle)}</small></span>
        ${state.grammar[item.id]?.done ? '<span class="gt-done">✓</span>' : ""}
      </button>`).join("");

    const quiz = ui.grammarQuiz;
    if (!quiz) {
      $("#grammar-detail").innerHTML = `
        <span class="eyebrow">GRAMMAR NOTE</span>
        <h2>${escapeHTML(topic.title)}</h2>
        <div class="g-sub">${escapeHTML(topic.subtitle)}</div>
        <p class="grammar-intro">${escapeHTML(topic.intro)}</p>
        ${topic.rules.map((rule) => `<div class="grammar-rule"><h4>${escapeHTML(rule.title)}</h4><p>${escapeHTML(rule.text)}</p><div class="rule-example">${escapeHTML(rule.example)}</div></div>`).join("")}
        <div class="grammar-rule"><h4>例句对照</h4>${topic.examples.map((ex) => `<div class="example-pair"><b>${escapeHTML(ex.en)}</b><span>${escapeHTML(ex.zh)}</span></div>`).join("")}</div>
        <div class="grammar-actions"><button class="primary-btn" id="grammar-start">开始练习 <svg><use href="#i-arrow-right"/></svg></button>${state.grammar[topic.id]?.done ? `<span class="grammar-score">上次成绩 <b>${state.grammar[topic.id].score}/${topic.quiz.length}</b></span>` : ""}</div>`;
      $("#grammar-start").addEventListener("click", () => {
        ui.grammarQuiz = { topicId: topic.id, answers: Array(topic.quiz.length).fill(null) };
        renderGrammar();
      });
    } else {
      const answeredCount = quiz.answers.filter((answer) => answer !== null).length;
      const score = quiz.answers.reduce((sum, answer, index) => sum + (answer === topic.quiz[index].answer ? 1 : 0), 0);
      $("#grammar-detail").innerHTML = `
        <span class="eyebrow">PRACTICE</span>
        <h2>${escapeHTML(topic.title)} · 随堂练习</h2>
        <div class="g-sub">选完立刻看解析 · ${answeredCount}/${topic.quiz.length} 已作答</div>
        <div class="grammar-quiz">
          ${topic.quiz.map((item, qIndex) => {
            const selected = quiz.answers[qIndex];
            return `<div class="gq-question">
              <p><b>${qIndex + 1}.</b> ${escapeHTML(item.q)}</p>
              <div class="gq-options">
                ${item.options.map((option, oIndex) => {
                  let cls = "gq-option";
                  if (selected !== null) {
                    if (oIndex === item.answer) cls += " is-correct";
                    else if (oIndex === selected) cls += " is-wrong";
                  }
                  return `<button class="${cls}" data-gq="${qIndex}-${oIndex}" ${selected !== null ? "disabled" : ""}>${escapeHTML(option)}</button>`;
                }).join("")}
              </div>
              ${selected !== null ? `<p class="gq-explain">${escapeHTML(item.explain)}</p>` : ""}
            </div>`;
          }).join("")}
        </div>
        <div class="grammar-actions">
          <button class="soft-btn" id="grammar-back">返回讲义</button>
          ${answeredCount === topic.quiz.length ? `<span class="grammar-score">本课得分 <b>${score}/${topic.quiz.length}</b></span><button class="primary-btn" id="grammar-finish">完成本课 <svg><use href="#i-check"/></svg></button>` : ""}
        </div>`;
      $$("#grammar-detail [data-gq]").forEach((button) => {
        button.addEventListener("click", () => {
          if (quiz.answers.some((answer) => answer !== null) && button.disabled) return;
          const [qIndex, oIndex] = button.dataset.gq.split("-").map(Number);
          if (quiz.answers[qIndex] !== null) return;
          quiz.answers[qIndex] = oIndex;
          if (oIndex !== topic.quiz[qIndex].answer) {
            ui.lastWrong = { word: topic.title, meaning: topic.quiz[qIndex].options[topic.quiz[qIndex].answer], explain: topic.quiz[qIndex].explain };
          }
          logRemoteEvent(
            "grammar",
            topic.quiz[qIndex].q,
            topic.quiz[qIndex].options[oIndex],
            topic.quiz[qIndex].options[topic.quiz[qIndex].answer],
            oIndex === topic.quiz[qIndex].answer,
            `${topic.title} · ${topic.quiz[qIndex].explain}`
          );
          renderGrammar();
        });
      });
      $("#grammar-back").addEventListener("click", () => { ui.grammarQuiz = null; renderGrammar(); });
      if (answeredCount === topic.quiz.length) {
        $("#grammar-finish").addEventListener("click", () => {
          const score = quiz.answers.reduce((sum, answer, index) => sum + (answer === topic.quiz[index].answer ? 1 : 0), 0);
          state.grammar[topic.id] = { done: true, score, total: topic.quiz.length, at: localISO() };
          saveState();
          ui.grammarQuiz = null;
          renderGrammar();
          toast("本课已完成");
        });
      }
    }

    $$("#grammar-topics [data-grammar]").forEach((button) => {
      button.addEventListener("click", () => {
        ui.grammarId = button.dataset.grammar;
        ui.grammarQuiz = null;
        renderGrammar();
      });
    });
  }

  /* ---------- annual papers ---------- */
  function renderPapers() {
    const selectedPaperLevel = paperLevel();
    const papers = window.PAPER_DATA[selectedPaperLevel] || [];
    $$("#paper-level-tabs [data-paper-level]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.paperLevel === selectedPaperLevel);
    });
    const paperCounter = $("#paper-counter");
    if (paperCounter) paperCounter.textContent = `${selectedPaperLevel === "cet4" ? "CET-4 四级" : "CET-6 六级"} · 5 套 · 2021–2025`;
    const grid = $("#paper-grid");
    const shell = $("#paper-shell");
    if (ui.paper) {
      grid.classList.add("is-hidden");
      shell.classList.remove("is-hidden");
      renderPaperPlayer();
      return;
    }
    grid.classList.remove("is-hidden");
    shell.classList.add("is-hidden");
    shell.innerHTML = "";
    grid.innerHTML = papers.map((paper) => {
      const record = state.papers[paper.id] || {};
      return `<article class="paper-card">
        <div class="paper-year"><b>${paper.year}</b><span>年 ${paper.month} 月</span></div>
        <h3>${escapeHTML(paper.title)}</h3>
        <p>${paper.questions.length} 题 · 约 ${paper.minutes} 分钟 · 710 分制</p>
        <div class="paper-meta"><span><svg><use href="#i-file"/></svg>${paper.level === "cet4" ? "四级" : "六级"}</span><span><svg><use href="#i-clock"/></svg>${paper.minutes} min</span></div>
        <div class="paper-best">
          <div><small>${record.attempts ? `已做 ${record.attempts} 次 · 最高` : "还没有做过"}</small><b>${record.best ? `${record.best} / 710` : "—"}</b></div>
          <button class="paper-start" data-paper="${paper.id}">开始</button>
        </div>
      </article>`;
    }).join("");
    $$("#paper-grid [data-paper]").forEach((button) => {
      button.addEventListener("click", () => {
        const paper = papers.find((item) => item.id === button.dataset.paper);
        if (!paper) return;
        ui.paper = { paper, index: 0, answers: Array(paper.questions.length).fill(null), answered: false };
        renderPapers();
      });
    });
  }

  function renderPaperPlayer() {
    const session = ui.paper;
    const paper = session.paper;
    const shell = $("#paper-shell");
    if (!paper) return;
    if (session.finished) {
      const correct = paper.questions.reduce((sum, q, i) => sum + (session.answers[i] === q.answer ? 1 : 0), 0);
      const score = Math.round((correct / paper.questions.length) * 710);
      const sections = {};
      paper.questions.forEach((q, i) => {
        sections[q.section] = sections[q.section] || { correct: 0, total: 0 };
        sections[q.section].total += 1;
        if (session.answers[i] === q.answer) sections[q.section].correct += 1;
      });
      shell.innerHTML = `
        <div class="paper-player">
          <div class="paper-result">
            <span class="eyebrow">PAPER RESULT</span>
            <div class="score-big">${score}<small> / 710</small></div>
            <h3>${score >= 600 ? "发挥很稳" : score >= 425 ? "达到常见合格线" : "还有提升空间"}</h3>
            <p>${escapeHTML(paper.title)} · 答对 ${correct}/${paper.questions.length} 题</p>
            <div class="paper-sections">
              ${Object.entries(sections).map(([name, value]) => `<span class="paper-section-pill">${escapeHTML(name)}<b>${value.correct}/${value.total}</b></span>`).join("")}
            </div>
            <div class="result-actions">
              <button class="primary-btn" id="paper-retry">再做一次 <svg><use href="#i-arrow-right"/></svg></button>
              <button class="soft-btn" id="paper-back">返回套卷</button>
            </div>
          </div>
        </div>`;
      $("#paper-retry").addEventListener("click", () => {
        ui.paper = { paper, index: 0, answers: Array(paper.questions.length).fill(null), answered: false };
        renderPapers();
      });
      $("#paper-back").addEventListener("click", () => { ui.paper = null; renderPapers(); });
      return;
    }

    const q = paper.questions[session.index];
    const selected = session.answers[session.index];
    const answered = selected !== null;
    shell.innerHTML = `
      <div class="paper-player">
        <div class="paper-player-head">
          <div><h3>${escapeHTML(paper.title)}</h3><p>${paper.questions.length} 题 · 710 分制 · 真题风格</p></div>
          <button class="soft-btn" id="paper-exit">退出</button>
        </div>
        <div class="paper-progress"><span style="width:${((session.index + 1) / paper.questions.length) * 100}%"></span></div>
        <div class="paper-question">
          <span class="section-tag">${escapeHTML(q.section)} · ${session.index + 1} / ${paper.questions.length}</span>
          <h3>${escapeHTML(q.stem)}</h3>
          <div class="paper-options">
            ${q.options.map((option, i) => {
              let cls = "paper-option";
              if (answered) {
                if (i === q.answer) cls += " is-correct";
                else if (i === selected) cls += " is-wrong";
              }
              return `<button class="${cls}" data-paper-option="${i}" ${answered ? "disabled" : ""}><span class="key">${String.fromCharCode(65 + i)}</span><span>${escapeHTML(option)}</span></button>`;
            }).join("")}
          </div>
          <div class="paper-feedback">${answered ? escapeHTML(q.explain) : "选择答案后立即显示解析。"}</div>
          ${answered ? `<div class="paper-actions"><button class="primary-btn" id="paper-next">${session.index + 1 === paper.questions.length ? "查看成绩" : "下一题"} <svg><use href="#i-arrow-right"/></svg></button></div>` : ""}
        </div>
      </div>`;
    $$("#paper-shell [data-paper-option]").forEach((button) => {
      button.addEventListener("click", () => {
        if (ui.paper.answers[ui.paper.index] !== null) return;
        const chosen = Number(button.dataset.paperOption);
        const currentQuestion = ui.paper.paper.questions[ui.paper.index];
        ui.paper.answers[ui.paper.index] = chosen;
        if (chosen !== currentQuestion.answer) {
          ui.lastWrong = { word: currentQuestion.section, meaning: currentQuestion.options[currentQuestion.answer], explain: currentQuestion.explain };
        }
        logRemoteEvent(
          "paper",
          currentQuestion.stem,
          currentQuestion.options[chosen],
          currentQuestion.options[currentQuestion.answer],
          chosen === currentQuestion.answer,
          `${ui.paper.paper.title} · ${currentQuestion.section}`
        );
        renderPaperPlayer();
      });
    });
    if (answered) {
      $("#paper-next").addEventListener("click", () => {
        if (session.index + 1 >= paper.questions.length) {
          const correct = paper.questions.reduce((sum, q2, i) => sum + (session.answers[i] === q2.answer ? 1 : 0), 0);
          const score = Math.round((correct / paper.questions.length) * 710);
          const record = state.papers[paper.id] || { attempts: 0, best: 0, last: 0 };
          state.papers[paper.id] = { attempts: (record.attempts || 0) + 1, best: Math.max(record.best || 0, score), last: score, at: localISO() };
          saveState();
          session.finished = true;
          renderPaperPlayer();
        } else {
          session.index += 1;
          renderPaperPlayer();
        }
      });
    }
    $("#paper-exit").addEventListener("click", () => { ui.paper = null; renderPapers(); });
  }

  /* ---------- local AI tutor ---------- */
  function aiReply(prompt) {
    const text = String(prompt || "").trim();
    const lower = text.toLowerCase();
    const allWords = [...levelWords("cet4"), ...levelWords("cet6")];
    const found = allWords.find((word) => new RegExp(`\\b${word.word}\\b`, "i").test(text)) ||
      allWords.find((word) => lower.includes(word.word.toLowerCase()));

    if (/^(hi|hello|你好|嗨)/i.test(text)) {
      return "你好，我是 CET 助教。你可以问我一个单词、一个语法点，或者让我帮你安排今天的复习。";
    }
    if (found) {
      return `${found.word} ${found.phonetic} ${found.pos}\n释义：${found.meaning}\n例句：${found.example}\n\n记忆提示：先抓住核心义“${found.meaning.split("；")[0]}”，再把这个词放回例句里读一遍。`;
    }
    if (/计划|规划|怎么学|安排|备考/.test(text)) {
      return "给你一个轻量 7 天计划：\nDay 1–2：每天 20 个四级核心词，先认识再复习；\nDay 3：做 1 套历年套卷，记录错题；\nDay 4：语法课 2 节 + 对应练习；\nDay 5：词汇测验 2 组，错题回到词卡；\nDay 6：六级词汇 20 个 + 1 套六级卷；\nDay 7：只复习错题和收藏词，再做一次对战。\n每天完成目标即可，不要一次塞太多。";
    }
    if (/四级|六级|区别|难度/.test(text)) {
      return "四级更侧重基础高频词和常见语法，六级词汇更抽象、阅读句子更长，但对核心语法要求相近。建议先把四级核心词和时态、从句、非谓语打牢，再扩六级词汇。";
    }
    if (/语法|从句|时态|虚拟|非谓语|被动|主谓一致|介词/.test(text)) {
      const topic = (window.GRAMMAR_DATA || []).find((item) =>
        lower.includes(item.title.toLowerCase()) || text.includes(item.title) ||
        (item.id === "relative" && /从句/.test(text)) ||
        (item.id === "noun-clause" && /名词性/.test(text))
      ) || (window.GRAMMAR_DATA || [])[0];
      if (topic) {
        return `${topic.title}：${topic.intro}\n\n${topic.rules.map((rule) => `• ${rule.title}：${rule.text}\n  例：${rule.example}`).join("\n")}\n\n去“语法课堂”做 3 道随堂练习，效果会比只看讲义更好。`;
      }
    }
    if (/错题|为什么|答错|不会/.test(text)) {
      if (ui.lastWrong) {
        return `刚才那道题的正确答案是“${ui.lastWrong.meaning}”。\n${ui.lastWrong.explain}\n\n建议：把这个词加入收藏，24 小时后再看一次。`;
      }
      return "我还没有看到最近的错题。你可以先去“词汇测验”做一组，答错后回来问我“为什么”，我会按那道题解释。";
    }
    if (/abandon|单词|词根|记忆/.test(text) && !found) {
      return "背单词建议用“词义 + 例句 + 主动回忆”三步：先看单词猜意思，再看例句，最后遮住中文复述。词卡里的“认识了/还不认识”就是在帮你做主动回忆。";
    }
    return "我可以帮你：\n1. 解释一个单词（直接输入英文单词）；\n2. 讲一个语法点（如“定语从句怎么选关系词”）；\n3. 分析最近一道错题；\n4. 制定备考计划。\n你可以再具体一点，例如：“解释 abandon” 或 “给我 7 天计划”。";
  }

  function renderAI() {
    const messages = $("#ai-messages");
    if (!ui.aiHistory.length) {
      ui.aiHistory = [{
        role: "assistant",
        text: "你好，我是 CET 助教。可以输入一个英文单词，或者问我语法、错题和备考计划。",
      }];
    }
    messages.innerHTML = ui.aiHistory.map((message) => `
      <div class="ai-msg ${message.role === "user" ? "is-user" : ""}">
        <span class="msg-avatar">${message.role === "user" ? "你" : "AI"}</span>
        <div class="msg-body">${escapeHTML(message.text)}</div>
      </div>`).join("");
    messages.scrollTop = messages.scrollHeight;
  }

  function sendAIMessage(prompt) {
    const text = String(prompt || "").trim();
    if (!text) return;
    ui.aiHistory.push({ role: "user", text });
    renderAI();
    const current = currentCard();
    const question = /当前单词/.test(text) && current ? `解释 ${current.word}` : text;
    const reply = aiReply(question);
    setTimeout(() => {
      ui.aiHistory.push({ role: "assistant", text: reply });
      renderAI();
    }, 360);
  }

  /* ---------- events ---------- */
  function bindEvents() {
    $$(".nav-item").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
    $$(".level-btn").forEach((button) => button.addEventListener("click", () => switchLevel(button.dataset.level)));
    $$("[data-word-level]").forEach((button) => button.addEventListener("click", () => switchLevel(button.dataset.wordLevel)));
    $$("#paper-level-tabs [data-paper-level]").forEach((button) => button.addEventListener("click", () => switchPaperLevel(button.dataset.paperLevel)));
    $("#menu-toggle").addEventListener("click", () => $("#sidebar").classList.toggle("is-open"));

    $("#reveal-btn").addEventListener("click", toggleReveal);
    $("#speak-btn").addEventListener("click", (event) => {
      event.stopPropagation();
      const word = currentCard();
      if (word) speak(word.word);
    });
    $("#card-fav").addEventListener("click", (event) => {
      event.stopPropagation();
      const word = currentCard();
      if (!word) return;
      const fav = toggleFavorite(word.word);
      renderStudy();
      toast(fav ? "已加入收藏" : "已取消收藏");
    });
    $("#known-btn").addEventListener("click", () => answerCard(true));
    $("#unknown-btn").addEventListener("click", () => answerCard(false));
    $("#prev-btn").addEventListener("click", () => moveCard(-1));
    $("#next-btn").addEventListener("click", () => moveCard(1));
    $("#shuffle-btn").addEventListener("click", () => {
      buildQueue({ shuffleQueue: true });
      renderStudy();
      toast("已换一批");
    });
    $("#review-quick").addEventListener("click", startReviewQuiz);
    $("#clear-mistakes").addEventListener("click", clearMistakes);
    $$("#mistake-filters button").forEach((button) => button.addEventListener("click", () => {
      ui.mistakeFilter = button.dataset.mistakeFilter;
      renderMistakes();
    }));
    $("#edit-goal").addEventListener("click", openSettings);

    $("#search-input").addEventListener("input", (event) => {
      ui.search = event.target.value;
      ui.page = 1;
      renderLibrary();
    });
    $$("#filter-row .filter-chip").forEach((button) => {
      button.addEventListener("click", () => {
        ui.filter = button.dataset.filter;
        ui.page = 1;
        $$("#filter-row .filter-chip").forEach((chip) => chip.classList.toggle("is-active", chip === button));
        renderLibrary();
      });
    });

    $("#theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });
    ["#settings-open", "#top-settings"].forEach((selector) => {
      $(selector).addEventListener("click", openSettings);
    });
    $$("[data-close-modal]").forEach((el) => el.addEventListener("click", closeModals));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeModals();
    });

    $$("#goal-options button").forEach((button) => {
      button.addEventListener("click", () => {
        state.daily.goal = Number(button.dataset.goal);
        saveState();
        checkGoal();
        renderMetrics();
      });
    });
    $("#export-btn").addEventListener("click", exportProgress);
    $("#reset-btn").addEventListener("click", resetProgress);
    $("#change-password-open").addEventListener("click", () => {
      closeModals();
      $("#password-change-error").textContent = "";
      $("#password-change-modal").classList.remove("is-hidden");
      document.body.classList.add("modal-open");
    });
    $("#password-change-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const current = $("#current-password").value;
      const next = $("#new-password").value;
      const confirm = $("#confirm-new-password").value;
      const errorEl = $("#password-change-error");
      errorEl.textContent = "";
      if (next.length < 8) { errorEl.textContent = "新密码至少 8 位"; return; }
      if (next !== confirm) { errorEl.textContent = "两次输入的新密码不一致"; return; }
      try {
        const response = await fetch("/api/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ current_password: current, new_password: next }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) { errorEl.textContent = data.error || "修改失败"; return; }
        $("#password-change-form").reset();
        closeModals();
        toast("密码已更新");
      } catch (error) {
        errorEl.textContent = "无法连接服务器";
      }
    });

    $("#modal-speak").addEventListener("click", () => {
      if (modalWord) speak(modalWord.word);
    });
    $("#modal-fav").addEventListener("click", () => {
      if (!modalWord) return;
      const fav = toggleFavorite(modalWord.word, modalWord.level);
      $("#modal-fav").querySelector("span").textContent = fav ? "已收藏" : "收藏";
      $("#modal-fav").classList.toggle("is-fav", fav);
      if (modalWord.level === state.level) {
        renderStudy();
        renderLibrary();
      }
    });
    $("#modal-known").addEventListener("click", () => {
      if (!modalWord) return;
      markWord(modalWord.word, true, modalWord.level);
      if (modalWord.level === state.level) { renderStudy(); renderLibrary(); }
      toast(`已掌握 · ${modalWord.word}`);
      closeModals();
    });
    $("#modal-unknown").addEventListener("click", () => {
      if (!modalWord) return;
      markWord(modalWord.word, false, modalWord.level);
      if (modalWord.level === state.level) { renderStudy(); renderLibrary(); }
      toast(`加入复习 · ${modalWord.word}`);
      closeModals();
    });

    $("#ai-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#ai-input");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      sendAIMessage(text);
    });
    $$("#ai-suggestions [data-ai-prompt]").forEach((button) => {
      button.addEventListener("click", () => sendAIMessage(button.dataset.aiPrompt));
    });

    $("#logout-btn").addEventListener("click", async () => {
      try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch (error) {}
      location.href = "/login.html";
    });

    document.addEventListener("keydown", handleKeyboard);
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) $("#sidebar").classList.remove("is-open");
    });
  }

  function handleKeyboard(event) {
    if (event.target.matches("input, textarea, select")) return;
    const modalOpen = !$("#word-modal").classList.contains("is-hidden") || !$("#settings-modal").classList.contains("is-hidden");
    if (modalOpen) return;
    if (ui.view === "study") {
      if (event.code === "Space") {
        if (event.target.closest("button")) return;
        event.preventDefault();
        toggleReveal();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        answerCard(false);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        answerCard(true);
      } else if (event.key.toLowerCase() === "s") {
        const word = currentCard();
        if (word) speak(word.word);
      }
    }
    if (ui.view === "quiz" && ui.quiz && !ui.quiz.result && !ui.quiz.answered) {
      const index = Number(event.key) - 1;
      if (index >= 0 && index < 4) answerQuiz(index);
    }
  }

  function openSettings() {
    $("#settings-modal").classList.remove("is-hidden");
    document.body.classList.add("modal-open");
  }

  function exportProgress() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cet-word-lab-${localISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("学习进度已导出");
  }

  function resetProgress() {
    if (!window.confirm("确定清空所有学习进度和收藏吗？此操作不可撤销。")) return;
    state.progress = { cet4: {}, cet6: {} };
    state.daily = { date: localISO(), studied: 0, goal: state.daily.goal };
    state.streak = { lastGoal: "", count: 0 };
    saveState();
    buildQueue();
    renderStudy();
    renderLibrary();
    toast("学习进度已重置");
  }

  /* ---------- boot ---------- */
  function init() {
    applyTheme();
    renderMistakeBadge();
    $$(".level-btn").forEach((button) => button.classList.toggle("is-active", button.dataset.level === state.level));
    const params = new URLSearchParams(window.location.search);
    const requestedLevel = params.get("level");
    if (DATA[requestedLevel]) state.level = requestedLevel;
    $$(".level-btn").forEach((button) => button.classList.toggle("is-active", button.dataset.level === state.level));
    buildQueue();
    bindEvents();
    renderStudy();
    renderMetrics();
    renderRank();
    const note = $(".settings-note");
    if (note) {
      note.innerHTML = `内置 CET-4 ${levelWords("cet4").length} 词、CET-6 ${levelWords("cet6").length} 词（六级包含四级）。想继续扩充，可在 <code>data.js</code> 里添加。`;
    }
    const requestedView = params.get("view");
    const initialView = ["study", "quiz", "library", "mistakes", "battle", "leaderboard", "grammar", "papers", "ai"].includes(requestedView) ? requestedView : "study";
    switchView(initialView);
    if (initialView === "quiz" && params.get("start") === "1") startQuiz();
    if (initialView === "study" && params.get("reveal") === "1") {
      ui.revealed = true;
      renderStudy();
    }
  }

  async function hydrateRemoteState() {
    try {
      const response = await fetch("/api/state", { credentials: "same-origin", cache: "no-store" });
      if (response.status === 401) {
        location.href = "/login.html";
        return;
      }
      const data = await response.json();
      if (data.state) {
        state = normalizeState(data.state);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } else {
        state = normalizeState({});
        saveState();
      }
    } catch (error) {
      toast("无法同步学习数据，请确认 server.py 正在运行");
    }
  }

  function paintAvatar(element, user, fallback) {
    if (!element) return;
    if (user && user.avatar_url) {
      element.textContent = "";
      element.classList.add("has-avatar");
      element.style.backgroundImage = `url("${user.avatar_url}?v=${Date.now()}")`;
    } else {
      element.textContent = fallback;
      element.classList.remove("has-avatar");
      element.style.backgroundImage = "";
    }
  }

  function refreshAvatarUI(user) {
    const fallback = (user.display_name || user.username || "C").slice(0, 1).toUpperCase();
    paintAvatar($("#user-avatar"), user, fallback);
    paintAvatar($("#settings-avatar"), user, fallback);
  }

  function bindAvatarUpload() {
    const input = $("#avatar-input");
    const openPicker = () => input.click();
    $("#avatar-pick").addEventListener("click", openPicker);
    $("#user-avatar").addEventListener("click", openPicker);
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) {
        toast("请选择 8MB 以内的 JPG / PNG / WEBP 图片");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = async () => {
          try {
            const side = Math.min(image.naturalWidth, image.naturalHeight);
            const canvas = document.createElement("canvas");
            canvas.width = 256;
            canvas.height = 256;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#f6efdf";
            ctx.fillRect(0, 0, 256, 256);
            ctx.drawImage(
              image,
              (image.naturalWidth - side) / 2,
              (image.naturalHeight - side) / 2,
              side, side,
              0, 0, 256, 256
            );
            const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
            const response = await fetch("/api/avatar", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ avatar: dataUrl }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
              toast(data.error || "头像上传失败");
              return;
            }
            window.CET_CURRENT_USER = { ...window.CET_CURRENT_USER, avatar_url: data.avatar_url };
            refreshAvatarUI(window.CET_CURRENT_USER);
            toast("头像已更新");
          } catch (error) {
            toast("头像上传失败，请稍后重试");
          }
        };
        image.onerror = () => toast("无法读取这张图片，请换一张");
        image.src = reader.result;
      };
      reader.onerror = () => toast("无法读取相册图片");
      reader.readAsDataURL(file);
    });
  }

  async function boot() {
    const auth = await window.CET_AUTH_READY;
    if (!auth || !auth.user) return;
    if (auth.user.role === "admin") {
      location.href = "/admin.html";
      return;
    }
    window.CET_CURRENT_USER = auth.user;
    const name = auth.user.display_name || auth.user.username;
    $("#user-name").textContent = name;
    refreshAvatarUI(auth.user);
    await hydrateRemoteState();
    init();
    bindAvatarUpload();
    startLondonPhotoRotation();
    document.body.classList.remove("is-auth-pending");
  }

  boot();
})();
