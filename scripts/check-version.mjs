// Fails if package.json and the manifest disagree, or if a given tag
// (like "v0.2.0") doesn't match the manifest version.
import { readFileSync } from 'node:fs'

const read = (file) => JSON.parse(readFileSync(file, 'utf8')).version

const pkg = read('package.json')
const manifest = read('public/manifest.json')
const tag = process.argv[2] // optional, for example "v0.2.0"

const problems = []

if (pkg !== manifest) {
  problems.push(`package.json (${pkg}) and public/manifest.json (${manifest}) have different versions.`)
}

if (tag !== undefined) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
    problems.push(`The tag "${tag}" must look like v1.2.3.`)
  } else if (tag.slice(1) !== manifest) {
    problems.push(`The tag ${tag} does not match the manifest version ${manifest}.`)
  }
}

if (problems.length > 0) {
  console.error(problems.map((p) => `- ${p}`).join('\n'))
  console.error('Fix it with: npm run set-version -- <version>')
  process.exit(1)
}

console.log(`Version OK: ${manifest}`)