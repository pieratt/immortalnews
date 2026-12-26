const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jsdom',
  testMatch: [
    '**/__tests__/**/*.(ts|tsx|js)',
    '**/*.(test|spec).(ts|tsx|js)'
  ],
  // Use node environment for API tests
  testEnvironmentOptions: {
    customExportConditions: [''],
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', {
      tsconfig: {
        module: 'commonjs',
        moduleResolution: 'node',
        jsx: 'react-jsx',
      },
    }],
  },
  projects: [
    {
      displayName: 'jsdom',
      testEnvironment: 'jsdom',
      testMatch: [
        '<rootDir>/src/components/**/*.(test|spec).(ts|tsx|js)',
        '<rootDir>/src/app/wvrld/oldePeek.test.ts',
        '<rootDir>/src/app/wvrld/oldePendingPost.test.ts',
        '<rootDir>/src/app/wvrld/oldeDesk.test.ts',
        '<rootDir>/src/app/wvrld/oldeMembersGrid.test.ts',
        '<rootDir>/src/app/wvrld/oldeWindowStack.test.ts',
      ],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
      transform: {
        '^.+\\.(ts|tsx)$': ['ts-jest', {
          tsconfig: { module: 'commonjs', moduleResolution: 'node', jsx: 'react-jsx' },
        }],
      },
    },
    {
      displayName: 'node',
      testEnvironment: 'node',
      testMatch: [
        '<rootDir>/src/app/api/**/*.(test|spec).(ts|tsx|js)',
        '<rootDir>/src/lib/**/*.(test|spec).(ts|tsx|js)',
        '<rootDir>/src/app/wvrld/oldeWallGhosts.test.ts',
      ],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
      transform: {
        '^.+\\.(ts|tsx)$': ['ts-jest', {
          tsconfig: { module: 'commonjs', moduleResolution: 'node', jsx: 'react-jsx' },
        }],
      },
    },
  ],
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig) 