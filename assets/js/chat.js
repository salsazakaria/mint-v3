/* ==========================================================================
   Mint — Create a 3D model (chat.html)
   Hooks are [data-chat-*]. Two states on [data-chat]:
     data-state="empty"   intro + composer + starters, centred
     data-state="thread"  messages scroll, composer docked at the bottom

     composer   textarea grows with the text (max ~38vh); Enter submits,
                Shift+Enter adds a line; counter shows near the 8,000 limit.
     credits    generation needs paid Credits (as on mint.gg/chat): while signed
                out, submitting keeps the prompt and opens sign-in.
                TODO: set SIGNED_IN from Mint auth (and check the Credit balance;
                with none, send people to pricing.html#packs).
     prompts    [data-prompts-toggle] opens the prompt library inside the composer
                ([data-prompts]: Basic (Free) / Premium (600) tabs, as on mint.gg/chat);
                [data-prompt-use] fills the composer and closes it; Escape closes.
     starters   [data-chat-start] fills the composer with the chip's idea;
                the row hides once you type.
     URL        ?prompt=… fills the composer, &build=1 submits it
                (the landing page links here this way). The landing prompt is
                also kept in sessionStorage('mint.prompt').
     build      each build appends a card from <template data-chat-build-tpl>
                with a dither preview, a timer and five steps.
                TODO: startBuild() only plays the steps on a timer (about five
                minutes, the usual build time) as a stand-in. Replace it with
                Mint's build API and its progress events, then show the model.
   ========================================================================== */
(() => {
  'use strict';
  const chat = document.querySelector('[data-chat]');
  if (!chat) return;
  const $ = (s, r = document) => r.querySelector(s);
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const form = $('[data-chat-form]');
  const input = $('[data-chat-input]');
  const thread = $('[data-chat-thread]');
  const scroller = $('[data-chat-scroll]');
  const tpl = $('[data-chat-build-tpl]');
  const oneclick = $('[data-chat-oneclick]');
  const count = $('[data-chat-count]');
  const submitLabel = $('[data-chat-submit-label]');
  const newBtn = $('[data-chat-new]');
  const MAX = Number(input.maxLength) || 8000;
  const SIGNED_IN = false;   // TODO: from Mint auth
  const signin = (from) => document.dispatchEvent(new CustomEvent('mint:signin', { detail: { from } }));

  /* ---------- composer ---------- */
  const grow = () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, window.innerHeight * 0.38) + 'px';
  };
  const sync = () => {
    grow();
    const n = input.value.length;
    oneclick && oneclick.classList.toggle('hidden', n > 0);
    count.textContent = n > MAX * 0.8 ? `${n.toLocaleString()} / ${MAX.toLocaleString()}` : '';
  };
  input.addEventListener('input', sync);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    if (!SIGNED_IN) { try { sessionStorage.setItem('mint.prompt', text); } catch (e) {} signin(e.submitter || null); return; }   // keep the prompt for after sign-in
    input.value = '';
    sync();
    startBuild(text);
  });

  /* ---------- starters ---------- */
  document.querySelectorAll('[data-chat-start]').forEach((b) =>
    b.addEventListener('click', () => {
      input.value = b.dataset.chatStart;
      sync();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }));

  /* ---------- prompt library ---------- */
  const lib = $('[data-prompts]');
  const libToggle = $('[data-prompts-toggle]');
  if (lib && libToggle) {
    const setLib = (open) => {
      lib.hidden = !open;
      libToggle.setAttribute('aria-expanded', String(open));
      if (!open && lib.contains(document.activeElement)) libToggle.focus();
    };
    const setTab = (tab) => {
      lib.querySelectorAll('[role=tab][data-prompts-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.promptsTab === tab)));
      lib.querySelectorAll('[data-prompts-panel]').forEach((p) => { p.hidden = p.dataset.promptsPanel !== tab; });
      lib.querySelector('.plib-body').scrollTop = 0;
    };
    libToggle.addEventListener('click', () => setLib(lib.hidden));
    lib.querySelector('[data-prompts-close]').addEventListener('click', () => setLib(false));
    lib.querySelectorAll('[data-prompts-tab]').forEach((t) => t.addEventListener('click', () => setTab(t.dataset.promptsTab)));
    lib.querySelectorAll('[data-prompt-use]').forEach((b) => b.addEventListener('click', () => {
      input.value = b.dataset.promptUse;
      sync();
      setLib(false);
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }));
    lib.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setLib(false); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lib.hidden) setLib(false); });
  }

  /* example row: [data-prompt-example] fills a full example prompt */
  document.querySelectorAll('[data-prompt-example]').forEach((b) => b.addEventListener('click', () => {
    input.value = b.dataset.promptExample;
    sync();
    if (lib && !lib.hidden) libToggle.click();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }));

  /* ---------- builds ---------- */
  // stand-in schedule (seconds at which each step starts), about five minutes in all
  const STEPS_AT = [0, 8, 50, 190, 260];
  const TOTAL = 300;
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function startBuild(text) {
    // TODO: POST the prompt to Mint's build API; drive the card from its progress events.
    if (chat.dataset.state !== 'thread') {
      chat.dataset.state = 'thread';
      submitLabel.textContent = 'Build';
      input.placeholder = 'Describe another model, or changes to this one';
      newBtn && newBtn.classList.remove('hidden');
    }
    const turn = tpl.content.firstElementChild.cloneNode(true);
    turn.querySelector('[data-you]').textContent = text;
    thread.appendChild(turn);
    window.MintDither && window.MintDither.init(turn);
    turn.querySelectorAll('[data-signin]').forEach((b) =>
      b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mint:signin', { detail: { from: b } }))));
    // bring the new message to the top of the thread
    requestAnimationFrame(() => scroller.scrollTo({ top: Math.max(0, turn.offsetTop - 24), behavior: REDUCED ? 'auto' : 'smooth' }));

    const steps = [...turn.querySelectorAll('[data-step]')];
    const stage = turn.querySelector('[data-build-stage]');
    const time = turn.querySelector('[data-build-time]');
    const bar = turn.querySelector('[data-build-bar]');
    const t0 = performance.now();
    let last = -1;
    const tick = () => {
      const s = (performance.now() - t0) / 1000;
      let i = 0;
      while (i + 1 < STEPS_AT.length && s >= STEPS_AT[i + 1]) i++;
      if (i !== last) {
        steps.forEach((el, k) => { el.dataset.status = k < i ? 'done' : k === i ? 'active' : 'todo'; });
        stage.textContent = steps[i].textContent;
        last = i;
      }
      time.textContent = fmt(s);
      bar.style.width = Math.min(97, (s / TOTAL) * 100) + '%';   // holds short of full until the real result arrives
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- arrive from the landing page ---------- */
  const params = new URLSearchParams(location.search);
  let incoming = params.get('prompt');
  if (!incoming) { try { incoming = sessionStorage.getItem('mint.prompt'); } catch (e) {} }
  try { sessionStorage.removeItem('mint.prompt'); } catch (e) {}
  if (incoming) {
    input.value = incoming.slice(0, MAX);
    if (params.get('build') === '1') requestAnimationFrame(() => form.requestSubmit());   // signed out: opens sign-in with the prompt kept
    history.replaceState(null, '', location.pathname);   // a reload doesn't build twice
  }
  sync();
  if (chat.dataset.state === 'empty' && window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
})();
