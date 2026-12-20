# MCP Setup & Full Reference

[Documentation](README.md) · **English** · [简体中文](mcp-setup.zh-CN.md) · [← AI Integration Quickstart](ai-setup.md) · [iOS Sideload Guide →](ios-sideload.md)

Complete configuration and reference guide for **`macrohard-todo-mcp`** — the standalone zero-dependency MCP server (`macrohard-todo-mcp` / `todo-mcp`) and CLI (`todo`) for MacroHard Todo.

> [!TIP]
> First time connecting an AI assistant? Start with the 3-minute [**AI Integration Quickstart**](ai-setup.md) to copy a pre-filled config right out of the app.

---

## 1. How It Works

`macrohard-todo-mcp` acts as an independent WebDAV sync client. It reads and writes the remote `MacroHardTodo/data.json` using the exact same entity-level Last-Writer-Wins (LWW) merge, tombstone deletes, and `ETag` / `If-Match` conflict retry used by the desktop and mobile apps.

```mermaid
flowchart TB
    subgraph AI["AI Clients & Agents"]
        CC["Claude Code / Cursor /<br/>Claude Desktop (stdio)"]
        Cloud["Cloud Agent / Remote MCP<br/>(Streamable HTTP / CLI)"]
    end

    subgraph Bridge["macrohard-todo-mcp (Node 20+)"]
        MCP["MCP Server<br/>(17 todo_* tools)"]
        CLI["todo CLI<br/>(JSON & human output)"]
        Core["Shared LWW Merge +<br/>If-Match Conflict Retry"]
        MCP --> Core
        CLI --> Core
    end

    WD[("Your WebDAV Server<br/>MacroHardTodo/data.json")]

    subgraph Apps["Your Devices"]
        Desk["Desktop App<br/>(active ~15s / background ~60s)"]
        Mob["Mobile App<br/>(active ~15s / OS-managed background)"]
    end

    CC --> MCP
    Cloud --> MCP
    Cloud --> CLI
    Core <-->|"GET / PUT / MKCOL"| WD
    WD <--> Desk
    WD <--> Mob
```

- **Prerequisite**: Enable **Settings → WebDAV Multi-Device Sync** in MacroHard Todo and run one sync so `MacroHardTodo/data.json` exists remotely.
- **No Local File Edits**: The bridge never edits local `todo-data.json` and never touches `settings`, `deviceId`, or `lastSyncAt`.
- **Node.js Requirement**: Node.js **20 or higher**.

---

## 2. Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `TODO_WEBDAV_URL` | Yes | WebDAV folder URL (auto-appends `MacroHardTodo/data.json`) or full `data.json` URL |
| `TODO_WEBDAV_USER` | Yes | WebDAV login username / email |
| `TODO_WEBDAV_PASSWORD` | Yes | WebDAV **App Password** (used verbatim without trimming) |
| `TODO_AGENT_ID` | No | Agent identifier written to `updatedBy` (default `agent:unknown`) |
| `TODO_TIMEZONE` | No | Default IANA timezone (e.g. `Asia/Shanghai`, `America/Los_Angeles`) for wall-clock reminders (`YYYY-MM-DD HH:mm`) |
| `TODO_MCP_TOKEN` | HTTP mode | Non-empty Bearer token required when running `--http` |
| `TODO_HTTP_PORT` | HTTP mode | Listening port for `--http` (default `8787`) |

**URL Resolution Rule**:
```text
https://dav.jianguoyun.com/dav/Todo                     -> .../Todo/MacroHardTodo/data.json
https://dav.jianguoyun.com/dav/Todo/MacroHardTodo/data.json -> used as-is
```

> [!TIP]
> You can copy a pre-filled redacted config directly from **Settings → Sync & Data → AI Agent Integration** in the desktop or mobile app:
>
> ![In-App AI Agent Integration Guide](screenshots/desktop-agent-bridge-en.png)

---

## 3. MCP Client Setup (stdio — Recommended)

### Option A: `.mcp.json` / Client JSON Config (Claude Code, Cursor, Claude Desktop, Cherry Studio)

Zero manual installation — `npx` runs `macrohard-todo-mcp` directly:

