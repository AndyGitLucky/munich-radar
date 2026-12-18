import re
from pathlib import Path
from shutil import copytree
from xml.etree import ElementTree

from bs4 import BeautifulSoup

from src.build import SITE, build, event_preview


def test_changed_assets_get_new_urls_and_unchanged_assets_keep_their_version(tmp_path):
    root = Path(__file__).parents[1]
    for directory in ("web", "config", "data"):
        copytree(root / directory, tmp_path / directory)
    index = build(tmp_path) / "index.html"
    first = index.read_text(encoding="utf-8")
    page = BeautifulSoup(first, "html.parser")
    assert page.select_one('link[rel=canonical]')["href"] == SITE
    assert page.head.select_one('meta[name=google-site-verification]')["content"]
    assert page.select_one('link[rel=sitemap]')["href"] == SITE + "sitemap.xml"
    assert "Veranstaltungen in München" in page.h1.get_text()
    assert len(page.find_all("h1")) == 1
    assert page.select_one("#event-preview[open] summary")
    sitemap = ElementTree.parse(index.parent / "sitemap.xml")
    assert [loc.text for loc in sitemap.findall(".//{*}loc")] == [SITE]
    def url(html, name):
        return re.search(rf'"(\./{re.escape(name)}\?v=[a-f0-9]{{12}})"', html).group(1)
    before = url(first, "app.js")
    stylesheet = url(first, "style.css")
    assert index.read_text(encoding="utf-8") == (build(tmp_path) / "index.html").read_text(encoding="utf-8")
    app = tmp_path / "web/app.js"
    app.write_text(app.read_text(encoding="utf-8") + "\n// New release\n", encoding="utf-8")
    second = (build(tmp_path) / "index.html").read_text(encoding="utf-8")
    assert url(second, "app.js") != before
    assert url(second, "style.css") == stylesheet
    assert '"./app.js"' in (tmp_path / "web/index.html").read_text(encoding="utf-8")


def test_preview_is_dated_safe_and_uses_verified_picks():
    event = dict(id="1", title='Jazz <img onerror="bad">', location_name="Kunst & Musik",
                 start="2026-12-18T18:00:00Z", all_day=False, status="scheduled",
                 source_url="https://example.org/program?a=1&b=2")
    events = [event, dict(event,id="2",stale=True), dict(event,id="3",source_url="javascript:bad()"),
              dict(event,id="4",status="cancelled")]
    metadata = dict(last_updated="2026-12-18T12:00:00Z",
                    views={"today":["1","2","3","4"], "weekend":["1"]})
    page = BeautifulSoup(event_preview(events, metadata), "html.parser")
    assert len(page.find_all("a")) == 1 and not page.img
    assert page.a.get_text() == event["title"] and page.a["href"] == event["source_url"]
    assert "18.12.2026 · 19:00 Uhr · Kunst & Musik" in page.get_text()
    assert "keine bestätigten Tipps" in event_preview([], metadata)
