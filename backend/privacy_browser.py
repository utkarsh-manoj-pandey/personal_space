"""
Native Privacy Browser
======================
A real, hardened Chromium browser embedded in the workstation.

Why native: arbitrary websites refuse to be framed (X-Frame-Options / CSP frame-ancestors), so an
<iframe> "browser" can never work. Instead each tab is a genuine QWebEngineView living in an
*off-the-record* QWebEngineProfile, overlaid exactly on top of the HTML viewport area. The HTML UI
(toolbar, tabs, shield panel) drives it through the QWebChannel bridge and receives state through
the ``event`` signal.

Protections (all toggleable from the UI / Settings):
  * Off-the-record profile: no disk cache, cookies or history survive the session; one-click "burn".
  * Tracker & ad blocking via a request interceptor (built-in list + user blocklist from browser.db).
  * HTTPS-Only mode: plain-http navigations are upgraded.
  * Global Privacy Control + Do-Not-Track headers.
  * Third-party cookie blocking (cookie filter).
  * WebRTC restricted to public interfaces (no local-IP leak), WebGL optional.
  * Fingerprint hardening script (hardware concurrency, device memory, battery, plugins, canvas noise).
  * Uniform User-Agent / Accept-Language profiles.
  * Popups blocked unless user-initiated, all permission prompts (camera, mic, location...) denied.
"""

import os
import json
import time
import base64
import logging
import urllib.parse
from typing import Any, Dict, List, Optional

from PySide6.QtCore import QObject, Signal, QUrl, QPoint, QBuffer, QByteArray, QIODevice, Qt, QTimer
from PySide6.QtWidgets import QWidget, QStackedLayout
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import (
    QWebEngineProfile, QWebEnginePage, QWebEngineSettings, QWebEngineUrlRequestInterceptor,
    QWebEngineUrlRequestInfo, QWebEngineScript,
)

logger = logging.getLogger("PrivacyBrowser")

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))

# Curated blocklist of major advertising, analytics, fingerprinting and social-tracking hosts.
TRACKER_DOMAINS = {
    # Google ads / analytics
    "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com",
    "googletagmanager.com", "googletagservices.com", "adservice.google.com", "pagead2.googlesyndication.com",
    "imasdk.googleapis.com", "app-measurement.com", "firebaselogging-pa.googleapis.com",
    # Meta / social
    "connect.facebook.net", "pixel.facebook.com", "an.facebook.com", "graph.instagram.com",
    "ads-twitter.com", "analytics.twitter.com", "static.ads-twitter.com", "ads.linkedin.com",
    "px.ads.linkedin.com", "snap.licdn.com", "analytics.tiktok.com", "ads.tiktok.com", "ct.pinterest.com",
    "sc-static.net", "tr.snapchat.com", "ads.reddit.com", "events.redditmedia.com", "alb.reddit.com",
    # Microsoft / Amazon / Yahoo
    "bat.bing.com", "clarity.ms", "c.clarity.ms", "ads.yahoo.com", "analytics.yahoo.com", "sp.analytics.yahoo.com",
    "amazon-adsystem.com", "aax.amazon-adsystem.com", "assoc-amazon.com",
    # Ad exchanges / SSPs / DSPs
    "adnxs.com", "adsrvr.org", "criteo.com", "criteo.net", "rubiconproject.com", "pubmatic.com", "openx.net",
    "casalemedia.com", "indexww.com", "33across.com", "sharethrough.com", "smartadserver.com", "teads.tv",
    "taboola.com", "outbrain.com", "revcontent.com", "mgid.com", "zemanta.com", "yieldmo.com", "triplelift.com",
    "adform.net", "adition.com", "bidswitch.net", "contextweb.com", "lijit.com", "sovrn.com", "media.net",
    "spotxchange.com", "spotx.tv", "springserve.com", "smaato.net", "inmobi.com", "applovin.com", "unityads.unity3d.com",
    "adcolony.com", "vungle.com", "chartboost.com", "moatads.com", "doubleverify.com", "adsafeprotected.com",
    "serving-sys.com", "flashtalking.com", "innovid.com", "quantserve.com", "quantcount.com", "scorecardresearch.com",
    "imrworldwide.com", "exelator.com", "bluekai.com", "demdex.net", "everesttech.net", "krxd.net", "rlcdn.com",
    "tapad.com", "agkn.com", "crwdcntrl.net", "eyeota.net", "liveramp.com", "pippio.com", "id5-sync.com",
    "adroll.com", "perfectaudience.com", "rfihub.com", "turn.com", "mathtag.com", "simpli.fi", "stackadapt.com",
    "zedo.com", "popads.net", "propellerads.com", "popcash.net", "exoclick.com", "trafficjunky.net", "juicyads.com",
    "adsterra.com", "hilltopads.net", "admaven.com", "onclickads.net", "revenuehits.com",
    # Product analytics / session replay
    "hotjar.com", "hotjar.io", "mouseflow.com", "fullstory.com", "crazyegg.com", "luckyorange.com", "inspectlet.com",
    "smartlook.com", "logrocket.com", "logrocket.io", "mixpanel.com", "amplitude.com", "segment.io", "segment.com",
    "heapanalytics.com", "kissmetrics.com", "optimizely.com", "newrelic.com", "nr-data.net", "bugsnag.com",
    "sentry-cdn.com", "chartbeat.com", "chartbeat.net", "parsely.com", "statcounter.com", "histats.com",
    "clicky.com", "woopra.com", "matomo.cloud", "piwik.pro", "yandex.ru/metrika", "mc.yandex.ru", "top-fwz1.mail.ru",
    "branch.io", "app.link", "appsflyer.com", "adjust.com", "kochava.com", "singular.net", "braze.com",
    "onesignal.com", "pushwoosh.com", "pushcrew.com", "sumo.com", "addthis.com", "sharethis.com", "addtoany.com",
    # Consent / tag managers that phone home
    "tealiumiq.com", "tiqcdn.com", "ensighten.com", "qualtrics.com", "kampyle.com",
    # Fingerprinting vendors
    "fingerprintjs.com", "fpjs.io", "iovation.com", "threatmetrix.com", "online-metrix.net", "deviceatlas.com",
}

