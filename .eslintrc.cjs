module.exports = {
  root: true,

  ignorePatterns: ["dist/", "node_modules/", "tests/fixtures/"],

  env: {
    node: true,
    es2020: true,
  },

  parser: "@typescript-eslint/parser",

  parserOptions: {
    ecmaVersion: 2020,
    sourceType: "module",
  },

  plugins: ["@typescript-eslint"],

  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],

  rules: {
    "no-console": "off",
    "@typescript-eslint/no-var-requires": "off",
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": "error",
    "@typescript-eslint/no-require-imports": "off",
  },
};
