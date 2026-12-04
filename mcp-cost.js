#!/usr/bin/env node
// mcp-cost: what your MCP servers cost on every Claude Code turn, with tool search on and off.
// No dependencies. Numbers come from Claude Code's own `/context all` (a local report: no model call).
//   node mcp-cost.js [--mcp-config file.json] [--model m] [--modes default,false,auto]
// Without --mcp-config it measures the servers your normal setup loads.
// Why /context is sent twice: with tool search on, `claude -p` doesn't wait for MCP servers, so the first
// report is taken before they connect. The second, in the same session, sees them.
// Rules from https://code.claude.com/docs/en/mcp (read Dec 3, 2026).

const { spawn } = require('child_process');
const path = require('path');

const num = s => { if (!s) return 0; const m = String(s).replace(/[~<,\s]/g, '').match(/^([\d.]+)(k|m)?$/i); if (!m) return 0; return Math.round(parseFloat(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : 1)); };

function parseContext(txt) {
  const total = (txt.match(/\*\*Tokens:\*\*\s*([\d.]+k?)\s*\/\s*([\d.]+[km]?)/i) || []);
  const cat = {};
  for (const l of (txt.split('### Estimated usage by category')[1] || '').split('\n')) {
    if (/^### /.test(l)) break;
    const c = l.split('|').map(s => s.trim()); if (c.length > 3 && c[1] && !/^-+$/.test(c[1]) && c[1] !== 'Category') cat[c[1]] = num(c[2]);
  }
  const servers = {};
  for (const l of (txt.split('### MCP Tools')[1] || '').split('\n')) {
    if (/^### /.test(l)) break;
    const c = l.split('|').map(s => s.trim()); if (c.length > 3 && /^mcp__/.test(c[1])) { (servers[c[2]] ||= { tools: 0, tokens: 0 }); servers[c[2]].tools++; servers[c[2]].tokens += num(c[3]); }
  }
  return { total: num(total[1]), window: total[2] || '?', cat, servers, raw: txt };
}

// One session, /context twice. Resolves with both reports parsed.
function measure({ mcpConfig, model, mode, cwd = process.cwd(), claude = 'claude', wait = 8000 }) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'];
  if (mcpConfig) args.push('--strict-mcp-config', '--mcp-config', path.resolve(mcpConfig));
  if (model) args.push('--model', model);
  const env = { ...process.env }; if (mode && mode !== 'default') env.ENABLE_TOOL_SEARCH = mode; else delete env.ENABLE_TOOL_SEARCH;
  return new Promise((resolve, reject) => {
    const p = spawn(claude, args, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] });
    const msg = JSON.stringify({ type: 'user', message: { role: 'user', content: '/context all' } }) + '\n';
    let out = ''; const results = []; let servers = [];
    p.stdout.on('data', d => {
      out += d; let i;
      while ((i = out.indexOf('\n')) >= 0) {
        const l = out.slice(0, i); out = out.slice(i + 1); let o; try { o = JSON.parse(l); } catch { continue; }
        if (o.type === 'system' && o.subtype === 'init') servers = o.mcp_servers || [];
        if (o.type === 'result') { results.push(parseContext(o.result || '')); if (results.length === 1) setTimeout(() => p.stdin.write(msg), wait); else p.stdin.end(); }
      }
    });
    p.on('close', () => results.length === 2 ? resolve({ first: results[0], second: results[1], servers }) : reject(new Error('claude exited before two /context reports')));
    p.stdin.write(msg);
  });
}

// Every-turn cost of MCP, by category (the total also counts the first /context report as a message, so don't use it).
// "MCP tools" load on every turn; "MCP tools (deferred)" wait for ToolSearch.
// Claude Code's own tools can move too: with ENABLE_TOOL_SEARCH=auto, everything defers once deferrable
// definitions (Claude Code's and MCP's together) pass 10% of the window.
function summarize(base, r) {
  const sys = c => (c['System tools'] || 0);
  return { upfront: r.cat['MCP tools'] || 0, deferred: r.cat['MCP tools (deferred)'] || 0,
    builtinShift: sys(r.cat) - sys(base.cat), net: (r.cat['MCP tools'] || 0) + sys(r.cat) - sys(base.cat),
    servers: r.servers, window: r.window };
}

module.exports = { parseContext, measure, summarize, num };

if (require.main === module) (async () => {
  const a = process.argv.slice(2); const opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const mcpConfig = opt('--mcp-config'), model = opt('--model'); const modes = (opt('--modes') || 'default,false').split(',');
  const empty = path.join(__dirname, 'test', 'no-servers.json');
  console.log(`model: ${model || 'default'} · tokens Claude Code's /context reports on every turn\n`);
  for (const mode of modes) {
    const base = (await measure({ mcpConfig: empty, model, mode })).second;
    const r = (await measure({ mcpConfig, model, mode })).second; const s = summarize(base, r);
    const k = n => n.toLocaleString('en-US');
    console.log(`ENABLE_TOOL_SEARCH=${mode === 'default' ? '(unset)' : mode}  (window ${s.window})`);
    for (const [name, v] of Object.entries(s.servers)) console.log(`  ${name}: ${v.tools} tools, ${k(v.tokens)} tokens of definitions`);
    console.log(`  loaded on every turn: ${k(s.upfront)} · waiting for ToolSearch: ${k(s.deferred)}`);
    if (s.builtinShift) console.log(`  Claude Code's own tools: ${s.builtinShift > 0 ? '+' : ''}${k(s.builtinShift)} on every turn compared with no MCP servers`);
    console.log(`  net change on every turn: ${s.net >= 0 ? '+' : ''}${k(s.net)} tokens\n`);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
