(function () {
  var script = document.currentScript;
  if (!script || window.__chatWidgetLoaded) return;
  window.__chatWidgetLoaded = true;

  var base = new URL(script.src).origin;
  var cfg = {
    name: script.dataset.name || "Virtual Assistant",
    color: script.dataset.color || "#0f766e",
    greeting:
      script.dataset.greeting ||
      "Hi! I’m the virtual assistant. Ask me about prices, opening hours or booking.",
    footer:
      script.dataset.footer ||
      "Automated assistant. For emergencies, please call the clinic."
  };

  // Wake the server as soon as the page loads, so the first answer is fast
  try { fetch(base + "/health").catch(function () {}); } catch (e) {}

  function init() {
    var host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483000;";
    document.body.appendChild(host);
    var root = host.attachShadow({ mode: "open" });

    root.innerHTML =
      "<style>" +
      ":host{all:initial}" +
      "*{box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}" +
      ".launcher,.panel{pointer-events:auto}" +
      ".launcher{position:fixed;right:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));width:60px;height:60px;border-radius:50%;border:0;background:" + cfg.color + ";color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 20px rgba(0,0,0,.25)}" +
      ".launcher:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}" +
      ".panel{position:fixed;right:20px;bottom:calc(92px + env(safe-area-inset-bottom,0px));width:370px;height:min(560px,calc(100vh - 120px));background:#fff;color:#0f172a;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden}" +
      ".panel.open{display:flex}" +
      ".head{background:" + cfg.color + ";color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:16px}" +
      ".close{background:transparent;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:0 4px}" +
      ".msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f8fafc}" +
      ".m{max-width:84%;padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}" +
      ".bot{background:#e8edf3;align-self:flex-start;border-bottom-left-radius:4px}" +
      ".user{background:" + cfg.color + ";color:#fff;align-self:flex-end;border-bottom-right-radius:4px}" +
      ".typing{opacity:.7;animation:p 1.2s infinite}" +
      "@keyframes p{50%{opacity:.35}}" +
      "@media (prefers-reduced-motion:reduce){.typing{animation:none}}" +
      ".row{display:flex;gap:8px;padding:10px;border-top:1px solid #e2e8f0;background:#fff}" +
      "input{flex:1;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;font-size:16px;min-width:0}" +
      ".send{border:0;background:" + cfg.color + ";color:#fff;border-radius:10px;padding:0 16px;font-size:15px;font-weight:600;cursor:pointer}" +
      ".send:disabled{opacity:.5;cursor:default}" +
      ".foot{font-size:11.5px;color:#64748b;text-align:center;padding:0 10px 8px;background:#fff}" +
      "@media (max-width:480px){.panel{right:0;left:0;bottom:0;width:100%;height:100%;border-radius:0}.msgs{padding-bottom:12px}}" +
      "</style>" +
      "<button class='launcher' aria-label='Open chat' aria-expanded='false'>" +
      "<svg width='28' height='28' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'/></svg>" +
      "</button>" +
      "<div class='panel' role='dialog' aria-label='Chat'>" +
      "<div class='head'><span class='title'></span><button class='close' aria-label='Close chat'>×</button></div>" +
      "<div class='msgs' aria-live='polite'></div>" +
      "<form class='row'><input type='text' placeholder='Type your question…' aria-label='Your message' maxlength='500' autocomplete='off'><button class='send' type='submit'>Send</button></form>" +
      "<div class='foot'></div>" +
      "</div>";

    var $ = function (s) { return root.querySelector(s); };
    var launcher = $(".launcher"), panel = $(".panel"), msgs = $(".msgs");
    var form = $(".row"), input = $("input"), sendBtn = $(".send");
    $(".title").textContent = cfg.name;
    $(".foot").textContent = cfg.footer;

    var history = [];
    var busy = false;

    function add(role, text) {
      var d = document.createElement("div");
      d.className = "m " + (role === "user" ? "user" : "bot");
      d.textContent = text;
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
      return d;
    }

    function toggle(open) {
      panel.classList.toggle("open", open);
      launcher.setAttribute("aria-expanded", String(open));
      launcher.style.display = open && window.innerWidth <= 480 ? "none" : "flex";
      if (open) input.focus();
    }

    add("bot", cfg.greeting);
    launcher.addEventListener("click", function () { toggle(!panel.classList.contains("open")); });
    $(".close").addEventListener("click", function () { toggle(false); });
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || busy) return;
      input.value = "";
      add("user", text);
      history.push({ role: "user", content: text });
      busy = true;
      sendBtn.disabled = true;

      var typing = add("bot", "…");
      typing.classList.add("typing");
      var wake = setTimeout(function () { typing.textContent = "Waking up, one moment…"; }, 6000);
      var ctl = new AbortController();
      var limit = setTimeout(function () { ctl.abort(); }, 90000);

      try {
        var r = await fetch(base + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
          signal: ctl.signal
        });
        if (!r.ok) throw new Error("HTTP " + r.status);
        var data = await r.json();
        typing.textContent = data.reply;
        history.push({ role: "assistant", content: data.reply });
      } catch (err) {
        typing.textContent = "Sorry, I can’t answer right now. Please call the clinic and the team will help.";
        history.pop();
      } finally {
        typing.classList.remove("typing");
        clearTimeout(wake);
        clearTimeout(limit);
        busy = false;
        sendBtn.disabled = false;
        msgs.scrollTop = msgs.scrollHeight;
        input.focus();
      }
    });
  }

  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
