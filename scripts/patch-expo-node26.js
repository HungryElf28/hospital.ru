const fs = require('fs');
const path = require('path');

const target = path.resolve(
  __dirname,
  '../node_modules/@expo/cli/build/src/start/server/metro/externals.js',
);

if (!fs.existsSync(target)) {
  process.exit(0);
}

let code = fs.readFileSync(target, 'utf8');
const oldFilter = '!/^_|^(internal|v8|node-inspect)\\/|\\//.test(x)';
const newFilter = '!/^_|^node:|:|^(internal|v8|node-inspect)\\/|\\//.test(x)';

if (code.includes(oldFilter)) {
  code = code.replace(oldFilter, newFilter);
  fs.writeFileSync(target, code, 'utf8');
  console.log('[patch-expo-node26] Patched @expo/cli externals.js for Windows colon-prefixed builtins');
} else if (code.includes(newFilter)) {
  console.log('[patch-expo-node26] Already patched');
}
