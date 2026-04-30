//! Workspace indexer.
//!
//! Walks the currently-open workspace, chunks text/code files into roughly
//! 40-line blocks, and writes them to a SQLite database living next to the
//! session DB. The chunks table is mirrored into an FTS5 virtual table for
//! fast BM25 keyword search, and each chunk carries an optional embedding
//! BLOB (float32 array) for semantic search.
//!
//! The indexer is designed to be progressive:
//! - `index_workspace` runs the walker+chunker+FTS write synchronously in a
//!   background thread. It is safe to call on startup.
//! - `embed_pending` asks the OpenAI embedding endpoint for chunks that don't
//!   yet have an embedding, in batches.
//! - `search_keyword` / `search_semantic` are read-only and cheap.
//!
//! The watcher lives in `watcher.rs` (separate module) and triggers
//! `reindex_file` on fs changes.

use anyhow::Result;
use ignore::WalkBuilder;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

/// Maximum number of lines per chunk. Tuned so a single chunk is usually
/// well under the embedding model's 8K token limit.
const CHUNK_LINES: usize = 40;

/// Max bytes we'll read from a single file. Skips huge generated files,
/// minified JS, etc.
const MAX_FILE_BYTES: u64 = 512 * 1024;

/// File extensions we're willing to index. Kept conservative so we don't
/// waste embedding budget on binaries or lockfiles.
const INDEXABLE_EXTS: &[&str] = &[
    "rs", "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "go", "java", "kt",
    "c", "h", "cpp", "hpp", "cs", "rb", "php", "swift", "scala", "sh",
    "md", "mdx", "txt", "toml", "yaml", "yml", "json", "html", "css",
    "scss", "less", "vue", "svelte",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexStats {
    pub total_files: usize,
    pub total_chunks: usize,
    pub chunks_with_embedding: usize,
    pub workspace_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexProgress {
    pub workspace_path: String,
    pub phase: String, // "walking" | "chunking" | "embedding" | "done" | "error"
    pub files_seen: usize,
    pub files_indexed: usize,
    pub chunks_written: usize,
    pub chunks_embedded: usize,
    pub chunks_pending_embeddings: usize,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchHit {
    pub path: String,
    pub start_line: usize,
    pub end_line: usize,
    pub snippet: String,
    pub score: f32,
}

pub struct Indexer {
    conn: Arc<Mutex<Connection>>,
    workspace: Option<PathBuf>,
}

impl Indexer {
    /// Open (or create) the index database. Separate file from the main
    /// session DB so it can be blown away and rebuilt without affecting
    /// chat history.
    pub fn open(db_dir: &Path) -> Result<Self> {
        std::fs::create_dir_all(db_dir).ok();
        let path = db_dir.join("agora_index.db");
        let conn = Connection::open(path)?;
        // Perf pragmas — this DB is write-heavy during indexing.
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA temp_store = MEMORY;
             PRAGMA cache_size = -20000;",
        )?;
        init_schema(&conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
            workspace: None,
        })
    }

    pub fn set_workspace(&mut self, workspace: PathBuf) {
        self.workspace = Some(workspace);
    }

    pub fn workspace(&self) -> Option<&Path> {
        self.workspace.as_deref()
    }

    /// Full walk-and-index pass. Emits progress via `on_progress`. Idempotent:
    /// skips files whose mtime+size match the stored row, deletes chunks for
    /// files that no longer exist.
    pub fn index_workspace(
        &self,
        on_progress: impl Fn(IndexProgress) + Send + 'static,
    ) -> Result<IndexStats> {
        let workspace = self
            .workspace
            .clone()
            .ok_or_else(|| anyhow::anyhow!("no workspace set"))?;
        let workspace_str = workspace.to_string_lossy().to_string();

        on_progress(IndexProgress {
            workspace_path: workspace_str.clone(),
            phase: "walking".to_string(),
            files_seen: 0,
            files_indexed: 0,
            chunks_written: 0,
            chunks_embedded: 0,
            chunks_pending_embeddings: 0,
            message: None,
        });

        // 1. Walk the workspace, collecting eligible files.
        let files = collect_indexable_files(&workspace);
        let total_files = files.len();

        on_progress(IndexProgress {
            workspace_path: workspace_str.clone(),
            phase: "chunking".to_string(),
            files_seen: total_files,
            files_indexed: 0,
            chunks_written: 0,
            chunks_embedded: 0,
            chunks_pending_embeddings: 0,
            message: None,
        });

        // Snapshot of paths we saw so we can delete stale rows.
        let mut seen_paths: Vec<String> = Vec::with_capacity(files.len());
        let mut indexed_files = 0usize;
        let mut chunks_written = 0usize;

        for (idx, file) in files.iter().enumerate() {
            let rel = file
                .strip_prefix(&workspace)
                .unwrap_or(file)
                .to_string_lossy()
                .replace('\\', "/");
            seen_paths.push(rel.clone());

            match self.index_single_file(&workspace, &rel) {
                Ok(Some(n)) => {
                    chunks_written += n;
                    indexed_files += 1;
                }
                Ok(None) => {
                    // unchanged — skipped
                }
                Err(_err) => {
                    // Best-effort: skip unreadable files silently.
                }
            }

            // Emit progress every ~25 files so the UI feels alive.
            if idx % 25 == 0 {
                on_progress(IndexProgress {
                    workspace_path: workspace_str.clone(),
                    phase: "chunking".to_string(),
                    files_seen: total_files,
                    files_indexed: idx + 1,
                    chunks_written,
                    chunks_embedded: 0,
                    chunks_pending_embeddings: 0,
                    message: None,
                });
            }
        }

        // 2. Delete rows for files that have disappeared.
        self.prune_removed_files(&seen_paths)?;

        let stats = self.stats()?;
        on_progress(IndexProgress {
            workspace_path: workspace_str.clone(),
            phase: "done".to_string(),
            files_seen: total_files,
            files_indexed: indexed_files,
            chunks_written,
            chunks_embedded: stats.chunks_with_embedding,
            chunks_pending_embeddings: stats
                .total_chunks
                .saturating_sub(stats.chunks_with_embedding),
            message: None,
        });

        Ok(stats)
    }

    /// Index a single file (relative to workspace). Returns `Some(chunks)` if
    /// the file was re-chunked, or `None` if nothing changed since last time.
    pub fn index_single_file(&self, workspace: &Path, rel_path: &str) -> Result<Option<usize>> {
        let abs = workspace.join(rel_path);
        let meta = std::fs::metadata(&abs)?;
        if meta.len() > MAX_FILE_BYTES {
            return Ok(None);
        }
        let mtime_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);

        let conn = self.conn.lock().unwrap();

        // Skip if we've already indexed this exact version.
        let existing: Option<(i64, i64)> = conn
            .query_row(
                "SELECT mtime_ms, size_bytes FROM files WHERE path = ?1",
                params![rel_path],
                |row| Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?)),
            )
            .ok();
        if let Some((prev_mtime, prev_size)) = existing {
            if prev_mtime == mtime_ms && prev_size == meta.len() as i64 {
                return Ok(None);
            }
        }

        let content = match std::fs::read_to_string(&abs) {
            Ok(c) => c,
            Err(_) => {
                // Likely binary. Skip and record the file so we don't retry.
                conn.execute(
                    "INSERT OR REPLACE INTO files(path, mtime_ms, size_bytes, indexed_at)
                     VALUES (?1, ?2, ?3, datetime('now'))",
                    params![rel_path, mtime_ms, meta.len() as i64],
                )?;
                return Ok(Some(0));
            }
        };

        // Drop previous chunks for this file (FTS + main + embeddings cascade).
        conn.execute("DELETE FROM chunks WHERE path = ?1", params![rel_path])?;
        conn.execute("DELETE FROM chunks_fts WHERE path = ?1", params![rel_path])?;

        let chunks = chunk_text(&content);
        let n = chunks.len();

        for (start_line, end_line, text) in &chunks {
            let id = uuid::Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO chunks(id, path, start_line, end_line, content, token_estimate)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    id,
                    rel_path,
                    *start_line as i64,
                    *end_line as i64,
                    text,
                    estimate_tokens(text) as i64
                ],
            )?;
            conn.execute(
                "INSERT INTO chunks_fts(rowid_str, path, content) VALUES (?1, ?2, ?3)",
                params![id, rel_path, text],
            )?;
        }

        conn.execute(
            "INSERT OR REPLACE INTO files(path, mtime_ms, size_bytes, indexed_at)
             VALUES (?1, ?2, ?3, datetime('now'))",
            params![rel_path, mtime_ms, meta.len() as i64],
        )?;

        Ok(Some(n))
    }

    /// Remove files+chunks that are no longer present in the walk.
    fn prune_removed_files(&self, seen: &[String]) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT path FROM files")?;
        let stored: Vec<String> = stmt
            .query_map([], |row| row.get::<_, String>(0))?
            .filter_map(|r| r.ok())
            .collect();
        drop(stmt);

        let seen_set: std::collections::HashSet<&str> =
            seen.iter().map(|s| s.as_str()).collect();
        for path in stored {
            if !seen_set.contains(path.as_str()) {
                conn.execute("DELETE FROM files WHERE path = ?1", params![path])?;
                conn.execute("DELETE FROM chunks WHERE path = ?1", params![path])?;
                conn.execute(
                    "DELETE FROM chunks_fts WHERE path = ?1",
                    params![path],
                )?;
            }
        }
        Ok(())
    }

    pub fn remove_file(&self, rel_path: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM files WHERE path = ?1", params![rel_path])?;
        conn.execute("DELETE FROM chunks WHERE path = ?1", params![rel_path])?;
        conn.execute("DELETE FROM chunks_fts WHERE path = ?1", params![rel_path])?;
        Ok(())
    }

    pub fn stats(&self) -> Result<IndexStats> {
        let conn = self.conn.lock().unwrap();
        let total_files: i64 =
            conn.query_row("SELECT COUNT(*) FROM files", [], |r| r.get(0))?;
        let total_chunks: i64 =
            conn.query_row("SELECT COUNT(*) FROM chunks", [], |r| r.get(0))?;
        let embedded: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM chunks WHERE embedding IS NOT NULL",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        Ok(IndexStats {
            total_files: total_files as usize,
            total_chunks: total_chunks as usize,
            chunks_with_embedding: embedded as usize,
            workspace_path: self
                .workspace
                .as_ref()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default(),
        })
    }

    /// BM25 keyword search. `query` is passed directly as an FTS MATCH string
    /// so callers can use `"foo OR bar"` etc.
    pub fn search_keyword(&self, query: &str, limit: usize) -> Result<Vec<SearchHit>> {
        let conn = self.conn.lock().unwrap();
        let sanitized = sanitize_fts_query(query);
        if sanitized.is_empty() {
            return Ok(vec![]);
        }
        let sql = "
            SELECT c.path, c.start_line, c.end_line, c.content,
                   bm25(chunks_fts) AS score
            FROM chunks_fts
            JOIN chunks c ON c.id = chunks_fts.rowid_str
            WHERE chunks_fts MATCH ?1
            ORDER BY score
            LIMIT ?2";
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map(params![sanitized, limit as i64], |row| {
            Ok(SearchHit {
                path: row.get(0)?,
                start_line: row.get::<_, i64>(1)? as usize,
                end_line: row.get::<_, i64>(2)? as usize,
                snippet: row.get(3)?,
                // bm25 is a negative-log score (lower=better); flip for UX.
                score: -row.get::<_, f64>(4)? as f32,
            })
        })?;
        let mut hits: Vec<SearchHit> = rows.filter_map(|r| r.ok()).collect();
        // Truncate huge snippets for the agent's context window.
        for h in &mut hits {
            if h.snippet.len() > 1200 {
                h.snippet.truncate(1200);
                h.snippet.push_str("\n… [truncated]");
            }
        }
        Ok(hits)
    }

    // ---------- Embedding support ----------

    /// Return up to `limit` chunks that don't yet have an embedding.
    pub fn pending_embedding_batch(
        &self,
        limit: usize,
    ) -> Result<Vec<(String, String, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, path, content FROM chunks
             WHERE embedding IS NULL
             ORDER BY path, start_line
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit as i64], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn store_embeddings(&self, rows: &[(String, Vec<f32>)]) -> Result<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        for (id, vec) in rows {
            let bytes = f32_slice_to_bytes(vec);
            tx.execute(
                "UPDATE chunks SET embedding = ?1 WHERE id = ?2",
                params![bytes, id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Cosine similarity against every chunk with an embedding. For repos with
    /// <50k chunks this is fast enough (<100ms) without needing a vector DB.
    pub fn search_semantic(
        &self,
        query_embedding: &[f32],
        limit: usize,
    ) -> Result<Vec<SearchHit>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT path, start_line, end_line, content, embedding
             FROM chunks WHERE embedding IS NOT NULL",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)? as usize,
                row.get::<_, i64>(2)? as usize,
                row.get::<_, String>(3)?,
                row.get::<_, Vec<u8>>(4)?,
            ))
        })?;
        let q_norm = l2_norm(query_embedding);
        if q_norm == 0.0 {
            return Ok(vec![]);
        }
        let mut scored: Vec<SearchHit> = rows
            .filter_map(|r| r.ok())
            .filter_map(|(path, s, e, content, emb_bytes)| {
                let emb = bytes_to_f32_vec(&emb_bytes)?;
                let score = cosine_similarity(query_embedding, &emb, q_norm)?;
                Some(SearchHit {
                    path,
                    start_line: s,
                    end_line: e,
                    snippet: content,
                    score,
                })
            })
            .collect();
        scored.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal));
        scored.truncate(limit);
        for h in &mut scored {
            if h.snippet.len() > 1200 {
                h.snippet.truncate(1200);
                h.snippet.push_str("\n… [truncated]");
            }
        }
        Ok(scored)
    }

    /// Wipe all rows. Useful after switching workspaces.
    pub fn clear(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM files", [])?;
        conn.execute("DELETE FROM chunks", [])?;
        conn.execute("DELETE FROM chunks_fts", [])?;
        Ok(())
    }
}

