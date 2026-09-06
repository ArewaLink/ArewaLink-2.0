import { testStatusFoundation } from './status.test.ts';
const result = await testStatusFoundation();
console.log(JSON.stringify(result));
process.exit(result.passed ? 0 : 1);
