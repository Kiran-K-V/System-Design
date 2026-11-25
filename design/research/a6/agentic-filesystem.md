# Research notes: A6.12 agentic-filesystem

Gathered 2026-11-25. Each page below was fetched in full (HTTP 200) by a Haiku worker and read for specific claims. Quotes are verbatim from the page. The orchestrator checked the reports for consistency. The writer should still open each URL before quoting, because pages change.

Status key: VERIFIED = quote seen in the fetched page text. PARTIAL = part of the claim seen. UNVERIFIED = not seen in verbatim text.

## 1. Definition

There is no standard definition. Search found no standards body or spec. The common pattern across projects: a fixed set of file tools that the agent calls, plus a storage backend that can be swapped. Teach it as "the common pattern", not as a formal term.

- AIGNE AFS README (VERIFIED): "AFS is a virtual filesystem abstraction that gives AI agents a unified, path-based interface to any data source." It extends Unix and Plan 9 "everything is a file" to "everything is context": "databases, APIs, cloud services, and local files all become paths that agents can read, write, search, and act on."
  - Operations (VERIFIED): "8 operations (`read`, `write`, `list`, `search`, `stat`, `exec`, `explain`, `delete`)".
  - Providers (VERIFIED): local filesystem, Git, JSON/YAML, TOML, SQLite ("tables as directories, rows as files, SQL via exec"), HTTP, MCP, UI.
  - URL: https://github.com/AIGNE-io/afs

## 2. LangChain Deep Agents backends (best primary example of interface plus swappable backend)

URL: https://docs.langchain.com/oss/python/deepagents/backends (VERIFIED, read in full)

- Tools: `ls`, `read_file`, `write_file`, `edit_file`, `delete`, `glob`, `grep`. Sandbox and LocalShellBackend add `execute`.
- Built-in backends:
  - StateBackend: LangGraph state, per thread. "Files are not shared across threads."
  - FilesystemBackend: real files under `root_dir`. Changes are "permanent and irreversible."
  - LocalShellBackend: FilesystemBackend plus shell on the host.
  - StoreBackend: LangGraph BaseStore, "enabling cross-thread durable storage." Store can be "Redis, Postgres, or cloud implementations behind `BaseStore`."
  - ContextHubBackend: LangSmith Context Hub repo.
  - CompositeBackend: a router. It "routes file operations to different backends based on path prefix." Example prefixes `/memories/`, `/workspace/`. "Longer prefixes win."
- Custom backend: subclass `BackendProtocol`. Required: `ls`, `read`, `grep`, `glob`, `write`, `edit`. Optional `delete` (hidden from the model if not supported). `SandboxBackendProtocol` "extends `BackendProtocol` with an `execute` method."
- Errors: return them in result objects. "Do not raise exceptions."
- Page has an "Example: S3-style backend skeleton" (stub methods only). Mentions "databases, object stores, and remote filesystems."
- Security: "Agents can read any accessible file, including secrets." Use "`virtual_mode=True` with `root_dir`" for path restrictions. Permission rules "control which files and directories the agent can read or write" (example uses `mode="deny"`). A read-only mode is NOT STATED.
- Offload: "offloaded large tool results (under `/large_tool_results/`)" are written to the backend.

## 3. Database-backed agent filesystems

### Turso AgentFS (SQLite)
Blog: https://turso.tech/blog/agentfs (2025-11-13, Pekka Enberg and Glauber Costa). README: https://github.com/tursodatabase/agentfs. VERIFIED.
- "AgentFS at its heart is an agent-specific filesystem implemented on top of SQLite database."
- One SQLite file holds "every file it creates, every piece of state it stores, every tool it invokes."
  - Files: "a POSIX-like virtual filesystem for files and directories" (inode and dentry tables).
  - Key-value: "a single SQLite table that maps each key to its JSON-serialized value."
  - Tool calls: "represented as a single append-only table."
- Snapshot: "Snapshot an agent's state at any point with cp agent.db snapshot.db." Query: "Query your agent's complete history with SQL."
- Mount: "Mount AgentFS on host filesystem with FUSE on Linux and NFS on macOS."
- Copy-on-write: README FAQ says "AgentFS provides filesystem-level copy-on-write isolation". Overlay details are in https://turso.tech/blog/agentfs-overlay (NOT FETCHED).
- Status: "This software is in BETA."
- Argument: state spread across stores "not only creates complexity but also leaves gaps in observability."

### MongoDB VFS for Deep Agents (vendor material)
URL: https://www.mongodb.com/company/blog/technical/vfs-langchain-deep-agents-searchable-filesystem-agents (2026-09-03). VERIFIED.
- Split: file bytes in an object store (for example S3). Atlas holds path metadata, chunks, embeddings, search indexes.
- Atlas runs `grep`, `glob`, `ls`. `read`, `write`, `edit`, `upload_files`, `download_files` "go directly to your object store."
- Lag: search "may lag until synchronization and search indexes are completed." Good teaching point: the index can be stale after a write.
- No benchmark numbers. Only "512-token chunks with a 64-token overlap."

