/* عدد التحميلات ظاهر للزوار (2026-12-16 بأمر صاحب المتجر).
   بيقرأ /downloads.json (من قاعدة بيانات المتجر) ويملى:
   - عداد المجموع الصغير فوق [data-downloads-total]
   - عدد تحميل كل تطبيق على بطاقته [data-downloads-for="packageName"]
   بيحدث براهو كل ١٢٠ ثانية (كان ٣٠ — تقليل طلبات Worker 2026-12-21) بدون رفرش. */
(function () {
  var totalEls = document.querySelectorAll("[data-downloads-total]");
  var perAppEls = document.querySelectorAll("[data-downloads-for]");
  if (!totalEls.length && !perAppEls.length) return;
  var nf = new Intl.NumberFormat("ar-EG");
  async function refresh() {
    try {
      var r = await fetch("https://store.yazolplus.workers.dev/downloads.json");
      if (!r.ok) return;
      var d = await r.json();
      totalEls.forEach(function (el) {
        var b = el.querySelector("b") || el;
        b.textContent = nf.format(d.total || 0);
        el.hidden = false;
      });
      perAppEls.forEach(function (el) {
        var n = (d.apps || {})[el.getAttribute("data-downloads-for")];
        if (typeof n !== "number") return;
        el.textContent = "⬇ " + nf.format(n) + " تحميل";
        el.hidden = false;
      });
    } catch (e) { /* العداد ما يوقع الصفحة */ }
  }
  refresh();
  setInterval(function () { if (!document.hidden) refresh(); }, 120000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refresh();
  });
})();
