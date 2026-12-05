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

  /* ---------- nav: mobile drawer (from the right) + border on scroll ---------- */
  function initNav() {
    const nav = document.querySelector('[data-nav]');
    const btn = document.querySelector('[data-menu-btn]');
    const menu = document.querySelector('[data-menu]');
    const overlay = document.querySelector('[data-menu-overlay]');
    const closeBtn = document.querySelector('[data-menu-close]');
    const root = document.documentElement;

    if (btn && menu) {
      const setOpen = (open) => {
        root.classList.toggle('menu-open', open);
        btn.setAttribute('aria-expanded', String(open));
        if (open) menu.removeAttribute('inert');
        else menu.setAttribute('inert', '');
        document.body.style.overflow = open ? 'hidden' : '';
        if (open) (closeBtn || menu).focus({ preventScroll: true });
        else btn.focus({ preventScroll: true });
      };
      const isOpen = () => root.classList.contains('menu-open');

      btn.addEventListener('click', () => setOpen(!isOpen()));
      closeBtn && closeBtn.addEventListener('click', () => setOpen(false));
      overlay && overlay.addEventListener('click', () => setOpen(false));
      menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => isOpen() && setOpen(false)));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false); });
      // close if the viewport grows past the mobile breakpoint
      window.matchMedia('(min-width: 768px)').addEventListener('change', (e) => { if (e.matches && isOpen()) setOpen(false); });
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

  /* ---------- hero films: play back to back with a crossfade ---------- */
  function initHeroVideos() {
    const wrap = document.querySelector('[data-hero-videos]');
    if (!wrap) return;
    const vids = [...wrap.querySelectorAll('[data-hero-video]')];
    const segs = [...wrap.querySelectorAll('[data-hero-seg]')];
    if (!vids.length) return;
    let current = 0;
    let inView = true;

    const show = (i) => {
      vids.forEach((v, k) => {
        v.style.opacity = k === i ? '1' : '0';
        if (k !== i) v.pause();
      });
      segs.forEach((s, k) => s.setAttribute('aria-selected', String(k === i)));
    };

    const play = (i) => {
      current = i;
      const v = vids[i];
      v.currentTime = 0;
      v.preload = 'auto';
      // warm up the next film while this one plays
      const next = vids[(i + 1) % vids.length];
      if (next !== v) next.preload = 'auto';
      show(i);
      if (!REDUCED && inView) v.play().catch(() => {});
    };

    vids.forEach((v, i) => {
      v.muted = true; // belt and braces: autoplay requires muted
      v.addEventListener('ended', () => play((i + 1) % vids.length));
      v.addEventListener('timeupdate', () => {
        const bar = segs[i] && segs[i].firstElementChild;
        if (bar && v.duration) bar.style.width = (v.currentTime / v.duration) * 100 + '%';
        segs.forEach((s, k) => { if (k < i) s.firstElementChild.style.width = '100%'; if (k > i) s.firstElementChild.style.width = '0%'; });
      });
    });
    segs.forEach((s, i) => s.addEventListener('click', () => play(i)));

    // pause when the hero scrolls out of view, resume when it returns
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      const v = vids[current];
      if (inView && !REDUCED) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.15 }).observe(wrap);

    if (REDUCED) vids[0].pause();
    show(0);
    heroIntro(vids[0], wrap.querySelector('[data-hero-dither]'));
  }

  /* ---------- hero intro: live dither -> black & white video ----------
     Timeline (seconds of the first film):
       0.0 - 1.6  video drawn as 1-bit ordered dither; pixel size eases 14px -> 3px
       1.2 - 2.4  dither layer dissolves (Bayer pattern) into the real video
     The first film itself stays black & white throughout (CSS grayscale on
     the <video>). Runs once per page load. Reduced motion: no dither. */
  function heroIntro(video, canvas) {
    const ease = (x) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);
    if (!canvas) return;
    if (REDUCED) { canvas.remove(); return; }

    const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
      3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map((v) => (v + 0.5) / 64);
    const ctx = canvas.getContext('2d');
    const src = document.createElement('canvas');
    const sctx = src.getContext('2d', { willReadFrequently: true });
    let done = false;

    const frame = () => {
      if (done) return;
      const t = video.currentTime || 0;

      // dither layer
      const fade = ease((t - 1.2) / 1.2);           // 0 = fully dithered, 1 = gone
      if (fade < 1 && video.readyState >= 2) {
        const box = canvas.getBoundingClientRect();
        const cell = 14 - 11 * ease(t / 1.6);       // CSS px per dither pixel
        const W = Math.max(16, Math.round(box.width / cell));
        const H = Math.max(9, Math.round(box.height / cell));
        if (src.width !== W || src.height !== H) { src.width = canvas.width = W; src.height = canvas.height = H; }
        sctx.drawImage(video, 0, 0, W, H);
        let img;
        try { img = sctx.getImageData(0, 0, W, H); } catch (_) { finish(); return; }
        const d = img.data;
        for (let j = 0; j < H; j++) {
          for (let i = 0; i < W; i++) {
            const k = (j * W + i) << 2;
            const b = B8[((j & 7) << 3) + (i & 7)];
            // luminance with a touch of contrast so 1-bit reads well
            let l = (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255;
            l = Math.min(1, Math.max(0, (l - 0.5) * 1.35 + 0.5));
            const v = l > b ? 255 : 9;                // white or page ink (#090909)
            // dissolve: pixels drop out in Bayer order as `fade` rises
            const alpha = b * 0.85 + 0.15 > fade ? 255 : 0;
            d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = alpha;
          }
        }
        ctx.putImageData(img, 0, 0);
        canvas.classList.remove('bg-ink');
      }
      if (fade >= 1 && t > 2.6) return finish();
      if (fade >= 1) canvas.style.opacity = '0';
      requestAnimationFrame(frame);
    };
    const finish = () => { done = true; canvas.remove(); };

    // backup driven by the video clock: requestAnimationFrame is throttled in
    // background tabs, timeupdate still fires, so the intro always completes
    video.addEventListener('timeupdate', () => {
      if (done) return;
      const t = video.currentTime;
      if (t > 2.4) canvas.style.opacity = '0';
      if (t > 2.6) finish();
    });

    // if the first film is skipped (progress bar), end the intro cleanly
    video.addEventListener('pause', () => { if (video.ended || video.style.opacity === '0') finish(); });
    requestAnimationFrame(frame);
  }

  /* ---------- agent bar: "Add Mint to [your agent]" ----------
     Desktop (>=768px): hover or focus morphs the pill into the agent row;
     the wrapper's width animates between the two so the line re-centres smoothly.
     Phone: tap toggles a dropdown. Escape / outside tap closes. */
  function initAgentBar() {
    const bar = document.querySelector('[data-agentbar]');
    if (!bar) return;
    const sw = bar.querySelector('[data-agents]');
    const trigger = bar.querySelector('[data-agents-trigger]');
    const row = bar.querySelector('[data-agents-row]');
    const menu = bar.querySelector('[data-agents-menu]');
    const desktop = window.matchMedia('(min-width: 768px)');
    let open = false;
    let closeTimer = 0;

    const widths = () => ({ closed: trigger.offsetWidth, open: row.scrollWidth });
    const sizeTo = () => {
      if (!desktop.matches) { sw.style.width = ''; return; }
      const w = widths();
      sw.style.width = (open ? w.open : w.closed) + 'px';
    };
    const set = (v) => {
      if (open === v) return;
      open = v;
      bar.classList.toggle('agents-open', v);
      trigger.setAttribute('aria-expanded', String(v));
      if (menu) { if (v && !desktop.matches) menu.removeAttribute('inert'); else menu.setAttribute('inert', ''); }
      sizeTo();
    };

    // desktop: hover intent
    sw.addEventListener('mouseenter', () => { if (desktop.matches) { clearTimeout(closeTimer); set(true); } });
    sw.addEventListener('mouseleave', () => { if (desktop.matches) { closeTimer = setTimeout(() => set(false), 220); } });
    sw.addEventListener('focusin', () => { if (desktop.matches) { clearTimeout(closeTimer); set(true); } });
    sw.addEventListener('focusout', (e) => { if (desktop.matches && !sw.contains(e.relatedTarget)) set(false); });
    // when the pill disappears on open, keep keyboard focus inside the row
    trigger.addEventListener('keydown', (e) => {
      if (desktop.matches && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowRight')) {
        e.preventDefault(); set(true);
        const first = row.querySelector('a'); first && first.focus();
      }
    });

    // phone: tap to toggle
    trigger.addEventListener('click', () => { if (!desktop.matches) set(!open); });
    document.addEventListener('click', (e) => { if (open && !bar.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { set(false); trigger.focus(); } });
    menu && menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => set(false)));

    desktop.addEventListener('change', () => { set(false); sizeTo(); });
    window.addEventListener('resize', sizeTo);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(sizeTo);
    sizeTo();
  }

  /* ---------- "Connect your [agents]" sentence ----------
     Hover / focus (desktop) or tap (touch) a name to reveal its action.
     The button flips to the left side if it would run off the screen. */
  // TODO: replace with each agent's real setup prompt.
  const AGENT_PROMPT = (agent) =>
    `Connect Mint (https://mint.gg) to ${agent} using the Mint MCP server. ` +
    `Setup guide: https://docs.mint.gg/integrations/mcp`;

  function initAgentSentence() {
    const box = document.querySelector('[data-agents-sentence]');
    if (!box) return;
    const names = [...box.querySelectorAll('.agent-name')];

    const place = (name) => {
      const cta = name.querySelector('[data-agent-cta]');
      if (!cta) return;
      cta.classList.remove('flip');
      const r = cta.getBoundingClientRect();
      // measure where it WOULD sit on the right; flip if it overflows
      const nr = name.getBoundingClientRect();
      if (nr.right + 12 + r.width > document.documentElement.clientWidth - 12) cta.classList.add('flip');
    };
    const activate = (name) => {
      names.forEach((n) => n !== name && n.classList.remove('is-active'));
      if (name) { place(name); name.classList.add('is-active'); }
      box.classList.toggle('has-active', !!name);
    };

    names.forEach((name) => {
      name.addEventListener('mouseenter', () => place(name));
      name.addEventListener('focus', () => place(name));
      // touch: first tap reveals, the button itself then acts
      name.addEventListener('click', (e) => {
        if (e.target.closest('[data-agent-cta]')) return;
        activate(name.classList.contains('is-active') ? null : name);
      });
      name.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { const c = name.querySelector('[data-agent-cta]'); c && c.click(); }
      });
    });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) activate(null); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') activate(null); });

    box.querySelectorAll('[data-copy-prompt]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const label = btn.querySelector('[data-label]');
        try {
          await navigator.clipboard.writeText(AGENT_PROMPT(btn.dataset.copyPrompt));
          if (label) {
            label.textContent = 'Copied';
            setTimeout(() => (label.textContent = 'Copy setup prompt'), 1400);
          }
        } catch (_) { /* clipboard blocked: ignore */ }
      });
    });
  }

  /* ---------- scroll-driven reveal for the agents sentence ---------- */
  function initAgentsScroll() {
    const sec = document.querySelector('[data-agents-scroll]');
    if (!sec) return;
    const steps = [...sec.querySelectorAll('[data-step]')];
    const guide = sec.querySelector('[data-agents-guide]');
    if (REDUCED) { steps.forEach((s) => s.classList.add('is-shown')); guide && guide.classList.add('is-shown'); return; }

    const update = () => {
      const r = sec.getBoundingClientRect();
      const travel = Math.max(1, r.height - window.innerHeight);
      // 0 when the sticky panel locks in, 1 just before it releases (leave a short hold at the end)
      const p = Math.min(1, Math.max(0, -r.top / (travel * 0.82)));
      const n = steps.length;
      steps.forEach((s, i) => {
        const v = Math.min(1, Math.max(0, (p * n - i) * 1.6));
        s.style.setProperty('--r', v.toFixed(3));
        s.classList.toggle('is-shown', v > 0.6);
      });
      guide && guide.classList.toggle('is-shown', p >= 0.98);
    };
    // update straight from the scroll event (12 elements, cheap) so it never lags behind,
    // even where requestAnimationFrame is throttled
    const onScroll = () => update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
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
    initHeroVideos();
    initAgentBar();
    initAgentSentence();
    initAgentsScroll();
    initYear();
  });
})();
