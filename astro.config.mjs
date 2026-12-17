// @ts-check
import { defineConfig, envField } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
  env: {
    schema: {
      CHARACTERS: envField.string({
        context: "client",
        access: "public",
        default: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
      }),
      NUMBERS: envField.string({
        context: "client",
        access: "public",
        default: "0123456789",
      }),
      SYMBOLS: envField.string({
        context: "client",
        access: "public",
        default: "!@#$%^&*()_+-=[]{}|;:,.<>?",
      }),
    },
  },
});
