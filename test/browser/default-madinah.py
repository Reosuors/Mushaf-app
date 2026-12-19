from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect,sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
root=Path(__file__).resolve().parents[2];srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'dist'));Thread(target=srv.serve_forever,daemon=True).start();url=f'http://localhost:{srv.server_port}/'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
 for width,height,lang in [(320,820,'ar'),(740,390,'en')]:
  p=b.new_page(viewport={'width':width,'height':height},locale=lang,is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce');p.set_default_timeout(6500);errs=[];p.on('pageerror',lambda e:errs.append(str(e)));p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort());p.add_init_script(f"localStorage.setItem('mushaf_lang','{lang}');")
  tr=lambda ar,en: ar if lang=='ar' else en
  p.goto(url);p.get_by_text(tr('الفاتحة','Al-Fatihah'),exact=True).first.click();p.get_by_role('button',name=tr('مصحف صفحات','Mushaf pages'),exact=True).click();image=p.locator('.mp-printed-folio[data-mushaf-page="1"] img');expect(image).to_be_visible();assert image.evaluate('n=>n.complete&&n.naturalWidth>0');assert image.evaluate('''img=>{const r=img.getBoundingClientRect(),a=img.closest('.mp-art-scroller').getBoundingClientRect();return a.left-1<=r.left&&a.right+1>=r.right&&a.top-1<=r.top&&a.bottom+1>=r.bottom&&r.bottom<=innerHeight&&r.height>110}''');p.screenshot(path=f'/downloads/Mushaf-default-madinah-{lang}.png');
  p.get_by_role('button',name=tr('تكبير الصفحة','Zoom in'),exact=True).click();expect(p.locator('.mp-art-scroller')).to_have_attribute('data-zoomed','true');p.get_by_role('button',name=tr('ملاءمة الصفحة','Fit page'),exact=True).click();expect(p.locator('.mp-art-scroller')).not_to_have_attribute('data-zoomed','true');p.get_by_role('button',name=tr('العرض المرن','Flexible layout'),exact=True).click();expect(p.locator('.mp-folio[data-mushaf-page="1"]')).to_be_visible();p.get_by_role('button',name=tr('طبعة المدينة','Printed Madinah'),exact=True).click();expect(image).to_be_visible();p.get_by_role('button',name=tr('الصفحة التالية','Next page'),exact=True).click();expect(p.locator('.mp-printed-folio[data-mushaf-page="2"] img')).to_be_visible();assert not errs,errs;print(width,height,lang,'unclipped plate, zoom, fit, switch and turn');p.close()
