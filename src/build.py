"""Create a Pages-compatible artifact containing only public files."""
import argparse
import hashlib
from html import escape
import json
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from .normalize import parse_datetime


SITE = "https://andygitlucky.github.io/munich-radar/"


def event_preview(events: list[dict], metadata: dict) -> str:
    """Render the same dated editorial picks for the map and original list."""
    stamp = parse_datetime(metadata["last_updated"])
    by_id = {event["id"]: event for event in events}
    seen = set()
    sections = []
    for view, heading in (("today", "Heute in München"), ("weekend", "Am Wochenende"), ("upcoming", "Demnächst")):
        if view == "upcoming" and sections:
            break
        rows = []
        for ident in metadata["views"].get(view, []):
            event = by_id.get(ident)
            if not event or ident in seen or event.get("stale") or event["status"] != "scheduled":
                continue
            url = event["source_url"]
            parts = urlsplit(url)
            if parts.scheme not in ("https", "http") or not parts.hostname:
                continue
            start = parse_datetime(event["start"])
            end = parse_datetime(event["end"]) if event.get("end") else None
            when = start.strftime("%d.%m.%Y" if event["all_day"] else "%d.%m.%Y · %H:%M Uhr")
            if end and end.date() != start.date():
                when = f"{start:%d.%m.%Y} bis {end:%d.%m.%Y}"
            where = event.get("location_name") or event["source_name"]
            rows.append(f'<li><a href="{escape(url)}">{escape(event["title"])}</a>'
                        f'<p>{when} · {escape(where)}</p></li>')
            seen.add(ident)
        if rows:
            sections.append(f"<h3>{heading}</h3><ul>{''.join(rows)}</ul>")
    content = "".join(sections) or "<p>Momentan liegen keine bestätigten Tipps vor.</p>"
    return ('<details id="event-preview" open>'
            f'<summary>Veranstaltungstipps vom {stamp:%d.%m.%Y}, {stamp:%H:%M} Uhr</summary>'
            f'{content}</details>')


def build(root: Path, *, atlas=False, atlas_archive=None) -> Path:
    destination = root / "dist"
    destination.mkdir(exist_ok=True)
    (destination / "data").mkdir(exist_ok=True)
    for name in ("index.html", "app.js", "personal.js", "map.js", "topics.js", "occasions.js", "style.css", "favicon.svg"):
        shutil.copy2(root / "web" / name, destination / name)
    # A changed release gets fresh asset URLs even while Safari caches old files.
    index = destination / "index.html"
    html = index.read_text(encoding="utf-8")
    for name in ("app.js", "personal.js", "map.js", "topics.js", "occasions.js", "style.css", "favicon.svg"):
        version = hashlib.sha256((destination / name).read_bytes()).hexdigest()[:12]
        html = html.replace(f'"./{name}"', f'"./{name}?v={version}"')
    index.write_text(html, encoding="utf-8")
    shutil.copytree(root / "web/vendor", destination / "vendor", dirs_exist_ok=True)
    shutil.copy2(root / "config/places.json", destination / "data/places.json")
    data = {}
    for name in ("events.json", "metadata.json"):
        source = root / "data" / name
        data[name] = json.loads(source.read_text(encoding="utf-8"))
        shutil.copy2(source, destination / "data" / name)
    (destination / ".nojekyll").touch()
    if atlas:
        from .map_pipeline.public import export_site
        export_site(root,destination,atlas_archive)
    preview = event_preview(data["events.json"], data["metadata.json"])
    pages = [index, destination / "original/index.html"] if atlas else [index]
    for page in pages:
        template = page.read_text(encoding="utf-8")
        if template.count("<!-- event-preview -->") != 1:
            raise ValueError(f"Missing event preview slot in {page}")
        page.write_text(template.replace("<!-- event-preview -->", preview), encoding="utf-8")
    (destination / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f'  <url><loc>{SITE}</loc></url>\n</urlset>\n', encoding="utf-8")
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--atlas',action='store_true')
    parser.add_argument('--atlas-archive',type=Path)
    args=parser.parse_args()
    build(args.root,atlas=args.atlas,atlas_archive=args.atlas_archive)
