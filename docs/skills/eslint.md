# ESLint Standards

## Config

Minimal. No custom rules until there's a recurring bug a rule would catch.

```json
{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "ignorePatterns": ["dist/", "src-tauri/target/", "node_modules/"]
}
```

## What lint catches

- Unused variables
- `any` types (enforce explicit typing)
- Undefined variable references
- Common TypeScript footguns

## What it does NOT enforce (intentionally)

- No code formatting (leave that to the editor, no Prettier)
- No import ordering (too much churn for AI-generated code)
- No naming convention rules (the TypeScript standards doc covers that)
- No max-len, no complexity limits

## Running

```bash
npm run lint
```

CI runs this before typecheck and tests. Lint is the fastest check — it catches syntax and type errors before the compiler does.

## When to add a rule

Add a custom rule only when:
1. The same bug has appeared in 2+ PRs
2. A human reviewer has flagged the same pattern 3+ times
3. The rule has zero false positives with the current codebase

## Version

ESLint 8.x (not 9+) because the project's minimum Node.js is 18.16.0. ESLint 8 is stable and fully supported for this use case. CI runs on Node 22 where this isn't a constraint.

## AI-specific rules

1. Never add a lint rule unless a user story asks for it
2. Never add Prettier or formatting plugins
3. If lint fails in CI but not locally, check the Node version first
