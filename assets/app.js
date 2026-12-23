(function () {
  "use strict";
  var root = document.body.getAttribute("data-root") || "./";

  // Open every <details> that contains the hash target, so deep links land on visible content.
  function openTarget() {
    if (!location.hash) return;
    var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    var node = el;
    while (node) { if (node.tagName === "DETAILS") node.open = true; node = node.parentElement; }
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ block: "start" });
  }
  window.addEventListener("hashchange", openTarget);
  openTarget();

  // Expand / collapse all.
  document.querySelectorAll("[data-toggle-all]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("data-toggle-all") === "open";
      document.querySelectorAll("details").forEach(function (d) { d.open = open; });
    });
  });

  // Search over the prebuilt index.
  var box = document.getElementById("search-box");
  var list = document.getElementById("search-results");
  if (!box || !list) return;
  var index = null, remote = false;
  var inline = document.getElementById("search-data");
  if (inline) { try { index = JSON.parse(inline.textContent); } catch (e) { index = null; } }
  function load(cb) {
    if (index) return cb(index);
    // No inline index on this page: fetch search.json (local builds); on the published, encrypted
    // site there is none, so Enter hands the query to the index page, which carries the index inline.
    fetch(root + "search.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { index = j; cb(j); })
      .catch(function () { remote = true; list.innerHTML = '<li class="where">Press Enter to search from the index page</li>'; list.hidden = false; });
  }
  function query() { return box.value.trim().toLowerCase(); }
  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function snippet(text, terms) {
    var low = text.toLowerCase(), pos = -1;
    for (var i = 0; i < terms.length; i++) { pos = low.indexOf(terms[i]); if (pos >= 0) break; }
    var start = Math.max(0, pos - 70), end = Math.min(text.length, (pos < 0 ? 0 : pos) + 130);
    var s = (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
    s = esc(s);
    terms.forEach(function (t) { if (t) s = s.replace(new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); });
    return s;
  }
  function run() {
    var q = query();
    if (q.length < 2) { list.hidden = true; list.innerHTML = ""; return; }
    var terms = q.split(/\s+/).filter(Boolean);
    load(function (idx) {
      var hits = idx.map(function (rec) {
        var hay = (rec.campaign + " " + rec.section + " " + rec.text).toLowerCase();
        var ok = terms.every(function (t) { return hay.indexOf(t) >= 0; });
        if (!ok) return null;
        var score = terms.reduce(function (s, t) { return s + (rec.section.toLowerCase().indexOf(t) >= 0 ? 3 : 0) + (rec.campaign.toLowerCase().indexOf(t) >= 0 ? 2 : 0) + 1; }, 0);
        return { rec: rec, score: score };
      }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 25);
      list.innerHTML = hits.length ? hits.map(function (h) {
        return '<li><a href="' + root + h.rec.url + '"><div class="where">' + esc(h.rec.campaign) + " · " + esc(h.rec.section) + '</div><div class="snip">' + snippet(h.rec.text, terms) + "</div></a></li>";
      }).join("") : '<li class="where">No matches</li>';
      list.hidden = false;
    });
  }
  box.addEventListener("input", run);
  box.addEventListener("focus", run);
  box.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && remote && query().length >= 2) location.href = root + "index.html?q=" + encodeURIComponent(box.value.trim());
  });
  // Query handed over by a report page (?q=...): fill the box and search.
  var handed = new URLSearchParams(location.search).get("q");
  if (handed && index) { box.value = handed; run(); box.focus(); }
  document.addEventListener("click", function (e) { if (!e.target.closest(".search")) list.hidden = true; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") list.hidden = true; if (e.key === "/" && document.activeElement !== box && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); box.focus(); } });

  // Clip lightbox: click a frame to enlarge its video (same source, so no second decrypt). Esc or a click outside closes.
  // Delegated since 2026-12-19, so cards a widget adds after load (any `.vid .frame` with a <video>) enlarge too.
  var lb = null, lv = null;
  function hide() { lb.hidden = true; lv.pause(); lv.removeAttribute("src"); lv.load(); }
  function lightbox() {
    if (lb) return;
    lb = document.createElement("div"); lb.id = "lightbox"; lb.hidden = true;
    lb.innerHTML = '<div class="bar"><b id="lb-name"></b><span id="lb-sub"></span><button type="button" id="lb-close">Close</button></div><div class="stage"><video controls autoplay loop muted playsinline></video></div>';
    document.body.appendChild(lb);
    lv = lb.querySelector("video");
    document.getElementById("lb-close").addEventListener("click", hide);
    lb.addEventListener("click", function (e) { if (e.target === lb || e.target.classList.contains("stage")) hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !lb.hidden) hide(); });
  }
  document.addEventListener("click", function (e) {
    var fr = e.target.closest ? e.target.closest(".vid .frame") : null; if (!fr) return;
    var v = fr.querySelector("video"); if (!v) return;
    var src = v.currentSrc || v.getAttribute("src"); if (!src) return;
    if (e.target === v && e.offsetY > v.clientHeight - 40) return;  // the native controls strip stays usable
    e.preventDefault(); lightbox(); lv.src = src; lv.currentTime = v.currentTime || 0;
    document.getElementById("lb-name").textContent = fr.getAttribute("data-name") || "";
    document.getElementById("lb-sub").textContent = fr.getAttribute("data-sub") || "";
    lb.hidden = false; lv.play().catch(function () {});
  });
})();

