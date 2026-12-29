import { scanExpired } from '../src/lib/payments/cancellation';
import { prisma } from '../src/lib/prisma';
if (process.argv.includes('--run')) {
  scanExpired()
    .then(result => {
      console.log(JSON.stringify(result));
      if (result.failed) process.exitCode = 1;
    })
    .catch(() => {
      console.error(
        'Scan failed; check pending cancellations before rerunning',
      );
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
} else
  console.log(
    'No changes: pass --run after confirming the order timeout and database.',
  );
