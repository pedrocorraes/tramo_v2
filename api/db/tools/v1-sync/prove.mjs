import { buildV2 } from './build.mjs';
import fs from 'node:fs';
const [dir, ...files] = process.argv.slice(2);
const db = await buildV2(dir, files);
await db.close();
