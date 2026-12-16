import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const out = resolve(root, 'packages/dsh-taskline-ui/client/lib/client.js')
await mkdir(dirname(out), { recursive: true })
await build({
  entryPoints: [resolve(root, 'packages/dsh-taskline-ui/src/client/cover.tsx')],
  bundle: true,
  // d3-time lives in the official timeline package's node_modules (the host
  // module table has no d3-time entry — the official client bundles it), so
  // alias it there and let esbuild inline it into our bundle.
  alias: {
    'd3-time': '/Users/mutou/vault/projects/deepseek-harness/packages/experimental/timeline/node_modules/d3-time',
  },
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/*', 'zod'],
  write: false,
  logLevel: 'silent',
}).then(async (result) => {
  const code = result.outputFiles[0].text
// The fork's stylesheet (official timeline.css + fold-badge additions) rides
// inside the bundle: the module loader has no css route, so the cover injects
// it as a <style> element at apply time.
const css = await readFile(resolve(root, 'packages/dsh-taskline-ui/src/client/timeline/timeline.css'), 'utf8')
const cssLiteral = JSON.stringify(css)
const withCss = `const TIMELINE_CSS=${cssLiteral};\ntry { const el = document.createElement('style'); el.dataset.timelineSkin = 'taskline'; el.textContent = TIMELINE_CSS; document.head.appendChild(el); } catch {}\n${code}`
  const wrapped = `window.__ModuleLoader__.load({\n\tid: "dsh-taskline-ui",\n\tfactory: (require) => {\n\t\tvar module = { exports: {} };\n\t\tvar exports = module.exports;\n${withCss}\n\t\treturn module.exports;\n\t}\n});\n`
  await writeFile(out, wrapped)
  process.stdout.write(`built ${out}\n`)
})
