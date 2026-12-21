// Builds the deployable site into dist/:
//   1. each tool in apps/<slug> (Vite + React + three.js) → dist/tools/<slug>/
//   2. the static site (root *.html + assets/) → dist/
// Netlify and Vercel run this on deploy (`npm run build`). The static pages need no build of their own;
// Tailwind for them is compiled ahead of time into assets/css/tailwind.build.css.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'dist');
const TOOLS = process.env.SKIP_TOOLS ? [] : ['glb-to-code', 'glb-diff', 'glb-brief', 'glb-card']; // SKIP_TOOLS=1: static site only
const run = (cmd, cwd) => { console.log(`\n$ ${cmd}   (${cwd.replace(ROOT, '.') || '.'})`); execSync(cmd, { cwd, stdio: 'inherit' }); };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// static site
for (const f of readdirSync(ROOT)) if (f.endsWith('.html')) cpSync(join(ROOT, f), join(OUT, f));
cpSync(join(ROOT, 'assets'), join(OUT, 'assets'), { recursive: true });

// tools
for (const slug of TOOLS) {
  const dir = join(ROOT, 'apps', slug);
  run(existsSync(join(dir, 'package-lock.json')) ? 'npm ci --no-audit --no-fund' : 'npm install --no-audit --no-fund', dir);
  run('npx vite build', dir); // type-checking stays in each app's own `npm run build`
  cpSync(join(dir, 'dist'), join(OUT, 'tools', slug), { recursive: true });
}
console.log('\nBuilt dist/ with tools:', TOOLS.join(', '));
