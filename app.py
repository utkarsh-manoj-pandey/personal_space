#!/usr/bin/env python3
"""
=============================================================================
AETHER // PERSONAL COMMAND WORKSTATION
=============================================================================
Offline-first personal workstation powered by Python, PySide6 & QtWebEngine.
Deterministic (no AI), multi-database architecture (isolated SQLite DBs).
The UI is loaded from local files (no web server / open port); live data comes
from public, key-less sources fetched directly by the UI.
"""

import sys
import os
import logging
from PySide6.QtCore import QUrl, Qt
from PySide6.QtWidgets import QApplication, QMainWindow, QWidget, QVBoxLayout, QSystemTrayIcon, QMenu
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import (
    QWebEngineSettings, QWebEngineProfile, QWebEnginePage,
    QWebEngineUrlRequestInterceptor, QWebEngineUrlRequestInfo,
)
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtGui import QIcon, QKeySequence, QShortcut, QPixmap, QPainter, QColor, QBrush

from backend.bridge import backend_bridge
from backend.database_manager import db_manager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("AetherApp")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROFILE_DIR = os.path.join(BASE_DIR, "data", "web_profile")
UI_USER_AGENT = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
                 "Chrome/131.0.0.0 Safari/537.36")
APP_REFERER = b"https://aether.local/"


class AppRequestInterceptor(QWebEngineUrlRequestInterceptor):
    """
    The UI is served from file://, so Chromium sends *no* Referer header. Several key-less public
    services refuse such requests: YouTube embeds fail with "Error 153", OpenStreetMap's tile policy
    expects a Referer, Nominatim asks for one. We attach a stable app referer to requests that the
    local UI itself initiates (requests made *inside* third-party frames keep their own headers).
    """

    def interceptRequest(self, info: QWebEngineUrlRequestInfo) -> None:  # noqa: N802 (Qt API)
        try:
            url = info.requestUrl()
            if url.scheme() not in ("http", "https"):
                return
            initiator = info.initiator()
            from_ui = initiator.isEmpty() or initiator.scheme() in ("file", "") or initiator.toString() in ("null", "file://")
            if from_ui:
                info.setHttpHeader(b"Referer", APP_REFERER)
        except Exception:
            pass


class UiPage(QWebEnginePage):
    def javaScriptConsoleMessage(self, level, message, line, source):  # noqa: N802 (Qt API)
        if level == QWebEnginePage.JavaScriptConsoleMessageLevel.ErrorMessageLevel:
            logger.warning(f"[ui] {message} ({os.path.basename(source)}:{line})")