USER_AGENTS = {
    # A UA that matches the real engine (Chromium) avoids bot challenges and is a *less* unique fingerprint.
    "Firefox (Windows)": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0",
    "Firefox (Linux)": "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0",
    "Chrome (Windows)": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Safari (macOS)": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
    "Mobile (Android)": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
}

SEARCH_ENGINES = {
    "DuckDuckGo": "https://duckduckgo.com/?q={q}",
    "Brave Search": "https://search.brave.com/search?q={q}",
    "Startpage": "https://www.startpage.com/sp/search?query={q}",
    "Mojeek": "https://www.mojeek.com/search?q={q}",
    "Qwant": "https://www.qwant.com/?q={q}",
    "Ecosia": "https://www.ecosia.org/search?q={q}",
    "SearXNG (searx.be)": "https://searx.be/search?q={q}",
    "Wikipedia": "https://en.wikipedia.org/w/index.php?search={q}",
}

DEFAULT_OPTIONS = {
    "block_trackers": True,
    "https_only": True,
    "send_gpc": True,
    "block_third_party_cookies": True,
    "javascript": True,
    "images": True,
    "webgl": False,
    "webrtc_public_only": True,
    "fingerprint_shield": True,
    "block_popups": True,
    "autoplay_requires_gesture": True,
    "user_agent": "Chrome (Windows)",
    "search_engine": "DuckDuckGo",
    "zoom": 1.0,
}

FINGERPRINT_JS = r"""
(() => {
  try {
    const def = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
    def(Navigator.prototype, 'hardwareConcurrency', 4);
    def(Navigator.prototype, 'deviceMemory', 8);
    def(Navigator.prototype, 'webdriver', false);
    def(Navigator.prototype, 'doNotTrack', '1');
    def(Navigator.prototype, 'globalPrivacyControl', true);
    try { delete Navigator.prototype.getBattery; } catch (e) {}
    def(Navigator.prototype, 'plugins', []);
    def(Navigator.prototype, 'mimeTypes', []);
    const noise = (canvas) => {
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) return;
        const w = Math.min(canvas.width, 16), h = Math.min(canvas.height, 16);
        const img = ctx.getImageData(0, 0, w, h);
        for (let i = 0; i < img.data.length; i += 4) img.data[i] ^= (Math.random() * 2) | 0;
        ctx.putImageData(img, 0, 0);
      } catch (e) {}
    };
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function () { noise(this); return toDataURL.apply(this, arguments); };
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function () { noise(this); return toBlob.apply(this, arguments); };
  } catch (e) {}
})();
"""