```json
{
  "mcpServers": {
    "macrohard-todo": {
      "command": "npx",
      "args": ["-y", "macrohard-todo-mcp"],
      "env": {
        "TODO_WEBDAV_URL": "https://dav.jianguoyun.com/dav/Todo",
        "TODO_WEBDAV_USER": "you@example.com",
        "TODO_WEBDAV_PASSWORD": "<YOUR_WEBDAV_APP_PASSWORD>",
        "TODO_AGENT_ID": "agent:claude-code"
      }
    }
  }
}
```

### Option B: Claude Code CLI Registration

```bash
claude mcp add macrohard-todo \
  --env TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo' \
  --env TODO_WEBDAV_USER='you@example.com' \
  --env TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>' \
  --env TODO_AGENT_ID='agent:claude-code' \
  -- npx -y macrohard-todo-mcp
```

Verify registration with `claude mcp list`. Every MCP tool returns a structured JSON envelope; failures set `isError: true` with `error.code`.

---

## 4. Streamable HTTP Mode (Remote & Cloud Agents)

Run the MCP server over stateful Streamable HTTP with Bearer authentication:

```bash
export TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo'
export TODO_WEBDAV_USER='you@example.com'
export TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>'
export TODO_MCP_TOKEN='<STRONG_RANDOM_TOKEN>'
export TODO_HTTP_PORT=8787

npx -y macrohard-todo-mcp --http
```

- Listens on `127.0.0.1:8787` (`POST`, `GET`, `DELETE` on `/mcp`).
- Every request must include `Authorization: Bearer <TODO_MCP_TOKEN>` (missing/wrong token returns `401`).
- **Stateful Sessions & Elicitation**: `initialize` returns an `Mcp-Session-Id` response header that subsequent requests must include. Bidirectional SSE stays active so the server can send `elicitation/create` confirmations when creating lists or groups.
- **TLS**: No built-in TLS — place behind a reverse proxy (Caddy / Nginx) or VPN for remote access.

Client config example:

```json
{
  "mcpServers": {
    "macrohard-todo": {
      "type": "http",
      "url": "http://127.0.0.1:8787/mcp",
      "headers": {
        "Authorization": "Bearer ${TODO_MCP_TOKEN}"
      }
    }
  }
}
```

---

## 5. Safety & Confirmation Policy

Destructive or structural operations are guarded before any WebDAV request is sent:

```mermaid
sequenceDiagram
    actor User
    participant Client as AI Client (MCP)
    participant Server as macrohard-todo-mcp
    participant WebDAV as WebDAV data.json

    Note over Client,Server: Creating a list or group (todo_create_list / todo_create_group)
    Client->>Server: call tool (name, groupId?)
    Server->>Client: elicitation/create (ask user to confirm)
    Client->>User: Show confirmation dialog
    alt User approves
        User-->>Client: Accept & check confirm
        Client-->>Server: Confirmed
        Server->>WebDAV: GET + merge + PUT (If-Match)
        Server-->>Client: ok: true (created entity)
    else User declines or client unsupported
        Client-->>Server: Declined / Unsupported
        Server-->>Client: USER_DECLINED or CONFIRMATION_UNSUPPORTED (zero WebDAV writes)
    end
```

- **`todo_delete_task`**: Requires explicit `confirm: true` (soft-deletes via tombstone). Omitting it returns `INVALID_INPUT` without writing.
- **`todo_create_list` / `todo_create_group`**: Triggers MCP `elicitation/create` before touching WebDAV. Clients that do not support elicitation receive `CONFIRMATION_UNSUPPORTED` (it will never silently create).
- **Name validation**: Trimmed, non-empty, max 100 chars, case-insensitively unique among active entities.

---

## 6. MCP Tools Reference (17 Tools)