def _tray_icon() -> QIcon:
    pm = QPixmap(64, 64)
    pm.fill(Qt.GlobalColor.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    p.setBrush(QBrush(QColor("#6366f1")))
    p.setPen(Qt.PenStyle.NoPen)
    p.drawRoundedRect(4, 4, 56, 56, 14, 14)
    p.setBrush(QBrush(QColor("#ffffff")))
    p.drawEllipse(22, 22, 20, 20)
    p.end()
    return QIcon(pm)


class WorkstationWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Aether Workstation")
        self.resize(1600, 980)
        self.setMinimumSize(1180, 740)
        self.setStyleSheet("QMainWindow { background-color: #09090b; }")
        self.setWindowIcon(_tray_icon())

        central = QWidget(self)
        self.setCentralWidget(central)
        layout = QVBoxLayout(central)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)

        # Persistent named profile => localStorage / IndexedDB caches survive restarts.
        os.makedirs(PROFILE_DIR, exist_ok=True)
        self.profile = QWebEngineProfile("aether-ui", self)
        self.profile.setPersistentStoragePath(PROFILE_DIR)
        self.profile.setCachePath(os.path.join(PROFILE_DIR, "cache"))
        self.profile.setHttpUserAgent(UI_USER_AGENT)
        self.interceptor = AppRequestInterceptor(self)
        self.profile.setUrlRequestInterceptor(self.interceptor)

        self.browser_view = QWebEngineView(central)
        self.page = UiPage(self.profile, self.browser_view)
        self.browser_view.setPage(self.page)
        layout.addWidget(self.browser_view)

        s = self.browser_view.settings()
        A = QWebEngineSettings.WebAttribute
        for attr, val in (
            (A.LocalContentCanAccessFileUrls, True), (A.LocalContentCanAccessRemoteUrls, True),
            (A.WebGLEnabled, True), (A.Accelerated2dCanvasEnabled, True), (A.JavascriptEnabled, True),
            (A.PlaybackRequiresUserGesture, False), (A.ScrollAnimatorEnabled, True),
            (A.FullScreenSupportEnabled, True), (A.PdfViewerEnabled, True), (A.PluginsEnabled, True),
            (A.AllowRunningInsecureContent, True), (A.JavascriptCanAccessClipboard, True),
            (A.LocalStorageEnabled, True), (A.ShowScrollBars, True),
        ):
            s.setAttribute(attr, val)

        self.page.fullScreenRequested.connect(lambda req: req.accept())
        self._wire_permissions()

        # Tray icon: desktop notifications for alarms / timers / reminders
        self.tray = None
        if QSystemTrayIcon.isSystemTrayAvailable():
            self.tray = QSystemTrayIcon(_tray_icon(), self)
            menu = QMenu()
            menu.addAction("Show Aether", self.showNormal)
            menu.addAction("Quit", QApplication.instance().quit)
            self.tray.setContextMenu(menu)
            self.tray.setToolTip("Aether Workstation")
            self.tray.activated.connect(lambda *_: (self.showNormal(), self.raise_(), self.activateWindow()))
            self.tray.show()

        self.channel = QWebChannel(self.page)
        self.channel.registerObject("backend", backend_bridge)
        self.page.setWebChannel(self.channel)
        backend_bridge.attach_window(self, self.browser_view, self.tray)

        html_path = os.path.join(BASE_DIR, "frontend", "index.html")
        if not os.path.exists(html_path):
            logger.error(f"Frontend entrypoint not found at: {html_path}")
            sys.exit(1)
        self.browser_view.load(QUrl.fromLocalFile(html_path))
        self._setup_shortcuts()

    def _wire_permissions(self):
        """The local UI may use geolocation / notifications / media; grant them for our own page only."""
        try:
            self.page.permissionRequested.connect(lambda perm: perm.grant())
        except Exception:
            try:
                self.page.featurePermissionRequested.connect(
                    lambda origin, feature: self.page.setFeaturePermission(
                        origin, feature, QWebEnginePage.PermissionPolicy.PermissionGrantedByUser))
            except Exception as e:
                logger.debug(f"permission wiring unavailable: {e}")

    def _setup_shortcuts(self):
        QShortcut(QKeySequence("F11"), self, activated=self.toggle_fullscreen)
        QShortcut(QKeySequence("Ctrl+Shift+R"), self, activated=self.browser_view.reload)
        QShortcut(QKeySequence("Ctrl+Q"), self, activated=self.close)
        QShortcut(QKeySequence("Ctrl+="), self, activated=lambda: self._zoom(0.1))
        QShortcut(QKeySequence("Ctrl+-"), self, activated=lambda: self._zoom(-0.1))
        QShortcut(QKeySequence("Ctrl+0"), self, activated=lambda: self.browser_view.setZoomFactor(1.0))

    def _zoom(self, delta: float):
        self.browser_view.setZoomFactor(max(0.5, min(2.0, self.browser_view.zoomFactor() + delta)))

    def toggle_fullscreen(self):
        self.showNormal() if self.isFullScreen() else self.showFullScreen()

    def resizeEvent(self, event):  # keep the native browser overlay glued to the UI
        super().resizeEvent(event)
        try:
            backend_bridge.appEvent.emit('{"type":"resize"}')
        except Exception:
            pass


def main():
    os.environ.setdefault("QT_AUTO_SCREEN_SCALE_FACTOR", "1")
    flags = [
        "--enable-gpu-rasterization",
        "--enable-zero-copy",
        "--autoplay-policy=no-user-gesture-required",
        "--disable-background-timer-throttling",
        # The local UI fetches key-less public APIs (RSS, USGS, Open-Meteo...) directly.
        "--disable-web-security",
        "--allow-running-insecure-content",
    ]
    os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = " ".join(flags)

    app = QApplication(sys.argv)
    app.setApplicationName("Aether Personal Workstation")
    app.setOrganizationName("Aether")
    app.setQuitOnLastWindowClosed(True)

    window = WorkstationWindow()
    window.show()
    logger.info("Aether Personal Command Workstation started.")
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
