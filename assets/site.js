/* Mezzita · comportamiento compartido.
   Movimiento con una sola regla: rápido, con salida suave, y solo donde ayuda a entender. */
(function(){
  'use strict';
  document.documentElement.classList.add('js');
  var WA_NUMBER = '59162506518';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = !window.matchMedia || window.matchMedia('(hover: hover)').matches;

  /* ---------------------------------------------------------- Código de socio */
  var refCode = '';
  try{
    var q = new URLSearchParams(location.search), c = q.get('s') || q.get('ref');
    if(c){ c = c.toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,12); if(c) localStorage.setItem('op_ref', JSON.stringify({c:c, t:Date.now()})); }
    var st = JSON.parse(localStorage.getItem('op_ref') || 'null');
    if(st && Date.now() - st.t < 90*864e5) refCode = st.c;
  }catch(e){}
  function waHref(text){
    var t = text + (refCode ? '\n\nCódigo socio: ' + refCode : '');
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(t);
  }
  function paint(root){
    (root || document).querySelectorAll('[data-wa]').forEach(function(a){
      a.href = waHref(a.getAttribute('data-wa')); a.target = '_blank'; a.rel = 'noopener';
      if(a.classList.contains('btn') && !a.querySelector('.wa-ic')){
        a.insertAdjacentHTML('afterbegin', '<svg class="wa-ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c.6.3 1.1.4 1.5.6.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2c-.1-.1-.3-.2-.5-.3z"/></svg>');
      }
    });
  }
  window.OP = { waHref: waHref, refCode: refCode, paint: paint };
  paint();
  if(refCode){
    document.querySelectorAll('a[href*="demo/"]').forEach(function(a){
      try{ var u = new URL(a.getAttribute('href'), location.href); u.searchParams.set('s', refCode); a.href = u.href; }catch(e){}
    });
  }

  /* ---------------------------------------------------------- Revelado al scroll */
  if(!reduce && 'IntersectionObserver' in window){
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }); }, {rootMargin: '0px 0px -8% 0px', threshold: .08});
    document.querySelectorAll('.rv').forEach(function(el){ io.observe(el); });
  } else {
    document.querySelectorAll('.rv').forEach(function(el){ el.classList.add('in'); });
  }

  /* ---------------------------------------------------------- Barra de vidrio */
  function setupHeader(){
    var header = document.getElementById('hd');
    if(!header) return;
    var capsule = header.querySelector('[data-nav-capsule]');
    var burger = header.querySelector('.burger');
    var sheet = document.getElementById('mnav');
    var bar = document.getElementById('progress');
    var condensed = null;
    function onScroll(){
      var want = window.scrollY > 24;
      if(want !== condensed){ condensed = want; header.classList.toggle('is-condensed', want); }
      if(bar){ var max = document.documentElement.scrollHeight - window.innerHeight; bar.style.width = (max > 0 ? Math.min(100, window.scrollY / max * 100) : 0) + '%'; }
    }
    onScroll();
    window.addEventListener('scroll', onScroll, {passive:true});
    if(burger && sheet){
      function setOpen(open){ sheet.hidden = !open; burger.setAttribute('aria-expanded', open ? 'true' : 'false'); burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú'); }
      burger.addEventListener('click', function(){ setOpen(sheet.hidden); });
      document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && !sheet.hidden){ setOpen(false); burger.focus(); } });
      document.addEventListener('click', function(e){ if(!sheet.hidden && !header.contains(e.target)) setOpen(false); });
      window.addEventListener('resize', function(){ if(window.innerWidth > 980 && !sheet.hidden) setOpen(false); }, {passive:true});
    }
    setupMenus(header);
    if(!capsule || reduce || !canHover) return;
    var raf = null;
    header.addEventListener('mousemove', function(e){
      var r = capsule.getBoundingClientRect(); if(!r.width) return;
      var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      if(!raf) raf = requestAnimationFrame(function(){ raf = null; capsule.style.setProperty('--mx', (px * 100).toFixed(1) + '%'); capsule.style.setProperty('--my', (py * 100).toFixed(1) + '%'); });
    }, {passive:true});
    var nav = capsule.querySelector('nav'), lens = capsule.querySelector('[data-nav-lens]');
    if(!nav || !lens) return;
    nav.classList.add('has-lens');
    var shown = false;
    function place(pill){ var n = nav.getBoundingClientRect(), p = pill.getBoundingClientRect(); lens.style.width = p.width + 'px'; lens.style.transform = 'translateX(' + (p.left - n.left) + 'px)'; }
    nav.querySelectorAll('.pill').forEach(function(pill){
      pill.addEventListener('mouseenter', function(){
        if(!shown){ lens.style.transition = 'none'; place(pill); void lens.offsetWidth; lens.style.transition = ''; } else place(pill);
        lens.style.opacity = '1'; shown = true;
      });
    });
    nav.addEventListener('mouseleave', function(){ lens.style.opacity = '0'; shown = false; });
  }

  /* ---------------------------------------------------------- Menús «Producto» y «Recursos» del header
     Sin JavaScript, el botón es un enlace a la primera opción y el CSS abre el menú con :hover y :focus-within.
     Aquí: clic o toque abre y cierra; con mouse se abre al pasar; Esc cierra; flechas, Inicio y Fin recorren. */
  function setupMenus(header){
    var dds = [].slice.call(header.querySelectorAll('[data-dd]'));
    if(!dds.length) return;
    function set(dd, open){
      dd.classList.toggle('open', open);
      dd.querySelector('[data-dd-btn]').setAttribute('aria-expanded', open ? 'true' : 'false');
      if(!open) dd.hovered = false;
    }
    function closeAll(except){ dds.forEach(function(d){ if(d !== except && d.classList.contains('open')) set(d, false); }); }
    dds.forEach(function(dd){
      var btn = dd.querySelector('[data-dd-btn]'), menu = dd.querySelector('.nav-dd-menu'), timer = null;
      if(!btn || !menu) return;
      btn.setAttribute('role', 'button');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', menu.id);
      function items(){ return [].slice.call(menu.querySelectorAll('a')); }
      btn.addEventListener('click', function(e){
        e.preventDefault();
        // abierto al pasar el mouse: el clic lo deja fijo; si no, abre o cierra
        if(dd.hovered){ dd.hovered = false; return; }
        var open = !dd.classList.contains('open'); closeAll(dd); set(dd, open);
      });
      btn.addEventListener('keydown', function(e){
        if(e.key === 'ArrowDown' || e.key === ' '){ e.preventDefault(); closeAll(dd); set(dd, true); items()[0].focus(); }
      });
      menu.addEventListener('keydown', function(e){
        var list = items(), i = list.indexOf(document.activeElement);
        if(e.key === 'ArrowDown'){ e.preventDefault(); list[(i + 1) % list.length].focus(); }
        else if(e.key === 'ArrowUp'){ e.preventDefault(); if(i <= 0) btn.focus(); else list[i - 1].focus(); }
        else if(e.key === 'Home'){ e.preventDefault(); list[0].focus(); }
        else if(e.key === 'End'){ e.preventDefault(); list[list.length - 1].focus(); }
      });
      dd.addEventListener('keydown', function(e){ if(e.key === 'Escape' && dd.classList.contains('open')){ set(dd, false); btn.focus(); } });
      dd.addEventListener('focusout', function(e){ if(!dd.contains(e.relatedTarget)) set(dd, false); });
      if(canHover){
        dd.addEventListener('mouseenter', function(){
          clearTimeout(timer);
          if(!dd.classList.contains('open')){ closeAll(dd); set(dd, true); dd.hovered = true; }
        });
        dd.addEventListener('mouseleave', function(){ clearTimeout(timer); timer = setTimeout(function(){ set(dd, false); }, 180); });
      }
    });
    document.addEventListener('click', function(e){ if(!(e.target.closest && e.target.closest('[data-dd]'))) closeAll(); });
  }

  document.querySelectorAll('[data-year]').forEach(function(n){ n.textContent = new Date().getFullYear(); });
  setupHeader();

  /* ---------------------------------------------------------- Barra fija móvil
     Con botón principal en la primera sección, la barra aparece cuando ese botón sale por arriba y se va
     cuando se ve el último botón principal de la página. Sin botón en la primera sección: siempre visible. */
  (function(){
    var bar = document.querySelector('.mbar');
    var hero = document.querySelector('main > :first-child a.btn-primary[data-wa]');
    if(!bar || !hero || !('IntersectionObserver' in window)){ if(bar) bar.classList.add('on'); return; }
    var all = document.querySelectorAll('main a.btn-primary[data-wa]');
    var last = all[all.length - 1];
    var past = false, atEnd = false;
    function paintBar(){ bar.classList.toggle('on', past && !atEnd); }
    new IntersectionObserver(function(es){
      var e = es[es.length - 1];
      past = !e.isIntersecting && e.boundingClientRect.bottom < 0;
      paintBar();
    }).observe(hero);
    if(last && last !== hero){
      new IntersectionObserver(function(es){ atEnd = es[es.length - 1].isIntersecting; paintBar(); }).observe(last);
    }
  })();
})();
/* pestañas de los diagramas de flujo */
document.addEventListener('click', function(e){
  var t = e.target.closest('[data-flow]'); if(!t) return;
  var k = t.getAttribute('data-flow'), box = t.closest('.flows-tabs').parentNode;
  box.querySelectorAll('[data-flow]').forEach(function(b){ b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
  box.querySelectorAll('.fc').forEach(function(f){ if(f.id === 'fc-' + k) f.setAttribute('data-on', ''); else f.removeAttribute('data-on'); });
});
