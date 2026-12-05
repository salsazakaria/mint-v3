/* ==========================================================================
   Mint — page interactions
   - scroll reveals ([data-reveal], stagger with data-reveal-delay)
   - mobile menu
   - horizontal card rail arrows
   - agent terminal playback
   - copy-to-clipboard buttons ([data-copy])
   ========================================================================== */
(function () {
  'use strict';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- scroll reveal ---------- */
  function initReveal() {
    const els = document.querySelectorAll('[data-reveal]');
    els.forEach((el) => {
      const d = el.getAttribute('data-reveal-delay');
      if (d) el.style.setProperty('--reveal-delay', d + 'ms');
    });
    if (REDUCED || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    els.forEach((el) => io.observe(el));
  }

  /* ---------- nav: mobile menu + border on scroll ---------- */
  function initNav() {
    const nav = document.querySelector('[data-nav]');
    const btn = document.querySelector('[data-menu-btn]');
    const menu = document.querySelector('[data-menu]');
    if (btn && menu) {
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        menu.classList.toggle('hidden', open);
        document.body.classList.toggle('overflow-hidden', !open);
      });
      menu.querySelectorAll('a').forEach((a) =>
        a.addEventListener('click', () => {
          btn.setAttribute('aria-expanded', 'false');
          menu.classList.add('hidden');
          document.body.classList.remove('overflow-hidden');
        })
      );
    }
    if (nav) {
      const onScroll = () => nav.classList.toggle('border-line', window.scrollY > 8);
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }
  }

  /* ---------- rail arrows ---------- */
  function initRails() {
    document.querySelectorAll('[data-rail]').forEach((rail) => {
      const id = rail.getAttribute('data-rail');
      const prev = document.querySelector(`[data-rail-prev="${id}"]`);
      const next = document.querySelector(`[data-rail-next="${id}"]`);
      const step = () => (rail.firstElementChild ? rail.firstElementChild.getBoundingClientRect().width : 320);
      const update = () => {
        if (prev) prev.disabled = rail.scrollLeft < 4;
        if (next) next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 4;
      };
      prev && prev.addEventListener('click', () => rail.scrollBy({ left: -step(), behavior: 'smooth' }));
      next && next.addEventListener('click', () => rail.scrollBy({ left: step(), behavior: 'smooth' }));
      rail.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      update();
    });
  }

  /* ---------- terminal playback ---------- */
  function initTerminal() {
    const term = document.querySelector('[data-terminal]');
    if (!term) return;
    const lines = [...term.querySelectorAll('.term-line')];
    if (REDUCED) {
      lines.forEach((l) => l.classList.add('on'));
      return;
    }
    let played = false;
    const play = () => {
      if (played) return;
      played = true;
      lines.forEach((l, i) => {
        const delay = parseInt(l.dataset.at || String(i * 420), 10);
        setTimeout(() => l.classList.add('on'), delay);
      });
    };
    const io = new IntersectionObserver((e) => e[0].isIntersecting && play(), { threshold: 0.35 });
    io.observe(term);
  }

  /* ---------- copy buttons ---------- */
  function initCopy() {
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = document.querySelector(btn.getAttribute('data-copy'));
        const text = target ? target.innerText.trim() : btn.getAttribute('data-copy-text') || '';
        try {
          await navigator.clipboard.writeText(text);
          const label = btn.querySelector('[data-copy-label]');
          if (label) {
            const prev = label.textContent;
            label.textContent = 'Copied';
            setTimeout(() => (label.textContent = prev), 1400);
          }
        } catch (_) { /* clipboard unavailable — ignore */ }
      });
    });
  }

  /* ---------- live counter (credits / models) ---------- */
  function initCounters() {
    const els = document.querySelectorAll('[data-count]');
    const fmt = new Intl.NumberFormat('en-US');
    const run = (el) => {
      const to = parseFloat(el.getAttribute('data-count'));
      if (REDUCED) { el.textContent = fmt.format(to); return; }
      const dur = 1400, start = performance.now();
      const tick = (now) => {
        const p = Math.min((now - start) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 4);
        el.textContent = fmt.format(Math.round(to * eased));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.6 });
    els.forEach((el) => io.observe(el));
  }

  /* ---------- year ---------- */
  function initYear() {
    document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initReveal();
    initNav();
    initRails();
    initTerminal();
    initCopy();
    initCounters();
    initYear();
  });
})();
