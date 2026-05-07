# ESLint

## Role in Project
Static code analysis and linting for TypeScript — enforces code quality and consistency.

## Version
`^8.57.0` (ESLint 8, TypeScript ESLint 7)

## Key Files
- `.eslintrc.json` — lint rules and parser config
- `package.json` → `scripts.lint`

## Configuration
```json
{
  "root": true,
  "env": {
    "browser": true,
    "es2021": true,
    "node": true
  },
  "parser": "@typescript-eslint/parser",
  "parserOptions": {
    "ecmaVersion": "latest",
    "sourceType": "module"
  },
  "plugins": ["@typescript-eslint"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "rules": {},
  "ignorePatterns": [
    "dist/",
    "src-tauri/target/",
    "node_modules/"
  ]
}
```

## Rules from extends
- `eslint:recommended` — catches common JS errors (unused vars, no-undef, etc.)
- `plugin:@typescript-eslint/recommended` — TypeScript-specific rules (no-explicit-any, no-unused-vars for TS, etc.)

## Commands
```bash
npm run lint               # eslint src/
npm run lint -- --fix      # auto-fix
```

## Project-Specific Rules
No custom rule overrides yet. The recommended sets are sufficient for the initial setup. As the project grows, consider:
- Relaxing `no-explicit-any` for test files (separate `.eslintrc.json` in `src/tests/`)
- Adding `no-console: "warn"` for production code
- Adding `@typescript-eslint/no-unused-vars: ["error", { "argsIgnorePattern": "^_" }]`

## Version Note
We use ESLint 8 (not 9+) because the project's minimum Node.js is `18.16.0` and ESLint 10+ requires Node 20+. ESLint 8 with `.eslintrc.json` format is fully supported and stable.

The CI runs on Node 22, so in CI we get full compatibility regardless of local Node version.
