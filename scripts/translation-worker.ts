import { drain } from '../src/lib/server/translation-jobs';
import { prisma } from '../src/lib/prisma';

drain()
  .then(processed => console.log(JSON.stringify({ processed })))
  .catch(() => {
    console.error(
      'Translation worker stopped; inspect task state before recovery.',
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
