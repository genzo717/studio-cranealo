import fs from "fs";
import path from "path";

const schemaPath = path.join(process.cwd(), "prisma", "schema.prisma");

const candidates = [
  "DATABASE_URL",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL",
  "NEON_DATABASE_URL",
];

let chosenKey = "";
let dbUrl = "";
for (const key of candidates) {
  if (process.env[key] && process.env[key].trim()) {
    chosenKey = key;
    dbUrl = process.env[key].trim();
    break;
  }
}

if (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")) {
  let schema = fs.readFileSync(schemaPath, "utf8");
  schema = schema.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
  schema = schema.replace(
    /url\s*=\s*env\("[^"]+"\)/,
    `url      = env("${chosenKey}")`
  );
  fs.writeFileSync(schemaPath, schema);
  console.log(
    `✓ Prisma datasource configured for PostgreSQL (Neon) using ${chosenKey}.`
  );
} else if (process.env.VERCEL === "1" && !dbUrl) {
  console.error(
    "⚠️  Falta conectar Neon en Vercel: no se encontró DATABASE_URL, POSTGRES_PRISMA_URL ni POSTGRES_URL en Environment Variables."
  );
} else {
  console.log("✓ Using local SQLite datasource.");
}
