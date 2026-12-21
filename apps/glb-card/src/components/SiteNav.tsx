import { useEffect, useRef, useState, type ReactNode } from 'react';

/* --------------------------------------------------------------------------
   Mint site navbar for the tools in /tools/* (shared by glb-to-code,
   glb-diff, glb-brief and glb-card; keep the four copies identical).
   Mirrors the main site's header: logo, Benchmark, Products (dropdown),
   Pricing, Guides, Docs, Create, Sign in. Links are root-relative, so they
   work on any host that serves the site with the tools under /tools/.
   Styles: the `sn-*` rules at the end of src/index.css.
   -------------------------------------------------------------------------- */

type ToolId = 'glb-to-code' | 'glb-diff' | 'glb-brief' | 'glb-card';

const M_PATH =
  'M0 9.15757H3.05252V12.2101H0V9.15757ZM0 6.10502H3.05252V9.15757H0V6.10502ZM0 3.05252H3.05252V6.10502H0V3.05252ZM0 0H3.05252V3.05252H0V0ZM3.05252 0H6.10505V3.05252H3.05252V0ZM6.10505 3.05252H9.15754V6.10502H6.10505V3.05252ZM6.10505 6.10502H9.15754V9.15757H6.10505V6.10502ZM6.10505 9.15757H9.15754V12.2101H6.10505V9.15757ZM9.15754 0H12.2101V3.05252H9.15754V0ZM12.2101 3.05252H15.2626V6.10502H12.2101V3.05252ZM12.2101 6.10502H15.2626V9.15757H12.2101V6.10502ZM12.2101 9.15757H15.2626V12.2101H12.2101V9.15757Z';
const WORD_PATHS = [
  'M0 14.0543H3.51382V17.5677H0V14.0543ZM0 10.5409H3.51382V14.0543H0V10.5409ZM0 7.02746H3.51382V10.5409H0V7.02746ZM0 3.51402H3.51382V7.02746H0V3.51402ZM3.51382 3.51402H7.02726V7.02746H3.51382V3.51402ZM7.02726 7.02746H10.5407V10.5409H7.02726V7.02746ZM7.02726 10.5409H10.5407V14.0543H7.02726V10.5409ZM7.02726 14.0543H10.5407V17.5677H7.02726V14.0543ZM10.5407 3.51402H14.0541V7.02746H10.5407V3.51402ZM14.0541 7.02746H17.5675V10.5409H14.0541V7.02746ZM14.0541 10.5409H17.5675V14.0543H14.0541V10.5409ZM14.0541 14.0543H17.5675V17.5677H14.0541V14.0543Z',
  'M21.0961 14.0536H24.6096V17.567H21.0961V14.0536ZM21.0961 10.5401H24.6096V14.0536H21.0961V10.5401ZM21.0961 7.02674H24.6096V10.5401H21.0961V7.02674ZM21.0961 0H24.6096V3.5133H21.0961V0Z',
  'M28.1175 14.0543H31.631V17.5677H28.1175V14.0543ZM28.1175 10.5409H31.631V14.0543H28.1175V10.5409ZM28.1175 7.02746H31.631V10.5409H28.1175V7.02746ZM28.1175 3.51402H31.631V7.02746H28.1175V3.51402ZM31.631 3.51402H35.1444V7.02746H31.631V3.51402ZM35.1444 7.02746H38.6579V10.5409H35.1444V7.02746ZM35.1444 10.5409H38.6579V14.0543H35.1444V10.5409ZM35.1444 14.0543H38.6579V17.5677H35.1444V14.0543Z',
  'M42.1575 0H45.671V3.5133H42.1575V0ZM42.1575 3.5133H45.671V7.02674H42.1575V3.5133ZM42.1575 7.02674H45.671V10.5401H42.1575V7.02674ZM42.1575 10.5401H45.671V14.0536H42.1575V10.5401ZM42.1575 14.0536H45.671V17.567H42.1575V14.0536ZM45.671 14.0536H49.1844V17.567H45.671V14.0536ZM45.671 3.5133H49.1844V7.02674H45.671V3.5133Z',
];

const ICONS: Record<string, ReactNode> = {
  cube: <><path d="M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9z" /><path d="M2.5 4.9 8 8l5.5-3.1M8 8v6.25" /></>,
  compass: <><circle cx="8" cy="8" r="6.25" /><path d="m10.6 5.4-1.5 3.7-3.7 1.5 1.5-3.7z" /></>,
  book: <path d="M2.5 3.5h4a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 0-1.5-1.5h-4zM13.5 3.5h-4A1.5 1.5 0 0 0 8 5v8a1.5 1.5 0 0 1 1.5-1.5h4z" />,
  code: <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3l-2 10" />,
  diff: <><rect x="1.75" y="3" width="5.5" height="10" rx="1" /><rect x="8.75" y="3" width="5.5" height="10" rx="1" /></>,
  brief: <><path d="M4 1.75h5.5L12.5 4.75v9.5H4z" /><path d="M9.25 1.75v3.25h3.25M6 8h4.5M6 10.5h3" /></>,
  card: <><path d="M2.25 3.25h11.5v9.5H2.25z" /><path d="m2.25 10.5 3.25-3 2.5 2.25 2-1.75 3.75 3" /><circle cx="10.75" cy="5.75" r="1" /></>,
};