| Tool | Parameters | Description |
| --- | --- | --- |
| `todo_list_lists` | *(none)* | List all active task lists and IDs |
| `todo_batch` | `operations`, `confirm?` | Apply multiple task changes in order with one conditional write |
| `todo_list_groups` | *(none)* | List all active list groups and IDs |
| `todo_create_list` | `name`, `groupId?` | Create a list (prompts user via elicitation first) |
| `todo_create_group` | `name` | Create a list group (prompts user via elicitation first) |
| `todo_list_tasks` | `filter?: "all" \| "myDay" \| "today" \| "overdue" \| "completed"`, `listId?`, `kind?: "todo" \| "event"`, `tag?`, `search?` | Query tasks (default `all` = incomplete tasks); `tag` matches trimmed tags case-insensitively |
| `todo_get_task` | `id` | Fetch full task details including steps |
| `todo_create_task` | `title`, `listId?`, `kind?: "todo" \| "event"`, `notes?`, `startDate?`, `startTime?`, `dueDate?`, `dueTime?`, `isAllDay?`, `reminders?`, `tags?: string[]`, `recurrence?`, `timeblock?`, `importance?: "normal" \| "high"`, `myDay?: boolean \| "YYYY-MM-DD"`, `steps?: string[]`, `reminderAt?: string \| number`, `reminderInMinutes?: number`, `timeZone?` | Create a new task or event (events reject `recurrence` / `timeblock`) |
| `todo_update_task` | `id`, `title?`, `notes?`, `startDate?`, `startTime?`, `dueDate?`, `dueTime?`, `isAllDay?`, `reminders?`, `tags?`, `recurrence?`, `timeblock?`, `importance?`, `myDay?`, `reminderAt?`, `reminderInMinutes?`, `clearReminder?`, `timeZone?` | Update task fields (`null` clears nullable fields; `tags`/`reminders` replace the whole set) |
| `todo_complete_task` | `id`, `completed?: boolean` | Mark task completed/incomplete (auto-spawns next recurrence) |
| `todo_set_my_day` | `id`, `date: "YYYY-MM-DD" \| "today" \| "tomorrow" \| null` | Add to or remove from *My Day* |
| `todo_add_step` | `taskId`, `title` | Add a subtask step |
| `todo_update_step` | `taskId`, `stepId`, `title?`, `completed?` | Rename a step and/or change its completion state |
| `todo_toggle_step` | `taskId`, `stepId` | Toggle subtask completion |
| `todo_delete_step` | `taskId`, `stepId` | Delete a subtask step |
| `todo_move_task` | `id`, `listId` | Move a task to another list |
| `todo_delete_task` | `id`, `confirm: true` | Soft-delete task with tombstone (`confirm: true` required) |

### Batch changes

Prefer `todo_batch` for multiple changes. Read current task IDs first. Pass the following array as `operations`, or as the single JSON argument to `todo batch` (supports `--dry-run` and `--json`).

```json
[{"op":"create","title":"Review"},{"op":"update","id":"task_a","dueDate":"2026-12-21"},{"op":"complete","id":"task_b"}]
```

Create and update support title, notes, dueDate, dueTime, importance and tags. Creation also accepts listId, steps (strings) and myDay (boolean). Use completed=false to reopen. For `{"op":"delete","id":"task_c"}`, obtain explicit permission and set top-level `confirm: true` or CLI `--yes`. Invalid input cancels the whole batch. Results contain zero-based indices, operations and IDs. Check `uploaded` for commit status.

Batch writes require plain JSON and a strong ETag. For `https://dav.jianguoyun.com`, the bridge also accepts a single bare version token and sends it unchanged. Use individual commands for weak, missing or unsupported validators. A 412 allows one rebase when targets are unchanged. HTTP 429 retries at most twice, respecting Retry-After. After a timeout, reread tasks before retrying to avoid duplicates.

### Task Fields & Model Semantics

The bridge follows the same `Task` model invariants as the desktop and mobile apps:

