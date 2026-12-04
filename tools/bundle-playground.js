// Inlines the engine scripts into design/playground.html -> dist/playground.html (one self-contained file).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'design', 'playground.html'), 'utf8');
html = html.replace(/<script src="\.\.\/web\/([\w-]+\.js)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(path.join(root, 'web', f), 'utf8')}\n</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'playground.html'), html);
console.log('wrote dist/playground.html', html.length, 'bytes');
