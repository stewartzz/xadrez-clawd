// Empacota os testes (TypeScript) com o rolldown e roda com o test runner do Node.
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const tests = readdirSync('tests').filter((f) => f.endsWith('.test.ts')).map((f) => 'tests/' + f);
execSync(`npx rolldown ${tests.join(' ')} --format esm --platform node -d .content/tests`, { stdio: 'inherit' });
const built = readdirSync('.content/tests').filter((f) => f.endsWith('.test.js')).map((f) => '.content/tests/' + f);
execSync(`node --test ${built.join(' ')}`, { stdio: 'inherit' });
