// Click and section tracking for Umami (pageviews are tracked by Umami itself).
// Reports only on ahsentahir.github.io: the Umami tag's data-domains drops everything else.
(function () {
  "use strict";

  // How long a section must hold the middle of the screen to count as read.
  var READ_MS = 5000;

  // Umami's script loads on its own schedule, so hold events until it is ready (up to ~15 s).
  var queue = [];
  var tries = 0;

  function ready() {
    return window.umami && typeof window.umami.track === "function";
  }

  function flush() {
    if (ready()) {
      while (queue.length) {
        var e = queue.shift();
        window.umami.track(e[0], e[1]);
      }
    } else if (++tries < 30) {
      setTimeout(flush, 500);
    }
  }

  function track(event, data) {
    if (ready() && !queue.length) {
      window.umami.track(event, data);
      return;
    }
    if (queue.length >= 50) return; // Umami blocked (e.g. an ad blocker): stop collecting
    queue.push([event, data]);
    if (queue.length === 1) flush();
  }

  function clean(text, max) {
    return (text || "").trim().replace(/\s+/g, " ").slice(0, max || 80);
  }

  // Sections are the <h2> headings inside <main>; text above the first one is "intro".
  var main = document.querySelector("main");
  var headings = main ? Array.prototype.slice.call(main.querySelectorAll("h2")) : [];

  function sectionOf(el) {
    if (el.closest("header")) return "navbar";
    if (el.closest("aside")) return "sidebar";
    if (el.closest("footer")) return "footer";
    if (!main || !main.contains(el)) return "page";
    var name = "intro";
    for (var i = 0; i < headings.length; i++) {
      // Node.DOCUMENT_POSITION_FOLLOWING: el comes after this heading.
      if (headings[i].compareDocumentPosition(el) & 4) name = clean(headings[i].textContent, 50);
    }
    return name;
  }

  // The entry a click landed in: a publication, project or CV line.
  function itemOf(el) {
    var entry = el.closest(".pub, .project, .cv-entry");
    if (!entry) return "";
    var title = entry.querySelector(".pub-title, h3, .role");
    return clean(title ? title.textContent : "");
  }

  function linkEvent(href) {
    if (href.indexOf("mailto:") === 0) return "email";
    if (href.indexOf("drive.google.com") !== -1 || /\.pdf$/i.test(href)) return "cv-download";
    if (/\.bib$/i.test(href)) return "bibtex";
    if (href.indexOf("arxiv.org") !== -1) return "paper";
    if (href.indexOf("scholar.google") !== -1) return "scholar";
    if (href.indexOf("linkedin.com") !== -1) return "linkedin";
    if (href.indexOf("github.com") !== -1) return "github";
    if (href.indexOf("youtube.com") !== -1) return "youtube";
    if (/^(https?:)?\/\//.test(href) && href.indexOf("ahsentahir.github.io") === -1) return "outbound";
    return "page-link";
  }

  function describe(target) {
    var data = { section: sectionOf(target) };
    var item = itemOf(target);
    if (item) data.item = item;

    var link = target.closest("a[href]");
    if (link) {
      var href = link.getAttribute("href") || "";
      var img = link.querySelector("img");
      data.label = clean(
        link.getAttribute("aria-label") || link.textContent || (img && img.getAttribute("alt")) || href
      );
      data.href = href;
      return { event: linkEvent(href), data: data };
    }

    var button = target.closest("button, [role='button'], summary");
    if (button) {
      data.label = clean(button.getAttribute("aria-label") || button.textContent) || "button";
      return { event: "button", data: data };
    }

    // Not a link or a button: shows where people expected something to happen.
    var label = clean(target.getAttribute("alt") || target.getAttribute("aria-label") || target.textContent);
    if (!label) return null; // blank space
    data.label = label;
    data.element = target.tagName.toLowerCase();
    return { event: "click", data: data };
  }

  // Capture phase, so nothing on the page can stop a click before it is counted.
  document.addEventListener(
    "click",
    function (e) {
      var target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      var found = describe(target);
      if (found) track(found.event, found.data);
    },
    true
  );

  // "section-view" when a section first holds the middle of the screen,
  // "section-read" once it has held it for READ_MS. Each fires once per page view.
  if (!main) return;
  var seen = {};
  var read = {};
  var current = null;
  var timer = null;

  function sectionAtMiddle() {
    var line = window.innerHeight / 2;
    var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    // At the very bottom the last headings may never reach the middle, so use the bottom edge.
    if (atBottom) line = window.innerHeight;
    var name = "intro";
    for (var i = 0; i < headings.length; i++) {
      if (headings[i].getBoundingClientRect().top <= line) name = clean(headings[i].textContent, 50);
    }
    return name;
  }

  function update() {
    var name = sectionAtMiddle();
    if (name === current) return;
    current = name;
    clearTimeout(timer);
    if (!seen[name]) {
      seen[name] = true;
      track("section-view", { section: name });
    }
    if (!read[name]) {
      timer = setTimeout(function () {
        read[name] = true;
        track("section-read", { section: name });
      }, READ_MS);
    }
  }

  var queued = false;
  function onScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      update();
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  // Umami loads asynchronously; give it a moment before the first section is reported.
  window.addEventListener("load", function () {
    setTimeout(update, 500);
  });
})();
