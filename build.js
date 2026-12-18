const fs = require('node:fs');
const path = require('node:path');

const project = __dirname;
const output = path.join(project, 'dist');
fs.mkdirSync(output, { recursive: true });
for (const file of ['index.html', 'style.css', 'game.js']) {
  fs.copyFileSync(path.join(project, file), path.join(output, file));
}
console.log(`Static TurboTrek build written to ${output}`);
