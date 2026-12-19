"""Verify the published static atlas under a GitHub Pages project subpath."""
import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import sys
import threading

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from playwright.sync_api import sync_playwright
from src.map_pipeline.core import load,save


@contextmanager
def endpoint(directory,url):
    if url:
        yield url.rstrip('/')+'/'
        return
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
        def do_GET(self):
            if not self.path.startswith('/munich-radar/'):
                return self.send_error(404,'Project subpath required')
            self.path=self.path[len('/munich-radar'):]
            super().do_GET()
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(directory)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:yield f'http://127.0.0.1:{server.server_port}/munich-radar/'
    finally:server.shutdown();server.server_close()


def check_desktop_events(browser, base):
    # Two sources for one performance, a later show and a different venue.
    now = '2026-09-25T12:00:00+02:00'
    def listing(index, place, hour):
        source = {'name': f'Quelle {index}', 'url': f'https://example.org/{index}'}
        return dict(id=f'{index:020x}', title='Loud & Open', series_id=str(index),
                    source_name=source['name'], source_url=source['url'], sources=[source],
                    start=f'2026-09-25T{hour}:00:00+02:00', end=None, location_name=place,
                    category='concert', tags=[], relevance_reasons=[], discovered_at=now,
                    address=None, all_day=False, status='scheduled', relevance_score=100-index)

    events = [listing(1, None, 19), listing(2, 'Stadtbibliothek im HP8', 19),
              listing(3, 'Stadtbibliothek im HP8', 21), listing(4, 'Anderer Konzertsaal', 19)]
    events[1].update(title='LOUD  & Open', end='2026-09-25T20:00:00+02:00')
    page = browser.new_page(viewport={'width':1440,'height':960}, timezone_id='Europe/Berlin')
    page.clock.install(time=datetime.fromisoformat(now))
    page.route('**/data/events.json', lambda route: route.fulfill(json=events))
    page.goto(base)
    page.wait_for_selector('.prototype-label:visible')
    assert page.locator('.prototype-label').count() == 3
    assert page.locator('.prototype-label .atlas-unmapped').count() == 1
    assert page.evaluate('__isarSelection.candidates.length') == 3
    card = page.locator(f'.prototype-label[data-event-id="{events[1]["id"]}"]')
    assert card.locator('.atlas-unmapped').count() == 0
    card.locator('.atlas-open').click()
    dialog = page.locator('#prototype-detail')
    assert dialog.locator('.source-label a').count() == 2
    assert dialog.locator('[data-gpx-id]').is_enabled()
    for width,height in [(1440,960),(1024,768),(701,720)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_function('__atlasMap.getSize().x===innerWidth')
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        assert dialog.evaluate("""el => {
            const box = el.getBoundingClientRect();
            return Math.abs(box.left + box.right - innerWidth) <= 2 &&
              box.top + box.bottom > innerHeight && box.bottom <= innerHeight &&
              el.scrollWidth <= el.clientWidth &&
              [...document.querySelectorAll('.prototype-label:not([hidden])')].every(card => {
                const other = card.getBoundingClientRect();
                return other.right <= box.left || other.left >= box.right;
              });
        }"""), (width,dialog.bounding_box())
    dialog.locator('.sheet-close').click()
    # A bookmark made before the fix still opens the mapped listing.
    page.evaluate('event => RadarPersonal.toggle(event)',events[0])
    page.reload()
    page.wait_for_selector('.prototype-label:visible')
    saved = page.locator(f'.prototype-label[data-event-id="{events[0]["id"]}"]')
    assert saved.locator('.atlas-save').get_attribute('aria-pressed') == 'true'
    assert saved.locator('.atlas-unmapped').count() == 0
    assert page.evaluate('RadarPersonal.all().map(e => e.location_name)') == ['Stadtbibliothek im HP8']
    page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory',type=Path,default=Path('dist'))
    parser.add_argument('--browser',choices=('chromium','webkit'),default='chromium')
    parser.add_argument('--url')
    args=parser.parse_args()
    expected=load(args.directory/'atlas/deployment.json')
    data=load(args.directory/'data/metadata.json')
    output=Path('.scratch/public-atlas');output.mkdir(parents=True,exist_ok=True)
    errors=[];missing=[]
    with endpoint(args.directory,args.url) as base,sync_playwright() as playwright:
        options={'headless':True}
        engine=getattr(playwright,args.browser)
        if args.browser=='chromium' and not Path(engine.executable_path).exists():
            options['executable_path']=r'C:\Program Files\Google\Chrome\Application\chrome.exe'
        browser=engine.launch(**options)
        static=browser.new_page(java_script_enabled=False, viewport={'width':320,'height':720})
        static.goto(base)
        assert static.locator('h1').is_visible()
        assert static.locator('#event-preview summary').is_visible()
        assert static.locator('link[rel=canonical]').get_attribute('href')=='https://andygitlucky.github.io/munich-radar/'
        assert not static.evaluate('document.documentElement.scrollWidth>innerWidth')
        static.close()
        context=browser.new_context(viewport={'width':1448,'height':1086},has_touch=True,timezone_id='Europe/Berlin')
        page=context.new_page();page.clock.install(time=datetime.fromisoformat(data['last_updated']))
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:missing.append({'url':r.url,'status':r.status}) if r.status>=400 and r.url.startswith(base) else None)

        def ready():
            page.wait_for_function("window.__atlasReady && !__atlasTiles.isLoading() && document.querySelector('#event-map').dataset.artReady==='true'")

        def camera():
            return page.evaluate("({zoom:__atlasMap.getZoom(), center:__atlasMap.getCenter()})")

        def check_munich(start):
            page.evaluate("__atlasMap.panBy([90,45],{animate:false})")
            page.get_by_role('button',name='München',exact=True).click()
            ready()
            # Leaflet rounds the map pane to whole screen pixels when panning.
            assert page.evaluate("""start=>__atlasMap.getZoom()===start.zoom &&
                __atlasMap.project(start.center).distanceTo(__atlasMap.project(__atlasMap.getCenter()))<=1""",start), (start,camera())

        page.goto(base+'original/')
        page.wait_for_selector('#events[aria-busy=false]',state='attached')
        recommendations=page.locator('#events > .event-card [data-save-id]').evaluate_all('nodes=>nodes.map(n=>n.dataset.saveId)')
        page.goto(base+'?v='+expected['release']);ready()
        page.wait_for_selector('#event-map[aria-busy=false]',state='attached')
        desktop_start=camera()
        assert page.locator('h1 small').is_visible()
        assert page.locator('h1 small').inner_text()=='Veranstaltungen in München'
        assert page.locator('#prototype-info #event-preview').count()==1
        assert page.locator('.prototype-warning').count()==0
        assert page.locator('#prototype-info #data-notice').count()==1
        assert page.evaluate('__atlasState.id')=='painted','Public page silently fell back to another map'
        assert page.evaluate('__atlasConfig.tileBase')==f'releases/{expected["release"]}/tiles'
        assert page.evaluate('__atlasConfig.frame.version')=='clouds-02'
        assert page.evaluate('__isarSelection.recommendations.map(e=>e.id)')==recommendations
        # One card per pick, including separate events sharing the same venue.
        cards=page.locator('.prototype-label')
        assert cards.evaluate_all('els=>els.map(el=>el.dataset.eventId)')==recommendations
        if recommendations:
            page.wait_for_selector('.prototype-label:visible')
            assert page.locator('.prototype-label:visible').evaluate_all("""els=>{
              const boxes=els.map(el=>el.getBoundingClientRect());
              return boxes.every((a,i)=>boxes.slice(i+1).every(b=>
                a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top));
            }""")
            first=page.locator('.prototype-label:visible').first
            saved=first.locator('.atlas-save')
            saved.click()
            assert saved.get_attribute('aria-pressed')=='true'
            assert not page.locator('#prototype-detail').is_visible()
            palette="""card=>[getComputedStyle(card).backgroundImage,
                getComputedStyle(card.querySelector('h3')).color,
                getComputedStyle(card.querySelector('.atlas-category')).color]"""
            preview_colors=first.evaluate(palette)
            first.locator('.atlas-open').click()
            assert 'linear-gradient' in preview_colors[0]
            assert page.locator('#prototype-detail .event-card').evaluate(palette)==preview_colors
            detail=page.locator('#prototype-detail [data-save-id]')
            assert detail.get_attribute('data-save-id')==first.get_attribute('data-event-id')
            assert detail.get_attribute('aria-pressed')=='true'
            page.locator('#prototype-detail .sheet-close').click()
            saved.click()
            assert saved.get_attribute('aria-pressed')=='false'
            page.screenshot(path=str(output/f'{args.browser}-cards.png'))
        # Use the same matcher as the site. Keep unreviewed names out of the catalogue.
        unknown=page.evaluate("""async () => {
          const events = await (await fetch('./data/events.json')).json();
          return events.filter(e=>!RadarMap.locate(e)).map(e=>e.location_name || '(kein Ort)');
        }""")
        print(f'{len(unknown)} Termine ohne Kartenort. Häufigste Ortsangaben:')
        for name,count in Counter(unknown).most_common(25):
            print(f'  {count:3} {name!r}')
        assert page.evaluate('__atlasConfig.quality.cloudFrame.rectangularOpaque')
        assert page.evaluate('__atlasConfig.quality.cloudFrame.cityMaxChannelDifference')==0
        page.get_by_role('button',name='Innenstadt',exact=True).click();ready()
        assert page.evaluate('__atlasMap.getZoom()')==0
        assert page.locator('img.leaflet-tile-loaded').evaluate_all('nodes=>nodes.every(i=>i.naturalWidth===256 && i.getBoundingClientRect().width===256)')
        page.screenshot(path=str(output/f'{args.browser}-desktop.png'))
        check_munich(desktop_start)
        for width in (390,320):
            page.set_viewport_size({'width':width,'height':844})
            page.reload();ready()
            page.wait_for_function("__atlasMap.getSize().x===document.querySelector('#event-map').clientWidth")
            assert page.evaluate('__atlasMap.getZoom()===__atlasMap.getMinZoom()+2')
            mobile_start=camera()
            assert not page.locator('.prototype-labels').is_visible()
            assert not page.locator('.prototype-wires').is_visible()
            page.locator('.prototype-header-button').tap()
            close=page.locator('#prototype-info .sheet-close')
            assert close.is_visible()
            assert close.evaluate("e=>getComputedStyle(e).outlineStyle==='none'")
            page.keyboard.press('Tab')
            assert page.evaluate("!document.body.classList.contains('pointer-input')")
            page.keyboard.press('Escape')
            page.wait_for_selector('#prototype-info',state='hidden')
            page.screenshot(path=str(output/f'{args.browser}-start-{width}.png'))
            count=page.evaluate('__isarSelection.candidates.length')
            if count:
                page.locator('.atlas-all').tap()
                assert page.locator('#prototype-detail .sheet-close').evaluate("e=>getComputedStyle(e).outlineStyle==='none'")
                assert page.locator('.atlas-row').count()==count
                page.locator('.atlas-row').first.tap()
                page.clock.fast_forward(61000)
                page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
                assert page.locator('#prototype-detail .event-card').is_visible()
                page.locator('.sheet-back').tap()
                assert page.locator('.atlas-row').count()==count
                page.locator('#prototype-detail .sheet-close').tap()
                assert page.locator('.atlas-all').evaluate("e=>getComputedStyle(e).outlineStyle==='none'")
            page.get_by_role('button',name='Innenstadt',exact=True).click()
            check_munich(mobile_start)
            assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
            page.screenshot(path=str(output/f'{args.browser}-mobile-{width}.png'))
        if page.locator('[data-occasion-id]').count():
            page.locator('[data-occasion-id]').first.tap()
            assert page.locator('#prototype-detail').is_visible()
            assert page.locator('.atlas-row').count()==page.evaluate('__isarSelection.candidates.length')
            page.locator('#prototype-detail .sheet-close').tap()
        page.get_by_role('button',name='Info',exact=True).click()
        assert page.locator('#prototype-info').is_visible()
        assert page.locator('#atlas-package-select, .atlas-comparison').count()==0
        assert page.locator('#prototype-info .prototype-original').is_visible()
        page.goto(base+'?map=baseline');ready()
        assert page.evaluate('__atlasState.id')=='painted'
        assert page.evaluate('__atlasConfig.frame.version')=='clouds-02'
        assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
        assert not errors,errors
        assert not missing,missing
        if not args.url:
            check_desktop_events(browser, base)
        browser.close()
    save(output/f'{args.browser}-checks.json',{'status':'passed','url':args.url,'release':expected['release'],
         'projectSubpath':True,'originalEventViewAndRecommendations':True,'nativeTiles':True,
         'mobileWidths':[390,320],'cloudMapOnly':True,'errors':errors,'missing':missing})
    print(f'PASS ({args.browser}): public atlas, project subpath, desktop and mobile start views, native tiles, original view, recommendations, cloud map only.')


if __name__=='__main__':main()
