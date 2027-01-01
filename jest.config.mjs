import nextJest from 'next/jest.js';

// Unit suites import the server client; only the isolated batch supplies a live DB.
process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:1/disabled';

const createJestConfig = nextJest({ dir: './' });

export default createJestConfig({
  testEnvironment: 'jsdom',
  testPathIgnorePatterns: ['/node_modules/', '/tests/.*\\.test\\.mjs$'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
});
