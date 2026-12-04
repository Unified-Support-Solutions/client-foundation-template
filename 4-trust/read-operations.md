# Read operations

Connector operations that only read, for this company's own tools. The kit already knows the common ones (`.claude/hooks/read-operations.json`). Anything not on either list asks before it runs, so add an operation here only after checking that it cannot change anything. Changing this file asks for approval.

One per line, as `connector: operation`, lower case. The connector is the name Claude shows for the app, without `claude_ai_` (for example `hubspot`, `gmail`, `slack`):

