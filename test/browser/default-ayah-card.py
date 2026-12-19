from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
root=Path(__file__).resolve().parents[2];srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'dist'));Thread(target=srv.serve_forever,daemon=True).start();url=f'http://localhost:{srv.server_port}/'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 for lang,width in [('en',430),('ar',320)]:
  c=b.new_context(viewport={'width':width,'height':850},is_mobile=True,has_touch=True,service_workers='block',accept_downloads=True);p=c.new_page();p.on("pageerror",lambda e:print("PAGE ERROR",e,flush=True))
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort());p.add_init_script(f"localStorage.setItem('mushaf_lang','{lang}');window.sharedPNG=null;window.useFileShare=true;Object.defineProperties(navigator,{{canShare:{{value:()=>window.useFileShare,configurable:true}},share:{{value:async a=>{{let f=a.files?.[0];window.sharedPNG={{name:f?.name,mime:f?.type,bytes:[...new Uint8Array(await f.slice(0,8).arrayBuffer())],text:a.text||null}}}},configurable:true}}}});")
  p.goto(url);p.get_by_text('Al-Fatihah' if lang=='en' else 'الفاتحة',exact=True).first.click(); p.get_by_role('button',name='Ayah Card' if lang=='en' else 'بطاقة آية للمشاركة',exact=True).first.click();d=p.get_by_role('dialog');expect(d).to_be_visible(); d.get_by_role('combobox').select_option('52');s=d.get_by_role('button',name='Share image' if lang=='en' else 'مشاركة الصورة');expect(s).to_be_enabled();s.click();p.wait_for_function('!!window.sharedPNG');got=p.evaluate('window.sharedPNG');assert got=={'name':'Ayah-1-1.png','mime':'image/png','bytes':[137,80,78,71,13,10,26,10],'text':None},got
  p.evaluate('window.useFileShare=false');expect(s).to_be_enabled();
  with p.expect_download() as down:s.click()
  assert down.value.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n';p.screenshot(path=f'/downloads/Mushaf-default-ayah-card-{lang}.png');c.close();print(lang,width,'default card shares a PNG file and falls back to PNG download where sharing is unavailable')
