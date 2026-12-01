// Checks that the built extension in dist/ is complete: every file the
// manifest points to must exist.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = 'dist'
const manifestPath = join(dist, 'manifest.json')

if (!existsSync(manifestPath)) {
  console.error('dist/manifest.json is missing. Did the build run?')
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

// panel.html is opened by src/devtools/devtools.ts, not by the manifest.
const needed = new Set(['panel.html'])
if (manifest.devtools_page) needed.add(manifest.devtools_page)
for (const path of Object.values(manifest.icons ?? {})) needed.add(path)

const missing = [...needed].filter((file) => !existsSync(join(dist, file)))

if (missing.length > 0) {
  console.error('These files are missing from dist/:')
  for (const file of missing) console.error(`- ${file}`)
  console.error('Icons must be in public/icons/ before you build.')
  process.exit(1)
}

console.log(`dist/ looks complete (${needed.size} files checked).`)