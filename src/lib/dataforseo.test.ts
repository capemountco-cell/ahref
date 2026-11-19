import { afterEach, describe, expect, it, vi } from "vitest";

import { maskLogin, resolveAuthToken, resolveCredentials } from "./dataforseo";

const LOGIN = "user@example.com";
const PASSWORD = "0123456789abcdef";
const EXPECTED = btoa(`${LOGIN}:${PASSWORD}`);

function setSecrets(login: string | undefined, password: string | undefined) {
  vi.stubEnv("DATAFORSEO_LOGIN", login as string);
  vi.stubEnv("DATAFORSEO_PASSWORD", password as string);
}

describe("resolveAuthToken", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("encodes a normal login and password", () => {
    setSecrets(LOGIN, PASSWORD);
    expect(resolveAuthToken()).toBe(EXPECTED);
  });

  it("ignores whitespace, newlines and wrapping quotes", () => {
    setSecrets(`  "${LOGIN}"\n`, ` '${PASSWORD}' `);
    expect(resolveAuthToken()).toBe(EXPECTED);
  });

  it("accepts the emailed Base64 string pasted as the password", () => {
    setSecrets(LOGIN, EXPECTED);
    expect(resolveAuthToken()).toBe(EXPECTED);
  });

  it("accepts login:password pasted into one secret", () => {
    setSecrets("", `${LOGIN}:${PASSWORD}`);
    expect(resolveAuthToken()).toBe(EXPECTED);
  });

  it("returns null when credentials are missing", () => {
    setSecrets("", "");
    expect(resolveAuthToken()).toBeNull();
  });
});

describe("resolveCredentials", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("un-swaps a login and password entered the wrong way round", () => {
    setSecrets(PASSWORD, LOGIN);
    expect(resolveCredentials()).toEqual({ login: LOGIN, password: PASSWORD });
  });
});

describe("maskLogin", () => {
  it("hides all but the first letter and the domain", () => {
    expect(maskLogin("dfs@example.com")).toBe("d•••@example.com");
  });

  it("flags a login that is not an email address", () => {
    expect(maskLogin("abc123")).toBe("a••• (not an email address)");
  });
});
