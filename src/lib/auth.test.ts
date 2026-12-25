import { afterEach, describe, expect, test } from "vitest";
import {
  hasSecret,
  isValidEmail,
  normalizeEmail,
  passwordProblem,
} from "@/src/lib/auth";

describe("normalizeEmail", () => {
  test("trims and lowercases the address", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
  });
});

describe("isValidEmail", () => {
  test("accepts a simple address", () => {
    expect(isValidEmail("cook@example.com")).toBe(true);
  });

  test("rejects missing domain parts and oversized values", () => {
    expect(isValidEmail("cook")).toBe(false);
    expect(isValidEmail("cook@example")).toBe(false);
    expect(isValidEmail(`${"a".repeat(310)}@example.com`)).toBe(false);
  });
});

describe("passwordProblem", () => {
  test("accepts a password in the allowed length range", () => {
    expect(passwordProblem("twelve chars")).toBeNull();
  });

  test("rejects short, long, and null-byte passwords", () => {
    expect(passwordProblem("short")).toBe("weak");
    expect(passwordProblem("a".repeat(201))).toBe("weak");
    expect(passwordProblem(`twelve chars\0`)).toBe("weak");
  });
});

describe("hasSecret", () => {
  const original = process.env.AUTH_SECRET;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.AUTH_SECRET;
    } else {
      process.env.AUTH_SECRET = original;
    }
  });

  test("requires a secret of at least 16 characters", () => {
    process.env.AUTH_SECRET = "short";
    expect(hasSecret()).toBe(false);

    process.env.AUTH_SECRET = "1234567890abcdef";
    expect(hasSecret()).toBe(true);
  });
});