READER_JS = r"""
(() => {
  const pick = () => {
    const cands = [...document.querySelectorAll('article, main, [role=main], .post, .article, .entry-content, .post-content, #content, .content')];
    let best = null, bestScore = 0;
    const score = (el) => [...el.querySelectorAll('p')].reduce((s, p) => s + Math.min(p.innerText.length, 600), 0);
    for (const c of cands) { const s = score(c); if (s > bestScore) { best = c; bestScore = s; } }
    if (!best || bestScore < 400) {
      const ps = [...document.querySelectorAll('p')];
      const parents = new Map();
      ps.forEach(p => { const k = p.parentElement; parents.set(k, (parents.get(k) || 0) + p.innerText.length); });
      let top = null, tv = 0; parents.forEach((v, k) => { if (v > tv) { tv = v; top = k; } });
      best = top || document.body;
    }
    return best;
  };
  const root = pick().cloneNode(true);
  root.querySelectorAll('script,style,noscript,iframe,form,nav,aside,footer,header,button,svg,[aria-hidden=true],.ad,.ads,.advert,.share,.social,.newsletter,.related').forEach(n => n.remove());
  const allowed = new Set(['P','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','PRE','CODE','EM','STRONG','B','I','A','IMG','FIGURE','FIGCAPTION','TABLE','THEAD','TBODY','TR','TD','TH','BR','HR','SPAN','DIV','SECTION']);
  const clean = (el) => {
    [...el.children].forEach(c => {
      if (!allowed.has(c.tagName)) { c.remove(); return; }
      [...c.attributes].forEach(a => { if (!['href','src','alt','title'].includes(a.name)) c.removeAttribute(a.name); });
      if (c.tagName === 'A') { try { c.setAttribute('href', new URL(c.getAttribute('href'), location.href).href); } catch (e) {} }
      if (c.tagName === 'IMG') { const s = c.getAttribute('src') || c.dataset?.src; if (s) { try { c.setAttribute('src', new URL(s, location.href).href); } catch (e) {} } }
      clean(c);
    });
  };
  clean(root);
  const by = document.querySelector('meta[name=author]')?.content || document.querySelector('[rel=author]')?.innerText || '';
  const site = document.querySelector('meta[property="og:site_name"]')?.content || location.hostname;
  const hero = document.querySelector('meta[property="og:image"]')?.content || '';
  return JSON.stringify({ title: document.title, byline: by, site, hero, url: location.href, html: root.innerHTML, words: (root.innerText || '').split(/\s+/).length });
})();
"""


def _registrable(host: str) -> str:
    parts = (host or "").lower().strip(".").split(".")
    if len(parts) <= 2:
        return ".".join(parts)
    if len(parts[-1]) == 2 and parts[-2] in ("co", "com", "org", "net", "gov", "ac", "edu", "or", "ne", "go"):
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def _matches_blocklist(host: str, path: str, blocklist: set) -> Optional[str]:
    host = (host or "").lower()
    labels = host.split(".")
    for i in range(len(labels) - 1):
        cand = ".".join(labels[i:])
        if cand in blocklist:
            return cand
    for entry in blocklist:
        if "/" in entry:
            h, p = entry.split("/", 1)
            if (host == h or host.endswith("." + h)) and path.startswith("/" + p):
                return entry
    return None


