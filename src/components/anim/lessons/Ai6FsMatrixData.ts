/**
 * Cell data for the operation-by-backend matrix in the agentic-filesystem lesson.
 * Each cell is one operation on one kind of backend. `basis` says where the claim comes from:
 *  - doc: a line in a vendor doc or write-up we fetched (see the research notes, A6.12).
 *  - mixed: a doc line plus our own reading, marked "Our reading" in the text.
 *  - design: our own design reading, with no vendor doc behind it.
 */
export type Tone = 'ok' | 'warn' | 'bad';
export type Basis = 'doc' | 'mixed' | 'design';

export interface Cell {
  tone: Tone;
  /** Two to four words shown in the grid. */
  short: string;
  /** The real call the backend makes. */
  call: string;
  /** Where the one interface stops hiding the backend. */
  leak: string;
  basis: Basis;
  /** Name of the source page, for doc and mixed cells. */
  source?: string;
}

export const COLUMNS = ['Local disk', 'S3 general purpose', 'Database'] as const;

export const ROWS = [
  { id: 'ls', label: 'ls a folder' },
  { id: 'read', label: 'read lines 100 to 120' },
  { id: 'edit', label: 'edit one passage' },
  { id: 'rename', label: 'rename a file' },
  { id: 'grep', label: 'grep a tree' },
  { id: 'writers', label: 'two writers, one path' },
] as const;

export type RowId = (typeof ROWS)[number]['id'];

