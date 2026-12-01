// The dot before Status in the footer: the worst current state from the status worker, grey until known
// (and when the data is more than 30 minutes old). The worker's address is data_url in data/status.json.
(function () {
  "use strict";
  var dot = document.querySelector(".foot-status .status-dot");
  if (!dot) return;
  var RANK = { ok: 0, degraded: 1, down: 2 };
  fetch("/data/status.json")
    .then(function (res) { return res.json(); })
    .then(function (config) {
      return fetch(config.data_url + "?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" });
    })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data || Date.now() - new Date(data.checkedAt).getTime() > 30 * 60 * 1000) return;
      var worst = "ok";
      Object.keys(data.services || {}).forEach(function (id) {
        var s = data.services[id].status;
        if (RANK[s] > RANK[worst]) worst = s;
      });
      dot.className = "status-dot status-" + worst;
    })
    .catch(function () {});
})();
