import { cp, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const output = resolve(import.meta.dirname, '../public');
const files = ['index.html', 'hub.html', 'models.js', 'models.bin', 'privacy.html'];
const directories = ['game'];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of files) await cp(resolve(root, file), resolve(output, file));
for (const directory of directories) await cp(resolve(root, directory), resolve(output, directory), { recursive: true });
await cp(resolve(import.meta.dirname, '../tools/page/public'), resolve(output, 'tools'), { recursive: true });
