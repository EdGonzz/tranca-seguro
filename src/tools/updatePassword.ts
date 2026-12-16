import { generatePassword } from "./generatePassword";
import {
  clearPasswordStrength,
  getPasswordStrength,
} from "./getPasswordStrength";

export function updatePassword(): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  const $generatedPassword = document.getElementById(
    "generated-password"
  ) as HTMLInputElement | null;
  const $passwordLength = document.getElementById(
    "password-length"
  ) as HTMLInputElement | null;
  const $includeNumbers = document.getElementById(
    "include-numbers"
  ) as HTMLInputElement | null;
  const $includeSpecial = document.getElementById(
    "include-special"
  ) as HTMLInputElement | null;
  const $strengthSpan = document.getElementById(
    "strength-span"
  ) as HTMLSpanElement | null;

  if (
    !$generatedPassword ||
    !$passwordLength ||
    !$includeNumbers ||
    !$includeSpecial ||
    !$strengthSpan
  ) {
    return false;
  }

  const length = parseInt($passwordLength.value, 10);
  const useNumbers = $includeNumbers.checked;
  const useSymbols = $includeSpecial.checked;

  try {
    const password = generatePassword({
      passwordLength: length,
      useNumbers,
      useSymbols,
    });
    $generatedPassword.value = password;
    $strengthSpan.textContent = getPasswordStrength(
      length,
      useNumbers,
      useSymbols
    );
    return true;
  } catch {
    $generatedPassword.value = "";
    clearPasswordStrength();
    return false;
  }
}
