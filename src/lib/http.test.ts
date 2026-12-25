import { describe, expect, test } from "vitest";
import { errorMessage, isSameOrigin } from "@/src/lib/http";

describe("errorMessage", () => {
  test("returns known messages and ignores unknown codes", () => {
    expect(errorMessage("signedout")).toBe("Sign in to continue.");
    expect(errorMessage("missing")).toBeNull();
    expect(errorMessage(undefined)).toBeNull();
  });
});

describe("isSameOrigin", () => {
  test("accepts a matching Origin and Host", () => {
    const request = new Request("http://localhost:3000/api/meals", {
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
    });

    expect(isSameOrigin(request)).toBe(true);
  });

  test("prefers x-forwarded-host when it is present", () => {
    const request = new Request("http://localhost:3000/api/meals", {
      headers: {
        origin: "https://diet-app-blond.vercel.app",
        host: "localhost:3000",
        "x-forwarded-host": "diet-app-blond.vercel.app",
      },
    });

    expect(isSameOrigin(request)).toBe(true);
  });

  test("rejects a missing or foreign origin", () => {
    expect(isSameOrigin(new Request("http://localhost:3000/api/meals"))).toBe(
      false,
    );

    const foreign = new Request("http://localhost:3000/api/meals", {
      headers: {
        origin: "https://evil.example",
        host: "localhost:3000",
      },
    });
    expect(isSameOrigin(foreign)).toBe(false);
  });
});
