// Builds and serves the game's pages: `npm start` (or `npm run build`, then `npm run preview`).
//
// The game's files are plain scripts that were loaded one after another into one shared global scope. They are not turned
// into modules. The plugin below joins the classic `<script src>` tags of each page, in their order, into one module per
// page, behind the page's imports. Joining keeps what the scripts did with that scope:
//   - a file that sets `globalThis.loading` is followed by `await globalThis.loading`, where the page waited for it;
//   - a top-level `var` or `function` stays a property of the global object, read and set through it, as a plain script
//     left it (a file may replace another file's function through globalThis);
//   - the browser tests read the names a plain script left in the global scope, so every other top-level name is on the
//     global object too, but only with #debug in the address, as the game's own DEBUG is.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

// Helpers every joined module starts with, then the page's own imports.
const HELPERS = `const __globalName = (name, get, set) => Object.defineProperty(globalThis, name, { get, set, configurable: true });
const __debugName = (name, get, set) => { if (location.hash.includes('debug')) __globalName(name, get, set); };
const __debugValue = (name, value) => { if (location.hash.includes('debug')) Object.defineProperty(globalThis, name, { value, writable: true, configurable: true }); };
`;
const PRELUDE = {
  'index.html': "import * as THREE from 'three';\nimport { EffectComposer, Pass } from 'postprocessing';\nimport * as Rapier from '@dimforge/rapier3d';\nimport * as NetShared from '/backend/shared/browser.ts';\nimport { MeshoptDecoder } from 'meshoptimizer/decoder';\nimport modelsFile from '/models.bin?url';\nNetShared.useRapier(Rapier);\nglobalThis.THREE = THREE;\n__debugName('NetShared', () => NetShared);\n",
  'hub.html': "import * as THREE from 'three';\nimport { EffectComposer, Pass } from 'postprocessing';\nimport * as Rapier from '@dimforge/rapier3d';\nimport * as NetShared from '/backend/shared/browser.ts';\nimport { MeshoptDecoder } from 'meshoptimizer/decoder';\nimport modelsFile from '/models.bin?url';\nNetShared.useRapier(Rapier);\nimport { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nglobalThis.THREE = THREE;\nhub.OrbitControls = OrbitControls;\n__debugName('NetShared', () => NetShared);\n",
};

const SCRIPT_TAG = /<script src="([^"]+)"><\/script>\n?/g;

// Each page's joined module: the page's own id is the name the HTML refers to it by.
const joinedId = (page) => `/__joined/${page}.js`;
const pageOf = (id) => /^\/__joined\/(.+)\.js$/.exec(id)?.[1];

// The names a declaration pattern binds, e.g. `{ a, b: [c] }` gives a and c.
function namesIn(pattern, out = []) {
  if (!pattern) return out;
  switch (pattern.type) {
    case 'Identifier': out.push(pattern.name); break;
    case 'ObjectPattern': for (const p of pattern.properties) namesIn(p.type === 'RestElement' ? p.argument : p.value, out); break;
    case 'ArrayPattern': for (const e of pattern.elements) namesIn(e, out); break;
    case 'RestElement': namesIn(pattern.argument, out); break;
    case 'AssignmentPattern': namesIn(pattern.left, out); break;
  }
  return out;
}

// The top-level names of a joined module, by how they were declared. A var or function is a global property that reads and
// sets its binding, from the start. The tests see a let through a global property that reads and sets it, and a const or
// class as a value, both only in debug and once the module has run.
function topLevelNames(body) {
  const globals = [], lets = [], values = [];
  for (const node of body) {
    if (node.type === 'VariableDeclaration') {
      const names = node.declarations.flatMap((d) => namesIn(d.id));
      (node.kind === 'var' ? globals : node.kind === 'let' ? lets : values).push(...names);
    } else if (node.type === 'FunctionDeclaration') globals.push(node.id.name);
    else if (node.type === 'ClassDeclaration') values.push(node.id.name);
  }
  return { globals, lets, values };
}

