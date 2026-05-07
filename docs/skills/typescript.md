# TypeScript 5.x

## Role in Project
Core language for all frontend logic, editor integration, and component code.

## Version
`^5.7.0`

## Key Files
- `tsconfig.json` — project-wide TS configuration
- `src/` — all `.ts` source files

## Configuration
```json
{
  "compilerOptions": {
    "target": "ES2021",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "noEmit": true
  }
}
```

## Patterns
- Use `strict: true` — no implicit `any`, strict null checks, etc.
- Prefer `interface` for object shapes, `type` for unions/primitives
- Use `Record<string, unknown>` instead of `any` in mocks/tests
- All imports use ES module syntax (`import`/`export`)

## Commands
```bash
npm run typecheck          # tsc --noEmit
```

## Testing with TypeScript
- Test files live in `src/tests/` with `.test.ts` extension
- Mock external modules with `vi.mock()` in Vitest
- Use `tsconfig.json` `types: ["vitest/globals"]` for global test APIs

## Gotchas
- `moduleResolution: "bundler"` required for Vite compatibility
- `noEmit: true` because Vite handles transpilation; tsc is only for type checking
