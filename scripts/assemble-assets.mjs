// Puts the built admin UI and public/ into dist/, the folder the Worker serves:
//   dist/admin/*   from admin/dist
//   dist/404.html  from public/
import { cp, rm } from 'node:fs/promises';

const at = (path) => new URL(`../${path}`, import.meta.url);

await rm(at('dist'), { recursive: true, force: true });
await cp(at('public'), at('dist'), { recursive: true });
await cp(at('admin/dist'), at('dist/admin'), { recursive: true });
