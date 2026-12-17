import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

// For file:// play, the module graph and stylesheet must be entirely inline.
// Keep the normal HTTP build split so the browser can cache Three separately.
const { output } = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    rollupOptions: { input: 'src/main.js', output: { inlineDynamicImports: true } },
  },
})
if (output.length !== 1 || output[0].type !== 'chunk' || output[0].imports.length) {
  throw new Error('Offline build requires a single self-contained module')
}
const [source, css, license] = await Promise.all(
  ['index.html', 'src/style.css', 'node_modules/three/LICENSE'].map((path) => readFile(path, 'utf8')),
)
const script = output[0].code.replace(/<\/script/gi, '<\\/script')
const html = source
  .replace(/<link rel="stylesheet" href="\/src\/style.css"\s*\/?>/, () => `<style>${css}</style>`)
  .replace(
    /<script type="module" src="\/src\/main.js"><\/script>/,
    () => `<!-- Three.js\n${license}\n-->\n<script type="module">${script}</script>`,
  )
if (!html.includes(script) || !html.includes(css)) throw new Error('Offline assets were not inlined')
await mkdir('dist', { recursive: true })
await writeFile('dist/SKYBOUND.html', html)
console.log('Offline demo: dist/SKYBOUND.html')
if (process.argv.includes('--pages')) {
  await mkdir('docs', { recursive: true })
  await writeFile('docs/index.html', html)
  console.log('GitHub Pages: docs/index.html')
}
