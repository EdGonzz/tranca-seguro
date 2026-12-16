import { CHARACTERS, NUMBERS, SYMBOLS } from "astro:env/client";

export const DEFAULT_PASSWORD_LENGTH = 16;
export const AMBIGUOUS_CHARACTERS = "0O1lI";

const UINT32_RANGE = 0x1_0000_0000;
const MAX_REJECTION_ATTEMPTS = 1000;

export type RandomValuesFn = (array: Uint32Array) => Uint32Array;

export type PasswordOptions = {
  passwordLength?: number;
  useLowercase?: boolean;
  useUppercase?: boolean;
  useNumbers?: boolean;
  useSymbols?: boolean;
  excludeAmbiguous?: boolean;
  /**
   * Optional custom random source returning a float in `[0, 1)`.
   * Intended for deterministic testing. When omitted, `generatePassword` uses
   * the Web Crypto API (`crypto.getRandomValues`) with unbiased rejection sampling.
   */
  random?: () => number;
  /**
   * Optional custom `getRandomValues` provider for testing Web Crypto behavior.
   * Must populate and return a non-empty `Uint32Array`, matching `Crypto.getRandomValues`.
   * Ignored when `random` is provided.
   */
  getRandomValues?: RandomValuesFn;
};

const LOWERCASE_LETTER_RE = /\p{Ll}/u;
const UPPERCASE_LETTER_RE = /\p{Lu}/u;

const defaultGetRandomValues: RandomValuesFn = (buffer) => {
  if (
    typeof globalThis.crypto === "undefined" ||
    typeof globalThis.crypto.getRandomValues !== "function"
  ) {
    throw new Error(
      "Web Crypto API (crypto.getRandomValues) is not available in this environment"
    );
  }

  return globalThis.crypto.getRandomValues(buffer);
};

/**
 * Returns a cryptographically secure, uniformly distributed integer in `[0, max)`
 * using `crypto.getRandomValues` and rejection sampling to eliminate modulo bias.
 */
export const getSecureRandomIndex = (
  max: number,
  getRandomValues: RandomValuesFn = defaultGetRandomValues
): number => {
  if (!Number.isSafeInteger(max) || max < 1 || max > UINT32_RANGE) {
    throw new RangeError(
      `max must be an integer between 1 and ${UINT32_RANGE}`
    );
  }

  if (max === 1) {
    return 0;
  }

  const limit = UINT32_RANGE - (UINT32_RANGE % max);
  const buffer = new Uint32Array(1);

  for (let attempt = 0; attempt < MAX_REJECTION_ATTEMPTS; attempt++) {
    const result = getRandomValues(buffer);

    if (!(result instanceof Uint32Array) || result.length === 0) {
      throw new Error(
        "getRandomValues must populate and return a non-empty Uint32Array"
      );
    }

    const value = result[0];
    if (value < limit) {
      return value % max;
    }
  }

  throw new Error(
    "Failed to sample an unbiased random index: random provider repeatedly returned out-of-range values"
  );
};

const filterCharacters = (
  chars: Iterable<string>,
  excludeAmbiguous: boolean
): string[] =>
  Array.from(chars).filter(
    (char) => !excludeAmbiguous || !AMBIGUOUS_CHARACTERS.includes(char)
  );

const nextRandomIndexFromFloat = (
  length: number,
  random: () => number
): number => {
  const value = random();
  if (!Number.isFinite(value)) {
    throw new RangeError("random() must return a finite number");
  }
  const clamped = Math.min(Math.max(value, 0), 1 - Number.EPSILON);
  return Math.floor(clamped * length);
};

/**
 * Generates a password from the enabled character classes using the Web Crypto
 * API (`crypto.getRandomValues`) with unbiased rejection sampling by default.
 *
 * When `passwordLength` is at least the number of active character pools, the
 * result is guaranteed to include at least one character from each active pool.
 * Shorter positive lengths still return a password of the requested length drawn
 * exclusively from the enabled pools.
 */
export function generatePassword({
  passwordLength = DEFAULT_PASSWORD_LENGTH,
  useLowercase = true,
  useUppercase = true,
  useNumbers = true,
  useSymbols = true,
  excludeAmbiguous = false,
  random,
  getRandomValues,
}: PasswordOptions = {}): string {
  if (!Number.isSafeInteger(passwordLength)) {
    throw new RangeError("passwordLength must be a finite integer");
  }

  if (passwordLength <= 0) {
    return "";
  }

  const lowercaseChars: string[] = [];
  const uppercaseChars: string[] = [];
  const otherConfiguredChars: string[] = [];

  for (const char of Array.from(CHARACTERS)) {
    if (LOWERCASE_LETTER_RE.test(char)) {
      lowercaseChars.push(char);
    } else if (UPPERCASE_LETTER_RE.test(char)) {
      uppercaseChars.push(char);
    } else {
      otherConfiguredChars.push(char);
    }
  }

  const enabledPools: string[][] = [];

  if (useLowercase) {
    const pool = filterCharacters(lowercaseChars, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }
  if (useUppercase) {
    const pool = filterCharacters(uppercaseChars, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }
  if (useLowercase && useUppercase && otherConfiguredChars.length > 0) {
    const pool = filterCharacters(otherConfiguredChars, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }
  if (useNumbers) {
    const pool = filterCharacters(NUMBERS, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }
  if (useSymbols) {
    const pool = filterCharacters(SYMBOLS, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }

  const availableCharacters = enabledPools.flat();
  if (availableCharacters.length === 0) {
    throw new Error("At least one character class must be enabled");
  }

  const pickIndex = (max: number): number =>
    random
      ? nextRandomIndexFromFloat(max, random)
      : getSecureRandomIndex(max, getRandomValues);

  const result: string[] = [];

  if (passwordLength >= enabledPools.length) {
    for (const pool of enabledPools) {
      result.push(pool[pickIndex(pool.length)]);
    }
  }

  while (result.length < passwordLength) {
    result.push(availableCharacters[pickIndex(availableCharacters.length)]);
  }

  for (let i = result.length - 1; i > 0; i--) {
    const j = pickIndex(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join("");
}
