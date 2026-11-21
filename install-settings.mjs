// Run by ./install: writes my Pi display settings into Pi's settings.json, each
// only when absent. Everything else in the file is left as it is.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = path.join(process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), '.pi', 'agent'), 'settings.json');
const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const added = [];
if (settings.powerline?.placement === undefined) {
  settings.powerline = { ...settings.powerline, placement: 'above' };
  added.push('powerline.placement = "above"');
}
if (settings.hideThinkingBlock === undefined) {
  settings.hideThinkingBlock = true;
  added.push('hideThinkingBlock = true');
}
if (added.length) fs.mkdirSync(path.dirname(file), { recursive: true });
if (added.length) fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
console.log(`install: Pi settings: ${added.length ? 'set ' + added.join(', ') : 'already set, nothing written'}`);
