module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  testPathIgnorePatterns: ['/node_modules/', 'tests/db.test.js'],
  testTimeout: 45000,
  verbose: true
};
