---
name: config-strict-typescript
description: Add strict static analysis to a TypeScript project with oxlint, tsrs, oxfmt, and a strict tsconfig.
disable-model-invocation: true
---

# Config Strict TypeScript

Use the package manager of the repository (`<pm>`).

1. Install the tools:

   ```bash
   <pm> add -D oxlint@latest tsrs@latest oxfmt@latest
   ```

2. Lint. If an ESLint config exists, run `<pm> dlx @oxlint/migrate`. Make sure
   the root `.oxlintrc.json` contains:

   ```jsonc
   {
     "$schema": "./node_modules/oxlint/configuration_schema.json",
     "plugins": ["eslint", "typescript", "unicorn", "oxc", "import", "promise"], // Replaces defaults.
     "categories": {
       "correctness": "error", // Wrong code.
       "suspicious": "error", // Almost always wrong code.
       "perf": "warn", // Slow code.
       "pedantic": "warn" // Strict. Can give false positives.
     },
     "options": {
       "typeAware": true, // Use tsrs types for typescript/* rules.
       "typeCheck": true // Show type errors in lint output.
     },
     "rules": {
       "eslint/id-length": ["error", { "min": 2 }], // No single-character names.
       "typescript/prefer-readonly-parameter-types": [ // Prefer readonly types for function parameters.
         "error",
         { "ignoreInferredTypes": true, "treatMethodsAsReadonly": true } // Check only written types.
       ]
     }
   }
   ```

   `plugins` replaces the default plugins. Add the framework and test plugins
   that the repository uses.

3. Format. If a Prettier config exists, run `<pm> exec oxfmt --migrate=prettier`.
   If not, create an empty `.oxfmtrc.json`.

4. Types. Add to `compilerOptions` in the root tsconfig:

   ```jsonc
   {
     "strict": true, // All strict checks, for example null checks.
     "noUncheckedIndexedAccess": true, // arr[i] can be undefined.
     "noImplicitOverride": true, // Require the override keyword.
     "noImplicitReturns": true // Return a value on all code paths.
   }
   ```

5. Add scripts to `package.json`:

   ```json
   {
     "lint": "oxlint",
     "fmt": "oxfmt",
     "typecheck": "tsrs --noEmit"
   }
   ```

6. Run `fmt`, then `lint` and `typecheck`. Do not fix the errors. Give the
   error count for each rule.
