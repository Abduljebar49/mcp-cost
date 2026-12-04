# mcp-cost

What your MCP servers cost on **every** Claude Code turn, with tool search on, off and `auto`. The numbers come from Claude Code's own `/context all` report, which runs locally and makes no model call, so measuring costs $0.

```
node mcp-cost.js                                   # the servers your normal setup loads
node mcp-cost.js --mcp-config my.json --model claude-haiku-5-5 --modes default,false,auto
```

`fake-mcp.js <tools> <words>` is a stdio MCP server with look-alike tools (two parameters and a description of about 40 words each). It does nothing and exists only to be measured.

## Results (Claude Code 2.1.220, Dec 3 2026)

Tokens loaded on every turn, compared with the same model and setting with no MCP server:

| Setup | Claude Code's own tools | MCP tools upfront | MCP tools waiting for ToolSearch |
|---|---|---|---|
| Sonnet 5 (967k window), tool search unset, 200 tools | 9.7k | **0** | 33.7k |
| Sonnet 5, `ENABLE_TOOL_SEARCH=false`, 20 tools | 27.4k | 3.2k | 0 |
| Sonnet 5, `ENABLE_TOOL_SEARCH=false`, 200 tools | 27.4k | **33.7k** | 0 |
| Sonnet 5, `ENABLE_TOOL_SEARCH=auto`, 200 tools | 27.9k | **33.7k** | 0 |
| Haiku 5.5 (200k window), `auto`, no MCP | 33.4k | 0 | 0 |
| Haiku 5.5, `auto`, 10 tools | 33.4k | 1.5k | 0 |
| Haiku 5.5, `auto`, 15 tools | **15.2k** | 0 | 2.3k |

- With tool search unset (the default), a 200-tool server added nothing to the upfront categories.
- Turning it off loads every MCP definition. It also loads Claude Code's own deferred tools, which costs 17.7k tokens on Sonnet with no server at all.
- `auto` loads everything until the deferrable definitions (Claude Code's and the MCP servers' together) pass 10% of the window. On a 967k window that is about 97k tokens, so all 200 fake tools load.
- On Haiku's 200k window the line is 20k. Claude Code's own tools come to 18.2k. With 10 tools (1.5k) everything still loads. With 15 tools (2.3k) the total passes the line and everything is deferred, so that turn costs 18.2k **less** than with no server.

`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1` with tool search unset gave the same as `false`: 33.7k MCP upfront and 27.4k of Claude Code's own tools.

Raw reports: `test/fixtures/` and the video's `src/ctx-*.txt`.

## What this does not measure

- A deferred tool isn't free when Claude uses it. Claude calls ToolSearch and the definition loads into the conversation. That needs model calls, and I haven't measured it.
- Whether Claude picks the right tool more or less often with tool search on.
- The list of deferred tool names that Claude Code announces. `/context` doesn't break it out.

## Why it sends `/context` twice

With tool search on, `claude -p` doesn't wait for MCP servers (docs: "the wait happens inside the `ToolSearch` call"). The first report is taken before the servers connect. The second report, in the same session, sees them. Compare categories rather than the report's total, because the total also counts the first report as a message.

Rules: https://code.claude.com/docs/en/mcp (Configure tool search) · MIT
