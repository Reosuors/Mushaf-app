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
 for lang,label,bad,good,error,surah,pages in [('ar','رقم الصفحة','٩٩٩','١','أدخل رقم صفحة','سورة الفاتحة','مصحف صفحات'),('en','Page number','999','1','Enter a whole','Al-Fatihah','Mushaf pages'),('fr','Numéro de page','999','1','Saisissez','Al-Fatihah','Mushaf pages')]:
  p=b.new_page(viewport={'width':360,'height':800},service_workers='block',reduced_motion='reduce');p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort());p.add_init_script(f"localStorage.setItem('mushaf_lang','{lang}');");p.goto(url)
  field=p.get_by_role('textbox',name=label,exact=True);alert=p.get_by_role('alert');field.fill(bad);field.press('Enter');expect(alert).to_contain_text(error);expect(field).to_have_attribute('aria-invalid','true');expect(field).to_be_focused();
  if lang in ['ar','en']: p.wait_for_timeout(320);p.screenshot(path=f'/downloads/Mushaf-default-page-error-{lang}.png')
  field.fill('1e2');field.press('Enter');expect(alert).to_contain_text(error);field.fill(good);expect(alert).to_have_count(0);field.press('Enter');expect(p).to_have_url(url+'#page/madinah-1441/1');expect(p.locator('[data-mushaf-page="1"]')).to_be_visible();field.fill(bad);field.press('Enter');expect(alert).to_contain_text(error);expect(p.locator('[data-mushaf-page="1"]')).to_be_visible();field.fill('۲');field.press('Enter');expect(p.locator('[data-mushaf-page="2"]')).to_be_visible();print(lang,'range, format, ARIA, valid submit, unchanged invalid page and Persian digits');p.close()
