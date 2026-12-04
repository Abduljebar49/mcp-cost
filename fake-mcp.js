#!/usr/bin/env node
// fake-mcp: a stdio MCP server with N look-alike tools. Never does anything; exists to be measured.
//   node fake-mcp.js <tools> <descWords>
const N = +process.argv[2] || 10, W = +process.argv[3] || 40;
const words = 'reads writes lists searches updates the project issue file record page with filters and returns matching items sorted by date'.split(' ');
const desc = i => Array.from({ length: W }, (_, k) => words[(i + k) % words.length]).join(' ');
const tools = Array.from({ length: N }, (_, i) => ({
  name: `tool_${String(i).padStart(3, '0')}`, description: `Tool ${i}: ${desc(i)}.`,
  inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What to look for' }, limit: { type: 'number', description: 'Max results' } }, required: ['query'] },
}));
let buf = '';
process.stdin.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) handle(JSON.parse(l)); } });
const send = o => process.stdout.write(JSON.stringify(o) + '\n');
function handle(m) {
  if (m.id === undefined) return;
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1.0.0' } } });
  if (m.method === 'tools/list') return send({ jsonrpc: '2.0', id: m.id, result: { tools } });
  if (m.method === 'tools/call') return send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'ok' }] } });
  send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'no such method' } });
}
