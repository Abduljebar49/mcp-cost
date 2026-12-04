# mcp-cost

Node (no dependencies). CLI and library: `mcp-cost.js`. Fake server for experiments: `fake-mcp.js`. Tests: `npm test`.

## Rules
- Numbers come only from Claude Code's `/context all`, read from the second report of one session (the first is taken before MCP servers connect).
- Compare categories (`MCP tools`, `MCP tools (deferred)`, `System tools`), never the report total: the total also counts the first report as a message.
- Statements about tool search cite code.claude.com/docs/en/mcp.
