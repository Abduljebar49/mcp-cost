const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { parseContext, summarize, num, measure } = require('../mcp-cost');
const fx = f => parseContext(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'));

test('token strings parse', () => {
  assert.strictEqual(num('33.7k'), 33700); assert.strictEqual(num('641'), 641); assert.strictEqual(num('967k'), 967000);
});

test('tool search on: 200 tools are deferred, nothing loads upfront', () => {
  const r = fx('ctx-sonnet-default-200.txt');
  assert.strictEqual(r.cat['MCP tools'], undefined); assert.strictEqual(r.cat['MCP tools (deferred)'], 33700);
  assert.strictEqual(r.servers.fake200.tools, 200);
});

test('tool search off: 200 tools load upfront and Claude Code\'s own tools load too', () => {
  const r = fx('ctx-sonnet-false-200.txt');
  assert.strictEqual(r.cat['MCP tools'], 33700); assert.strictEqual(r.cat['System tools'], 27400);
});

test('auto on Haiku: a 15-tool server pushes everything past 10% and the turn gets cheaper', () => {
  const s = summarize(fx('ctx-haiku-auto-0.txt'), fx('ctx-haiku-auto-15.txt'));
  assert.strictEqual(s.upfront, 0); assert.strictEqual(s.deferred, 2300);
  assert.strictEqual(s.builtinShift, -18200); assert.strictEqual(s.net, -18200); assert.strictEqual(s.window, '200k');
});

test('measure sends /context twice in one session and reads the second report', async () => {
  const fake = path.join(__dirname, 'fake-claude.js');
  fs.writeFileSync(fake, `#!/usr/bin/env node
let n=0; process.stdin.on('data', d => { for (const l of String(d).split('\\n')) if (l.trim()) { n++;
  const rep = '**Tokens:** 1k / 200k (1%)\\n\\n### Estimated usage by category\\n\\n| Category | Tokens | Percentage |\\n|---|---|---|\\n| System tools | 9k | 1% |\\n' + (n > 1 ? '| MCP tools (deferred) | 3.2k | 1% |\\n' : '');
  process.stdout.write(JSON.stringify({ type: 'result', result: rep }) + '\\n'); } });`);
  fs.chmodSync(fake, 0o755);
  const r = await measure({ claude: fake, wait: 10 });
  fs.unlinkSync(fake);
  assert.strictEqual(r.first.cat['MCP tools (deferred)'], undefined);
  assert.strictEqual(r.second.cat['MCP tools (deferred)'], 3200);
});
