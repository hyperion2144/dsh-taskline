import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const uiPkg = resolve(root, 'packages/dsh-taskline-ui')
const out = resolve(root, 'packages/dsh-taskline-ui/client/lib/client.js')
await mkdir(dirname(out), { recursive: true })
await build({
  entryPoints: [resolve(root, 'packages/dsh-taskline-ui/src/client/cover.tsx')],
  bundle: true,
  // d3-time is a devDependency: the host module table has no d3-time entry
  // (the official client bundles it), so esbuild inlines it into our bundle.
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  // zod is NOT external: the host module table has no zod entry, so a bare
  // require('zod') returns undefined at load time and the whole client factory
  // throws on the first z.array() call — white panel. esbuild inlines it.
  external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/*'],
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