function joinPlainScripts() {
  const joined = new Map(); // page -> [file paths in order]
  return {
    name: 'join-plain-scripts',
    enforce: 'pre',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const page = filename.slice(ROOT.length);
        if (!PRELUDE[page]) return html;
        const files = [...html.matchAll(SCRIPT_TAG)].map((m) => m[1]);
        if (!files.length) return html;
        joined.set(page, files);
        // the first plain script's place takes the joined module; the others are removed
        let placed = false;
        return html.replace(SCRIPT_TAG, () => {
          if (placed) return '';
          placed = true;
          return `<script type="module" src="${joinedId(page)}"></script>\n`;
        });
      },
    },
    resolveId(id) {
      const page = pageOf(id);
      return page && joined.has(page) ? '\0' + id : null;
    },
    load(id) {
      if (!id.startsWith('\0/__joined/')) return null;
      const page = pageOf(id.slice(1));
      let files = '';
      for (const src of joined.get(page)) {
        const file = ROOT + src.replace(/^\//, '');
        this.addWatchFile(file);
        const text = readFileSync(file, 'utf8');
        files += `\n// ${src}\n${text}\n`;
        if (/globalThis\.loading\s*=/.test(text)) files += 'await globalThis.loading;\n';
      }
      // The global functions and vars go before the first file: a file may replace another file's function through globalThis while it loads.
      const { globals, lets, values } = topLevelNames(this.parse(files, { allowAwaitOutsideFunction: true }).body);
      const early = globals.map((name) => `__globalName('${name}', () => ${name}, (v) => { ${name} = v; });\n`).join('');
      const late = lets.map((name) => `__debugName('${name}', () => ${name}, (v) => { ${name} = v; });\n`).join('') + values.map((name) => `__debugValue('${name}', ${name});\n`).join('');
      return HELPERS + PRELUDE[page] + early + files + late;
    },
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(ROOT + 'game/') && !/models\.(js|bin)$/.test(file)) return;
      for (const page of joined.keys()) {
        const mod = server.moduleGraph.getModuleById('\0' + joinedId(page));
        if (mod) server.moduleGraph.invalidateModule(mod);
      }
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

// Use Vite's final URLs so speculative requests match the same hashed files as navigation.
function matchPrefetchAssets() {
  return {
    name: 'match-prefetch-assets',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const hubPage = bundle['hub.html'], matchPage = bundle['index.html'];
        const assets = html => [...html.matchAll(/<(?:script type="module"|link rel="(?:modulepreload|stylesheet)")[^>]*? (?:src|href)="([^"]+)"/g)].map(m => m[1]);
        const shared = new Set(assets(String(hubPage.source)));
        const files = assets(String(matchPage.source)).filter(url => !shared.has(url));
        if (files.length) hubPage.source = String(hubPage.source).replace('</head>', `<meta name="match-assets" content="${files.join(' ')}">\n</head>`);
      },
    },
  };
}

// The multiplayer server's calls go through the page's own address, as they do where one server gives out both.
const GAME_SERVER = process.env.GAME_SERVER ?? 'http://127.0.0.1:8787';
// The host the browser asked for is passed on, so the server sees its own site calling and still refuses pages of any other.
const proxy = { '/api': { target: GAME_SERVER }, '/ws': { target: GAME_SERVER, ws: true } };

export default defineConfig({
  root: ROOT,
  plugins: [joinPlainScripts(), matchPrefetchAssets()],
  // By name: Google refuses its sign-in button on a page at 127.0.0.1, even when the registration lists that address.
  server: { host: 'localhost', port: 5173, proxy },
  preview: { host: 'localhost', proxy },
  // The first load of a page cannot see what its joined module imports, and finding a package late reloads the page.
  // Bundled ahead for the dev server, Rapier's script would get a second copy of the glue its .wasm file loads, never set up.
  optimizeDeps: { include: ['meshoptimizer/decoder', 'postprocessing'], exclude: ['@dimforge/rapier3d'] },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: ['index.html', 'hub.html', 'character.html', 'blaster.html'].map((p) => ROOT + p),
    },
  },
});
