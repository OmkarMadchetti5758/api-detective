import type { CapturedRequest } from "../types";
import { explainStatus } from "./analyzer";
import { generateTypeScript, inferSchemaFromSamples } from "./schema";

// ---------- Path normalising ----------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC = /^\d+$/;
const LONG_HEX = /^[0-9a-f]{16,}$/i;
// Long mixed letters + digits, like "k3J9xQ2mP7aLw0Zb8RtY"
const TOKEN_LIKE = /^(?=.*\d)(?=.*[a-z])[a-z0-9_-]{20,}$/i;

function isDynamic(segment: string): boolean {
  return (
    NUMERIC.test(segment) ||
    UUID.test(segment) ||
    LONG_HEX.test(segment) ||
    TOKEN_LIKE.test(segment)
  );
}

function singular(word: string): string {
  if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ss|us|is)$/i.test(word)) return word; // address, status, analysis
  if (/s$/i.test(word)) return word.slice(0, -1);
  return word;
}

function camelCase(word: string): string {
  const joined = word.replace(/[-_.]+(.)?/g, (_m, c: string | undefined) =>
    c ? c.toUpperCase() : "",
  );
  return joined.charAt(0).toLowerCase() + joined.slice(1);
}

// "users" -> "userId". Falls back to "id" when there is no usable name.
function paramBase(previous: string | undefined): string {
  if (
    !previous ||
    previous.startsWith("{") ||
    !/^[A-Za-z][A-Za-z0-9_.-]*$/.test(previous)
  ) {
    return "id";
  }
  return `${camelCase(singular(previous))}Id`;
}

// Replaces IDs in a path with named parameters:
//   /users/42/posts/7  ->  /users/{userId}/posts/{postId}
export function normalizePath(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  const used = new Map<string, number>();
  const out: string[] = [];

  for (const segment of segments) {
    if (!isDynamic(segment)) {
      out.push(segment);
      continue;
    }
    const base = paramBase(out[out.length - 1]);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    out.push(`{${n === 1 ? base : `${base}${n}`}}`);
  }
  return `/${out.join("/")}`;
}

// ---------- Grouping ----------

export interface Endpoint {
  key: string;
  origin: string; // https://api.example.com
  method: string;
  path: string; // normalised, like /users/{userId}
  requests: CapturedRequest[];
}

const API_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// A request that looks like an API call, not a static file.
export function isApiRequest(r: CapturedRequest): boolean {
  return (
    API_METHODS.has(r.method.toUpperCase()) ||
    /json|xml|graphql/i.test(r.responseMimeType)
  );
}

function originOf(r: CapturedRequest): string {
  try {
    const origin = new URL(r.url).origin;
    if (origin !== "null") return origin;
  } catch {
    // fall through
  }
  return r.host || "unknown host";
}

export function groupEndpoints(requests: CapturedRequest[]): Endpoint[] {
  const map = new Map<string, Endpoint>();

  for (const r of requests) {
    const method = r.method.toUpperCase();
    const path = normalizePath(r.path.split("?")[0]);
    const origin = originOf(r);
    const key = `${method} ${origin}${path}`;

    const found = map.get(key);
    if (found) found.requests.push(r);
    else map.set(key, { key, origin, method, path, requests: [r] });
  }

  return [...map.values()].sort(
    (a, b) =>
      a.origin.localeCompare(b.origin) ||
      a.path.localeCompare(b.path) ||
      a.method.localeCompare(b.method),
  );
}

// ---------- Examples ----------

const MAX_EXAMPLE_CHARS = 3000;
const MAX_ARRAY_ITEMS = 2;
const MAX_STRING_CHARS = 120;
const MAX_STATUSES = 5;

// Shrinks a JSON value for documentation: arrays keep 2 items, long strings are cut.
export function trimJson(value: unknown): unknown {
  if (Array.isArray(value))
    return value.slice(0, MAX_ARRAY_ITEMS).map(trimJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        trimJson(v),
      ]),
    );
  }
  if (typeof value === "string" && value.length > MAX_STRING_CHARS) {
    return `${value.slice(0, MAX_STRING_CHARS)}...`;
  }
  return value;
}

function formatExample(text: string, isJson: boolean): string {
  let out = text;
  if (isJson) {
    try {
      out = JSON.stringify(trimJson(JSON.parse(text)), null, 2);
    } catch {
      // Not valid JSON (for example cut off): show it as text
    }
  }
  return out.length > MAX_EXAMPLE_CHARS
    ? `${out.slice(0, MAX_EXAMPLE_CHARS)}\n... (cut off)`
    : out;
}

// ---------- Markdown helpers ----------

const TICK = "`";

function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

// Inline code. Falls back to plain text if the value itself has a backtick.
function code(text: string): string {
  return text.includes(TICK) ? cell(text) : `${TICK}${cell(text)}${TICK}`;
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function codeBlock(text: string, lang = ""): string {
  const fence = text.includes("```") ? "````" : "```";
  return `${fence}${lang}\n${text}\n${fence}`;
}

function median(numbers: number[]): number {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
  );
}

function statusCounts(requests: CapturedRequest[]): [number, number][] {
  const counts = new Map<number, number>();
  for (const r of requests)
    counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => a[0] - b[0]);
}

