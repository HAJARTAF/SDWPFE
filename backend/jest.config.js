/** @type {import('jest').Config} */
export default {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.js"],
  moduleFileExtensions: ["js", "json"],
  verbose: true,
  testTimeout: 30_000,
  forceExit: true,
  detectOpenHandles: true,
};
