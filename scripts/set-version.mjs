// Sets the same version in package.json, package-lock.json and the manifest.
// Usage: npm run set-version -- 0.2.0
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const version = process.argv[2]

if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('Usage: npm run set-version -- 0.2.0')
  process.exit(1)
}

function update(file, change) {
  if (!existsSync(file)) return
  const json = JSON.parse(readFileSync(file, 'utf8'))
  change(json)
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`)
  console.log(`Updated ${file} -> ${version}`)
}

update('package.json', (j) => {
  j.version = version
})
update('public/manifest.json', (j) => {
  j.version = version
})
update('package-lock.json', (j) => {
  j.version = version
  if (j.packages?.['']) j.packages[''].version = version
})