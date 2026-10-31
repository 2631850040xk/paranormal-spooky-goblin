(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const USERNAME_RE = /^[A-Za-z0-9]{3,24}$/;
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  let mode = "login";
  let busy = false;

  function setMode(next) {
    mode = next;
    $$(".auth-tab").forEach((tab) => tab.classList.toggle("is-active", tab.dataset.authTab === mode));
    $$(".register-only").forEach((field) => field.classList.toggle("is-hidden", mode !== "register"));
    $("#auth-eyebrow").textContent = mode === "login" ? "WELCOME BACK" : "JOIN THE LAB";
    $("#auth-title").textContent = mode === "login" ? "继续今天的学习" : "创建你的学习账号";
    $("#auth-subtitle").textContent = mode === "login"
      ? "账号数据保存在本机服务器，登录后继续积累积分。"
      : "注册后，积分、答题记录和学习进度会同步到管理后台。";
    $("#auth-submit").innerHTML = `${mode === "login" ? "登录" : "注册并登录"} <span>→</span>`;
    $("#auth-password").autocomplete = mode === "login" ? "current-password" : "new-password";
    $("#auth-note").innerHTML = mode === "login"
      ? '还没有账号？<button type="button" data-switch-auth="register">创建一个</button>'
      : '已经有账号？<button type="button" data-switch-auth="login">直接登录</button>';
    $("#auth-error").textContent = "";
    bindSwitchButtons();
  }

  function bindSwitchButtons() {
    $$("[data-switch-auth]").forEach((button) => {
      button.onclick = () => setMode(button.dataset.switchAuth);
    });
  }

  function showError(message) {
    $("#auth-error").textContent = message;
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const username = $("#auth-username").value.trim();
    const password = $("#auth-password").value;
    const displayName = $("#auth-display").value.trim();
    const confirm = $("#auth-confirm").value;

    if (!username) return showError("请输入用户名");
    if (mode === "register" && !USERNAME_RE.test(username)) {
      return showError("用户名需为 3–24 位字母或数字。");
    }
    if (password.length < 8) return showError("密码至少 8 位");
    if (mode === "register" && password !== confirm) return showError("两次输入的密码不一致");

    busy = true;
    $("#auth-submit").disabled = true;
    showError("");
    try {
      const response = await fetch(mode === "login" ? "/api/login" : "/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          username,
          password,
          display_name: displayName || username,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showError(data.error || "操作失败，请稍后再试");
        return;
      }
      location.href = data.user?.role === "admin" ? "/admin.html" : "/index.html";
    } catch (error) {
      showError("无法连接服务器。请确认已运行 python server.py");
    } finally {
      busy = false;
      $("#auth-submit").disabled = false;
    }
  }

  $$(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.authTab));
  });
  $("#auth-form").addEventListener("submit", submit);
  $("#show-password").addEventListener("click", () => {
    const input = $("#auth-password");
    const visible = input.type === "text";
    input.type = visible ? "password" : "text";
    $("#show-password").textContent = visible ? "显示" : "隐藏";
  });
  $("#auth-username").addEventListener("input", () => {
    if (mode !== "register") return;
    const input = $("#auth-username");
    const cleaned = input.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 24);
    if (cleaned !== input.value) {
      input.value = cleaned;
      showError("用户名需为 3–24 位字母或数字。");
    }
  });
  bindSwitchButtons();
  setMode("login");

  const LONDON_PHOTOS = [
    { file: "bigben.jpg", name: "大本钟", credit: "Pho Tomass / Pexels" },
    { file: "londoneye.jpg", name: "伦敦眼", credit: "Sami Abdullah / Pexels" },
    { file: "thames.jpg", name: "泰晤士河与桥", credit: "Austin Caley / Pexels" },
  ];
  LONDON_PHOTOS.forEach((photo) => { const preload = new Image(); preload.src = photo.file; });
  let photoIndex = 0;
  setInterval(() => {
    photoIndex = (photoIndex + 1) % LONDON_PHOTOS.length;
    const photo = LONDON_PHOTOS[photoIndex];
    const image = document.querySelector("#login-bg");
    const label = document.querySelector("#login-photo-label");
    if (image) {
      image.style.opacity = "0";
      setTimeout(() => { image.src = photo.file; image.style.opacity = "1"; }, 220);
    }
    if (label) label.textContent = `背景 ${photoIndex + 1}/${LONDON_PHOTOS.length} · ${photo.name} · ${photo.credit}`;
  }, 10000);

})();
