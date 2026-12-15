import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AMBIGUOUS_CHARACTERS,
  DEFAULT_PASSWORD_LENGTH,
  generatePassword,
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

describe("generatePassword", () => {
  afterEach(() => {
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

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2.5, 16.1])(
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

    const { generatePassword: generateWithNonAscii } = await import(
      "./generatePassword"
    );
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

    const { generatePassword: generateWithCaseless } = await import(
      "./generatePassword"
    );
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
});
