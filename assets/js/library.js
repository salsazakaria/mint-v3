/* ==========================================================================
   Mint — library pages (free-models.html, explore.html, prompts.html)
   Vanilla JS, no dependencies. Each part looks up its own data-* hooks.

     filter     [data-lib-search] text + [data-lib-tab] tabs narrow every
                [data-lib-item] (matched on data-lib-text / data-lib-cat).
                [data-lib-status] shows the count, [data-lib-empty] shows when none match.
     copy       [data-copy="value"] or [data-copy-from="#id"] copies text; [data-copy-label] shows "Copied".
     generator  prompts.html builder: [data-gen="subject|style|engine|material"]
                joins Mint's 4-part formula into [data-gen-out];
                [data-gen-build] opens chat.html with it, [data-gen-copy] copies it.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- search + tabs ---------- */
  function initFilter() {
    const items = [...document.querySelectorAll('[data-lib-item]')];
    if (!items.length) return;
    const search = document.querySelector('[data-lib-search]');
    const tabs = [...document.querySelectorAll('[role=tab][data-lib-tab]')];
    const status = document.querySelector('[data-lib-status]');
    const empty = document.querySelector('[data-lib-empty]');
    const statusIdle = status ? status.textContent : '';
    let tab = 'All';

    const apply = () => {
      const q = (search ? search.value : '').trim().toLowerCase();
      const words = q.split(/\s+/).filter(Boolean);
      let shown = 0;
      items.forEach((el) => {
        const text = el.dataset.libText || '';
        const inTab = tab === 'All' || el.dataset.libCat === tab;
        const ok = inTab && words.every((w) => text.includes(w));
        el.hidden = !ok;
        if (ok) shown += 1;
      });
      // hide a whole section when a search leaves it with nothing to show
      document.querySelectorAll('[data-lib-group]').forEach((g) => {
        const sec = g.closest('section');
        const any = g.querySelector('[data-lib-item]:not([hidden])');
        if (sec && document.querySelectorAll('[data-lib-group]').length > 1) sec.hidden = !any && words.length > 0;
      });
      if (empty) empty.classList.toggle('hidden', shown > 0);
      if (status) {
        if (!words.length && tab === 'All') status.textContent = statusIdle;
        else status.textContent = `${shown} ${shown === 1 ? 'result' : 'results'}${q ? ` for “${q}”` : ''}`;
      }
    };

    if (search) search.addEventListener('input', apply);
    tabs.forEach((t) => t.addEventListener('click', () => {
      tab = t.dataset.libTab;
      tabs.forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      apply();
    }));
    // arrow keys move between tabs
    tabs.forEach((t, i) => t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus(); next.click();
    }));
  }

  /* ---------- prompt generator (prompts.html) ---------- */
  function initGenerator() {
    const root = document.querySelector('[data-gen]');
    if (!root || !root.matches('div')) return;
    const f = (k) => root.querySelector(`[data-gen="${k}"]`);
    const subject = f('subject'), style = f('style'), engine = f('engine'), material = f('material');
    const out = root.querySelector('[data-gen-out]');
    const build = root.querySelector('[data-gen-build]');

    const text = () => {
      const s = subject.value.trim() || 'single 3D object';
      const art = /^[aeiou]/i.test(s) ? 'An' : 'A';
      return `${art} ${s}, ${style.value}, made of ${material.value}, ${engine.value}, single centered 3D object on a clean neutral studio background`;
    };
    const render = () => {
      const t = text();
      out.textContent = t;
      build.href = 'chat.html?' + new URLSearchParams({ prompt: t });
    };
    [subject, style, engine, material].forEach((el) => el.addEventListener('input', render));
    [style, engine, material].forEach((el) => el.addEventListener('change', render));
    root.querySelectorAll('[data-gen-subject]').forEach((b) => b.addEventListener('click', () => {
      subject.value = b.textContent.trim();
      render();
    }));
    root.querySelectorAll('[data-gen-copy]').forEach((b) => {
      const label = b.textContent;
      b.addEventListener('click', async () => {
        const t = b.dataset.genCopy === 'agent' ? `Use Mint to build this 3D model as a GLB: ${text()}` : text();
        try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; }
        catch (err) { b.textContent = 'Copy failed'; }
        setTimeout(() => { b.textContent = label; }, 1600);
      });
    });
    render();
  }

  /* ---------- copy buttons (brandkit.html) ---------- */
  function initCopy() {
    document.querySelectorAll('[data-copy], [data-copy-from]').forEach((b) => {
      const label = b.querySelector('[data-copy-label]') || b;
      const idle = label.textContent;
      b.addEventListener('click', async () => {
        const src = b.dataset.copyFrom ? document.querySelector(b.dataset.copyFrom) : null;
        const text = src ? src.textContent.trim() : b.dataset.copy;
        try { await navigator.clipboard.writeText(text); label.textContent = 'Copied'; }
        catch (err) { label.textContent = 'Copy failed'; }
        setTimeout(() => { label.textContent = idle; }, 1400);
      });
    });
  }

  const start = () => { initFilter(); initGenerator(); initCopy(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
