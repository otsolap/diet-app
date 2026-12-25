import { describe, expect, test } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { SESSION_COOKIE } from "@/src/lib/session-cookie";

function request(path: string, session?: string) {
  const headers = new Headers();
  if (session) {
    headers.set("cookie", `${SESSION_COOKIE}=${session}`);
  }

  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

describe("proxy", () => {
  test("sends signed-out visitors from / to login", () => {
    const response = proxy(request("/"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  test("sends signed-in visitors from / to saved ingredients", () => {
    const response = proxy(request("/", "token"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/saved-ingredients",
    );
  });

  test("keeps public food pages open", () => {
    expect(proxy(request("/ingredients")).status).toBe(200);
    expect(proxy(request("/ingredients/12")).status).toBe(200);
    expect(proxy(request("/about")).status).toBe(200);
  });

  test("redirects private pages to login", () => {
    const response = proxy(request("/meals"));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?error=signedout",
    );
  });

  test("returns 401 for private APIs without a session", () => {
    const response = proxy(request("/api/meals"));
    expect(response.status).toBe(401);
  });

  test("rewrites legacy food URLs to ingredients", () => {
    const response = proxy(request("/foods/12"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/ingredients/12",
    );
  });
});
