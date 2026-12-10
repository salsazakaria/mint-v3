/* ==========================================================================
   Mint — Pricing (pricing.html)
     view      [data-view-set="plans|packs"] switches <main data-view>; the URL
               hash follows (#plans / #packs) so a link can open either view.
     billing   [data-billing-set="annual|monthly"] switches <main data-billing>.
     toggles   .seg controls slide a thumb under the selected tab.
     countdown [data-countdown="<ISO time>"] shows "Ends in 3d 22h 2m" and
               hides itself once the time has passed.
   Elements with [data-only="plans|packs|annual|monthly"] are shown by CSS.
   ========================================================================== */
(() => {
  'use strict';
  const root = document.querySelector('[data-pricing]');
  if (!root) return;

  /* ---------- segmented toggles: sliding thumb ---------- */
  const placeThumb = (seg) => {
    const thumb = seg.querySelector('.seg-thumb');
    const on = seg.querySelector('[aria-selected="true"]');
    if (!thumb || !on) return;
    thumb.style.width = on.offsetWidth + 'px';
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  const segs = [...document.querySelectorAll('[data-seg]')];
  const select = (attr, value) => {
    segs.forEach((seg) => seg.querySelectorAll(`[${attr}]`).forEach((b) =>
      b.setAttribute('aria-selected', String(b.getAttribute(attr) === value))));
    segs.forEach(placeThumb);
  };

  /* ---------- view: plans / packs ---------- */
  const setView = (v, push) => {
    root.dataset.view = v;
    document.documentElement.dataset.pricingView = v;
    select('data-view-set', v);
    if (push) history.replaceState(null, '', '#' + v);
  };
  document.querySelectorAll('[data-view-set]').forEach((b) => b.addEventListener('click', () => {
    setView(b.dataset.viewSet, true);
    if (!b.closest('[data-seg]')) window.scrollTo({ top: 0, behavior: 'smooth' });   // "All one-time packs" link
  }));
  window.addEventListener('hashchange', () => { if (/^#(plans|packs)$/.test(location.hash)) setView(location.hash.slice(1)); });
  setView(location.hash === '#packs' ? 'packs' : 'plans');

  /* ---------- billing: annual / monthly ---------- */
  document.querySelectorAll('[data-billing-set]').forEach((b) => b.addEventListener('click', () => {
    root.dataset.billing = b.dataset.billingSet;
    select('data-billing-set', b.dataset.billingSet);
  }));

  // thumbs need real widths: after fonts load and on resize
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => segs.forEach(placeThumb));
  new ResizeObserver(() => segs.forEach(placeThumb)).observe(document.body);

  /* ---------- Founder countdown ---------- */
  const cd = document.querySelector('[data-countdown]');
  if (cd) {
    const end = Date.parse(cd.dataset.countdown);
    const tick = () => {
      const s = Math.floor((end - Date.now()) / 1000);
      if (!(s > 0)) { cd.hidden = true; return false; }
      const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
      cd.textContent = `Ends in ${d}d ${h}h ${m}m`;
      return true;
    };
    if (tick()) setInterval(tick, 30000);
  }
})();
