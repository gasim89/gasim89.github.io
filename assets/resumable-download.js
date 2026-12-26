// تنزيل قابل للاستئناف من موقع المتجر — نسخة موحدة واحدة، دون تغيير ملف APK.
// الأجزاء (4 ميغابايت) تُحفظ في IndexedDB، فيبقى ما نزل بعد انقطاع الشبكة
// أو إغلاق الصفحة، ويُستأنف من الجزء الناقص فقط. كل جزء يُتحقق منه بـSHA-256
// قبل حفظه، والجزء التالف يُعاد جلبه وحده. عند الاكتمال يُجمَّع Blob ويُحفظ
// باسم الملف، فيفتحه مثبّت أندرويد كأي تنزيل عادي.
(function () {
  "use strict";
  var DB = "yazolplus-downloads";

  function idb(mode, fn) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open(DB, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore("chunks"); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        var tx = open.result.transaction("chunks", mode);
        var req = fn(tx.objectStore("chunks"));
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      };
    });
  }
  function sha256Hex(buf) {
    return crypto.subtle.digest("SHA-256", buf).then(function (d) {
      return Array.from(new Uint8Array(d)).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    });
  }
  function fmtMB(n) { return (n / 1048576).toFixed(1).replace(".", "٫") + " ميغابايت"; }

  function bind(el) {
    var manifestUrl = el.getAttribute("data-manifest");
    var status = el.parentElement.querySelector("[data-dl-status]");
    var bar = el.parentElement.querySelector("[data-dl-bar]");
    var running = false, paused = false, controller = null, manifest = null;

    function say(t) { if (status) status.textContent = t; }
    function progress(done, total) {
      if (bar) { bar.hidden = false; bar.value = total ? Math.round(done * 100 / total) : 0; }
      say("تم تنزيل " + fmtMB(done) + " من " + fmtMB(total) +
          " (" + (total ? Math.round(done * 100 / total) : 0) + "٪) — انقطع الاتصال؟ اضغط استئناف وسيكمل من حيث توقف.");
    }

    async function run() {
      if (!manifest) manifest = await (await fetch(manifestUrl)).json();
      var key = manifest.packageName + "-" + manifest.versionCode;
      var plan = manifest.chunks.map(function (_, i) {
        var start = i * manifest.chunkBytes;
        return { index: i, start: start, end: Math.min(start + manifest.chunkBytes, manifest.sizeBytes) - 1 };
      });
      var keys = await idb("readonly", function (s) { return s.getAllKeys(); });
      var have = new Set(keys.filter(function (k) { return String(k).indexOf(key + ":") === 0; })
                             .map(function (k) { return Number(String(k).split(":")[1]); }));
      var done = plan.filter(function (c) { return have.has(c.index); })
                     .reduce(function (n, c) { return n + c.end - c.start + 1; }, 0);
      progress(done, manifest.sizeBytes);

      for (var ci = 0; ci < plan.length; ci++) {
        var chunk = plan[ci];
        if (have.has(chunk.index)) continue;
        if (paused) { say("توقف التنزيل مؤقتاً عند " + fmtMB(done) + " — اضغط استئناف للإكمال من هنا."); return; }
        var ok = false;
        for (var attempt = 0; attempt < 4 && !ok && !paused; attempt++) {
          try {
            controller = new AbortController();
            var res = await fetch(manifest.proxyPath, {
              headers: { Range: "bytes=" + chunk.start + "-" + chunk.end },
              signal: controller.signal
            });
            if (res.status !== 206) throw new Error("range " + res.status);
            var buf = await res.arrayBuffer();
            if (buf.byteLength !== chunk.end - chunk.start + 1) throw new Error("short chunk");
            if (await sha256Hex(buf) !== manifest.chunks[chunk.index]) throw new Error("checksum");
            await idb("readwrite", function (s) { return s.put(new Blob([buf]), key + ":" + chunk.index); });
            done += buf.byteLength; progress(done, manifest.sizeBytes); ok = true;
          } catch (e) {
            if (paused) break;
            if (attempt === 3) throw e;
            await new Promise(function (r) { setTimeout(r, 1500 * (attempt + 1)); });
          }
        }
        if (paused) { say("توقف التنزيل مؤقتاً عند " + fmtMB(done) + " — اضغط استئناف للإكمال من هنا."); return; }
        if (!ok) throw new Error("chunk " + chunk.index);
      }

      var parts = [];
      for (var pi = 0; pi < plan.length; pi++) {
        parts.push(await idb("readonly", function (s) { return s.get(key + ":" + pi); }));
      }
      var blob = new Blob(parts, { type: "application/vnd.android.package-archive" });
      if (blob.size !== manifest.sizeBytes) throw new Error("size mismatch");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = manifest.fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      say("اكتمل التنزيل وتم التحقق من كل جزء — افتح الملف من التنزيلات للتثبيت.");
      el.textContent = "تنزيل";
    }

    el.addEventListener("click", function () {
      if (running && !paused) { // إيقاف مؤقت
        paused = true;
        if (controller) controller.abort();
        el.textContent = "استئناف التنزيل";
        return;
      }
      paused = false; running = true;
      el.textContent = "إيقاف مؤقت";
      run().catch(function () {
        say("انقطع التنزيل — ما نزل محفوظ، اضغط استئناف وسيكمل من حيث توقف دون إعادة من الصفر.");
        el.textContent = "استئناف التنزيل";
      }).finally(function () { running = false; });
    });
  }

  document.querySelectorAll("[data-resumable-download]").forEach(bind);
})();
