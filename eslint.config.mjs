import parser from "@typescript-eslint/parser";
import hooks from "eslint-plugin-react-hooks";

/**
 * `npm run lint` checks one thing: React's two hook rules, over every
 * component. A hook called in a branch or a loop is an error. An effect that
 * reads something its dependency list leaves out is a warning, and the lint
 * script fails on warnings too, so each one is either fixed or carries a
 * line saying why it is left out.
 *
 * It is this small on purpose. `next lint` went away in Next 16 and the
 * script that called it had been failing since. The largest client components
 * (the booking form above all) had never been checked by anything. Type
 * errors are tsc's job (`npx tsc --noEmit`), and style is not checked at all.
 * The plugin's newer rules, written for the React Compiler, are left off:
 * they flag patterns these components use deliberately.
 */
export default [
  { ignores: ["node_modules/**", ".next/**", "public/**", "next-env.d.ts"] },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "react-hooks": hooks },
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "warn" },
  },
];
