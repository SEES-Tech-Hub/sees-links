// Puts the built pages into dist/, the folder the Worker serves:
//   dist/admin/*                  the admin app and every shared file
//   dist/login.html, 404.html     served by the Worker at / and for unknown links
import { cp, rename, rm } from 'node:fs/promises';

const at = (path) => new URL(`../${path}`, import.meta.url);

await rm(at('dist'), { recursive: true, force: true });
await cp(at('admin/dist'), at('dist/admin'), { recursive: true });
for (const page of ['login.html', '404.html']) await rename(at(`dist/admin/${page}`), at(`dist/${page}`));