function collectQueryParams(requests: CapturedRequest[]) {
  const map = new Map<string, { example: string; count: number }>();
  for (const r of requests) {
    const seen = new Set<string>();
    for (const p of r.queryParams) {
      if (seen.has(p.name)) continue;
      seen.add(p.name);
      const entry = map.get(p.name);
      if (!entry) map.set(p.name, { example: p.value, count: 1 });
      else {
        entry.count++;
        if (entry.example === "" && p.value !== "") entry.example = p.value;
      }
    }
  }
  return [...map.entries()].map(([name, v]) => ({ name, ...v }));
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ---------- Markdown builder ----------

const MAX_SHAPE_SAMPLES = 25;

// Infers a TypeScript type from every readable JSON response with this status,
// so fields missing from some responses are marked optional.
function responseType(e: Endpoint, status: number): string | null {
  const samples: unknown[] = [];
  for (const r of e.requests) {
    if (samples.length >= MAX_SHAPE_SAMPLES) break;
    if (
      r.status !== status ||
      r.body.status !== "ready" ||
      !r.body.isJson ||
      r.body.truncated
    )
      continue;
    try {
      samples.push(JSON.parse(r.body.text));
    } catch {
      // Skip bodies that can't be parsed
    }
  }
  return samples.length > 0
    ? generateTypeScript(inferSchemaFromSamples(samples), "Response")
    : null;
}

function endpointSection(e: Endpoint): string[] {
  const n = e.requests.length;
  const lines: string[] = [`### ${code(`${e.method} ${e.path}`)}`, ""];
  lines.push(
    `Seen ${plural(n, "time")}. Median response time: ${median(e.requests.map((r) => r.time))} ms.`,
    "",
  );

  const params = collectQueryParams(e.requests);
  if (params.length > 0) {
    lines.push(
      "**Query parameters**",
      "",
      "| Name | Example | Seen in |",
      "|---|---|---|",
    );
    for (const p of params) {
      lines.push(
        `| ${code(p.name)} | ${code(shorten(p.example, 60))} | ${p.count}/${n} |`,
      );
    }
    lines.push("");
  }

  const withBody = e.requests.find(
    (r) =>
      r.requestBody &&
      !r.requestBody.truncated &&
      r.requestBody.text.trim() !== "",
  );
  if (withBody?.requestBody) {
    const mime = withBody.requestMimeType
      ? ` (${withBody.requestMimeType})`
      : "";
    lines.push(
      `**Request body**${mime}`,
      "",
      codeBlock(
        formatExample(withBody.requestBody.text, withBody.requestBody.isJson),
        withBody.requestBody.isJson ? "json" : "",
      ),
      "",
    );
  }

  const statuses = statusCounts(e.requests);
  lines.push("**Responses**", "");
  for (const [status, count] of statuses.slice(0, MAX_STATUSES)) {
    lines.push(
      `#### ${status} ${explainStatus(status).label} (${plural(count, "call")})`,
      "",
    );
    const sample = e.requests.find(
      (r) =>
        r.status === status &&
        r.body.status === "ready" &&
        r.body.text.trim() !== "",
    );
    const body = sample?.body;
    if (body && body.status === "ready") {
      lines.push(
        codeBlock(
          formatExample(body.text, body.isJson),
          body.isJson ? "json" : "",
        ),
        "",
      );
      const shape = responseType(e, status);
      if (shape) lines.push("**Type**", "", codeBlock(shape, "ts"), "");
    } else {
      lines.push("_No response body captured._", "");
    }
  }
  if (statuses.length > MAX_STATUSES) {
    const rest = statuses.slice(MAX_STATUSES).map(([s, c]) => `${s} (${c})`);
    lines.push(`Other statuses: ${rest.join(", ")}`, "");
  }

  return lines;
}

export function buildDocs(
  requests: CapturedRequest[],
  now: Date = new Date(),
): string {
  const endpoints = groupEndpoints(requests);
  const lines: string[] = ["# API Documentation", ""];

  if (endpoints.length === 0) {
    lines.push("No API requests were captured.");
    return `${lines.join("\n")}\n`;
  }

  lines.push(
    `> Generated by API Detective on ${now.toISOString().slice(0, 10)} from ${plural(requests.length, "captured request")} ` +
      `(${plural(endpoints.length, "endpoint")}). Sensitive values (tokens, cookies, passwords) are redacted.`,
    "",
    "## Summary",
    "",
    "| Method | Endpoint | Statuses | Calls |",
    "|---|---|---|---|",
  );
  for (const e of endpoints) {
    const statuses = statusCounts(e.requests)
      .map(([s, c]) => (c > 1 ? `${s} (x${c})` : String(s)))
      .join(", ");
    lines.push(
      `| ${e.method} | ${code(e.origin + e.path)} | ${cell(statuses)} | ${e.requests.length} |`,
    );
  }

  let currentOrigin = "";
  for (const e of endpoints) {
    if (e.origin !== currentOrigin) {
      currentOrigin = e.origin;
      lines.push("", `## ${e.origin}`, "");
    }
    lines.push(...endpointSection(e));
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
