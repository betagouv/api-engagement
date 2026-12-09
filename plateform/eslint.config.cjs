const js = require("@eslint/js");
const tsParser = require("@typescript-eslint/parser");
const tsPlugin = require("@typescript-eslint/eslint-plugin");
const globals = require("globals");
const { default: jsxA11y } = require("eslint-plugin-jsx-a11y-x");

module.exports = [
  {
    ignores: ["node_modules/", "build/", ".react-router/", "postcss.config.js", "eslint.config.cjs"],
  },

  js.configs.recommended,

  {
    files: ["server.js", "precompress-assets.js"],
    languageOptions: { globals: globals.node },
  },

  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
      "jsx-a11y-x": jsxA11y,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      "jsx-a11y-x/no-redundant-roles": "off",
      "@typescript-eslint/no-explicit-any": "warn",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
];
