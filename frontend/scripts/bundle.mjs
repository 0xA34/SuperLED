import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const target = fileURLToPath(new URL('../../server/ui_dist/', import.meta.url));
await mkdir(target, { recursive: true });
for (const entry of await readdir(target)) await rm(`${target}/${entry}`, { recursive: true, force: true });
await cp(dist, target, { recursive: true });
const index = `${target}/index.html`;
await writeFile(index, (await readFile(index, 'utf8')).replace(/\r\n?/g, '\n'));
console.log('Bundled frontend/dist into server/ui_dist');
