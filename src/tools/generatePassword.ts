import { CHARACTERS, NUMBERS, SYMBOLS } from "astro:env/client";

export const DEFAULT_PASSWORD_LENGTH = 16;
export const AMBIGUOUS_CHARACTERS = "0O1lI";

export type PasswordOptions = {
  passwordLength?: number;
  useLowercase?: boolean;
  useUppercase?: boolean;
  useNumbers?: boolean;
  useSymbols?: boolean;
  excludeAmbiguous?: boolean;
  random?: () => number;
};

const filterCharacters = (chars: string, excludeAmbiguous: boolean): string[] =>
  chars
    .split("")
    .filter((char) => !excludeAmbiguous || !AMBIGUOUS_CHARACTERS.includes(char));

const nextRandomIndex = (length: number, random: () => number): number => {
  const value = random();
  const clamped = Math.min(Math.max(value, 0), 1 - Number.EPSILON);
  return Math.floor(clamped * length);
};

export function generatePassword({
  passwordLength = DEFAULT_PASSWORD_LENGTH,
  useLowercase = true,
  useUppercase = true,
  useNumbers = true,
  useSymbols = true,
  excludeAmbiguous = false,
  random = Math.random,
}: PasswordOptions = {}): string {
  if (passwordLength <= 0) {
    return "";
  }

  const lowercaseChars = CHARACTERS.replace(/[^a-z]/g, "");
  const uppercaseChars = CHARACTERS.replace(/[^A-Z]/g, "");

  const enabledPools: string[][] = [];

  if (useLowercase) {
    const pool = filterCharacters(lowercaseChars, excludeAmbiguous);
    if (pool.length > 0) enabledPools.push(pool);
  }
  if (useUppercase) {
    const pool = filterCharacters(uppercaseChars, excludeAmbiguous);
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

  const result: string[] = [];

  if (passwordLength >= enabledPools.length) {
    for (const pool of enabledPools) {
      result.push(pool[nextRandomIndex(pool.length, random)]);
    }
  }

  while (result.length < passwordLength) {
    result.push(
      availableCharacters[nextRandomIndex(availableCharacters.length, random)]
    );
  }

  for (let i = result.length - 1; i > 0; i--) {
    const j = nextRandomIndex(i + 1, random);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join("");
}