class PrivacyInterceptor(QWebEngineUrlRequestInterceptor):
    def __init__(self, controller: "PrivacyBrowserController"):
        super().__init__(controller)
        self.c = controller

    def interceptRequest(self, info: QWebEngineUrlRequestInfo) -> None:  # noqa: N802 (Qt API)
        try:
            opts = self.c.options
            url = info.requestUrl()
            scheme = url.scheme()
            host = url.host()
            rtype = info.resourceType()
            first = info.firstPartyUrl().host()

            if opts.get("https_only") and scheme == "http" and rtype == QWebEngineUrlRequestInfo.ResourceType.ResourceTypeMainFrame:
                if host not in ("localhost", "127.0.0.1") and not host.endswith(".local") and not self.c.http_allowed(host):
                    secure = QUrl(url)
                    secure.setScheme("https")
                    info.redirect(secure)
                    self.c.note_upgrade(host)
                    return

            if opts.get("block_trackers") and scheme in ("http", "https") and rtype != QWebEngineUrlRequestInfo.ResourceType.ResourceTypeMainFrame:
                if _registrable(host) != _registrable(first) and first not in self.c.allowlist:
                    hit = _matches_blocklist(host, url.path(), self.c.blocklist)
                    if hit:
                        info.block(True)
                        self.c.note_block(first, host, hit)
                        return

            if opts.get("send_gpc"):
                info.setHttpHeader(b"Sec-GPC", b"1")
                info.setHttpHeader(b"DNT", b"1")
        except Exception as e:  # never let an exception escape into Chromium's IO path
            logger.debug("interceptor error: %s", e)


class BrowserPage(QWebEnginePage):
    def __init__(self, profile, controller: "PrivacyBrowserController", parent=None):
        super().__init__(profile, parent)
        self.c = controller

    def createWindow(self, _type):  # noqa: N802 (Qt API)
        tab_id = self.c.new_tab("", activate=_type != QWebEnginePage.WebWindowType.WebBrowserBackgroundTab)
        return self.c.tabs[tab_id].page()

    def javaScriptConsoleMessage(self, *args):  # silence page console spam
        pass


