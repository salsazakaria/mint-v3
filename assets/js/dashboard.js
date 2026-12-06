/* ==========================================================================
   Mint — dashboard ("My assets", dashboard.html)
   Adapted from mint-v2/js/dashboard.js. Every hook is a [data-dash-*] attribute.

     sidebar   desktop: collapse to an icon rail ([data-dash-collapse], Ctrl/⌘+B),
               remembered in localStorage('mint.sidebar').
               phone: off-canvas drawer ([data-dash-open], backdrop, Escape).
     agent     split button: the left part is a [data-agent-setup] item, so main.js
               copies the setup prompt and shows its tooltip; the right part
               opens a menu to pick another agent ([data-dash-agent-pick]).
     assets    nav switches the empty state: crumb, copy and the pixel icon
               (dot-icons.js: models · worlds · packs · materials · media).
     refresh   placeholder; TODO: call Mint's assets API and render the grid.
     account   menu above the account button.
   ========================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const sidebar = $('[data-dash-sidebar]');
  if (!sidebar) return;
  const root = document.documentElement;
  const lg = window.matchMedia('(min-width: 1024px)');

  /* ---------- popovers (agent picker, account) ---------- */
  const pops = [];
  function popover(btn, menu) {
    if (!btn || !menu) return () => {};
    const set = (open) => {
      if (open) pops.forEach((close) => close());
      menu.dataset.open = String(open);
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', (e) => { e.stopPropagation(); set(menu.dataset.open !== 'true'); });
    const close = () => set(false);
    pops.push(close);
    return set;
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('[data-dash-agent], [data-dash-account]')) pops.forEach((c) => c()); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pops.forEach((c) => c()); });

  /* ---------- sidebar: collapse (desktop) / drawer (phone) ---------- */
  const collapseBtn = $('[data-dash-collapse]');
  const openBtn = $('[data-dash-open]');
  const backdrop = $('[data-dash-backdrop]');
  let collapsed = root.dataset.sidebar === 'collapsed';

  const setCollapsed = (c) => {
    collapsed = c;
    root.dataset.sidebar = c && lg.matches ? 'collapsed' : 'expanded';
    collapseBtn.setAttribute('aria-expanded', String(!c));
    collapseBtn.setAttribute('aria-label', c ? 'Expand sidebar' : 'Collapse sidebar');
    try { localStorage.setItem('mint.sidebar', c ? 'collapsed' : 'expanded'); } catch (e) {}
  };
  const setDrawer = (open) => {
    root.classList.toggle('dash-drawer-open', open);
    openBtn.setAttribute('aria-expanded', String(open));
    if (open) collapseBtn.focus({ preventScroll: true });
  };
  const toggle = () => (lg.matches ? setCollapsed(!collapsed) : setDrawer(!root.classList.contains('dash-drawer-open')));

  collapseBtn.addEventListener('click', () => (lg.matches ? setCollapsed(!collapsed) : setDrawer(false)));
  openBtn.addEventListener('click', () => setDrawer(true));
  backdrop.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('dash-drawer-open')) setDrawer(false);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); }
  });
  // the phone drawer is always full width; the desktop rail state comes back on resize
  lg.addEventListener('change', () => { setDrawer(false); root.dataset.sidebar = collapsed && lg.matches ? 'collapsed' : 'expanded'; });
  root.dataset.sidebar = collapsed && lg.matches ? 'collapsed' : 'expanded';

  /* ---------- agent picker ---------- */
  const agentMain = $('[data-dash-agent-main]');
  const agentLabel = $('[data-dash-agent-label]');
  const agentIcon = $('[data-dash-agent-icon] use');
  const setAgentMenu = popover($('[data-dash-agent-toggle]'), $('[data-dash-agent-menu]'));
  document.querySelectorAll('[data-dash-agent-pick]').forEach((item) => item.addEventListener('click', (e) => {
    e.stopPropagation();
    const name = item.dataset.dashAgentPick;
    agentMain.dataset.agentSetup = name;                       // main.js reads it on click
    agentMain.title = name === 'Claude' ? 'Add Mint to Claude' : `Copy the setup prompt for ${name}`;
    agentLabel.textContent = name === 'Claude' ? 'Add to Claude' : `Connect ${name}`;
    agentIcon.setAttribute('href', '#' + item.dataset.icon);
    setAgentMenu(false);
    try { localStorage.setItem('mint.agent', name); } catch (_) {}
    agentMain.click();                                         // set it up right away: copy + tooltip
  }));
  try {                                                        // last picked agent, without copying again
    const saved = localStorage.getItem('mint.agent');
    const item = saved && $(`[data-dash-agent-pick="${CSS.escape(saved)}"]`);
    if (item) {
      agentMain.dataset.agentSetup = saved;
      agentLabel.textContent = saved === 'Claude' ? 'Add to Claude' : `Connect ${saved}`;
      agentIcon.setAttribute('href', '#' + item.dataset.icon);
    }
  } catch (_) {}

  // empty state "Connect your agent": open the drawer on phones, then the picker
  const connect = $('[data-dash-connect]');
  connect && connect.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!lg.matches) setDrawer(true);
    else if (collapsed) setCollapsed(false);
    setTimeout(() => setAgentMenu(true), lg.matches ? 0 : 260);
  });

  /* ---------- asset nav → empty state ---------- */
  const nav = $('[data-dash-nav]');
  const crumb = $('[data-dash-crumb]');
  const noun = $('[data-dash-noun]');
  const nounLc = $('[data-dash-noun-lc]');
  const iconBox = $('[data-dash-icon]');
  let currentDot = 'models';
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dash-asset]');
    if (!b) return;
    nav.querySelectorAll('[data-dash-asset]').forEach((x) => x.removeAttribute('aria-current'));
    b.setAttribute('aria-current', 'page');
    const name = b.dataset.dashAsset;
    crumb.textContent = name;
    noun.textContent = name;
    nounLc.textContent = name.toLowerCase();
    document.title = `${name} — Mint`;
    if (b.dataset.dot !== currentDot && window.MintDotIcons && window.MintDotIcons.mount) {
      currentDot = b.dataset.dot;
      const el = document.createElement('div');
      el.className = 'w-full';
      el.setAttribute('data-dot-icon', currentDot);
      iconBox.replaceChildren(el);
      window.MintDotIcons.mount(el);
    }
    if (!lg.matches) setDrawer(false);
  });

  /* ---------- refresh (placeholder) ---------- */
  const refresh = $('[data-dash-refresh]');
  const rLabel = $('[data-dash-refresh-label]');
  refresh && refresh.addEventListener('click', () => {
    // TODO: fetch the signed-in user's assets and render them instead of the empty state.
    refresh.disabled = true;
    refresh.classList.add('is-loading');
    setTimeout(() => {
      refresh.classList.remove('is-loading');
      rLabel.textContent = 'Up to date';
      setTimeout(() => { rLabel.textContent = 'Refresh'; refresh.disabled = false; }, 1400);
    }, 900);
  });

  /* ---------- account menu ---------- */
  popover($('[data-dash-account-toggle]'), $('[data-dash-account-menu]'));
})();
