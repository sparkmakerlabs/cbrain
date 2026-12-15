// Test-only values. None of these is a real secret.
process.env.DATABASE_PATH = ':memory:';
process.env.SESSION_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.FMP_API_KEY = 'secret-key-value';