export const CELLS: Record<RowId, [Cell, Cell, Cell]> = {
  ls: [
    {
      tone: 'ok',
      short: 'local call',
      call: 'List the entries of one folder on the local disk.',
      leak: 'Cheap and fast. Still cap the output, because one folder can hold a huge number of entries.',
      basis: 'design',
    },
    {
      tone: 'warn',
      short: 'network list',
      call: 'A LIST request that names a key prefix.',
      leak: 'Each ls is a network round trip, not a local lookup. Our reading: treat folders as a naming habit built from key prefixes. AWS says a GET or LIST after a successful PUT sees the new object, so a fresh write does show up.',
      basis: 'mixed',
      source: 'Amazon S3 docs: strong consistency',
    },
    {
      tone: 'ok',
      short: 'tree in memory',
      call: 'ChromaFs stores the whole tree as one compressed JSON document. ls, cd and find answer from memory with no network call.',
      leak: 'Very fast, but the tree is a copy. If the data changes, the tree can be out of date until it is rebuilt. ChromaFs also cuts the tree down per user before the agent sees it.',
      basis: 'doc',
      source: 'Mintlify: ChromaFs',
    },
  ],
  read: [
    {
      tone: 'ok',
      short: 'seek and read',
      call: 'Open the file, skip ahead, read a small slice.',
      leak: 'Our reading: a line range needs the backend to count newlines from the start of the file. A byte range is cheaper than a line range.',
      basis: 'design',
    },
    {
      tone: 'ok',
      short: 'one byte range',
      call: 'GetObject with a Range header. AWS says it "Downloads the specified byte range of an object". A single GET takes one range.',
      leak: 'The range is in bytes, but the model asks for lines. The backend must turn lines into bytes, for example with a line index, or fetch more than it shows.',
      basis: 'mixed',
      source: 'Amazon S3 API: GetObject',
    },
    {
      tone: 'warn',
      short: 'join chunks',
      call: 'ChromaFs cat "fetches all chunks with a matching page slug, sorts by chunk_index, and joins them into the full page".',
      leak: 'A file is stored as chunks, so a read of 20 lines still costs a query for the chunks of that page. Our reading: join first, then slice the lines.',
      basis: 'mixed',
      source: 'Mintlify: ChromaFs',
    },
  ],
  edit: [
    {
      tone: 'ok',
      short: 'in place',
      call: 'Read the file, replace the exact old text once, write the file back.',
      leak: 'Fast, but real files change for good. Deep Agents says changes to its FilesystemBackend are "permanent and irreversible". Snapshot or use version control before the agent edits.',
      basis: 'doc',
      source: 'LangChain Deep Agents: backends',
    },
    {
      tone: 'warn',
      short: 'rewrite whole',
      call: 'GET the object, change the text, PUT the whole object back with an If-Match condition.',
      leak: 'We found no AWS doc line for a partial edit in a general purpose bucket, so plan for a full rewrite. Append exists only in directory buckets (S3 Express One Zone). Use If-Match so a second writer is not overwritten.',
      basis: 'mixed',
      source: 'Amazon S3 docs: conditional writes, append',
    },
    {
      tone: 'warn',
      short: 'read-only, or chunks',
      call: 'In ChromaFs, "Every write operation throws an EROFS" error, the error for a read-only file system.',
      leak: 'Some backends are read-only on purpose. Our reading: on a writable one, a file stored as chunks means an edit rewrites chunks, and a search index beside it may lag. MongoDB says search "may lag until synchronization and search indexes are completed".',
      basis: 'mixed',
      source: 'Mintlify: ChromaFs; MongoDB: VFS for Deep Agents',
    },
  ],
  rename: [
    {
      tone: 'ok',
      short: 'one call',
      call: 'One rename call on the local disk.',
      leak: 'Our reading: inside one disk this is a single step. Across two disks it becomes a copy, so the guarantee depends on how the mounts are laid out.',
      basis: 'design',
    },
    {
      tone: 'bad',
      short: 'copy, then delete',
      call: 'CopyObject to the new key, then DeleteObject on the old key.',
      leak: 'General purpose buckets have no rename. It is two calls, so a crash between them leaves both keys. Directory buckets (S3 Express One Zone) have RenameObject, which AWS says renames an object atomically.',
      basis: 'doc',
      source: 'Amazon S3 docs: rename in directory buckets',
    },
    {
      tone: 'ok',
      short: 'one transaction',
      call: 'In a database-backed tree such as AgentFS, files live in inode and directory-entry tables. Our reading: a rename changes one directory-entry row.',
      leak: 'One transaction makes it all or nothing, but only inside that one database. If the bytes live in an object store, the rename must also move or relink them.',
      basis: 'mixed',
      source: 'Turso: AgentFS',
    },
  ],
  grep: [
    {
      tone: 'warn',
      short: 'scan the files',
      call: 'Walk the tree and match each file.',
      leak: 'Cost grows with the size of the tree. Cap the output and say what was dropped, so the model knows the answer is partial.',
      basis: 'design',
    },
    {
      tone: 'bad',
      short: 'read, or index',
      call: 'Our reading: grep means reading objects, or asking a search index kept beside the bucket. MongoDB keeps bytes in an object store and runs grep, glob and ls in a search database.',
      leak: 'That index may lag behind writes, so a new file can be missing from grep for a while. Pair it with the freshness ideas from the RAG module.',
      basis: 'mixed',
      source: 'MongoDB: VFS for Deep Agents',
    },
    {
      tone: 'ok',
      short: 'coarse, then fine',
      call: 'ChromaFs runs a database query with $contains or $regex, copies the matching chunks into a Redis cache, then runs the fine filter in memory.',
      leak: 'Two passes with two meanings of "match". The first pass is rough, and the second is exact. Arize warns that "Every doc read is a database round-trip dressed as a shell verb".',
      basis: 'doc',
      source: 'Mintlify: ChromaFs; Arize: PostgresFS',
    },
  ],
  writers: [
    {
      tone: 'bad',
      short: 'last write wins',
      call: 'Two write calls to the same path.',
      leak: 'Our reading: nothing stops the second write from erasing the first. Keep one writer per path, or write a temporary file and rename it over the target.',
      basis: 'design',
    },
    {
      tone: 'ok',
      short: '412 on conflict',
      call: 'PutObject with If-Match or If-None-Match. On a mismatch S3 returns "412 Precondition Failed".',
      leak: 'The guard is built in, but the agent must see the 412 as a readable result: read again, merge, retry. It is not an exception.',
      basis: 'doc',
      source: 'Amazon S3 docs: conditional writes',
    },
    {
      tone: 'ok',
      short: 'version check',
      call: 'Our reading: UPDATE ... WHERE id = ? AND version = ?, then check how many rows changed.',
      leak: 'A version column gives the same check as If-Match. A plain UPDATE gives last write wins. AgentFS keeps everything in one SQLite file, so all writers share one database.',
      basis: 'mixed',
      source: 'Turso: AgentFS',
    },
  ],
};
