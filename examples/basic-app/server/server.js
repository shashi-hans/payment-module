// Tiny example: re-exports the server module.
// In a real app, you'd `require('@payments/server')` once published, or merge
// the routes into your existing Express app.
import { spawn } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const serverEntry = path.resolve(__dirname, '../../../server/src/index.js');

spawn(process.execPath, [serverEntry], { stdio: 'inherit', env: process.env });
