import { packager } from '@electron/packager';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await packager({ dir: root, name: 'penenAPI', platform: 'win32', arch: 'x64', out: path.join(root, 'out'), overwrite: true, asar: false, prune: false,
  ignore: [/^\/out/, /^\/installer/, /^\/scripts/] });
console.log(out);
