# Workflow site

Use the `workflow` MCP server when working on a task on the workflow site. Call `whoami` first to
load the agent's identity and permissions. Follow `work-a-queue` for existing work and
`author-a-flow` for workflow drafts.

Use `inbox_read` and `changes_since` to discover updates. Open the step or run to read the record
before acting, and acknowledge notifications with `inbox_ack` after reviewing them. Record the
work and evidence on the step. The site's roles, limits, and approvals govern every action.
Use absolute local paths for artifact uploads and downloads.
