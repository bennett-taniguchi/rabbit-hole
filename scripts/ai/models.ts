// Lists the Gemini models your key can use (cheapest-looking first) so you can set GEMINI_MODEL.
//   npm run ai:models
import { listModels, MODEL } from './gemini';

const models = (await listModels()).filter((m) => m.supportedGenerationMethods?.includes('generateContent'));
const rank = (n: string) => (/lite/.test(n) ? 0 : /flash/.test(n) ? 1 : 2);
models.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
for (const m of models) console.log(`${m.name.replace('models/', '').padEnd(40)} input ${m.inputTokenLimit ?? '?'}`);
console.log(`\nCurrently using: ${MODEL} (set GEMINI_MODEL in .env to change)`);
