// ---------- Types ----------

export interface Prop {
  schema: Schema
  optional: boolean
}

export type Schema =
  | { kind: 'unknown' } // nothing known yet (for example an empty array's items)
  | { kind: 'null' }
  | { kind: 'string' }
  | { kind: 'number' }
  | { kind: 'integer' }
  | { kind: 'boolean' }
  | { kind: 'array'; items: Schema }
  | { kind: 'object'; props: Map<string, Prop> } // Map: safe for keys like "__proto__"
  | { kind: 'map'; value: Schema } // object used as a dictionary
  | { kind: 'union'; options: Schema[] }

type ObjectSchema = Extract<Schema, { kind: 'object' }>

// Limits that keep huge responses fast and the output readable.
export const MAX_SAMPLE_ITEMS = 200
export const MAX_OBJECT_KEYS = 60
export const MAX_DEPTH = 25

// ---------- Inference ----------

export function inferSchema(value: unknown, depth = 0): Schema {
  if (value === null) return { kind: 'null' }
  if (typeof value === 'string') return { kind: 'string' }
  if (typeof value === 'boolean') return { kind: 'boolean' }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { kind: 'integer' } : { kind: 'number' }
  }
  if (depth >= MAX_DEPTH) return { kind: 'unknown' }

  if (Array.isArray(value)) {
    let items: Schema = { kind: 'unknown' }
    const n = Math.min(value.length, MAX_SAMPLE_ITEMS)
    for (let i = 0; i < n; i++) items = mergeSchemas(items, inferSchema(value[i], depth + 1))
    return { kind: 'array', items }
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)

    // Too many keys: this is a dictionary, not a fixed set of fields.
    if (entries.length > MAX_OBJECT_KEYS) {
      let merged: Schema = { kind: 'unknown' }
      for (const [, v] of entries.slice(0, MAX_SAMPLE_ITEMS)) {
        merged = mergeSchemas(merged, inferSchema(v, depth + 1))
      }
      return { kind: 'map', value: merged }
    }

    const props = new Map<string, Prop>()
    for (const [key, v] of entries) {
      props.set(key, { schema: inferSchema(v, depth + 1), optional: false })
    }
    return { kind: 'object', props }
  }

  return { kind: 'unknown' }
}

// Combines the schemas of several samples (for example several responses
// from the same endpoint) into one.
export function inferSchemaFromSamples(values: unknown[]): Schema {
  let merged: Schema = { kind: 'unknown' }
  for (const v of values) merged = mergeSchemas(merged, inferSchema(v))
  return merged
}

// ---------- Merging ----------

// integer and number are the same family, and so are object and map.
function familyOf(s: Schema): string {
  if (s.kind === 'integer') return 'number'
  if (s.kind === 'map') return 'object'
  return s.kind
}

function flatten(s: Schema): Schema[] {
  return s.kind === 'union' ? s.options : [s]
}

// All the values of an object or map, merged into one schema.
function valueOf(s: Schema): Schema {
  if (s.kind === 'map') return s.value
  if (s.kind === 'object') {
    let out: Schema = { kind: 'unknown' }
    for (const p of s.props.values()) out = mergeSchemas(out, p.schema)
    return out
  }
  return { kind: 'unknown' }
}

function mergeObjects(a: ObjectSchema, b: ObjectSchema): Schema {
  const props = new Map<string, Prop>()

  for (const [key, p] of a.props) {
    const q = b.props.get(key)
    props.set(
      key,
      q
        ? { schema: mergeSchemas(p.schema, q.schema), optional: p.optional || q.optional }
        : { schema: p.schema, optional: true }, // missing from b
    )
  }
  for (const [key, q] of b.props) {
    if (!a.props.has(key)) props.set(key, { schema: q.schema, optional: true }) // missing from a
  }

  const merged: ObjectSchema = { kind: 'object', props }
  return props.size > MAX_OBJECT_KEYS ? { kind: 'map', value: valueOf(merged) } : merged
}

// Merges two schemas of the same family.
function mergeSame(a: Schema, b: Schema): Schema {
  if (a.kind === 'array' && b.kind === 'array') {
    return { kind: 'array', items: mergeSchemas(a.items, b.items) }
  }
  if (a.kind === 'object' && b.kind === 'object') return mergeObjects(a, b)
  if ((a.kind === 'object' || a.kind === 'map') && (b.kind === 'object' || b.kind === 'map')) {
    return { kind: 'map', value: mergeSchemas(valueOf(a), valueOf(b)) }
  }
  if (a.kind === 'number' || b.kind === 'number') return { kind: 'number' } // integer + number
  return a
}

export function mergeSchemas(a: Schema, b: Schema): Schema {
  if (a.kind === 'unknown') return b
  if (b.kind === 'unknown') return a

  const out: Schema[] = []
  for (const option of [...flatten(a), ...flatten(b)]) {
    const i = out.findIndex((o) => familyOf(o) === familyOf(option))
    if (i === -1) out.push(option)
    else out[i] = mergeSame(out[i], option)
  }
  return out.length === 1 ? out[0] : { kind: 'union', options: out }
}