type Item = { href: string; title: string; desc: string; icon?: string; tile?: 'mint' | 'light'; tool?: ToolId };
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Agent',
    items: [
      { href: '/chat.html', title: 'Mint 3D Agent', desc: 'Text & image to ready 3D models', tile: 'mint' },
      { href: '/index.html#connect-agent', title: 'Mint MCP Server', desc: 'Use Mint in Claude & ChatGPT', tile: 'light' },
    ],
  },
  {
    label: 'Library',
    items: [
      { href: '/free-models.html', title: 'Free 3D Models', desc: '9,251 CC0 downloads, no sign-up', icon: 'cube' },
      { href: '/explore.html', title: 'Explore Featured 3D', desc: 'Made with Mint, measured GLBs', icon: 'compass' },
      { href: '/prompts.html', title: 'Prompt Library', desc: '1,200 free prompts, 200 topics', icon: 'book' },
    ],
  },
  {
    label: 'Free Tools',
    items: [
      { href: '/tools/glb-to-code/', title: 'GLB → Code', desc: 'Three.js & R3F exporter', icon: 'code', tool: 'glb-to-code' },
      { href: '/tools/glb-diff/', title: 'GLB Diff', desc: 'Side-by-side comparator', icon: 'diff', tool: 'glb-diff' },
      { href: '/tools/glb-brief/', title: 'GLB Brief', desc: 'Agent context generator', icon: 'brief', tool: 'glb-brief' },
      { href: '/tools/glb-card/', title: 'GLB Card Maker', desc: 'Shareable model preview cards', icon: 'card', tool: 'glb-card' },
    ],
  },
];

function Mark({ dark = false, size = 11 }: { dark?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 15.2626 12.2101" style={{ height: size, width: 'auto' }} fill={dark ? '#0F0F11' : '#fff'} aria-hidden="true">
      <path d={M_PATH} />
    </svg>
  );
}

function Tile({ item }: { item: Item }) {
  if (item.tile === 'mint') return <span className="sn-ico sn-ico-mint"><Mark /></span>;
  if (item.tile === 'light') return <span className="sn-ico sn-ico-light"><Mark dark /></span>;
  return (
    <span className="sn-ico">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinejoin="round" aria-hidden="true">
        {ICONS[item.icon ?? 'cube']}
      </svg>
    </span>
  );
}

export function SiteNav({ current }: { current: ToolId }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLLIElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <nav className="sn" aria-label="Main">
      <a href="/" className="sn-logo" aria-label="Mint home">
        <span className="sn-logo-tile"><Mark size={10} /></span>
        <svg viewBox="0 0 49.2115 17.5847" className="sn-word" fill="currentColor" aria-hidden="true">
          {WORD_PATHS.map((d) => <path key={d.slice(0, 12)} d={d} />)}
        </svg>
      </a>

      <ul className="sn-links">
        <li><a className="sn-link" href="/index.html#benchmark">Benchmark</a></li>
        <li ref={root} className={open ? 'sn-products is-open' : 'sn-products'}>
          <button
            ref={trigger}
            type="button"
            className="sn-link sn-trigger"
            aria-expanded={open}
            aria-controls="sn-menu"
            onClick={() => setOpen((v) => !v)}
          >
            Products
            <svg viewBox="0 0 16 16" className="sn-chev" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
          </button>
          <div id="sn-menu" className="sn-menu" inert={!open}>
            <div className="sn-grid">
              {GROUPS.map((g) => (
                <div key={g.label}>
                  <p className="sn-label">{g.label}</p>
                  <ul>
                    {g.items.map((it) => (
                      <li key={it.title}>
                        <a href={it.href} className="sn-item" aria-current={it.tool === current ? 'page' : undefined}>
                          <Tile item={it} />
                          <span className="sn-text">
                            <span className="sn-title">{it.title}</span>
                            <span className="sn-desc">{it.desc}</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="sn-foot">
              <span className="sn-foot-note">Credit Packs from $5. Credits never expire. <a href="/pricing.html">See pricing</a></span>
              <a href="/chat.html" className="sn-foot-cta">Create a model →</a>
            </div>
          </div>
        </li>
        <li><a className="sn-link" href="/pricing.html">Pricing</a></li>
        <li><a className="sn-link" href="https://mint.gg/guides">Guides</a></li>
        <li><a className="sn-link" href="https://docs.mint.gg">Docs</a></li>
      </ul>

      <div className="sn-actions">
        <a href="/chat.html" className="sn-btn sn-btn-secondary sn-hide-sm" aria-label="Create a 3D model">Create</a>
        <a href="/index.html#signin" className="sn-btn sn-btn-primary">Sign in</a>
      </div>
    </nav>
  );
}
