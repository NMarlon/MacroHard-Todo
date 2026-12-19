# Import from Microsoft To Do

[Documentation](README.md) · [简体中文](migration.zh-CN.md)

The desktop wizard reads lists and tasks through Microsoft Graph. You need a Microsoft account and permission to register an application in an Entra directory. [Export a backup](storage.md) before importing.

## Prepare a client ID

1. Sign in to [Azure Portal](https://portal.azure.com) and open **Microsoft Entra ID → App registrations → New registration**.
2. Enter a name, choose an account type supporting personal Microsoft accounts and leave the redirect URI empty. Register and copy the **Application (client) ID**.
3. Under **Authentication**, allow public client flows and save. Under **API permissions**, add the delegated Microsoft Graph permission `Tasks.Read`. The wizard also requests `offline_access`.

## Import and verify

Open **Settings → Import from Microsoft To Do**, paste the client ID and follow the device code prompts in your browser. Preview counts, select lists and confirm the import. Review created and skipped counts, then spot-check a task with steps, a due date or a reminder.

- Imports include completion status, steps, importance, supported recurrence rules and plain-text notes. Handle historical My Day assignments, flagged emails, list groups and attachments separately.
- The wizard reuses lists by source ID or name and skips existing tasks by source ID. Repeating the import leaves those tasks unchanged. Use [WebDAV](webdav.md) to sync results to mobile.
- If authorization fails, verify the client ID, public client flows and delegated permissions. Restart authorization if the code expires.
