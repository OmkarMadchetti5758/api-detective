import { describe, expect, it } from "vitest";
import type { CapturedRequest } from "../types";
import {
  buildDocs,
  groupEndpoints,
  isApiRequest,
  normalizePath,
  trimJson,
} from "./docs";

function make(o: Partial<CapturedRequest> = {}): CapturedRequest {
  return {
    id: Math.random().toString(36),
    url: "https://api.test/users/1",
    host: "api.test",
    path: "/users/1",
    method: "GET",
    status: 200,
    statusText: "OK",
    time: 100,
    startedAt: "2026-01-01T00:00:00Z",
    requestHeaders: [],
    responseHeaders: [],
    queryParams: [],
    requestBody: null,
    requestMimeType: "",
    responseMimeType: "application/json",
    responseSize: 10,
    timings: {
      blocked: -1,
      dns: -1,
      connect: -1,
      ssl: -1,
      send: -1,
      wait: -1,
      receive: -1,
    },
    body: { status: "ready", text: '{"a":1}', isJson: true, truncated: false },
    ...o,
  };
}

describe("normalizePath", () => {
  it("turns numeric ids into named params", () => {
    expect(normalizePath("/users/42")).toBe("/users/{userId}");
    expect(normalizePath("/users/42/posts/7")).toBe(
      "/users/{userId}/posts/{postId}",
    );
  });

  it("handles UUIDs and long hex ids", () => {
    expect(normalizePath("/orders/550e8400-e29b-41d4-a716-446655440000")).toBe(
      "/orders/{orderId}",
    );
    expect(normalizePath("/items/507f1f77bcf86cd799439011")).toBe(
      "/items/{itemId}",
    );
  });

  it("leaves normal paths alone", () => {
    expect(normalizePath("/v1/items")).toBe("/v1/items");
    expect(normalizePath("/")).toBe("/");
  });

  it("falls back to {id} and numbers repeated names", () => {
    expect(normalizePath("/a/1/2")).toBe("/a/{aId}/{id}");
    expect(normalizePath("/files/1/files/2")).toBe(
      "/files/{fileId}/files/{fileId2}",
    );
  });

  it("singularises common words", () => {
    expect(normalizePath("/categories/3")).toBe("/categories/{categoryId}");
    expect(normalizePath("/status/3")).toBe("/status/{statusId}");
  });
});

describe("trimJson", () => {
  it("keeps only 2 array items and shortens long strings", () => {
    const out = trimJson({ list: [1, 2, 3, 4], text: "x".repeat(300) }) as {
      list: number[];
      text: string;
    };
    expect(out.list).toEqual([1, 2]);
    expect(out.text.length).toBeLessThan(200);
  });
});

describe("isApiRequest", () => {
  it("recognises API calls and ignores static files", () => {
    expect(isApiRequest(make({ method: "POST", responseMimeType: "" }))).toBe(
      true,
    );
    expect(
      isApiRequest(
        make({ responseMimeType: "application/json; charset=utf-8" }),
      ),
    ).toBe(true);
    expect(isApiRequest(make({ responseMimeType: "image/png" }))).toBe(false);
    expect(
      isApiRequest(make({ method: "OPTIONS", responseMimeType: "" })),
    ).toBe(false);
  });
});

describe("groupEndpoints", () => {
  it("groups requests that differ only by id", () => {
    const groups = groupEndpoints([
      make({ path: "/users/1" }),
      make({ path: "/users/2" }),
      make({ path: "/users", method: "POST" }),
    ]);
    expect(groups).toHaveLength(2);
    expect(
      groups.find((g) => g.path === "/users/{userId}")?.requests,
    ).toHaveLength(2);
  });

  it("ignores the query string when grouping", () => {
    const groups = groupEndpoints([
      make({ path: "/posts?page=1" }),
      make({ path: "/posts?page=2" }),
    ]);
    expect(groups).toHaveLength(1);
  });
});

describe("buildDocs", () => {
  it("builds markdown with endpoints, statuses and short examples", () => {
    const md = buildDocs(
      [
        make({
          body: {
            status: "ready",
            text: JSON.stringify({ id: 1, tags: ["a", "b", "c", "d"] }),
            isJson: true,
            truncated: false,
          },
        }),
        make({ path: "/users/2", status: 404 }),
      ],
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(md).toContain("# API Documentation");
    expect(md).toContain("2026-01-01");
    expect(md).toContain("### `GET /users/{userId}`");
    expect(md).toContain("Seen 2 times.");
    expect(md).toContain("#### 200 OK");
    expect(md).toContain("#### 404 Not Found");
    expect(md).not.toContain('"c"');
  });

  it("adds a TypeScript type built from the JSON responses", () => {
    const md = buildDocs([
      make({
        body: {
          status: "ready",
          text: '{"id":1}',
          isJson: true,
          truncated: false,
        },
      }),
      make({
        path: "/users/2",
        body: {
          status: "ready",
          text: '{"id":2,"name":"a"}',
          isJson: true,
          truncated: false,
        },
      }),
    ]);
    expect(md).toContain("export interface Response {");
    expect(md).toContain("id: number;");
    expect(md).toContain("name?: string;");
  });

  it("lists query parameters", () => {
    const md = buildDocs([
      make({ queryParams: [{ name: "page", value: "2" }] }),
    ]);
    expect(md).toContain("| `page` | `2` | 1/1 |");
  });

  it("keeps redacted values and says when a body is missing", () => {
    const md = buildDocs([
      make({
        method: "POST",
        requestBody: {
          text: '{\n  "password": "[REDACTED]"\n}',
          isJson: true,
          truncated: false,
        },
        requestMimeType: "application/json",
        body: { status: "unavailable", reason: "x" },
      }),
    ]);
    expect(md).toContain("[REDACTED]");
    expect(md).toContain("_No response body captured._");
  });

  it("handles an empty list", () => {
    expect(buildDocs([])).toContain("No API requests were captured.");
  });
});
