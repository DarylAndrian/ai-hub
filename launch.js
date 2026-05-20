const { spawn } = require('child_process');
const electronPath = require('electron');

// Get arguments to pass to electron
const args = ['.'].concat(process.argv.slice(2));

const child = spawn(electronPath, args, {
  stdio: 'inherit',
  windowsHide: false
});

child.on('close', (code) => {
  process.exit(code);
});
