from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
root=Path(__file__).resolve().parents[2];srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'dist'));Thread(target=srv.serve_forever,daemon=True).start();url=f'http://localhost:{srv.server_port}/'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 for width,height,lang in [(320,820,'ar'),(430,850,'en'),(740,390,'en')]:
  p=b.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,service_workers='block');p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort());p.add_init_script(f"localStorage.setItem('mushaf_lang','{lang}');");p.goto(url+'#verse/2/255');p.wait_for_function('''()=>{const n=document.querySelector('article[data-ayah="255"]'),bar=document.querySelector('[data-classic-reader-bar]');if(!n||!bar)return false;const a=n.getBoundingClientRect(),r=bar.getBoundingClientRect();return a.top>=r.bottom-1&&a.top<r.bottom+28&&n.querySelector('p').getBoundingClientRect().top<innerHeight-66;}''');p.wait_for_timeout(400);p.screenshot(path=f'/downloads/Mushaf-verse-start-qa-{width}.png');p.close();print(lang,width,height,'verse start fixed below sticky reader toolbar');
