/* Mezzita · animaciones de funciones (assets/anim, src/_partials/anim-*.html).
   Cada escena es un <figure class="mz-anim" data-loop="segundos"> con un <svg> adentro: todo el texto vive en el SVG,
   así no gasta los caracteres que lee el asistente (build.py texto_plano quita <svg>).

   El SVG ya trae el cuadro final. Este script solo lo pone en movimiento:
   - data-a="efecto entra [sale]"  aparece en el segundo «entra» (fade, up, down, left, right, pop) y se va en «sale»
                                    (sin «sale», al final de la vuelta). Sale siempre con un fundido corto.
   - data-m="t transform [dur]; …"  pasa por esas posiciones: desde t se mueve a la nueva en dur segundos (0,6 por
                                    defecto). La primera es la posición al empezar la vuelta; el SVG trae la última.
   - class="x"                      solo existe en movimiento (estados intermedios): sin animación no se dibuja.
   Arranca al entrar en pantalla, se pausa al salir o con la pestaña oculta, y vuelve a empezar sola (loop).
   Con «reducir movimiento» no hace nada: queda el cuadro final, quieto. Solo anima transform y opacity. */
(function () {
  'use strict';
  if (window.MZAnim) return;
  window.MZAnim = 1;
  var reduce = !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE_IN = 'cubic-bezier(.23,1,.32,1)';   // entra: arranca rápido y se asienta
  var EASE_MOVE = 'cubic-bezier(.65,0,.35,1)'; // se mueve en pantalla: tranquilo en los dos extremos
  var FROM = { up: 'translateY(10px)', down: 'translateY(-10px)', left: 'translateX(-14px)', right: 'translateX(14px)', pop: 'scale(.9)' };
  var T_IN = 0.38, T_OUT = 0.3, T_MOVE = 0.6, TAIL = 0.55;

  function frame(off, op, tf, easing) {
    var f = { offset: Math.max(0, Math.min(1, off)), opacity: op };
    if (tf) f.transform = tf;
    if (easing) f.easing = easing;
    return f;
  }

  /* data-a: entra y sale dentro de una vuelta de «loop» segundos. */
  function enterFrames(spec, loop) {
    var p = spec.trim().split(/\s+/), fx = p[0], tin = +p[1] || 0;
    var tout = p[2] !== undefined ? +p[2] : loop - TAIL;
    var from = FROM[fx], shown = from ? 'none' : null, k = [];
    if (tin > 0) k.push(frame(0, 0, from));
    k.push(frame(tin / loop, 0, from, EASE_IN));
    k.push(frame((tin + T_IN) / loop, 1, shown));
    k.push(frame(tout / loop, 1, shown, 'ease'));
    k.push(frame((tout + T_OUT) / loop, 0, shown));
    if ((tout + T_OUT) / loop < 1) k.push(frame(1, 0, shown));
    return k;
  }

  /* data-m: posiciones en el tiempo. */
  function moveFrames(spec, loop) {
    var steps = spec.split(';').map(function (s) {
      var m = s.trim().match(/^([\d.]+)\s+(.+?)(?:\s+([\d.]+))?$/);
      return m && { t: +m[1], tf: m[2], d: m[3] ? +m[3] : T_MOVE };
    }).filter(Boolean);
    var k = [{ offset: 0, transform: steps[0].tf }];
    for (var i = 1; i < steps.length; i++) {
      k.push({ offset: steps[i].t / loop, transform: steps[i - 1].tf, easing: EASE_MOVE });
      k.push({ offset: Math.min(1, (steps[i].t + steps[i].d) / loop), transform: steps[i].tf });
    }
    if (k[k.length - 1].offset < 1) k.push({ offset: 1, transform: steps[steps.length - 1].tf });
    return k;
  }

  function setup(fig) {
    if (reduce || !fig.animate || fig.classList.contains('is-ready')) return;
    var loop = +fig.getAttribute('data-loop') || 12, ms = loop * 1000, anims = [];
    var opts = { duration: ms, iterations: Infinity, fill: 'both' };
    try {
      [].forEach.call(fig.querySelectorAll('[data-a]'), function (el) { anims.push(el.animate(enterFrames(el.getAttribute('data-a'), loop), opts)); });
      [].forEach.call(fig.querySelectorAll('[data-m]'), function (el) { anims.push(el.animate(moveFrames(el.getAttribute('data-m'), loop), opts)); });
    } catch (e) { // un navegador viejo: se quita lo que alcanzó a crear y queda el cuadro final
      anims.forEach(function (a) { a.cancel(); });
      fig.classList.remove('is-live');
      return;
    }
    anims.forEach(function (a) { a.pause(); });
    fig.classList.add('is-ready');
    var inview = false, playing = false;
    function play() {
      if (playing || document.hidden) return;
      playing = true;
      var t = anims.length ? anims[0].currentTime : 0;
      anims.forEach(function (a) { a.currentTime = t; a.play(); });
      fig.classList.add('is-play');
    }
    function pause() {
      if (!playing) return;
      playing = false;
      anims.forEach(function (a) { a.pause(); });
      fig.classList.remove('is-play');
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { inview = e.isIntersecting; if (inview) play(); else pause(); });
      }, { threshold: 0.25 }).observe(fig);
    } else { inview = true; play(); }
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else if (inview) play(); });
  }

  function init() { [].forEach.call(document.querySelectorAll('.mz-anim'), setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
