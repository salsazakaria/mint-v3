/* ==========================================================================
   Mint — page interactions (vanilla JS, no dependencies)
   Each init* function below is self-contained and looks up its own
   data-* hooks; if a hook isn't on the page it simply does nothing.

     initReveal       scroll reveals ([data-reveal], data-reveal-delay)
     initNav          phone drawer ([data-menu-btn]) + header border on scroll
     initProducts     navbar Products dropdown ([data-products]): opens on mouse hover, click/Enter toggles; outside click / Escape closes
     initRails        arrows for the horizontal feature-card rail ([data-rail])
     initTerminal     agent terminal playback in the bento ([data-terminal])
     initCounters     count-up numbers ([data-count])
     initHeroVideos   hero film playlist, progress segments, next arrow
     heroIntro        live Bayer-dither intro over a video (hero + clips)
     initDitherClips  bento / benchmark clips: play in view, dither intro
     initBenchList    benchmark ranking row synced to the film
     initLangMenu     footer language menu
     initAgentBar     top "Add Mint to [your agent]" bar
     initAgentSlot    "Connect to your [agent]" scroll section
     initAgentSetup   click an agent: copy setup prompt + tooltip
     initFaqScroll    FAQ opens one question at a time as you scroll (desktop)
     initSignin       sign-in dialog (also opens on a 'mint:signin' event)
     initPrompt       hero prompt: Build / chips open chat.html and start the build

   Placeholders to replace before launch: CLAUDE_URL, AGENT_PROMPT (below),
   and the auth calls in initSignin.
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
    const nextBtn = document.querySelector('[data-hero-next]');
    nextBtn && nextBtn.addEventListener('click', () => play((current + 1) % vids.length));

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
  function heroIntro(video, canvas, o = {}) {
    const CELL_END = o.cellEnd ?? 1.6, FADE_AT = o.fadeAt ?? 1.2, FADE_LEN = o.fadeLen ?? 1.2;
    const END = FADE_AT + FADE_LEN;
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
      const fade = ease((t - FADE_AT) / FADE_LEN);           // 0 = fully dithered, 1 = gone
      if (fade < 1 && video.readyState >= 2) {
        const box = canvas.getBoundingClientRect();
        const cell = 14 - 11 * ease(t / CELL_END);       // CSS px per dither pixel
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
      if (fade >= 1 && t > END + 0.2) return finish();
      if (fade >= 1) canvas.style.opacity = '0';
      requestAnimationFrame(frame);
    };
    const finish = () => { done = true; canvas.remove(); };

    // backup driven by the video clock: requestAnimationFrame is throttled in
    // background tabs, timeupdate still fires, so the intro always completes
    video.addEventListener('timeupdate', () => {
      if (done) return;
      const t = video.currentTime;
      if (t > END) canvas.style.opacity = '0';
      if (t > END + 0.2 || video.currentTime < (o.lastT ?? 0)) finish();
      o.lastT = t;
    });

    // if the first film is skipped (progress bar), end the intro cleanly
    video.addEventListener('pause', () => { if (video.ended || video.style.opacity === '0') finish(); });
    requestAnimationFrame(frame);
  }

  /* ---------- short clips with a dither intro ([data-dither-clip]) ----------
     A looping muted clip that waits until it is in view, then plays from the
     start with a quick version of the hero intro: dither resolves in ~0.7s
     and dissolves into the real (black & white) video by ~1.1s. Pauses off-screen. */
  function initDitherClips() {
    document.querySelectorAll('[data-dither-clip]').forEach((wrap) => {
      const video = wrap.querySelector('video');
      const canvas = wrap.querySelector('canvas');
      if (!video) return;
      let started = false;
      const io = new IntersectionObserver((entries) => {
        const on = entries[0].isIntersecting;
        if (on && !started) {
          started = true;
          video.currentTime = 0;
          video.play().catch(() => {});
          if (canvas) heroIntro(video, canvas, { cellEnd: 0.7, fadeAt: 0.5, fadeLen: 0.6 });
        } else if (on) {
          video.play().catch(() => {});
        } else if (started) {
          video.pause();
        }
      }, { threshold: 0.5 });
      io.observe(wrap);
      if (REDUCED && canvas) canvas.remove();
    });
  }

  /* ---------- benchmark: highlight the row the film is showing ----------
     Each row carries data-from (seconds into benchmark.mp4 where that entry appears). */
  function initBenchList() {
    const list = document.querySelector('[data-bench-list]');
    const video = document.querySelector('[data-bench-video] video');
    if (!list || !video) return;
    const rows = [...list.querySelectorAll('[data-from]')];
    const at = rows.map((r) => parseFloat(r.dataset.from));
    let cur = -1;
    const sync = () => {
      const t = video.currentTime;
      let i = 0;
      for (let k = 0; k < at.length; k++) if (t >= at[k]) i = k;
      if (i === cur) return;
      if (cur >= 0) rows[cur].classList.remove('is-on');
      rows[i].classList.add('is-on');
      cur = i;
    };
    video.addEventListener('timeupdate', sync);
    video.addEventListener('seeked', sync);
    sync();
  }

  /* ---------- navbar Products dropdown ----------
     Click toggles; outside click or Escape closes and returns focus to the trigger. */
  function initProducts() {
    const root = document.querySelector('[data-products]');
    if (!root) return;
    const trigger = root.querySelector('[data-products-trigger]');
    const menu = root.querySelector('[data-products-menu]');
    const isOpen = () => root.classList.contains('is-open');
    const set = (open) => {
      root.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', String(open));
      if (open) menu.removeAttribute('inert'); else menu.setAttribute('inert', '');
    };
    // mouse: open on hover, close shortly after the pointer leaves (the delay lets it cross the gap
    // between the trigger and the panel). Touch and keyboard keep click / Enter to toggle.
    let leaveT = 0, hoverOpened = false;
    root.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(leaveT);
      if (!isOpen()) { hoverOpened = true; set(true); }
    });
    root.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(leaveT);
      leaveT = setTimeout(() => { hoverOpened = false; set(false); }, 180);
    });
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      // a click right after a hover-open keeps it open instead of closing it
      if (hoverOpened && isOpen()) { hoverOpened = false; return; }
      hoverOpened = false;
      set(!isOpen());
    });
    document.addEventListener('click', (e) => { if (isOpen() && !root.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { set(false); trigger.focus(); }
    });
  }

  /* ---------- footer language menu ----------
     Click toggles; outside click or Escape closes and returns focus to the trigger. */
  function initLangMenu() {
    const root = document.querySelector('[data-lang]');
    if (!root) return;
    const trigger = root.querySelector('[data-lang-trigger]');
    const menu = root.querySelector('[data-lang-menu]');
    const set = (open) => {
      root.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', String(open));
      if (open) {
        menu.removeAttribute('inert');
        const cur = menu.querySelector('[aria-current]');
        if (cur) cur.scrollIntoView({ block: 'nearest' });
      } else menu.setAttribute('inert', '');
    };
    trigger.addEventListener('click', (e) => { e.stopPropagation(); set(!root.classList.contains('is-open')); });
    document.addEventListener('click', (e) => { if (!root.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && root.classList.contains('is-open')) { set(false); trigger.focus(); }
    });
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

  /* ---------- "Connect to your [agent]" scroll slot ----------
     Scroll position picks the agent; the track rolls up one name at a time and
     the slot's width eases to fit the current name so the line stays centred.
     Hover / focus (desktop) or tap (touch) reveals the action pill. */
  // TODO: replace with the real Claude connector URL and each agent's setup prompt.
  const CLAUDE_URL = '#';
  const AGENT_PROMPT = (agent) =>
    `Connect Mint (https://mint.gg) to ${agent} using the Mint MCP server. ` +
    `Setup guide: https://docs.mint.gg/integrations/mcp`;

  function initAgentSlot() {
    const sec = document.querySelector('[data-agents-scroll]');
    if (!sec) return;
    const wrap = sec.querySelector('[data-slot-wrap]');
    const slot = sec.querySelector('[data-slot]');
    const track = sec.querySelector('[data-slot-track]');
    const items = [...sec.querySelectorAll('[data-slot-item]')];
    const cta = sec.querySelector('[data-slot-cta]');
    const label = cta.querySelector('[data-label]');
    const counter = sec.querySelector('[data-slot-index]');
    const guide = sec.querySelector('[data-agents-guide]');
    const n = items.length;
    let current = -1;
    const wideSlot = window.matchMedia('(min-width: 768px)');
    wideSlot.addEventListener('change', () => { const c = current; current = -1; show(Math.max(0, c)); });

    const fit = () => { if (items[current]) slot.style.width = items[current].scrollWidth + 'px'; };
    const show = (i) => {
      if (i === current) return;
      current = i;
      // current agent fully visible; agents already scrolled past stay above it, fading out
      items.forEach((it, k) => {
        it.classList.toggle('is-current', k === i);
        const d = i - k;
        // phones: one agent at a time (past agents would overlap the line above)
        const trail = wideSlot.matches && d > 0 ? Math.max(0, 0.34 - (d - 1) * 0.08) : 0;
        it.style.opacity = d === 0 ? '1' : String(trail);
      });
      track.style.transform = `translateY(${-i * 1.2}em)`;
      fit();
      const name = items[i].textContent.trim();
      label.textContent = name === 'Claude' ? 'Add to Claude' : 'Copy setup prompt';
      cta.dataset.agent = name;
      if (counter) counter.textContent = String(i + 1).padStart(2, '0');
    };

    const update = () => {
      const r = sec.getBoundingClientRect();
      const travel = Math.max(1, r.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / (travel * 0.9)));   // short hold on the last agent
      show(Math.min(n - 1, Math.floor(p * n)));
      guide && guide.classList.toggle('is-shown', p >= 0.92);
    };
    window.addEventListener('scroll', update, { passive: true });     // direct: never lags
    window.addEventListener('resize', () => { fit(); update(); });
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(fit);
    update();

    // touch: tap the name to reveal the pill; tap elsewhere / Escape to hide
    wrap.addEventListener('click', (e) => { if (!e.target.closest('[data-slot-cta]')) wrap.classList.toggle('is-active'); });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) wrap.classList.remove('is-active'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') wrap.classList.remove('is-active'); });

    cta.addEventListener('click', async (e) => {
      e.stopPropagation();
      const agent = cta.dataset.agent;
      if (agent === 'Claude') { if (CLAUDE_URL !== '#') window.open(CLAUDE_URL, '_blank', 'noopener'); return; }
      try {
        await navigator.clipboard.writeText(AGENT_PROMPT(agent));
        label.textContent = 'Copied';
        setTimeout(() => { if (cta.dataset.agent === agent) label.textContent = 'Copy setup prompt'; }, 1400);
      } catch (_) { /* clipboard blocked: ignore */ }
    });
  }

  /* ---------- hero prompt ----------
     [data-prompt] form: Build with an empty field focuses it; with text it opens
     chat.html?prompt=…&build=1, which starts the build there.
     A [data-prompt-chip] fills the field with its label and builds in one click. */
  function initPrompt() {
    const form = document.querySelector('[data-prompt]');
    if (!form) return;
    const input = form.querySelector('[data-prompt-input]');
    // phones: a shorter placeholder that fits the field
    const long = input.placeholder, short = input.dataset.placeholderShort || long;
    const mq = window.matchMedia('(max-width: 639px)');
    const fit = () => { input.placeholder = mq.matches ? short : long; };
    fit(); mq.addEventListener('change', fit);
    const build = () => {
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      location.href = 'chat.html?' + new URLSearchParams({ prompt: text.slice(0, 8000), build: '1' });
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); build(); });
    form.querySelectorAll('[data-prompt-chip]').forEach((chip) => chip.addEventListener('click', () => {
      input.value = chip.textContent.trim();
      build();
    }));
  }

  /* ---------- sign-in dialog ----------
     [data-signin] opens #signin. Close: × button, Escape (native), or a click on
     the backdrop. Google and email are placeholders for Mint's auth.
     TODO: point Google at Mint's OAuth start URL and post the email to Mint's sign-in endpoint. */
  function initSignin() {
    const dlg = document.getElementById('signin');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const form = dlg.querySelector('[data-signin-form]');
    const email = dlg.querySelector('#signin-email');
    const err = dlg.querySelector('[data-signin-error]');
    let opener = null;

    const open = (from) => {
      opener = from;
      // opened from the phone drawer: close the drawer first, return focus to the menu button later
      if (document.documentElement.classList.contains('menu-open')) {
        const c = document.querySelector('[data-menu-close]'); if (c) c.click();
        opener = document.querySelector('[data-menu-btn]') || from;
      }
      dlg.classList.remove('is-closing');
      dlg.showModal();
      setTimeout(() => email.focus({ preventScroll: true }), 60);
    };
    const close = () => {
      if (!dlg.open) return;
      if (REDUCED) { dlg.close(); return; }
      dlg.classList.add('is-closing');
      setTimeout(() => { dlg.classList.remove('is-closing'); dlg.close(); }, 160);
    };
    dlg.addEventListener('close', () => { err.classList.add('hidden'); if (opener) opener.focus({ preventScroll: true }); });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });          // Escape: animate out
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });       // backdrop
    dlg.querySelector('[data-signin-close]').addEventListener('click', close);

    document.querySelectorAll('[data-signin]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); open(b); }));
    document.addEventListener('mint:signin', (e) => open((e.detail && e.detail.from) || null));
    // /index.html#signin (the tools in /tools/* link here): open the dialog on arrival
    if (location.hash === '#signin') { history.replaceState(null, '', location.pathname + location.search); open(null); }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim());
      err.classList.toggle('hidden', ok);
      email.setAttribute('aria-invalid', String(!ok));
      if (!ok) { email.focus(); return; }
      // TODO: send the email to Mint's sign-in flow. Until then, go straight to the dashboard preview.
      location.href = 'dashboard.html';
    });
    const google = dlg.querySelector('[data-signin-google]');
    // TODO: start Mint's Google OAuth here. Until then, go straight to the dashboard preview.
    google && google.addEventListener('click', () => { location.href = 'dashboard.html'; });
    email.addEventListener('input', () => { err.classList.add('hidden'); email.removeAttribute('aria-invalid'); });
  }

  /* ---------- FAQ: scroll opens one question at a time (desktop) ----------
     The section is several screens tall with a pinned panel; progress through it
     picks the open question. Clicking a question scrolls to its slot. Phones and
     reduced motion keep the plain click-to-open accordion. */
  function initFaqScroll() {
    const sec = document.querySelector('[data-faq-scroll]');
    if (!sec) return;
    const items = [...sec.querySelectorAll('details.faq')];
    const wide = matchMedia('(min-width: 1024px)');
    if (!items.length || REDUCED) return;
    const n = items.length;
    let cur = -1, ticking = false;

    const range = () => {
      const r = sec.getBoundingClientRect();
      return { top: r.top + scrollY, span: Math.max(1, r.height - innerHeight) };
    };
    const setOpen = (i) => {
      if (i === cur) return;
      cur = i;
      items.forEach((d, k) => { d.open = k === i; });
    };
    const update = () => {
      ticking = false;
      if (!wide.matches) return;
      const { top, span } = range();
      const p = Math.min(0.9999, Math.max(0, (scrollY - top) / span));
      setOpen(Math.floor(p * n));
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    wide.addEventListener('change', () => { cur = -1; update(); });

    items.forEach((d, i) => d.querySelector('summary').addEventListener('click', (e) => {
      if (!wide.matches) return;            // phones: normal toggle
      e.preventDefault();
      const { top, span } = range();
      scrollTo({ top: top + ((i + 0.5) / n) * span, behavior: 'smooth' });
    }));
    update();
  }

  /* ---------- agent setup tooltip ----------
     Any [data-agent-setup="Name"] (top agent bar, footer agent symbols):
     click copies that agent's setup prompt and shows a small tooltip next to
     what was clicked: "Setup prompt copied / Paste it into Name to connect Mint".
     Claude connects through its connector dialog instead, so it says that. */
  function initAgentSetup() {
    const els = document.querySelectorAll('[data-agent-setup]');
    if (!els.length) return;
    const tip = document.createElement('div');
    tip.className = 'setup-tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    document.body.appendChild(tip);
    let hideT = 0;

    const TICK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
    const show = (el, title, body, tick) => {
      tip.innerHTML = `<span class="setup-tip-title">${tick ? TICK : ''}${title}</span><span class="setup-tip-body">${body}</span>`;
      tip.classList.remove('is-on', 'is-above');
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 10;
      const above = r.bottom + gap + th > innerHeight - 8;          // near the bottom (footer): open upward
      let x = r.left + r.width / 2 - tw / 2;
      x = Math.max(12, Math.min(innerWidth - tw - 12, x));
      const y = above ? r.top - gap - th : r.bottom + gap;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
      tip.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px');   // arrow under / over the item
      tip.classList.toggle('is-above', above);
      requestAnimationFrame(() => tip.classList.add('is-on'));
      clearTimeout(hideT);
      hideT = setTimeout(() => tip.classList.remove('is-on'), 3200);
    };

    els.forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault();
      const agent = el.dataset.agentSetup;
      if (agent === 'Claude') {
        if (CLAUDE_URL !== '#') window.open(CLAUDE_URL, '_blank', 'noopener');
        show(el, 'Add Mint to Claude', 'Add Mint as a custom connector in Claude, then connect your Mint account.');
        return;
      }
      let copied = true;
      try { await navigator.clipboard.writeText(AGENT_PROMPT(agent)); } catch (_) { copied = false; }
      show(el, copied ? 'Setup prompt copied' : 'Copy the setup prompt',
        copied ? `Paste it into ${agent} to connect Mint.` : `Couldn’t copy here. Open the setup guide on docs.mint.gg to connect ${agent}.`, copied);
    }));
    addEventListener('scroll', () => tip.classList.remove('is-on'), { passive: true });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tip.classList.remove('is-on'); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initReveal();
    initNav();
    initProducts();
    initRails();
    initTerminal();
    initCounters();
    initHeroVideos();
    initDitherClips();
    initBenchList();
    initLangMenu();
    initAgentSetup();
    initFaqScroll();
    initSignin();
    initPrompt();
    initAgentBar();
    initAgentSlot();
  });
})();