// ---------- Schema ----------

fn init_schema(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS files (
            path       TEXT PRIMARY KEY,
            mtime_ms   INTEGER NOT NULL,
            size_bytes INTEGER NOT NULL,
            indexed_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS chunks (
            id             TEXT PRIMARY KEY,
            path           TEXT NOT NULL,
            start_line     INTEGER NOT NULL,
            end_line       INTEGER NOT NULL,
            content        TEXT NOT NULL,
            token_estimate INTEGER NOT NULL,
            embedding      BLOB
        );
        CREATE INDEX IF NOT EXISTS idx_chunks_path ON chunks(path);

        CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
            rowid_str UNINDEXED,
            path,
            content,
            tokenize = 'porter unicode61'
        );
        "#,
    )?;
    Ok(())
}

// ---------- Walking & chunking ----------

fn collect_indexable_files(workspace: &Path) -> Vec<PathBuf> {
    let walker = WalkBuilder::new(workspace)
        .hidden(false)
        .git_ignore(true)
        .git_global(true)
        .git_exclude(true)
        .parents(true)
        .follow_links(false)
        .build();

    let mut out = Vec::new();
    for entry in walker.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        // Skip common noise even if .gitignore doesn't catch it.
        if path.components().any(|c| {
            matches!(
                c.as_os_str().to_str(),
                Some("node_modules")
                    | Some("target")
                    | Some("dist")
                    | Some("build")
                    | Some(".next")
                    | Some(".venv")
                    | Some("__pycache__")
                    | Some(".git")
            )
        }) {
            continue;
        }
        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            if INDEXABLE_EXTS.iter().any(|&x| x.eq_ignore_ascii_case(ext)) {
                out.push(path.to_path_buf());
            }
        }
    }
    out
}

