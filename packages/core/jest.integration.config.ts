import type { Config } from 'jest';

const config: Config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/src'],
    testMatch: ['**/__tests__/integration/**/*.test.ts'],
    moduleFileExtensions: ['ts', 'js', 'json'],
    // Integration tests don't need coverage thresholds
    collectCoverage: false,
    transform: {
        '^.+\\.ts$': ['ts-jest', {
            tsconfig: 'tsconfig.json',
        }],
    },
    moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
    },
    clearMocks: true,
    verbose: true,
    // Integration test specific settings
    testTimeout: 60000, // 60 seconds default timeout
    // Run tests sequentially (not in parallel) for integration tests
    maxWorkers: 1,
};

export default config;
