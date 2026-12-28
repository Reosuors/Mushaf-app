(function(){
  var html=document.documentElement, btn=document.getElementById('langBtn');
  var nodes=[].slice.call(document.querySelectorAll('[data-en]'));
  nodes.forEach(function(n){n.setAttribute('data-ar',n.innerHTML)});
  var imgs=[].slice.call(document.querySelectorAll('[data-en-alt]'));
  imgs.forEach(function(n){n.setAttribute('data-ar-alt',n.getAttribute('alt'))});
  var arTitle=document.title, enTitle='Mushaf — Download for every device';
  function setLang(l){
    var en=l==='en';
    html.lang=en?'en':'ar'; html.dir=en?'ltr':'rtl';
    nodes.forEach(function(n){n.innerHTML=en?n.getAttribute('data-en'):n.getAttribute('data-ar')});
    imgs.forEach(function(n){n.alt=en?n.getAttribute('data-en-alt'):n.getAttribute('data-ar-alt')});
    btn.textContent=en?'العربية':'English';
    document.title=en?enTitle:arTitle;
    try{localStorage.setItem('mushaf-dl-lang',l)}catch(e){}
  }
  btn.addEventListener('click',function(){setLang(html.lang==='en'?'ar':'en')});
  var q=(location.search.match(/[?&]lang=(en|ar)/)||[])[1], saved=null;
  try{saved=localStorage.getItem('mushaf-dl-lang')}catch(e){}
  if((q||saved)==='en') setLang('en');

  function markDevice(){
    var ua=navigator.userAgent||'', id='c-web';
    var iPadOS=/Macintosh/.test(ua)&&navigator.maxTouchPoints>1;
    if(/Android/i.test(ua)) id='c-android';
    else if(/iPhone|iPad|iPod/.test(ua)||iPadOS) id='c-ios';
    else if(/Windows/.test(ua)) id='c-win';
    else if(/Macintosh|Mac OS X/.test(ua)) id='c-mac';
    else if(/Linux/i.test(ua)&&/x86_64|amd64/i.test(ua)&&!document.getElementById('c-linux').hidden) id='c-linux';
    [].slice.call(document.querySelectorAll('.card.mine')).forEach(function(c){c.classList.remove('mine')});
    var mine=document.getElementById(id);
    if(mine){mine.classList.add('mine'); if(mine.parentNode.firstElementChild!==mine) mine.parentNode.insertBefore(mine,mine.parentNode.firstElementChild);}
  }
  markDevice();

  // Keep the known-good fallback links unless the latest release is complete.
  var apk='Mushaf.apk', win='Mushaf-Setup.exe', mac='Mushaf.dmg', linux='Mushaf-linux-x86_64.AppImage';
  var root='https://github.com/Reosuors/Mushaf-app/releases/download/';
  fetch('https://api.github.com/repos/Reosuors/Mushaf-app/releases/latest',{headers:{Accept:'application/vnd.github+json'}})
    .then(function(r){return r.ok?r.json():null}).then(function(rel){
      if(!rel||rel.draft||rel.prerelease||!Array.isArray(rel.assets)) return;
      var tag=String(rel.tag_name||'');
      if(!/^v\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(tag)) return;
      var v=tag.slice(1);
      // Android, Windows and macOS must all be in the release before the page trusts it.
      // Linux is shown only when that build is actually there, so a missing AppImage can
      // never freeze the whole page on an old version again.
      var required=[apk,win,mac], expected=required.slice();
      function findAsset(name){
        return rel.assets.find(function(a){return a&&a.name===name&&a.label==='Mushaf '+v&&a.state==='uploaded'&&a.size>0&&a.browser_download_url===root+tag+'/'+name&&/^sha256:[0-9a-f]{64}$/.test(a.digest||'')});
      }
      var assets=required.map(findAsset);
      if(!assets.every(Boolean)) return;
      var linuxAsset=findAsset(linux);
      if(linuxAsset){ expected.push(linux); assets.push(linuxAsset); }
      assets.forEach(function(a){
        var link=document.querySelector('[data-binary="'+a.name+'"]');
        var el=document.querySelector('[data-size="'+a.name+'"]');
        var w=document.querySelector('[data-size-wrap="'+a.name+'"]');
        if(link) link.href=a.browser_download_url;
        if(el&&w){ el.textContent=Math.round(a.size/1048576)+' MB'; w.hidden=false; }
      });
      ['ver','ver2'].forEach(function(i){var e=document.getElementById(i); if(e) e.textContent=v});
      if(expected.indexOf(linux)!==-1){
        document.getElementById('c-linux').hidden=false;
        var p=document.getElementById('platforms');
        p.setAttribute('data-en','Android · iPhone · Windows · Linux · Mac · Web');
        p.setAttribute('data-ar','أندرويد · آيفون · ويندوز · لينكس · ماك · ويب');
        p.textContent=p.getAttribute(html.lang==='en'?'data-en':'data-ar');
        markDevice();
      }
    }).catch(function(){});

  // On the app's own domain: an older app service worker may have stored this page as the
  // offline app shell. Put the real app shell back so the app still opens offline.
  if(location.hostname==='mishafapp32.vercel.app' && window.caches){
    caches.keys().then(function(keys){
      keys.filter(function(k){return k.indexOf('mushaf-static-')===0}).forEach(function(k){
        caches.open(k).then(function(c){
          c.match('/index.html').then(function(res){
            if(!res) return;
            return res.clone().text().then(function(t){
              if(t.indexOf('id="langBtn"')!==-1){
                return fetch('/index.html',{cache:'reload'}).then(function(r){ if(r.ok) return c.put('/index.html',r); });
              }
            });
          });
        });
      });
    }).catch(function(){});
  }
})();