/// Split `text` into (start_line, end_line, content) chunks of up to
/// `CHUNK_LINES` lines each. Line numbers are 1-indexed inclusive.
fn chunk_text(text: &str) -> Vec<(usize, usize, String)> {
    let lines: Vec<&str> = text.lines().collect();
    if lines.is_empty() {
        return vec![];
    }
    let mut chunks = Vec::new();
    let mut i = 0;
    while i < lines.len() {
        let end = std::cmp::min(i + CHUNK_LINES, lines.len());
        let content = lines[i..end].join("\n");
        // Skip empty chunks (all blank lines).
        if !content.trim().is_empty() {
            chunks.push((i + 1, end, content));
        }
        i = end;
    }
    chunks
}

fn estimate_tokens(s: &str) -> usize {
    // ~4 chars/token for English-ish text.
    (s.len() / 4).max(1)
}

/// FTS5 chokes on bare special chars. Tokenize roughly, strip quotes, and
/// join with AND. Empty on empty input.
fn sanitize_fts_query(q: &str) -> String {
    let clean: String = q
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '_' { c } else { ' ' })
        .collect();
    let parts: Vec<String> = clean
        .split_whitespace()
        .filter(|w| w.len() >= 2)
        .map(|w| format!("\"{}\"", w))
        .collect();
    parts.join(" AND ")
}

// ---------- Embedding math ----------

fn l2_norm(v: &[f32]) -> f32 {
    let s: f32 = v.iter().map(|x| x * x).sum();
    s.sqrt()
}

fn cosine_similarity(a: &[f32], b: &[f32], a_norm: f32) -> Option<f32> {
    if a.len() != b.len() {
        return None;
    }
    let b_norm = l2_norm(b);
    if b_norm == 0.0 {
        return None;
    }
    let dot: f32 = a.iter().zip(b).map(|(x, y)| x * y).sum();
    Some(dot / (a_norm * b_norm))
}

fn f32_slice_to_bytes(v: &[f32]) -> Vec<u8> {
    let mut out = Vec::with_capacity(v.len() * 4);
    for x in v {
        out.extend_from_slice(&x.to_le_bytes());
    }
    out
}

fn bytes_to_f32_vec(bytes: &[u8]) -> Option<Vec<f32>> {
    if bytes.len() % 4 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 4);
    for chunk in bytes.chunks_exact(4) {
        let arr: [u8; 4] = [chunk[0], chunk[1], chunk[2], chunk[3]];
        out.push(f32::from_le_bytes(arr));
    }
    Some(out)
}