class PrivacyBrowserController(QObject):
    event = Signal(str)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.options: Dict[str, Any] = dict(DEFAULT_OPTIONS)
        self.blocklist = set(TRACKER_DOMAINS)
        self.allowlist: set = set()
        self.http_exceptions: set = set()
        self.tabs: Dict[str, QWebEngineView] = {}
        self.tab_meta: Dict[str, Dict[str, Any]] = {}
        self.order: List[str] = []
        self.active: Optional[str] = None
        self.blocked_by_site: Dict[str, int] = {}
        self.blocked_log: List[Dict[str, Any]] = []
        self.blocked_total = 0
        self.upgrades = 0
        self.history: List[Dict[str, Any]] = []
        self.downloads: Dict[str, Dict[str, Any]] = {}
        self._seq = 0
        self._host_view = None
        self.container: Optional[QWidget] = None
        self.stack: Optional[QStackedLayout] = None
        self.profile: Optional[QWebEngineProfile] = None
        self.interceptor: Optional[PrivacyInterceptor] = None
        self._geom = (0, 0, 0, 0)
        self._visible = False
        self._fullscreen = False
        self._emit_timer = QTimer(self)
        self._emit_timer.setSingleShot(True)
        self._emit_timer.timeout.connect(self._emit_state_now)

    # ------------------------------------------------------------------ setup
    def attach(self, host_view: QWebEngineView) -> None:
        """Attach to the main UI view; the browser container overlays its parent widget."""
        self._host_view = host_view
        parent = host_view.parentWidget() or host_view
        self.container = QWidget(parent)
        self.container.setObjectName("privacyBrowserContainer")
        self.container.setStyleSheet("#privacyBrowserContainer{background:#0b0c10;}")
        self.stack = QStackedLayout(self.container)
        self.stack.setContentsMargins(0, 0, 0, 0)
        self.container.hide()
        self._build_profile()

    def _build_profile(self) -> None:
        self.profile = QWebEngineProfile(self)  # no storage name => off-the-record
        self.interceptor = PrivacyInterceptor(self)
        self.profile.setUrlRequestInterceptor(self.interceptor)
        self.profile.setHttpAcceptLanguage("en-US,en;q=0.9")
        self.profile.downloadRequested.connect(self._on_download)
        script = QWebEngineScript()
        script.setName("aether-fingerprint-shield")
        script.setSourceCode(FINGERPRINT_JS)
        script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
        script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
        script.setRunsOnSubFrames(True)
        self._fp_script = script
        try:
            self.profile.cookieStore().setCookieFilter(self._cookie_filter)
        except Exception as e:
            logger.warning("cookie filter unavailable: %s", e)
        self.apply_options()

    def _cookie_filter(self, request) -> bool:
        if not self.options.get("block_third_party_cookies"):
            return True
        try:
            return not request.thirdParty
        except Exception:
            return True

    def load_user_blocklist(self, domains: List[str]) -> None:
        self.blocklist = set(TRACKER_DOMAINS) | {d.strip().lower() for d in domains if d.strip()}

    def apply_options(self) -> None:
        if not self.profile:
            return
        o = self.options
        s = self.profile.settings()
        A = QWebEngineSettings.WebAttribute
        s.setAttribute(A.JavascriptEnabled, bool(o["javascript"]))
        s.setAttribute(A.AutoLoadImages, bool(o["images"]))
        s.setAttribute(A.WebGLEnabled, bool(o["webgl"]))
        s.setAttribute(A.WebRTCPublicInterfacesOnly, bool(o["webrtc_public_only"]))
        s.setAttribute(A.JavascriptCanOpenWindows, not o["block_popups"])
        s.setAttribute(A.PlaybackRequiresUserGesture, bool(o["autoplay_requires_gesture"]))
        s.setAttribute(A.LocalContentCanAccessRemoteUrls, False)
        s.setAttribute(A.LocalContentCanAccessFileUrls, False)
        s.setAttribute(A.PluginsEnabled, False)
        s.setAttribute(A.FullScreenSupportEnabled, True)
        s.setAttribute(A.ScrollAnimatorEnabled, True)
        s.setAttribute(A.PdfViewerEnabled, True)
        for name in ("DnsPrefetchEnabled", "HyperlinkAuditingEnabled"):
            if hasattr(A, name):
                s.setAttribute(getattr(A, name), False)
        self.profile.setHttpUserAgent(USER_AGENTS.get(o["user_agent"], USER_AGENTS["Chrome (Windows)"]))
        scripts = self.profile.scripts()
        existing = scripts.find("aether-fingerprint-shield")
        for sc in existing:
            scripts.remove(sc)
        if o["fingerprint_shield"]:
            scripts.insert(self._fp_script)
        for v in self.tabs.values():
            v.setZoomFactor(float(o.get("zoom", 1.0)))

    def set_options(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        for k, v in patch.items():
            if k in DEFAULT_OPTIONS:
                self.options[k] = v
        self.apply_options()
        self._emit_state()
        return self.options

    # ------------------------------------------------------------------ geometry
    def set_geometry(self, x: float, y: float, w: float, h: float, visible: bool) -> None:
        if not self.container or not self._host_view:
            return
        self._geom = (x, y, w, h)
        self._visible = visible
        if self._fullscreen:
            return
        z = self._host_view.zoomFactor() or 1.0
        top_left = self._host_view.mapTo(self.container.parentWidget(), QPoint(int(x * z), int(y * z)))
        self.container.setGeometry(top_left.x(), top_left.y(), max(1, int(w * z)), max(1, int(h * z)))
        if visible and w > 4 and h > 4:
            if not self.tabs:
                self.new_tab("")
            self.container.show()
            self.container.raise_()
        else:
            self.container.hide()

    # ------------------------------------------------------------------ tabs
    def _new_id(self) -> str:
        self._seq += 1
        return f"t{self._seq}"

    def new_tab(self, url: str = "", activate: bool = True) -> str:
        # Reuse a just-created, still-blank tab instead of stacking an empty one behind the requested page
        if url and len(self.order) == 1:
            only = self.tab_meta.get(self.order[0], {})
            if not only.get("url") and time.time() - only.get("created", 0) < 5:
                self.navigate(url, self.order[0])
                return self.order[0]
        tid = self._new_id()
        view = QWebEngineView(self.container)
        page = BrowserPage(self.profile, self, view)
        view.setPage(page)
        view.setZoomFactor(float(self.options.get("zoom", 1.0)))
        self.tabs[tid] = view
        self.tab_meta[tid] = {"id": tid, "title": "New Tab", "url": "", "loading": False, "progress": 0, "icon": "",
                              "audible": False, "created": time.time()}
        self.order.append(tid)
        self.stack.addWidget(view)
        page.titleChanged.connect(lambda t, tid=tid: self._meta(tid, title=t or "Untitled"))
        page.urlChanged.connect(lambda u, tid=tid: self._on_url(tid, u))
        page.loadStarted.connect(lambda tid=tid: self._meta(tid, loading=True, progress=5))
        page.loadProgress.connect(lambda p, tid=tid: self._meta(tid, progress=p))
        page.loadFinished.connect(lambda ok, tid=tid: self._on_loaded(tid, ok))
        page.iconChanged.connect(lambda icon, tid=tid: self._on_icon(tid, icon))
        page.recentlyAudibleChanged.connect(lambda a, tid=tid: self._meta(tid, audible=a))
        page.fullScreenRequested.connect(self._on_fullscreen)
        try:
            page.findTextFinished.connect(lambda r: self.event.emit(json.dumps(
                {"type": "find", "active": r.activeMatch(), "total": r.numberOfMatches()})))
        except Exception:
            pass
        try:
            page.permissionRequested.connect(lambda perm: perm.deny())
        except Exception:
            try:
                page.featurePermissionRequested.connect(
                    lambda origin, feature, p=page: p.setFeaturePermission(origin, feature, QWebEnginePage.PermissionPolicy.PermissionDeniedByUser))
            except Exception:
                pass
        if activate or not self.active:
            self.activate(tid)
        if url:
            self.navigate(url, tid)
        else:
            self._load_newtab(tid)
        self._emit_state()
        return tid

    def _load_newtab(self, tid: str) -> None:
        engine = SEARCH_ENGINES.get(self.options["search_engine"], SEARCH_ENGINES["DuckDuckGo"])
        q = urllib.parse.urlencode({"e": engine, "n": self.options["search_engine"], "b": str(self.blocked_total)})
        url = QUrl.fromLocalFile(os.path.join(FRONTEND_DIR, "newtab.html"))
        url.setQuery(q)
        self.tabs[tid].setUrl(url)

    def close_tab(self, tid: str) -> None:
        view = self.tabs.pop(tid, None)
        if not view:
            return
        self.tab_meta.pop(tid, None)
        idx = self.order.index(tid)
        self.order.remove(tid)
        self.stack.removeWidget(view)
        view.page().deleteLater()
        view.deleteLater()
        if self.active == tid:
            self.active = None
            if self.order:
                self.activate(self.order[max(0, idx - 1)])
        if not self.order and self._visible:
            self.new_tab("")
        self._emit_state()

    def activate(self, tid: str) -> None:
        if tid in self.tabs:
            self.active = tid
            self.stack.setCurrentWidget(self.tabs[tid])
            self._emit_state()

    def move_tab(self, tid: str, index: int) -> None:
        if tid in self.order:
            self.order.remove(tid)
            self.order.insert(max(0, min(index, len(self.order))), tid)
            self._emit_state()

    def _view(self, tid: Optional[str] = None) -> Optional[QWebEngineView]:
        return self.tabs.get(tid or self.active or "")

    # ------------------------------------------------------------------ navigation
    def resolve_input(self, text: str) -> str:
        t = (text or "").strip()
        if not t:
            return ""
        if t.startswith(("http://", "https://", "file://", "view-source:", "about:")):
            return t
        if " " not in t and ("." in t or t.startswith("localhost")) and not t.endswith("."):
            return "https://" + t
        engine = SEARCH_ENGINES.get(self.options["search_engine"], SEARCH_ENGINES["DuckDuckGo"])
        return engine.replace("{q}", urllib.parse.quote_plus(t))

    def navigate(self, text: str, tid: Optional[str] = None) -> None:
        view = self._view(tid)
        if view is None:
            self.new_tab(text)
            return
        url = self.resolve_input(text)
        if not url:
            return
        if url.startswith("file://"):
            return  # local files are not exposed to the sandboxed profile
        view.setUrl(QUrl(url))

    def action(self, name: str, arg: str = "") -> Any:
        view = self._view()
        if name == "newtab":
            return self.new_tab(arg)
        if view is None:
            return None
        page = view.page()
        if name == "back":
            view.back()
        elif name == "forward":
            view.forward()
        elif name == "reload":
            view.reload()
        elif name == "hardreload":
            page.triggerAction(QWebEnginePage.WebAction.ReloadAndBypassCache)
        elif name == "stop":
            view.stop()
        elif name == "home":
            self._load_newtab(self.active)
        elif name == "zoom":
            z = max(0.3, min(3.0, float(arg or 1.0)))
            self.options["zoom"] = z
            for v in self.tabs.values():
                v.setZoomFactor(z)
            self._emit_state()
        elif name == "find":
            if arg:
                page.findText(arg)
            else:
                page.findText("")
        elif name == "findprev":
            page.findText(arg, QWebEnginePage.FindFlag.FindBackward)
        elif name == "mute":
            page.setAudioMuted(not page.isAudioMuted())
            self._emit_state()
        elif name == "viewsource":
            self.new_tab("view-source:" + view.url().toString())
        elif name == "reader":
            page.runJavaScript(READER_JS, 0, lambda res: self.event.emit(json.dumps({"type": "reader", "data": res})))
        elif name == "pdf":
            path = arg or os.path.join(os.path.expanduser("~/Downloads"), (self.tab_meta[self.active]["title"] or "page")[:60].replace("/", "_") + ".pdf")
            page.printToPdf(path)
            self.event.emit(json.dumps({"type": "toast", "message": f"Saved PDF to {path}"}))
        elif name == "screenshot":
            path = arg or os.path.join(os.path.expanduser("~/Pictures"), f"aether-capture-{int(time.time())}.png")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            view.grab().save(path)
            self.event.emit(json.dumps({"type": "toast", "message": f"Screenshot saved to {path}"}))
        elif name == "allowsite":
            host = view.url().host()
            if host in self.allowlist:
                self.allowlist.discard(host)
            else:
                self.allowlist.add(host)
            view.reload()
            self._emit_state()
        elif name == "allowhttp":
            self.http_exceptions.add(arg or view.url().host())
            if arg:
                view.setUrl(QUrl("http://" + arg))
        return True

    def http_allowed(self, host: str) -> bool:
        return host in self.http_exceptions

    # ------------------------------------------------------------------ data
    def clear_data(self, burn: bool = False) -> None:
        if not self.profile:
            return
        self.profile.clearHttpCache()
        self.profile.cookieStore().deleteAllCookies()
        self.profile.clearAllVisitedLinks()
        self.history.clear()
        if burn:
            for tid in list(self.order):
                view = self.tabs.pop(tid)
                self.stack.removeWidget(view)
                view.page().deleteLater()
                view.deleteLater()
            self.order.clear()
            self.tab_meta.clear()
            self.active = None
            self.blocked_by_site.clear()
            self.blocked_log.clear()
            self.blocked_total = 0
            self.upgrades = 0
            self.allowlist.clear()
            self.http_exceptions.clear()
            old = self.profile
            self._build_profile()
            old.deleteLater()
            if self._visible:
                self.new_tab("")
        self.event.emit(json.dumps({"type": "toast", "message": "Browsing data destroyed" if burn else "Cache & cookies cleared"}))
        self._emit_state()

    def get_state(self) -> Dict[str, Any]:
        active_meta = self.tab_meta.get(self.active or "", {})
        view = self._view()
        host = view.url().host() if view else ""
        return {
            "tabs": [self.tab_meta[t] for t in self.order if t in self.tab_meta],
            "active": self.active,
            "canBack": bool(view and view.history().canGoBack()),
            "canForward": bool(view and view.history().canGoForward()),
            "url": active_meta.get("url", ""),
            "secure": active_meta.get("url", "").startswith("https://") or active_meta.get("url", "").startswith("file://"),
            "muted": bool(view and view.page().isAudioMuted()),
            "host": host,
            "siteBlocked": self.blocked_by_site.get(host, 0),
            "siteAllowed": host in self.allowlist,
            "blockedTotal": self.blocked_total,
            "upgrades": self.upgrades,
            "options": self.options,
            "engines": list(SEARCH_ENGINES.keys()),
            "userAgents": list(USER_AGENTS.keys()),
            "downloads": list(self.downloads.values())[-20:],
            "blocklistSize": len(self.blocklist),
        }

    def get_shield_log(self) -> Dict[str, Any]:
        by_tracker: Dict[str, int] = {}
        for e in self.blocked_log:
            by_tracker[e["rule"]] = by_tracker.get(e["rule"], 0) + 1
        top = sorted(by_tracker.items(), key=lambda kv: -kv[1])[:25]
        return {"recent": self.blocked_log[-80:][::-1], "top": [{"rule": k, "count": v} for k, v in top],
                "bySite": sorted(({"site": k, "count": v} for k, v in self.blocked_by_site.items()), key=lambda x: -x["count"])[:25],
                "total": self.blocked_total, "upgrades": self.upgrades}

    # ------------------------------------------------------------------ internals
    def note_block(self, first: str, host: str, rule: str) -> None:
        self.blocked_total += 1
        self.blocked_by_site[first] = self.blocked_by_site.get(first, 0) + 1
        self.blocked_log.append({"site": first, "host": host, "rule": rule, "t": time.strftime("%H:%M:%S")})
        if len(self.blocked_log) > 600:
            self.blocked_log = self.blocked_log[-400:]
        self._emit_state()

    def note_upgrade(self, host: str) -> None:
        self.upgrades += 1

    def _meta(self, tid: str, **kw) -> None:
        if tid in self.tab_meta:
            self.tab_meta[tid].update(kw)
            self._emit_state()

    def _on_url(self, tid: str, url: QUrl) -> None:
        s = url.toString()
        if s.startswith("file://") and s.split("?")[0].endswith("newtab.html"):
            s = ""
        self._meta(tid, url=s)

    def _on_loaded(self, tid: str, ok: bool) -> None:
        meta = self.tab_meta.get(tid)
        if not meta:
            return
        meta.update(loading=False, progress=100, error=not ok)
        if ok and meta.get("url"):
            self.history.append({"title": meta.get("title"), "url": meta["url"], "t": time.strftime("%H:%M")})
            self.history = self.history[-300:]
        self._emit_state()

    def _on_icon(self, tid: str, icon) -> None:
        try:
            pm = icon.pixmap(32, 32)
            if pm.isNull():
                return
            ba = QByteArray()
            buf = QBuffer(ba)
            buf.open(QIODevice.OpenModeFlag.WriteOnly)
            pm.save(buf, "PNG")
            self._meta(tid, icon="data:image/png;base64," + base64.b64encode(bytes(ba)).decode())
        except Exception:
            pass

    def _on_fullscreen(self, request) -> None:
        request.accept()
        self._fullscreen = request.toggleOn()
        if self._fullscreen and self.container:
            self.container.setGeometry(self.container.parentWidget().rect())
            self.container.raise_()
        else:
            self.set_geometry(*self._geom, self._visible)

    def _on_download(self, item) -> None:
        try:
            folder = os.path.expanduser("~/Downloads")
            os.makedirs(folder, exist_ok=True)
            item.setDownloadDirectory(folder)
            did = str(id(item))
            self.downloads[did] = {"id": did, "name": item.downloadFileName(), "received": 0,
                                   "total": item.totalBytes(), "done": False, "path": os.path.join(folder, item.downloadFileName())}

            def upd():
                d = self.downloads.get(did)
                if d:
                    d.update(received=item.receivedBytes(), total=item.totalBytes(), done=item.isFinished())
                    self._emit_state()
            item.receivedBytesChanged.connect(upd)
            item.isFinishedChanged.connect(upd)
            item.accept()
            self.event.emit(json.dumps({"type": "toast", "message": f"Downloading {item.downloadFileName()}"}))
        except Exception as e:
            logger.warning("download failed: %s", e)

    def _emit_state(self) -> None:
        if not self._emit_timer.isActive():
            self._emit_timer.start(60)

    def _emit_state_now(self) -> None:
        self.event.emit(json.dumps({"type": "state", "state": self.get_state()}))
