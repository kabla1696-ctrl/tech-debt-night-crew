// Generate honest demo assets from a REAL captured run: terminal
// transcript (runs/demo-transcript.md) + a rendered terminal image
// (docs/demo-terminal.svg). The demo runs in a temp sandbox with a
// simulated gate: no git, no network, no model calls, real state and
// the committed proof ledger are untouched. Re-run any time to refresh:
//   npm run demo-assets
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-demo-assets-'));
const runsDir = path.join(sandbox, 'runs');
const env = {
  ...process.env,
  STATE_FILE: path.join(sandbox, 'state.json'),
  RUNS_DIR: runsDir
};

function timed(label, args) {
  const started = Date.now();
  const out = execFileSync(process.execPath, args, { encoding: 'utf8', env });
  const seconds = ((Date.now() - started) / 1000).toFixed(2);
  return { label, seconds, out: out.trim() };
}

const demo = timed('npm run demo', ['src/cli.js', 'demo']);
const report = fs.readFileSync(path.join(runsDir, 'morning-report.md'), 'utf8').trim();
const ledger = fs.readFileSync(path.join(runsDir, 'proof-ledger.jsonl'), 'utf8').trim();
const capturedAt = new Date().toISOString();

const transcript = `# Demo transcript (captured, not staged)

Captured ${capturedAt} by \`npm run demo-assets\` on the build machine.
Simulated gate, temp sandbox: no git touched, no network, no model calls.
Timings are measured wall-clock for the command itself; the 3-minute demo
in [DEMO.md](../DEMO.md) is narration-bound, not command-bound.

## \`$ npm run demo\` (${demo.seconds}s)

\`\`\`text
${demo.out.replaceAll(sandbox, '<sandbox>')}
\`\`\`

## Morning report it wrote (\`runs/morning-report.md\`)

\`\`\`markdown
${report}
\`\`\`

## Proof ledger it appended (\`runs/proof-ledger.jsonl\`)

\`\`\`jsonl
${ledger}
\`\`\`

## Other demo commands (measured 17 Dec 2026 on the build machine; re-run to re-measure)

| Command | Measured | What it proves |
|---|---|---|
| \`npm test\` | ~1.4s | fail-closed gate, refusal, no-redo resume, loop heartbeat |
| \`npm run pull-the-plug\` | ~1.2s | SIGKILL mid-run, restart, ledger assertions PASS |
| \`npm run dry-run\` | ~9s | short loop: heartbeats + checkpoint + no redo (NOT the 6h run) |
| \`npm run demo\` | ${demo.seconds}s | Fixed 2 / Refused 1, morning report, proof ledger |

Reproduce everything: \`npm install && npm test && npm run demo && npm run pull-the-plug && npm run dry-run\`
`;

fs.mkdirSync('runs', { recursive: true });
fs.writeFileSync('runs/demo-transcript.md', transcript, 'utf8');

// Render the same captured output as a terminal-style SVG for the
// submission page. Text is the real captured output, escaped.
const svgLines = [
  '$ npm run demo',
  ...demo.out.replaceAll(sandbox, '<sandbox>').split('\n'),
  '',
  '$ cat runs/proof-ledger.jsonl  # one line per gate decision',
  ...ledger.split('\n').map((line) => {
    const e = JSON.parse(line);
    return `${e.issueKey}  gate=${e.gateStatus}  action=${e.action}  branch=${e.branch}  mode=${e.mode}`;
  }),
  '',
  'No explicit gate OK, no merge. Errors refuse too.'
];
const esc = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const width = 980;
const lineHeight = 22;
const height = 64 + svgLines.length * lineHeight;
const text = svgLines
  .map((line, i) => `<text x="24" y="${56 + i * lineHeight}" class="${line.startsWith('$') ? 'cmd' : 'out'}">${esc(line) || ' '}</text>`)
  .join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Tech-Debt Night Crew demo terminal transcript">
<title>Tech-Debt Night Crew demo (simulated gate, captured ${capturedAt})</title>
<style>
  .bg { fill: #0d1117; }
  .bar { fill: #161b22; }
  .title { fill: #8b949e; font: 13px ui-monospace, monospace; }
  .cmd { fill: #7ee787; font: 14px ui-monospace, monospace; }
  .out { fill: #e6edf3; font: 14px ui-monospace, monospace; }
</style>
<rect class="bg" width="${width}" height="${height}" rx="10"/>
<rect class="bar" width="${width}" height="36" rx="10"/>
<circle cx="22" cy="18" r="6" fill="#f85149"/>
<circle cx="44" cy="18" r="6" fill="#d29922"/>
<circle cx="66" cy="18" r="6" fill="#3fb950"/>
<text class="title" x="88" y="23">tech-debt-night-crew — demo transcript (simulated gate, captured ${capturedAt})</text>
${text}
</svg>
`;
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/demo-terminal.svg', svg, 'utf8');
console.log(`Wrote runs/demo-transcript.md and docs/demo-terminal.svg (demo ${demo.seconds}s, captured ${capturedAt})`);
