module.exports = {
	preset: 'ts-jest',
	testEnvironment: 'node',
	// tests live outside nodes/ so tsc never compiles them into the published dist/
	roots: ['<rootDir>/test'],
	testMatch: ['**/*.test.ts'],
};
