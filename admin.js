(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const TIER_CLASS = {
    bronze: "#a9744f", silver: "#8794a4", gold: "#c9942f", platinum: "#4f9e9b",
    diamond: "#4d7fc4", star: "#8665c4", king: "#c04a63",
  };
  let users = [];
  let events = [];
  let overview = null;
  let searchTimer = null;
  let currentDetail = null;

  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    if (response.status === 401) { location.href = "/login.html"; throw new Error("unauthorized"); }
    if (response.status === 403) { location.href = "/index.html"; throw new Error("forbidden"); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "请求失败");
    return data;
  }

  function fmtTime(timestamp) {
    if (!timestamp) return "—";
    const d = new Date(timestamp * 1000);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function fmtDate(timestamp) {
    if (!timestamp) return "—";
    const d = new Date(timestamp * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function tierBadge(tier) {
    return `<span class="tier-badge" style="--tier:${TIER_CLASS[tier.id] || "#a9744f"}"><i class="tier-dot"></i>${escapeHTML(tier.name)}</span>`;
  }

  function avatarMarkup(user, className = "mini-avatar") {
    const letter = escapeHTML((user.display_name || user.username || "?").slice(0, 1));
    if (user.avatar_url) {
      return `<span class="${className} has-avatar" style="background-image:url('${user.avatar_url}')"></span>`;
    }
    return `<span class="${className}">${letter}</span>`;
  }

  function kindLabel(kind, detail = "") {
    if (kind === "battle") {
      if (/语法/.test(detail || "")) return "语法对战";
      if (/词汇/.test(detail || "")) return "词汇对战";
      return "双人对战";
    }
    return { card: "词卡自评", quiz: "词汇测验", review: "25题学完检验", paper: "真题套卷", grammar: "语法练习" }[kind] || kind || "答题";
  }

  function setView(view) {
    $$(".admin-nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.adminView === view));
    $$(".admin-view").forEach((element) => element.classList.add("is-hidden"));
    $(`#admin-view-${view}`).classList.remove("is-hidden");
    $("#page-eyebrow").textContent = view === "overview" ? "DASHBOARD" : view === "users" ? "USER MANAGEMENT" : "ANSWER LOG";
    $("#page-title").textContent = view === "overview" ? "运营总览" : view === "users" ? "用户管理" : "答题记录";
    if (view === "events") renderEvents(events);
  }

  function renderOverview() {
    if (!overview) return;
    $("#stat-users").textContent = overview.users;
    $("#stat-active").textContent = overview.active_today;
    $("#stat-points").textContent = overview.total_points;
    $("#stat-events").textContent = overview.events;
    $("#stat-accuracy").textContent = `${overview.accuracy}%`;

    const top = users.slice().sort((a, b) => b.points - a.points).slice(0, 6);
    $("#top-users").innerHTML = top.length ? top.map((user, index) => `
      <div class="mini-row">
        <span class="mini-rank">${index + 1}</span>
        ${avatarMarkup(user)}
        <span class="mini-name"><b>${escapeHTML(user.display_name || user.username)}</b><small>@${escapeHTML(user.username)} · ${tierBadge(user.tier)}</small></span>
        <span class="mini-value">${user.points}</span>
      </div>`).join("") : `<div class="empty-row">还没有注册用户</div>`;

    $("#recent-events").innerHTML = events.length ? events.slice(0, 6).map((event) => `
      <div class="mini-row">
        <span class="mini-avatar">${escapeHTML((event.display_name || event.username || "?").slice(0, 1))}</span>
        <span class="mini-name"><b>${escapeHTML(event.username)}</b><small>${kindLabel(event.kind, event.detail)} · ${event.correct ? "答对" : "答错"}</small></span>
        <span class="result-pill ${event.correct ? "ok" : "bad"}">${event.correct ? "✓" : "✕"}</span>
      </div>`).join("") : `<div class="empty-row">还没有答题数据</div>`;
  }

  function renderUsers() {
    $("#user-count").textContent = `${users.length} 位用户`;
    if (!users.length) {
      $("#user-table").innerHTML = `<tr><td colspan="7" class="empty-row">没有找到用户</td></tr>`;
      return;
    }
    $("#user-table").innerHTML = users.map((user) => `
      <tr>
        <td><div class="user-cell">${avatarMarkup(user)}<div><b>${escapeHTML(user.display_name || user.username)}</b><small>@${escapeHTML(user.username)}</small></div></div></td>
        <td>${tierBadge(user.tier)}<div class="score-cell">${user.points} 分</div></td>
        <td>${user.answer_count}</td>
        <td class="${user.accuracy >= 70 ? "accuracy-good" : user.answer_count ? "accuracy-low" : ""}">${user.answer_count ? `${user.accuracy}%` : "—"}</td>
        <td class="time-cell">${fmtTime(user.last_active || user.last_login)}</td>
        <td><span class="password-pill">哈希保护 · 可重置</span></td>
        <td><button class="row-link" data-detail="${user.id}">查看详情</button></td>
      </tr>`).join("");
    $$("#user-table [data-detail]").forEach((button) => {
      button.addEventListener("click", () => openDetail(Number(button.dataset.detail)));
    });
  }

  function renderEvents(list) {
    if (!list.length) {
      $("#event-table").innerHTML = `<tr><td colspan="7" class="empty-row">还没有答题记录</td></tr>`;
      return;
    }
    $("#event-table").innerHTML = list.map((event) => `
      <tr>
        <td class="time-cell">${fmtTime(event.created_at)}</td>
        <td><b>${escapeHTML(event.username)}</b></td>
        <td><span class="kind-pill ${event.kind}">${kindLabel(event.kind, event.detail)}</span></td>
        <td>${escapeHTML(event.question || "—")}</td>
        <td>${escapeHTML(event.selected || "—")}</td>
        <td>${escapeHTML(event.answer || "—")}</td>
        <td><span class="result-pill ${event.correct ? "ok" : "bad"}">${event.correct ? "答对" : "答错"}</span></td>
      </tr>`).join("");
  }

  async function loadUsers(search = "") {
    const data = await api(`/api/admin/users?search=${encodeURIComponent(search)}`);
    users = data.users;
    renderUsers();
    renderOverview();
  }

  async function loadOverview() {
    const [overviewData, eventsData] = await Promise.all([
      api("/api/admin/overview"),
      api("/api/admin/events?limit=120"),
    ]);
    overview = overviewData;
    events = eventsData.events;
    renderOverview();
    renderEvents(events);
  }

  async function loadAll() {
    try {
      const me = await api("/api/me");
      $("#admin-name").textContent = me.user.display_name || me.user.username;
      $("#admin-avatar").textContent = (me.user.display_name || me.user.username).slice(0, 1).toUpperCase();
      await loadUsers();
      await loadOverview();
    } catch (error) {
      console.error(error);
    }
  }

  async function openDetail(userId) {
    try {
      const data = await api(`/api/admin/users/${userId}`);
      currentDetail = data;
      const user = data.user;
      const state = data.state || {};
      const progress = state.progress || { cet4: {}, cet6: {} };
      let mastered = 0, learning = 0;
      Object.values(progress.cet4 || {}).forEach((rec) => { if (rec.status === "mastered") mastered += 1; else if (rec.status === "learning") learning += 1; });
      Object.values(progress.cet6 || {}).forEach((rec) => { if (rec.status === "mastered") mastered += 1; else if (rec.status === "learning") learning += 1; });
      const battles = state.battle ? (state.battle.wins || 0) + (state.battle.losses || 0) + (state.battle.draws || 0) : 0;
      const papers = Object.keys(state.papers || {}).length;
      const grammarDone = Object.values(state.grammar || {}).filter((item) => item.done).length;
      const correctCount = data.events.filter((event) => event.correct).length;

      $("#user-drawer").innerHTML = `
        <button class="drawer-close" data-close-drawer>×</button>
        <div class="drawer-head">
          ${avatarMarkup(user, "drawer-avatar")}
          <div><h2>${escapeHTML(user.display_name || user.username)}</h2><p>@${escapeHTML(user.username)} · ${tierBadge(user.tier)} · ${user.points} 分</p></div>
        </div>
        <div class="drawer-account">
          <div><span>账号</span><b>${escapeHTML(user.username)}</b></div>
          <div><span>昵称</span><b>${escapeHTML(user.display_name || "—")}</b></div>
          <div><span>注册时间</span><b>${fmtDate(user.created_at)}</b></div>
          <div><span>最后活跃</span><b>${fmtTime(user.last_active || user.last_login)}</b></div>
        </div>
        <div class="drawer-stats">
          <div class="drawer-stat"><b>${user.points}</b><span>积分</span></div>
          <div class="drawer-stat"><b>${mastered}</b><span>已掌握词</span></div>
          <div class="drawer-stat"><b>${battles}</b><span>对战场次</span></div>
          <div class="drawer-stat"><b>${papers}</b><span>套卷记录</span></div>
        </div>
        <div class="drawer-section">
          <h3>账号与密码</h3>
          <div class="password-state"><b>密码状态：</b>${escapeHTML(user.password_algo)} 不可逆哈希<br>${escapeHTML(user.password_note)}</div>
          <div class="drawer-actions"><button class="admin-primary" data-reset="${user.id}">重置密码</button></div>
        </div>
        <div class="drawer-section">
          <h3>答题概览</h3>
          <div class="drawer-note">答题 ${data.events.length} 条 · 答对 ${correctCount} 条 · 语法完成 ${grammarDone}/8 课 · 学习中 ${learning} 词</div>
        </div>
        <div class="drawer-section">
          <h3>最近答题数据</h3>
          <table class="drawer-table">
            <thead><tr><th>时间</th><th>类型</th><th>题目</th><th>选择</th><th>结果</th></tr></thead>
            <tbody>${data.events.length ? data.events.map((event) => `
              <tr><td>${fmtTime(event.created_at)}</td><td><span class="kind-pill ${event.kind}">${kindLabel(event.kind, event.detail)}</span></td><td class="question">${escapeHTML(event.question || "—")}</td><td>${escapeHTML(event.selected || "—")}</td><td><span class="result-pill ${event.correct ? "ok" : "bad"}">${event.correct ? "✓" : "✕"}</span></td></tr>`).join("") : `<tr><td colspan="5" class="empty-row">还没有答题记录</td></tr>`}</tbody>
          </table>
        </div>`;
      $("#drawer-layer").classList.remove("is-hidden");
      $$("#user-drawer [data-close-drawer]").forEach((button) => button.addEventListener("click", closeDrawer));
      $$("#user-drawer [data-reset]").forEach((button) => button.addEventListener("click", () => resetPassword(Number(button.dataset.reset))));
    } catch (error) {
      alert(error.message);
    }
  }

  function closeDrawer() {
    $("#drawer-layer").classList.add("is-hidden");
  }

  async function resetPassword(userId) {
    if (!currentDetail) return;
    if (!confirm(`确定重置 ${currentDetail.user.username} 的密码吗？该用户会被强制退出。`)) return;
    try {
      const data = await api(`/api/admin/users/${userId}/reset-password`, { method: "POST", body: "{}" });
      $("#temp-password").textContent = data.temporary_password;
      $("#password-note").textContent = `账号 ${data.username} 的临时密码只显示这一次。请让用户登录后立即修改。`;
      $("#password-modal").classList.remove("is-hidden");
    } catch (error) {
      alert(error.message);
    }
  }

  function exportCSV() {
    const header = ["用户名", "昵称", "积分", "段位", "答题数", "正确率", "注册时间", "最后活跃"];
    const rows = users.map((user) => [
      user.username, user.display_name, user.points, user.tier.name,
      user.answer_count, `${user.accuracy}%`, fmtDate(user.created_at), fmtTime(user.last_active),
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `cet-word-lab-users-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  $$(".admin-nav-item").forEach((button) => button.addEventListener("click", () => setView(button.dataset.adminView)));
  $$("[data-goto]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.goto)));
  $("#user-search").addEventListener("input", (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadUsers(event.target.value.trim()).catch(console.error), 250);
  });
  $("#export-users").addEventListener("click", exportCSV);
  $("#admin-logout").addEventListener("click", async () => {
    try { await api("/api/logout", { method: "POST", body: "{}" }); } catch (error) {}
    location.href = "/login.html";
  });
  $("#admin-change-password").addEventListener("click", () => {
    $("#admin-password-error").textContent = "";
    $("#admin-password-modal").classList.remove("is-hidden");
  });
  $$("[data-close-admin-password]").forEach((button) => button.addEventListener("click", () => $("#admin-password-modal").classList.add("is-hidden")));
  $("#admin-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const current = $("#admin-current-password").value;
    const next = $("#admin-new-password").value;
    const confirm = $("#admin-confirm-password").value;
    const errorEl = $("#admin-password-error");
    errorEl.textContent = "";
    if (next.length < 8) { errorEl.textContent = "新密码至少 8 位"; return; }
    if (next !== confirm) { errorEl.textContent = "两次输入的新密码不一致"; return; }
    try {
      await api("/api/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      $("#admin-password-form").reset();
      $("#admin-password-modal").classList.add("is-hidden");
      alert("管理员密码已更新");
    } catch (error) {
      errorEl.textContent = error.message;
    }
  });
  $$("[data-close-drawer]").forEach((button) => button.addEventListener("click", closeDrawer));
  $$("[data-close-password]").forEach((button) => button.addEventListener("click", () => $("#password-modal").classList.add("is-hidden")));
  $("#copy-password").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#temp-password").textContent); $("#copy-password").textContent = "已复制"; }
    catch (error) { alert($("#temp-password").textContent); }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeDrawer();
      $("#password-modal").classList.add("is-hidden");
    }
  });

  loadAll();
})();
