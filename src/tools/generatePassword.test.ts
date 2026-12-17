import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AMBIGUOUS_CHARACTERS,
  DEFAULT_PASSWORD_LENGTH,
  generatePassword,
  getSecureRandomIndex,
} from "./generatePassword";

/**
 * Deterministic PRNG (Mulberry32) so tests never rely on uncontrolled randomness.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSequenceRandomValues(values: number[]) {
  let index = 0;
  return vi.fn((buffer: Uint32Array) => {
    const next = values[index % values.length];
    index += 1;
    buffer[0] = next >>> 0;
    return buffer;
  });
}

describe("generatePassword", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.doUnmock("astro:env/client");
    vi.resetModules();
  });

  it("uses the default length when passwordLength is omitted", () => {
    const random = createSeededRandom(101);
    const password = generatePassword({ random });

    expect(password).toHaveLength(DEFAULT_PASSWORD_LENGTH);
  });

  it.each([1, 4, 8, 12, 16, 24, 32, 64])(
    "respects the requested length (%i)",
    (length) => {
      const random = createSeededRandom(length * 17 + 3);
      const password = generatePassword({
        passwordLength: length,
        useNumbers: true,
        useSymbols: true,
        random,
      });

      expect(password).toHaveLength(length);
    }
  );

  it("returns an empty string when length is zero or negative", () => {
    const random = createSeededRandom(7);

    expect(generatePassword({ passwordLength: 0, random })).toBe("");
    expect(generatePassword({ passwordLength: -5, random })).toBe("");
  });

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    2.5,
    16.1,
  ])(
    "throws RangeError when passwordLength is not a finite integer (%s)",
    (invalidLength) => {
      const random = createSeededRandom(13);

      expect(() =>
        generatePassword({ passwordLength: invalidLength, random })
      ).toThrow(RangeError);
    }
  );

  it("generates a valid password when length is smaller than the number of enabled classes", () => {
    const random = createSeededRandom(55);
    const password = generatePassword({
      passwordLength: 2,
      useLowercase: true,
      useUppercase: true,
      useNumbers: true,
      useSymbols: true,
      random,
    });

    expect(password).toHaveLength(2);
  });

  it("includes every enabled character class even under degenerate randomness", () => {
    const password = generatePassword({
      passwordLength: 16,
      useLowercase: true,
      useUppercase: true,
      useNumbers: true,
      useSymbols: true,
      random: () => 0,
    });

    expect(password).toHaveLength(16);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^a-zA-Z0-9]/);
  });

  it("restricts output to enabled classes only", () => {
    const random = createSeededRandom(42);

    const lowercaseOnly = generatePassword({
      passwordLength: 20,
      useLowercase: true,
      useUppercase: false,
      useNumbers: false,
      useSymbols: false,
      random,
    });
    expect(lowercaseOnly).toMatch(/^[a-z]+$/);

    const uppercaseOnly = generatePassword({
      passwordLength: 20,
      useLowercase: false,
      useUppercase: true,
      useNumbers: false,
      useSymbols: false,
      random,
    });
    expect(uppercaseOnly).toMatch(/^[A-Z]+$/);

    const numbersOnly = generatePassword({
      passwordLength: 20,
      useLowercase: false,
      useUppercase: false,
      useNumbers: true,
      useSymbols: false,
      random,
    });
    expect(numbersOnly).toMatch(/^[0-9]+$/);

    const symbolsOnly = generatePassword({
      passwordLength: 20,
      useLowercase: false,
      useUppercase: false,
      useNumbers: false,
      useSymbols: true,
      random,
    });
    expect(symbolsOnly).toMatch(/^[^a-zA-Z0-9]+$/);

    const lettersOnly = generatePassword({
      passwordLength: 20,
      useLowercase: true,
      useUppercase: true,
      useNumbers: false,
      useSymbols: false,
      random,
    });
    expect(lettersOnly).toMatch(/^[a-zA-Z]+$/);
    expect(lettersOnly).toMatch(/[a-z]/);
    expect(lettersOnly).toMatch(/[A-Z]/);
  });

  it("preserves configured non-ASCII characters when numbers and symbols are disabled", async () => {
    vi.resetModules();
    vi.doMock("astro:env/client", () => ({
      CHARACTERS: "ñá",
      NUMBERS: "0123456789",
      SYMBOLS: "!@#",
    }));

    const { generatePassword: generateWithNonAscii } =
      await import("./generatePassword");
    const password = generateWithNonAscii({
      passwordLength: 16,
      useNumbers: false,
      useSymbols: false,
      random: createSeededRandom(321),
    });

    expect(password).toHaveLength(16);
    expect(password).toMatch(/^[ñá]+$/);
  });

  it("preserves configured caseless non-ASCII characters on the default compatible path", async () => {
    vi.resetModules();
    vi.doMock("astro:env/client", () => ({
      CHARACTERS: "あいう",
      NUMBERS: "0123456789",
      SYMBOLS: "!@#",
    }));

    const { generatePassword: generateWithCaseless } =
      await import("./generatePassword");
    const password = generateWithCaseless({
      passwordLength: 12,
      useNumbers: false,
      useSymbols: false,
      random: createSeededRandom(654),
    });

    expect(password).toHaveLength(12);
    expect(password).toMatch(/^[あいう]+$/);
  });

  it("throws when no character class is enabled", () => {
    const random = createSeededRandom(99);

    expect(() =>
      generatePassword({
        passwordLength: 12,
        useLowercase: false,
        useUppercase: false,
        useNumbers: false,
        useSymbols: false,
        random,
      })
    ).toThrow();
  });

  it("excludes ambiguous characters (0/O, 1/l/I) when excludeAmbiguous is true", () => {
    const ambiguousPattern = new RegExp(`[${AMBIGUOUS_CHARACTERS}]`);
    const random = createSeededRandom(2026);

    for (let i = 0; i < 25; i++) {
      const password = generatePassword({
        passwordLength: 64,
        useLowercase: true,
        useUppercase: true,
        useNumbers: true,
        useSymbols: true,
        excludeAmbiguous: true,
        random,
      });

      expect(password).toHaveLength(64);
      expect(password).not.toMatch(ambiguousPattern);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[2-9]/);
      expect(password).toMatch(/[^a-zA-Z0-9]/);
    }
  });

  it("never returns the same password on two consecutive calls", () => {
    const random = createSeededRandom(1337);
    const generated = new Set<string>();
    let previous = "";

    for (let i = 0; i < 30; i++) {
      const current = generatePassword({
        passwordLength: 16,
        useNumbers: true,
        useSymbols: true,
        random,
      });

      expect(current).not.toBe(previous);
      expect(generated.has(current)).toBe(false);
      generated.add(current);
      previous = current;
    }
  });

  it("uses Web Crypto API by default and never calls Math.random", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    const cryptoSpy = vi.spyOn(globalThis.crypto, "getRandomValues");

    const first = generatePassword({
      passwordLength: 20,
      useLowercase: true,
      useUppercase: true,
      useNumbers: true,
      useSymbols: true,
    });
    const second = generatePassword({
      passwordLength: 20,
      useLowercase: true,
      useUppercase: true,
      useNumbers: true,
      useSymbols: true,
    });

    expect(first).toHaveLength(20);
    expect(second).toHaveLength(20);
    expect(first).not.toBe(second);
    expect(first).toMatch(/[a-z]/);
    expect(first).toMatch(/[A-Z]/);
    expect(first).toMatch(/[0-9]/);
    expect(first).toMatch(/[^a-zA-Z0-9]/);
    expect(cryptoSpy).toHaveBeenCalled();
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it("supports a custom getRandomValues provider for deterministic Web Crypto generation", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    // Include 0xffffffff so rejection sampling is exercised during generation.
    const getRandomValues = createSequenceRandomValues([
      0xffffffff, 0, 1, 2, 3, 4, 5, 6, 7,
    ]);

    const password = generatePassword({
      passwordLength: 8,
      useLowercase: true,
      useUppercase: true,
      useNumbers: true,
      useSymbols: true,
      getRandomValues,
    });

    expect(password).toHaveLength(8);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^a-zA-Z0-9]/);
    expect(getRandomValues).toHaveBeenCalled();
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it("throws when Web Crypto API is unavailable instead of falling back to Math.random", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    vi.stubGlobal("crypto", undefined);

    expect(() => generatePassword({ passwordLength: 16 })).toThrow(
      /Web Crypto API/i
    );
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it("throws RangeError if a custom random() returns a non-finite number", () => {
    expect(() =>
      generatePassword({ passwordLength: 8, random: () => Number.NaN })
    ).toThrow(RangeError);
    expect(() =>
      generatePassword({
        passwordLength: 8,
        random: () => Number.POSITIVE_INFINITY,
      })
    ).toThrow(RangeError);
  });
});

describe("getSecureRandomIndex", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns 0 immediately when max is 1 without invoking getRandomValues", () => {
    const getRandomValues = vi.fn();

    expect(getSecureRandomIndex(1, getRandomValues)).toBe(0);
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  it("discards biased values at or above the rejection limit (max = 10)", () => {
    // 2^32 = 4294967296; 4294967296 % 10 = 6 -> limit = 4294967290
    const getRandomValues = createSequenceRandomValues([
      0xffffffff, // 4294967295 >= limit -> reject
      4294967290, // limit itself -> reject
      4294967289, // limit - 1 -> accept (4294967289 % 10 === 9)
    ]);

    const result = getSecureRandomIndex(10, getRandomValues);

    expect(result).toBe(9);
    expect(getRandomValues).toHaveBeenCalledTimes(3);
  });

  it("discards 0xffffffff when max = 3 and accepts the next unbiased value", () => {
    // 2^32 = 4294967296; 4294967296 % 3 = 1 -> limit = 4294967295
    const getRandomValues = createSequenceRandomValues([0xffffffff, 5]);

    const result = getSecureRandomIndex(3, getRandomValues);

    expect(result).toBe(2);
    expect(getRandomValues).toHaveBeenCalledTimes(2);
  });

  it("accepts 0xffffffff on the first draw when max is a power of two", () => {
    const getRandomValues16 = createSequenceRandomValues([0xffffffff]);
    expect(getSecureRandomIndex(16, getRandomValues16)).toBe(15);
    expect(getRandomValues16).toHaveBeenCalledTimes(1);

    const getRandomValuesMax = createSequenceRandomValues([0xffffffff]);
    expect(getSecureRandomIndex(0x1_0000_0000, getRandomValuesMax)).toBe(
      0xffffffff
    );
    expect(getRandomValuesMax).toHaveBeenCalledTimes(1);
  });

  it("throws when getRandomValues returns void or an empty Uint32Array", () => {
    const voidProvider = vi.fn(() => undefined) as unknown as (
      array: Uint32Array
    ) => Uint32Array;
    expect(() => getSecureRandomIndex(10, voidProvider)).toThrow(
      /non-empty Uint32Array/i
    );

    const emptyProvider = vi.fn(() => new Uint32Array(0));
    expect(() => getSecureRandomIndex(10, emptyProvider)).toThrow(
      /non-empty Uint32Array/i
    );
  });

  it("throws instead of hanging when a broken provider always returns rejected values", () => {
    const alwaysRejected = createSequenceRandomValues([0xffffffff]);

    expect(() => getSecureRandomIndex(10, alwaysRejected)).toThrow(
      /repeatedly returned out-of-range values/i
    );
    expect(alwaysRejected).toHaveBeenCalledTimes(1000);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 0x1_0000_0001])(
    "throws RangeError for invalid max (%s)",
    (invalidMax) => {
      expect(() => getSecureRandomIndex(invalidMax)).toThrow(RangeError);
    }
  );

  it("throws when globalThis.crypto.getRandomValues is missing", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    vi.stubGlobal("crypto", {});

    expect(() => getSecureRandomIndex(10)).toThrow(/Web Crypto API/i);
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it("returns values within [0, max) using real globalThis.crypto", () => {
    const max = 26;
    for (let i = 0; i < 100; i++) {
      const value = getSecureRandomIndex(max);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(max);
    }
  });
});
