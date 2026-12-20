import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "src/generated/**",
      "scripts/**",
      "next-env.d.ts",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/lib/db/prisma/**", "src/lib/db/index.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@prisma/client", "@/generated/prisma*", "@/lib/db/prisma/*"],
              message:
                "Prisma doit rester encapsulé derrière src/lib/db/DataStore (CLAUDE.md).",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
