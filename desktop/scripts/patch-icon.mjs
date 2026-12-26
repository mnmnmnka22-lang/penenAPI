// Вшивает иконку и название в penenAPI.exe (работает на любой ОС, wine не нужен).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as ResEdit from 'resedit';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const exePath = path.join(root, 'out', 'penenAPI-win32-x64', 'penenAPI.exe');
const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
const res = ResEdit.NtExecutableResource.from(exe);
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(root, 'src', 'icon.ico')));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups.length ? groups[0].id : 1, groups.length ? groups[0].lang : 1033, ico.icons.map((i) => i.data));
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
if (vi) { vi.setStringValues({ lang: vi.lang, codepage: 1200 }, { ProductName: 'penenAPI', FileDescription: 'penenAPI', InternalName: 'penenAPI', OriginalFilename: 'penenAPI.exe' }); vi.outputToResourceEntries(res.entries); }
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('иконка вшита');
