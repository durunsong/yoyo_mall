import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Client generation does not need database access.
  datasource: { url: process.env.DATABASE_URL },
});
