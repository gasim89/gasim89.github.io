/* عدّاد زيارات صغير مباشر في أعلى الموقع (2026-12-16 بأمر صاحب المتجر).
   بيقرأ /visits.json كل ٦٠ ثانية (كان ٥ — تقليل طلبات Worker 2026-12-21)، ودوسة عليه بتوري تفاصيل البلدان. */
(function () {
  var pill = document.getElementById("visits-pill");
  if (!pill) return;
  var numEl = pill.querySelector("b");
  var drop = document.createElement("div");
  drop.className = "visits-drop";
  drop.hidden = true;
  pill.appendChild(drop);
  var nf = new Intl.NumberFormat("ar-EG");
  var regionNames = null;
  try { regionNames = new Intl.DisplayNames(["ar"], { type: "region" }); } catch (e) {}
  function countryName(code) {
    if (!code || code === "??" || code === "T1") return "غير معروف";
    try { return regionNames ? regionNames.of(code) : code; } catch (e) { return code; }
  }
  function flag(code) {
    if (!/^[A-Z]{2}$/.test(code || "")) return "🌐";
    return String.fromCodePoint.apply(null, code.split("").map(function (c) {
      return 0x1F1E6 + c.charCodeAt(0) - 65;
    }));
  }
  var last = null, lastData = null;
  function renderDrop() {
    if (!lastData) { drop.innerHTML = "<p>بنحمّل…</p>"; return; }
    var countries = Object.entries(lastData.today_countries || {})
      .sort(function (a, b) { return b[1] - a[1]; });
    var total = countries.reduce(function (s, e) { return s + e[1]; }, 0) || 1;
    var yesterday = lastData.days[1] ? lastData.days[1].views : 0;
    drop.innerHTML = "<h3>زيارات اليوم حسب البلد</h3>" +
      countries.map(function (e) {
        return '<div class="visits-row"><span>' + flag(e[0]) + " " + countryName(e[0]) +
          '</span><b>' + nf.format(e[1]) + "</b><small>" +
          nf.format(Math.round(e[1] / total * 100)) + "٪</small></div>";
      }).join("") +
      '<p class="visits-foot">أمس: ' + nf.format(yesterday) + " زيارة</p>";
  }
  pill.addEventListener("click", function (ev) {
    ev.stopPropagation();
    drop.hidden = !drop.hidden;
    if (!drop.hidden) renderDrop();
  });
  document.addEventListener("click", function () { drop.hidden = true; });
  var firstLoad = true;
  async function refresh() {
    try {
      // أول تحميل: الصفحات الثابتة ما بتمر بالـWorker هسي (أصول مباشرة)،
      // فبنعدّ الزيارة هنا مرة واحدة. صفحات التطبيق الديناميكية اتعدّت
      // في الـWorker ذاتو فما بنعدّها تاني. بعدها قراءة عادية قابلة للكاش.
      var path = location.pathname;
      var isStaticPage = path === "/" || path === "/index.html" || path === "/yazol.html" || path === "/khat-aldahaba" || path === "/khat-aldahaba.html";
      var url = (firstLoad && isStaticPage)
        ? "https://store.yazolplus.workers.dev/visits.json?count=1&page=" + encodeURIComponent(path)
        : "https://store.yazolplus.workers.dev/visits.json";
      firstLoad = false;
      var r = await fetch(url);
      if (!r.ok) return;
      var d = await r.json();
      lastData = d;
      var today = d.days[0].views;
      numEl.textContent = nf.format(today);
      if (last !== null && today > last) {
        pill.classList.add("bump");
        setTimeout(function () { pill.classList.remove("bump"); }, 400);
      }
      last = today;
      if (!drop.hidden) renderDrop();
    } catch (e) { /* العداد ما يوقع الصفحة */ }
  }
  refresh();
  setInterval(function () { if (!document.hidden) refresh(); }, 60000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refresh();
  });
})();
