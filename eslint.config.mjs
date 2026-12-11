import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const functionRules = {
  "func-style": ["error", "declaration", { allowArrowFunctions: true }],
  "prefer-arrow-callback": "error",
  "no-empty-function": "off",
  "@typescript-eslint/no-empty-function": [
    "warn",
    { allow: ["arrowFunctions", "methods"] },
  ],
  "@typescript-eslint/promise-function-async": "warn",
  "@typescript-eslint/require-await": "warn",
  "consistent-return": "error",
  "no-useless-return": "warn",
  "no-return-await": "off",
  "@typescript-eslint/return-await": ["error", "in-try-catch"],
};

const generalTypeScriptRules = {
  "@typescript-eslint/no-unused-vars": [
    "warn",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
      caughtErrorsIgnorePattern: "^_",
    },
  ],
  "@typescript-eslint/consistent-type-imports": [
    "warn",
    { prefer: "type-imports", fixStyle: "inline-type-imports" },
  ],
  "@typescript-eslint/no-explicit-any": "warn",
  "@typescript-eslint/no-empty-object-type": "off",
  "@typescript-eslint/no-namespace": "error",
};

const generalJavaScriptRules = {
  "no-console": ["warn", { allow: ["warn", "error", "info"] }],
  "no-debugger": "error",
  "no-var": "error",
  "prefer-const": "error",
  eqeqeq: ["error", "always", { null: "ignore" }],
  "object-shorthand": "warn",
};

/** camelCase default; PascalCase types/components; snake_case for API handlers */
const namingConventionRule = [
  "error",
  {
    selector: "default",
    format: ["camelCase"],
    leadingUnderscore: "allow",
    trailingUnderscore: "forbid",
  },
  {
    selector: "import",
    format: ["camelCase", "PascalCase"],
  },
  {
    selector: "variable",
    format: ["camelCase", "UPPER_CASE", "PascalCase"],
    leadingUnderscore: "allow",
  },
  {
    selector: "function",
    format: ["camelCase", "PascalCase", "snake_case"],
    leadingUnderscore: "allow",
  },
  {
    selector: "parameter",
    format: ["camelCase"],
    leadingUnderscore: "allow",
  },
  {
    selector: "method",
    format: ["camelCase", "PascalCase", "snake_case"],
    leadingUnderscore: "allow",
  },
  {
    selector: "typeLike",
    format: ["PascalCase"],
  },
  {
    selector: "enumMember",
    format: ["UPPER_CASE", "PascalCase"],
  },
  {
    selector: "objectLiteralProperty",
    format: null,
  },
  {
    selector: "typeProperty",
    format: null,
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "server/dist/**",
    "node_modules/**",
    "coverage/**",
  ]),
  {
    files: ["**/*.{js,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      ...generalJavaScriptRules,
      ...generalTypeScriptRules,
      ...functionRules,
      "@typescript-eslint/naming-convention": namingConventionRule,
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../*", "../../*", "../../../*"],
              message:
                "Use the @/ path alias instead of deep relative imports.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["server/**/*.ts", "src/lib/server/**/*.ts"],
    rules: {
      "@typescript-eslint/no-namespace": "off",
    },
  },
]);

export default eslintConfig;