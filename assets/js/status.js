// The status page (/status/). Builds a row per service from data/status.json, fills them in from
// status.json served by the status worker (worker/, Cloudflare), and refreshes every minute.
(function () {
  "use strict";

  var DAYS = 90;
  var STALE_MS = 30 * 60 * 1000;
  var RANK = { unknown: -1, ok: 0, degraded: 1, down: 2 };
  var LEGEND = { ok: "Operational", degraded: "Degraded", down: "Outage", unknown: "No data" };
  var T = {
    all_ok: "All systems operational",
    some_degraded: "Some systems are degraded",
    some_down: "There is an outage",
    unavailable: "Status can't be fetched right now",
    stale: "Status hasn't been updated since {time}",
    checked: "Last checked {time}",
    uptime: "{pct} % uptime",
    no_incidents: "No incidents in the last 14 days.",
    ongoing: "ongoing",
  };
  var LOCALE = "en-GB";
  var TZ = "Europe/Copenhagen";

  var timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  var dateFmt = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", timeZone: TZ });
  var dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ });
  var dayKeyFmt = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

  var config = null;
  var names = {};

  function initTheme() {
    var btn = document.getElementById("themetog");
    if (!btn) return;
    function apply(t) {
      document.documentElement.setAttribute("data-theme", t);
      try { localStorage.setItem("thk-theme", t); } catch (e) {}
      btn.textContent = t === "dark" ? "☀" : "☾";
    }
    apply(document.documentElement.getAttribute("data-theme") || "light");
    btn.addEventListener("click", function () {
      apply(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
  }

  function when(iso) {
    var d = new Date(iso);
    return dayKeyFmt.format(d) === dayKeyFmt.format(new Date()) ? timeFmt.format(d) : dateTimeFmt.format(d);
  }

  function setDot(e, status) {
    e.className = "status-dot status-" + status;
  }

  /** The last 90 Danish days, oldest first, as YYYY-MM-DD with a Date for labels. */
  function lastDays() {
    var out = [];
    var now = Date.now();
    for (var i = DAYS - 1; i >= 0; i--) {
      var d = new Date(now - i * 86400000);
      out.push({ key: dayKeyFmt.format(d), date: d });
    }
    return out;
  }

  function dayStatus(count) {
    if (!count || !count[0]) return "unknown";
    if (count[2] > 0) return "down";
    if (count[1] > 0) return "degraded";
    return "ok";
  }

  function buildRows() {
    var list = document.getElementById("status-list");
    list.textContent = "";
    config.services.forEach(function (s) {
      names[s.id] = s.name;
      var row = el("li", "status-row");
      row.setAttribute("data-service", s.id);
      var dot = el("span", "status-dot status-unknown");
      dot.setAttribute("aria-hidden", "true");
      var name = el("span", "status-name");
      var link = el("a", null, s.name);
      link.href = s.url;
      name.appendChild(link);
      name.appendChild(el("span", "status-desc", s.description));
      var bars = el("div", "status-bars");
      bars.setAttribute("aria-hidden", "true");
      var scale = el("div", "status-scale");
      scale.appendChild(el("span", null, "90 days ago"));
      scale.appendChild(el("span", "status-uptime"));
      scale.appendChild(el("span", null, "Today"));
      row.appendChild(dot);
      row.appendChild(name);
      row.appendChild(el("span", "status-label", LEGEND.unknown));
      row.appendChild(bars);
      row.appendChild(scale);
      list.appendChild(row);
    });
  }

  function renderRow(row, id, data, days) {
    var svc = data.services[id];
    var status = svc ? svc.status : "unknown";
    setDot(row.querySelector(".status-dot"), status);
    row.querySelector(".status-label").textContent = LEGEND[status];
    row.setAttribute("data-status", status);

    var bars = row.querySelector(".status-bars");
    bars.textContent = "";
    var total = 0, good = 0;
    days.forEach(function (day) {
      var count = (data.days[day.key] || {})[id];
      var s = dayStatus(count);
      if (count) { total += count[0]; good += count[0] - count[2]; }
      var bar = el("span", "status-bar status-" + s);
      bar.title = dateFmt.format(day.date) + ": " + LEGEND[s];
      bars.appendChild(bar);
    });
    var pct = total ? Math.floor((good / total) * 10000) / 100 : null;
    row.querySelector(".status-uptime").textContent =
      pct === null ? "" : T.uptime.replace("{pct}", pct.toLocaleString(LOCALE, { maximumFractionDigits: 2 }));
    return status;
  }

  function renderIncidents(data) {
    var list = document.getElementById("status-incidents");
    list.textContent = "";
    var items = (data.incidents || []).filter(function (x) { return names[x.id]; });
    if (!items.length) {
      list.appendChild(el("li", "status-incident-empty", T.no_incidents));
      return;
    }
    items.forEach(function (x) {
      var li = el("li", "status-incident");
      var dot = el("span");
      setDot(dot, x.status);
      li.appendChild(dot);
      li.appendChild(el("strong", null, names[x.id] + " · " + LEGEND[x.status]));
      li.appendChild(el("span", "status-incident-time", when(x.start) + " – " + (x.end ? when(x.end) : T.ongoing)));
      list.appendChild(li);
    });
  }

  function setBanner(kind, title, meta) {
    document.getElementById("status-banner").className = "status-banner status-banner-" + kind;
    document.getElementById("status-banner-title").textContent = title;
    document.getElementById("status-banner-meta").textContent = meta || "";
  }

  function render(data) {
    var days = lastDays();
    var worst = "unknown";
    document.querySelectorAll(".status-row[data-service]").forEach(function (row) {
      var s = renderRow(row, row.getAttribute("data-service"), data, days);
      if (RANK[s] > RANK[worst]) worst = s;
    });
    renderIncidents(data);

    if (Date.now() - new Date(data.checkedAt).getTime() > STALE_MS) {
      setBanner("unknown", T.stale.replace("{time}", when(data.checkedAt)));
      return;
    }
    var title = worst === "down" ? T.some_down : worst === "degraded" ? T.some_degraded : worst === "ok" ? T.all_ok : T.unavailable;
    setBanner(worst === "unknown" ? "unknown" : worst, title, T.checked.replace("{time}", when(data.checkedAt)));
  }

  function load() {
    // The worker allows a minute of caching; a new query string every minute gets a fresh copy.
    fetch(config.data_url + "?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error(res.status);
        return res.json();
      })
      .then(render)
      .catch(function () {
        setBanner("unknown", T.unavailable);
      });
  }

  initTheme();
  fetch("/data/status.json")
    .then(function (res) { return res.json(); })
    .then(function (c) {
      config = c;
      buildRows();
      load();
      setInterval(load, 60 * 1000);
    })
    .catch(function () {
      setBanner("unknown", T.unavailable);
    });
})();