### Mintlify ChromaFs (best production story)
URL: https://www.mintlify.com/blog/how-we-built-a-virtual-filesystem-for-our-assistant (2026-03-24, author handle dens-sumesh). VERIFIED.
- RAG problem: "Our assistant could only retrieve chunks of text that matched a query." Answers spread across pages "it was stuck."
- Sandbox problem: for a user "staring at a loading spinner, the approach falls apart." Micro-VMs "introduced a serious infrastructure bill."
- ChromaFs: "a virtual filesystem that intercepts UNIX commands and translates them into queries against that same database." Built on Vercel Labs just-bash, "a TypeScript reimplementation of bash", which "exposes a pluggable IFileSystem interface."
- Tree: stored "as a gzipped JSON document"; "ls, cd, and find resolve in local memory with no network calls."
- `cat`: "fetches all chunks with a matching page slug, sorts by chunk_index, and joins them into the full page."
- `grep` two passes: Chroma query with "$contains for fixed strings, $regex for patterns" (coarse filter), "bulkPrefetch those matching chunks into a Redis cache", then back "to just-bash for fine filter in-memory execution."
- Access control: "prunes slugs using the current user's session token." The agent "can't access or even reference a path that was pruned."
- Read-only: "Every write operation throws an EROFS" error.
- Numbers (company claim): p90 session creation "~46 seconds" to "~100 milliseconds". Sandbox cost "~$0.0137 per conversation"; at "850,000 conversations a month" a minimal sandbox would be "north of $70,000 a year".

### Arize: PostgresFS vs a SQL skill (counterpoint, use in "when not to")
URL: https://arize.com/blog/postgresfs-vs-sql-skills-ai-agent-filesystem/ (June 2026, Aparna Dhinakaran and Sufjan Fana). VERIFIED.
- 10 questions, 10 runs each. "PostgresFS 93/100, the skill 99/100." Latency: "neither clears 2×".
- "the SQL skill won overall accuracy and avoided the maintenance cost of recreating filesystem semantics."
- "Every doc read is a database round-trip dressed as a shell verb." "every time you fake a filesystem, you sign up to maintain one."
- Small study by a vendor. Present as one data point, not a rule.

## 4. Files as context (a USE of the agentic filesystem)

### Manus
URL: https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus (2025-07-18, Yichao 'Peak' Ji). VERIFIED.
- Heading "Use the File System as Context". "we treat the file system as the ultimate context in Manus": "unlimited in size, persistent by nature, and directly operable by the agent itself".
- "Our compression strategies are always designed to be restorable." Web page content "can be dropped from the context as long as the URL is preserved"; a document's contents "can be omitted if its path remains available in the sandbox."
- todo.md: Manus "tends to create a todo.md file—and update it step-by-step". Rewriting it is "reciting its objectives into the end of the context", to avoid "lost-in-the-middle" issues.

### Cursor dynamic context discovery
URL: https://cursor.com/blog/dynamic-context-discovery (2026-01-06, Jediah Katz). VERIFIED.
- Tool outputs: "we instead write the output to a file". Chat history: "we use the chat history as files". Skills: "Skills are defined by files". MCP: "syncing tool descriptions to a folder". Terminal: "syncs the integrated terminal outputs to the local filesystem".
- Number (company claim): "In an A/B test" it "reduced total agent tokens by 46.9%" "in runs that called an MCP tool".

## 5. Tool contract details

### Anthropic text editor tool
URL: https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool. PARTIAL (page is 82K chars; first 40K read verbatim).
- Commands: `view`, `str_replace`, `create`, `insert` (VERIFIED). `undo_edit` removed in a 2025-04-29 version (UNVERIFIED, from summary).
- `view_range`: "An array of two integers specifying the start and end line numbers to view." "-1 for the end line means read to the end of the file." (VERIFIED)
- `old_str` "must match exactly, including whitespace and indentation" (VERIFIED).
- Behavior on zero or multiple matches: UNVERIFIED. Writer must open the page and find the handler section before stating it. Until then, present "fail on zero or 2+ matches" as a recommended design rule, not as a quoted fact.

## 6. Amazon S3 semantics (for the per-backend cost table)

All VERIFIED unless marked.
- Conditional writes: `If-None-Match` and `If-Match` on PutObject, CompleteMultipartUpload, CopyObject. Mismatch: "412 Precondition Failed". https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html
- Rename: "S3 Express One Zone is the only storage class that supports `RenameObject`." "you can atomically rename an existing object in a directory bucket." General purpose buckets: no rename stated, so rename there is copy then delete (writer must state this as "no rename API in general purpose buckets" only after confirming). https://docs.aws.amazon.com/AmazonS3/latest/userguide/directory-buckets-objects-rename.html
  - CORRECTION to the first plan draft: "S3 has no atomic rename" is wrong as a blanket claim. Say "general purpose buckets have no rename; S3 Express One Zone directory buckets have atomic RenameObject."
- Append: "only supported for objects in directory buckets that are stored in the S3 Express One Zone storage class." https://docs.aws.amazon.com/AmazonS3/latest/userguide/directory-buckets-objects-append.html
- Partial edit in general purpose buckets: no doc statement found. Writer must source "objects are replaced whole" before stating it.
- Consistency: "strong read-after-write consistency for PUT and DELETE requests"; any "GET or LIST request" after a successful PUT sees it. https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html
- Ranged read: GetObject Range "Downloads the specified byte range of an object." Only one range per GET. https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html

## 7. Lessons for the writer

1. Lead with the pattern (tools plus swappable backend) and show three real backends: Deep Agents (state, disk, store, composite), AgentFS (SQLite), ChromaFs (vector DB, read-only).
2. ChromaFs is the strongest story for "same interface, different backend": `ls` from an in-memory tree, `cat` by joining chunks, `grep` as coarse DB filter plus fine in-memory filter.
3. Permissions on the mount, not in the prompt: ChromaFs prunes paths per user before the agent sees the tree. Deep Agents uses permission rules and `virtual_mode`.
4. Stale index: MongoDB VFS search can lag behind writes. Pair with A5 freshness lesson.
5. Counterpoint: Arize found a SQL skill more accurate than a fake filesystem over Postgres. "When not to use it" must cite this.
6. Do not claim tool behavior (str_replace on multiple matches) or S3 behavior (no partial edit) without the doc line.
