#!/usr/bin/env python3
"""
Capture README screenshots from the real running workstation.

Launches the actual application window (same web profile, request interceptor and native
privacy browser as app.py), visits each module, waits for live data, and saves PNGs to
docs/screenshots/. Requires a display (X11/Wayland) and network access for live data.

    python scripts/capture_screenshots.py            # all modules
    python scripts/capture_screenshots.py weather    # only matching shots
"""
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))
os.chdir(BASE_DIR)

from PySide6.QtCore import QTimer  # noqa: E402
from PySide6.QtWidgets import QApplication  # noqa: E402

os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS", "--disable-web-security --autoplay-policy=no-user-gesture-required")
import app as aether  # noqa: E402

OUT = BASE_DIR / "docs" / "screenshots"
# (file name, JavaScript to run, wait in ms)
SHOTS = [
    ("00_home_dashboard.png", "App.go('home')", 9000),
    ("01_world_monitor.png", "App.go('world',{mode:'map'})", 14000),
    ("01b_world_globe.png", "App.go('world',{mode:'globe'})", 5000),
    ("01c_country_intelligence.png", "WorldKit.openCountry('IN')", 16000),
    ("02_maps_navigation.png", "App.go('maps',{tab:'route'})", 4000),
    ("03_weather.png", "App.go('weather')", 10000),
    ("04_news_briefing.png", "App.go('news',{tab:'briefing'})", 10000),
    ("04b_news_live_tv.png", "App.go('news',{tab:'tv'})", 14000),
    ("04c_news_city_cams.png", "App.go('news',{tab:'cams'})", 16000),
    ("05_task_planner.png", "App.go('planner')", 3000),
    ("06_calendar.png", "App.go('calendar')", 3500),
    ("07_notes.png", "App.go('notes')", 3000),
    ("08_contacts.png", "App.go('contacts')", 3000),
    ("09_document_viewer.png", f"App.go('documents',{{open:'{BASE_DIR}/backend/core/algorithms.py'}})", 4000),
    ("10_music.png", "App.go('music',{view:'ambient'})", 3000),
    ("11_video_player.png", "App.go('video')", 2500),
    ("12_internet_radio.png", "App.go('radio')", 8000),
    ("13_image_catalog.png", "App.go('images')", 5000),
    ("14_calculator.png", "App.go('calculator')", 2500),
    ("15_clocks.png", "App.go('clocks',{tab:'world'})", 3500),
    ("16_privacy_browser.png", "App.go('browser',{url:'https://duckduckgo.com/?q=privacy'})", 9000),
    ("17_game_suite.png", "App.go('games')", 3000),
    ("17b_chess.png", "App.go('games',{game:'chess'})", 3000),
    ("18_settings.png", "App.go('settings',{section:'appearance'})", 2500),
]


def main():
    want = [a.lower() for a in sys.argv[1:]]
    shots = [s for s in SHOTS if not want or any(w in s[0] for w in want)]
    OUT.mkdir(parents=True, exist_ok=True)
    qapp = QApplication(sys.argv)
    win = aether.WorkstationWindow()
    win.resize(1600, 980)
    win.show()
    idx = 0

    def step():
        nonlocal idx
        if idx >= len(shots):
            qapp.quit()
            return
        name, js, wait = shots[idx]
        print(f"[capture] {name}")
        win.page.runJavaScript(js)

        def grab():
            nonlocal idx
            win.grab().save(str(OUT / name))
            idx += 1
            step()
        QTimer.singleShot(wait, grab)

    QTimer.singleShot(4000, step)
    qapp.exec()


if __name__ == "__main__":
    main()
