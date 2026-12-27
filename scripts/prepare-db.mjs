import fs from "fs";
import path from "path";

const schemaPath = path.join(process.cwd(), "prisma", "schema.prisma");
const dbUrl = process.env.DATABASE_URL || "";

if (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")) {
  let schema = fs.readFileSync(schemaPath, "utf8");
  if (schema.includes('provider = "sqlite"')) {
    schema = schema.replace('provider = "sqlite"', 'provider = "postgresql"');
    fs.writeFileSync(schemaPath, schema);
    console.log("✓ Prisma datasource switched automatically to PostgreSQL (Neon).");
  } else {
    console.log("✓ Prisma datasource already set to PostgreSQL.");
  }
} else {
  console.log("✓ Using local SQLite datasource.");
}
