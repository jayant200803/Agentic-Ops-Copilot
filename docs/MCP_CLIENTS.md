# Connect another MCP client to the tool server

Because the tools live on a standards-compliant MCP server, any MCP client (a desktop AI app, an IDE assistant, a
script) can use the *same* server: there is no second implementation. The server speaks streamable HTTP at `/mcp`.
Many desktop clients reach remote servers through the `mcp-remote` bridge.

## Config
Add the server to your client's MCP configuration (for most desktop apps this is a JSON file):

```json
{
  "mcpServers": {
    "agentic-ops": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote", "https://<your-backend>.onrender.com/mcp",
        "--header", "Authorization: Bearer <MCP_SECRET>"
      ]
    }
  }
}
```

For local testing point it at `http://localhost:8001/mcp` (run `docker compose up` first). Restart the client; the five
tools (`get_ticket`, `get_customer`, `search_knowledge`, `draft_reply`, `create_followup`) appear in its tool list.

`draft_reply` also accepts an optional `sources` list (ids returned by `search_knowledge`). The web app shows those to
the reviewer and checks them; another client can simply leave the field out.

## The tool-server secret
The tool server refuses callers without the shared secret (`MCP_SECRET`), sent as `Authorization: Bearer <MCP_SECRET>`.
Only give the secret to clients you control: anyone holding it can call every tool, including the ones that send replies.

## Approval
In the web app, write tools are gated by the human-in-the-loop middleware. In another client, that client's own
interface decides whether you confirm each tool call, so the "a person approves writes" guarantee is only as strong as
that client's confirmation step. Use the web app when you need the approval, edit and audit trail.
