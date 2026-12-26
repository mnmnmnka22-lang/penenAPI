// Копирует общий интерфейс из ../web в desktop/src (эти копии не коммитятся).
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', '..', 'web'), to = path.join(__dirname, '..', 'src');
fs.cpSync(from, to, { recursive: true });
console.log('UI скопирован:', from, '→', to);