| Field | Notes |
| --- | --- |
| `kind` | `"todo"` or `"event"`. Chosen at creation and immutable afterwards. Events always have a `startDate` and never complete, repeat, or carry a timeblock. Todos cannot have `startDate` / `startTime`. |
| `tags` | Array of strings; leading/trailing spaces are trimmed and duplicates/empty items dropped. Empty -> field omitted. Pass `null` or `[]` on update to clear. |
| `timeblock` | `{ date: "YYYY-MM-DD", startTime: "HH:mm", endTime: "HH:mm" }`; `endTime` must be later than `startTime`. Todos only; `null` clears. |
| `recurrence` | Todos only; `null` clears. Requires a date anchor: when a todo has no `dueDate`, it is set to today like the apps do. If omitted, `occurrenceIndex` defaults to `1`. |
| `reminders` | `TaskReminder[]` (`offset`, `dayOffset`, `absolute`). Pass `null` or `[]` on update to clear. `reminderAt` is kept in sync with the earliest pending reminder. |
| `startDate`/`startTime`/`dueDate`/`dueTime`/`isAllDay` | Same normalization as the apps: all-day clears times; timed events default to a one-hour span when only a start is given; recurring todos anchor to today without a due date. |
| `attachments` | Read-only in the AI bridge: existing attachments are returned with task data, but uploading binary files is not supported. |

#### Recurrence rule shape

```json
{
  "freq": "weekly",
  "interval": 2,
  "byWeekday": [1, 3, 5],
  "endDate": "2027-01-31",
  "basis": "completion",
  "totalOccurrences": 10,
  "anchorDay": 15,
  "anchorMonth": 11,
  "occurrenceIndex": 1
}
```

- `freq`: `daily | weekly | monthly | yearly | cn_workday`
- `interval`: integer `>= 1`; `byWeekday`: integers `0` (Sunday) – `6` (Saturday)
- `endDate`: real `YYYY-MM-DD` date; `basis`: `schedule | completion`
- `totalOccurrences` / `occurrenceIndex`: integers `>= 1`; `anchorDay`: `1–31`; `anchorMonth`: `0–11`
- Invalid rules, invalid timeblocks, or recurrence/timeblock on an event return `INVALID_INPUT`.

### Reminder Input Formats

| Format | Example | Timezone Required? |
| --- | --- | --- |
| ISO 8601 with offset / `Z` | `2026-12-02T09:00:00+08:00` | No |
| Epoch milliseconds | `1796115600000` | No |
| Wall-clock date & time | `2026-12-02 09:00` or `2026-12-02T09:00` | Yes (`timeZone` / `--timezone` or `TODO_TIMEZONE`) |
| Relative duration | `reminderInMinutes: 30` / `--remind-in 30m` (`2h`, `1d`) | No |

- Past timestamps are rejected (`INVALID_INPUT`).
- Reminders less than **20 minutes** from now or when `settings.reminderEnabled` is `false` succeed with a `warnings` array in the JSON envelope (giving devices time to sync before scheduling native notifications).
- Multi-reminder rules use the `reminders` array with the same `offset` / `dayOffset` / `absolute` shapes as the app; relative rules require a date anchor.

---

## 7. Standalone `todo` CLI Reference

Install globally to register `todo`, `todo-mcp`, and `macrohard-todo-mcp`:

```bash
npm install -g macrohard-todo-mcp
```

Set your environment variables (Bash / PowerShell):

```bash
export TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo'
export TODO_WEBDAV_USER='you@example.com'
export TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>'
export TODO_AGENT_ID='agent:cli'
```

Common commands (all support `--json`, `--dry-run`, `--agent <name>`):

```bash
# Read
todo lists --json
todo groups --json
todo tasks --myday --json            # all | --myday | --today | --overdue | --completed
todo tasks --kind event --tag work --json
todo tasks --search "roadmap" --json
todo task <taskId> --json

# Create & Update
todo add "Review Q4 roadmap" --due tomorrow --time 15:00 --importance high --myday --step "Draft outline"
todo add "Weekly review" --due 2026-12-20 --repeat weekly --repeat-weekday 5 --tag work
todo add "Deep work" --due 2026-12-18 --timeblock-date 2026-12-18 --timeblock-start 09:00 --timeblock-end 11:00
todo add "Call Mom" --remind-in 30m
todo add "Bill" --reminders '[{"kind":"dayOffset","days":-1,"time":"09:00"}]'
todo add "Catch flight" --remind "2026-12-10 09:00" --timezone Asia/Shanghai
todo update <taskId> --tag urgent --repeat monthly --repeat-interval 2
todo update <taskId> --no-tags --no-repeat --no-timeblock
todo update <taskId> --due 2026-12-12 --notes "Updated scope"
todo update <taskId> --no-remind
todo complete <taskId>
todo myday <taskId> --remove

# Steps, Move, Delete & Structure
todo step add <taskId> "Confirm venue"
todo step rename <taskId> <stepId> "Confirm venue and time"
todo step toggle <taskId> <stepId>
todo move <taskId> --list list_work
todo delete <taskId> --yes           # requires --yes after user approval
todo list add "Work" --confirm       # requires --confirm after user approval
todo group add "Personal" --confirm
```