/* Plain video grids (`@videos`, 2026-12-19). The HTML works alone: every <video> has its file, its poster, native controls
   and preload="none", so nothing but the posters is fetched at load. This script adds three things: a card plays (muted,
   looping) while it is in view and pauses when it leaves; the filter buttons all / success / failure hide the other cards;
   the camera switch swaps every card that has a second file (data-wrist) to it and back (data-main). */
(function () {
  "use strict";
  var sets = Array.prototype.slice.call(document.querySelectorAll("[data-vset]"));
  if (!sets.length) return;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var io = null;
  if ("IntersectionObserver" in window && !still) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) v.play().catch(function () {});
        else if (!v.paused) v.pause();
      });
    }, { threshold: 0.25 });
  }
  function press(btn, attr) {
    Array.prototype.forEach.call(btn.parentElement.querySelectorAll("[" + attr + "]"), function (b) {
      var on = b === btn; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  sets.forEach(function (set) {
    var cards = Array.prototype.slice.call(set.querySelectorAll(".vcard"));
    var vids = Array.prototype.slice.call(set.querySelectorAll(".vcard video"));
    if (io) vids.forEach(function (v) { io.observe(v); });
    var bar = set.querySelector(".vbar"); if (bar) bar.hidden = false;
    Array.prototype.forEach.call(set.querySelectorAll("[data-vfilter]"), function (btn) {
      btn.addEventListener("click", function () {
        var want = btn.getAttribute("data-vfilter");
        cards.forEach(function (c) { c.hidden = want !== "all" && c.getAttribute("data-outcome") !== want; });
        Array.prototype.forEach.call(set.querySelectorAll(".vsec"), function (sec) { sec.hidden = !sec.querySelector(".vcard:not([hidden])"); });
        press(btn, "data-vfilter");
      });
    });
    Array.prototype.forEach.call(set.querySelectorAll("[data-vcam]"), function (btn) {
      btn.addEventListener("click", function () {
        var wrist = btn.getAttribute("data-vcam") === "wrist";
        vids.forEach(function (v) {
          var want = (wrist && v.getAttribute("data-wrist")) || v.getAttribute("data-main");
          if (!want || v.getAttribute("src") === want) return;
          var playing = !v.paused;
          v.setAttribute("src", want);            // preload="none": the new file is fetched only if the card plays
          if (playing) v.play().catch(function () {});
        });
        set.setAttribute("data-camera", wrist ? "wrist" : "main");
        press(btn, "data-vcam");
      });
    });
  });
})();