// ---------- Names ----------

// Names that would shadow a built-in type if used for an interface.
const RESERVED = new Set([
  'Object', 'Array', 'Date', 'Record', 'Map', 'Set', 'Promise', 'String', 'Number',
  'Boolean', 'Error', 'Function', 'Symbol', 'Partial', 'Readonly', 'Pick', 'Omit',
  'Event', 'Node', 'Element', 'Request', 'Response',
])

function pascal(text: string): string {
  const words = text.split(/[^A-Za-z0-9]+/).filter(Boolean)
  const joined = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('')
  if (joined === '') return 'Item'
  return /^\d/.test(joined) ? `_${joined}` : joined
}

function nameFromKey(key: string): string {
  const name = pascal(key)
  return RESERVED.has(name) ? `${name}Type` : name
}

function singularize(word: string): string {
  if (/ies$/i.test(word) && word.length > 3) return `${word.slice(0, -3)}y`
  if (/(ss|us|is)$/i.test(word)) return word // address, status, analysis
  if (/s$/i.test(word) && word.length > 1) return word.slice(0, -1)
  return word
}

// "Posts" -> "Post". If the name has no plural form: "Data" -> "DataItem".
function itemName(hint: string): string {
  const single = singularize(hint)
  return single === hint ? `${hint}Item` : single
}

function propKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)
}

// ---------- TypeScript output ----------

interface Ctx {
  used: Set<string> // names already taken
  blocks: string[] // generated interfaces, parents before children
}

function uniqueName(ctx: Ctx, wanted: string): string {
  let name = wanted
  let n = 2
  while (ctx.used.has(name)) name = `${wanted}${n++}`
  ctx.used.add(name)
  return name
}

// Returns the TypeScript type text for a schema. Objects are written to
// ctx.blocks as named interfaces, and their name is returned.
function typeOf(s: Schema, hint: string, ctx: Ctx): string {
  switch (s.kind) {
    case 'unknown':
      return 'unknown'
    case 'null':
      return 'null'
    case 'string':
      return 'string'
    case 'boolean':
      return 'boolean'
    case 'number':
    case 'integer':
      return 'number'
    case 'array': {
      const item = typeOf(s.items, itemName(hint), ctx)
      return s.items.kind === 'union' ? `(${item})[]` : `${item}[]`
    }
    case 'map':
      return `Record<string, ${typeOf(s.value, `${hint}Value`, ctx)}>`
    case 'union': {
      // "null" reads best at the end: string | null
      const options = [...s.options].sort(
        (a, b) => Number(a.kind === 'null') - Number(b.kind === 'null'),
      )
      return [...new Set(options.map((o) => typeOf(o, hint, ctx)))].join(' | ')
    }
    case 'object': {
      if (s.props.size === 0) return 'Record<string, unknown>'
      const name = uniqueName(ctx, hint)
      const slot = ctx.blocks.length
      ctx.blocks.push('') // reserve the position so parents come before children
      const lines: string[] = []
      for (const [key, p] of s.props) {
        const type = typeOf(p.schema, nameFromKey(key), ctx)
        lines.push(`  ${propKey(key)}${p.optional ? '?' : ''}: ${type};`)
      }
      ctx.blocks[slot] = `export interface ${name} {\n${lines.join('\n')}\n}`
      return name
    }
  }
}

export function generateTypeScript(schema: Schema, rootName = 'Response'): string {
  const root = pascal(rootName)
  const ctx: Ctx = { used: new Set(), blocks: [] }

  // A root that is not a normal object becomes a type alias, so keep its name free.
  const isNamedObject = schema.kind === 'object' && schema.props.size > 0
  if (!isNamedObject) ctx.used.add(root)

  const text = typeOf(schema, root, ctx)
  if (text !== root) ctx.blocks.unshift(`export type ${root} = ${text};`)
  return `${ctx.blocks.join('\n\n')}\n`
}

// ---------- JSON Schema output (draft-07) ----------

function toJsonSchema(s: Schema): Record<string, unknown> {
  switch (s.kind) {
    case 'unknown':
      return {}
    case 'null':
    case 'string':
    case 'number':
    case 'integer':
    case 'boolean':
      return { type: s.kind }
    case 'array':
      return { type: 'array', items: toJsonSchema(s.items) }
    case 'map':
      return { type: 'object', additionalProperties: toJsonSchema(s.value) }
    case 'union':
      return { anyOf: s.options.map(toJsonSchema) }
    case 'object': {
      // No prototype, so a key named "__proto__" is stored as normal data.
      const properties = Object.create(null) as Record<string, unknown>
      const required: string[] = []
      for (const [key, p] of s.props) {
        properties[key] = toJsonSchema(p.schema)
        if (!p.optional) required.push(key)
      }
      return { type: 'object', properties, ...(required.length > 0 && { required }) }
    }
  }
}

export function generateJsonSchema(schema: Schema): string {
  return JSON.stringify(
    { $schema: 'http://json-schema.org/draft-07/schema#', ...toJsonSchema(schema) },
    null,
    2,
  )
}