import { defineConfig } from 'vitest/config';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/orcamentoks_test',
      JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
      ARMAZENAMENTO_DIR: join(tmpdir(), 'orcamentoks-testes'),
      EMAIL_DRIVER: 'console',
      APP_URL: 'http://app.teste',
    },
    testTimeout: 20000,
    fileParallelism: false,
  },
});