- `--repeat` accepts `daily | weekly | monthly | yearly | cn_workday`; detail flags (`--repeat-interval`, `--repeat-weekday`, `--repeat-end`, `--repeat-basis`) require `--repeat`; `--no-repeat` clears. Recurring todos without a due date anchor to today.
- `--timeblock-date/--timeblock-start/--timeblock-end` must be supplied together and are todo-only; `--no-timeblock` clears.
- `--tag` may be repeated and replaces the full tag set; `--no-tags` clears.
- `--reminders <json>` takes a `TaskReminder[]` JSON array and is mutually exclusive with `--remind`, `--remind-in` and `--no-remind`.

---

## 8. Limits, Security & Error Codes

- **Security**: Always use a scoped **WebDAV App Password**; keep secrets in env vars or a secret manager; never enable legacy E2E encryption on the WebDAV file used with the bridge (the bridge expects plain JSON).
- **Not Supported by Bridge**: uploading attachment files (existing attachments are read-only), renaming/deleting lists or groups, moving lists across groups, themes, changing task `kind` after creation, recurrence/timeblock on events, or modifying app settings.
- **Sync cadence** depends on activity and server support. Active apps check about every 15 seconds with ETags. Idle apps and servers without validators use slower checks. The mobile OS schedules background work.

### Error Codes & CLI Exit Codes

| Error Code | Exit Code | Typical Cause | Resolution |
| --- | --- | --- | --- |
| `CONFIG_MISSING` | `2` | Missing WebDAV env vars or non-http(s) URL | Enable WebDAV in the app and set `TODO_WEBDAV_URL`, `TODO_WEBDAV_USER`, `TODO_WEBDAV_PASSWORD` |
| `AUTH_FAILED` | `5` | Wrong credentials or main login password used | Use a dedicated **WebDAV App Password** and verify username |
| `NETWORK_ERROR` | `5` | DNS failure, proxy issue, timeout (30s), or non-2xx status | Check network/URL reachability |
| `REMOTE_NOT_FOUND` | `4` | Remote `data.json` does not exist yet | Sync once in MacroHard Todo to initialize remote file |
| `REMOTE_INVALID` | `4` | URL points to a non-Todo file | Verify `TODO_WEBDAV_URL` |
| `ENCRYPTED_OR_INVALID_REMOTE` | `4` | Remote file is encrypted or corrupted JSON | Disable legacy encryption and re-sync plain JSON from the app |
| `CONFLICT` | `3` | Repeated HTTP 412 concurrent writes | Re-read tasks and retry in smaller batches |
| `NOT_FOUND` | `2` | Task / list / group / step ID not found or deleted | Re-fetch IDs via `todo_list_tasks` / `todo_list_lists` |
| `INVALID_INPUT` | `2` | Invalid arguments, missing `confirm: true`, past reminder, invalid recurrence/timeblock, recurrence/timeblock on an event, or wall-clock reminder missing timezone | Fix parameters per error message |
| `USER_DECLINED` | `2` | User declined creation or CLI missing `--confirm` | Ask user before retrying with confirmation |
| `CONFIRMATION_UNSUPPORTED` | `2` | MCP client does not support elicitation | Use an elicitation-capable client (e.g. Claude Code) or create the list/group in the app |
| `UNAUTHORIZED` | HTTP `401` | Missing or invalid HTTP Bearer token | Set `TODO_MCP_TOKEN` and send `Authorization: Bearer <token>` |
| `INTERNAL` | `1` | Unexpected internal error | Capture full error log for troubleshooting |
