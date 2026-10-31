/* Session gate for the main app. The server serves this file; opening
 * index.html directly from disk will intentionally show a connection notice. */
(() => {
  "use strict";
  document.body.classList.add("is-auth-pending");

  window.CET_AUTH_READY = fetch("/api/me", {
    credentials: "same-origin",
    cache: "no-store",
  })
    .then(async (response) => {
      if (response.status === 401) {
        location.replace("/login.html");
        return { user: null };
      }
      if (!response.ok) throw new Error("bad response");
      const data = await response.json();
      if (!data.user) {
        location.replace("/login.html");
        return { user: null };
      }
      return data;
    })
    .catch(() => {
      const notice = document.createElement("div");
      notice.className = "auth-connection-note";
      notice.innerHTML = `
        <div>
          <b>需要启动服务器</b>
          <p>请双击 <code>启动网站.bat</code>，或运行 <code>python server.py</code>，然后访问 http://127.0.0.1:8000。</p>
        </div>`;
      document.body.appendChild(notice);
      return { user: null };
    });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
})();
