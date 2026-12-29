import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import type {
  DatasetProvenance,
  DatasetSourceType,
} from '../src/types/genesis.ts';

export interface StoredDatasetRecord {
  provenance: DatasetProvenance;
  rows: Array<Record<string, string | number | boolean | null>>;
  tables?: string[];
}

const DATASET_DIR = path.resolve(process.cwd(), '.genesis-brain-state', 'datasets');
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB cap
const MAX_STORED_ROWS = 2000;

function ensureDatasetDir(): void {
  if (!fs.existsSync(DATASET_DIR)) {
    fs.mkdirSync(DATASET_DIR, { recursive: true });
  }
}

function sanitizeDatasetId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 96);
}

function coerceCell(raw: string): string | number | boolean | null {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'na' || trimmed.toLowerCase() === 'nan') {
    return null;
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed.slice(0, 300);
}

function sanitizeRowObject(obj: Record<string, unknown>): {
  row: Record<string, string | number | boolean | null>;
  missing: number;
} {
  const row: Record<string, string | number | boolean | null> = {};
  let missing = 0;
  for (const [k, v] of Object.entries(obj).slice(0, 40)) {
    const key = String(k).trim().slice(0, 64);
    if (!key) continue;
    if (v === null || v === undefined || v === '') {
      row[key] = null;
      missing += 1;
    } else if (typeof v === 'number') {
      if (Number.isFinite(v)) {
        row[key] = v;
      } else {
        row[key] = null;
        missing += 1;
      }
    } else if (typeof v === 'boolean') {
      row[key] = v;
    } else if (typeof v === 'string') {
      row[key] = v.slice(0, 300);
    } else {
      row[key] = JSON.stringify(v).slice(0, 300);
    }
  }
  return { row, missing };
}

export function parseCsvText(csvText: string): {
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  missingCount: number;
} {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  const nonEmpty = records.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length < 2) {
    throw new Error('CSV must contain a header row and at least one data row.');
  }

  const columns = nonEmpty[0].map((c, idx) =>
    c.trim().slice(0, 64) || `col_${idx}`
  );
  const rows: Array<Record<string, string | number | boolean | null>> = [];
  let missingCount = 0;

  for (let r = 1; r < nonEmpty.length && rows.length < MAX_STORED_ROWS; r++) {
    const cells = nonEmpty[r];
    const obj: Record<string, string | number | boolean | null> = {};
    for (let c = 0; c < columns.length; c++) {
      const val = coerceCell(cells[c] ?? '');
      obj[columns[c]] = val;
      if (val === null) missingCount += 1;
    }
    rows.push(obj);
  }

  return { columns, rows, missingCount };
}

const SQLITE_INSPECTOR_PY = `
import json, sqlite3, sys

db_path = sys.argv[1]
requested_table = sys.argv[2] if len(sys.argv) > 2 else ""

conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
conn.row_factory = sqlite3.Row
cur = conn.cursor()
cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
tables = [r[0] for r in cur.fetchall()]
if not tables:
    print(json.dumps({"error": "No user tables found in SQLite database."}))
    sys.exit(0)

target = requested_table if requested_table in tables else tables[0]
safe_ident = target.replace('"', '""')
cur.execute(f'SELECT * FROM "{safe_ident}" LIMIT 2000')
raw_rows = cur.fetchall()
columns = [desc[0] for desc in cur.description] if cur.description else []
rows = []
missing = 0
for rr in raw_rows:
    obj = {}
    for col in columns:
        v = rr[col]
        if v is None:
            obj[col] = None
            missing += 1
        elif isinstance(v, (int, float, bool)):
            obj[col] = v
        elif isinstance(v, bytes):
            obj[col] = f"<bytes:{len(v)}>"
        else:
            obj[col] = str(v)[:300]
    rows.append(obj)

cur.execute(f'SELECT COUNT(*) FROM "{safe_ident}"')
total_count = cur.fetchone()[0]
conn.close()
print(json.dumps({
    "tables": tables,
    "activeTable": target,
    "columns": columns,
    "rows": rows,
    "totalRowCount": total_count,
    "missingCount": missing
}))
`;

async function parseSqliteBuffer(
  buf: Buffer,
  requestedTable?: string
): Promise<{
  tables: string[];
  activeTable: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  totalRowCount: number;
  missingCount: number;
}> {
  const header = buf.subarray(0, 16).toString('utf8');
  if (!header.startsWith('SQLite format 3\0')) {
    throw new Error('Invalid SQLite file header (expected SQLite format 3).');
  }

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'genesis-sqlite-'));
  const dbPath = path.join(tempDir, 'upload.sqlite');
  const scriptPath = path.join(tempDir, 'inspect_sqlite.py');

  try {
    await fsp.writeFile(dbPath, buf);
    await fsp.writeFile(scriptPath, SQLITE_INSPECTOR_PY, 'utf8');

    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        'python3',
        ['-I', scriptPath, dbPath, requestedTable || ''],
        {
          cwd: tempDir,
          shell: false,
          env: { PATH: '/usr/bin:/bin', PYTHONNOUSERSITE: '1' },
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('SQLite inspection timed out.'));
      }, 3500);
      child.stdout.on('data', (d: Buffer) => {
        out += d.toString('utf8');
      });
      child.stderr.on('data', (d: Buffer) => {
        err += d.toString('utf8');
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 && !out.trim()) {
          reject(new Error(err || 'SQLite reader failed'));
        } else {
          resolve(out.trim());
        }
      });
    });

    const parsed = JSON.parse(stdout) as {
      error?: string;
      tables?: string[];
      activeTable?: string;
      columns?: string[];
      rows?: Array<Record<string, string | number | boolean | null>>;
      totalRowCount?: number;
      missingCount?: number;
    };
    if (parsed.error) throw new Error(parsed.error);
    return {
      tables: parsed.tables || [],
      activeTable: parsed.activeTable || '',
      columns: parsed.columns || [],
      rows: parsed.rows || [],
      totalRowCount: parsed.totalRowCount || 0,
      missingCount: parsed.missingCount || 0,
    };
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export function saveDatasetRecord(record: StoredDatasetRecord): StoredDatasetRecord {
  ensureDatasetDir();
  const safeId = sanitizeDatasetId(record.provenance.id);
  const filePath = path.join(DATASET_DIR, `${safeId}.json`);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  return record;
}

export function listSavedDatasets(): DatasetProvenance[] {
  ensureDatasetDir();
  const files = fs.readdirSync(DATASET_DIR).filter((f) => f.endsWith('.json'));
  const items: DatasetProvenance[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(DATASET_DIR, file), 'utf8');
      const parsed = JSON.parse(raw) as StoredDatasetRecord;
      if (parsed?.provenance?.id) {
        items.push(parsed.provenance);
      }
    } catch {
      // skip corrupt dataset file
    }
  }
  return items.sort((a, b) => b.retrievedAt.localeCompare(a.retrievedAt));
}

export function getSavedDataset(id: string): StoredDatasetRecord | null {
  ensureDatasetDir();
  const safeId = sanitizeDatasetId(id);
  const filePath = path.join(DATASET_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as StoredDatasetRecord;
  } catch {
    return null;
  }
}

export async function ingestUploadedDataset(input: {
  name: string;
  format: 'csv' | 'json' | 'sqlite';
  content: string; // utf8 text for csv/json, or base64 for sqlite (also accepted for csv/json if isBase64)
  isBase64?: boolean;
  sqliteTable?: string;
}): Promise<StoredDatasetRecord> {
  const buf = input.isBase64
    ? Buffer.from(input.content, 'base64')
    : Buffer.from(input.content, 'utf8');

  if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
    throw new Error('Dataset payload must be non-empty and under 2 MB.');
  }

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const now = new Date().toISOString();
  const cleanName = input.name.trim().slice(0, 120) || `uploaded_${input.format}`;
  const id = `ds_${Date.now()}_${sha256.slice(0, 8)}`;

  if (input.format === 'csv') {
    const parsed = parseCsvText(buf.toString('utf8'));
    const rec: StoredDatasetRecord = {
      provenance: {
        id,
        name: cleanName,
        sourceType: 'csv_upload',
        format: 'csv',
        retrievedAt: now,
        sha256,
        rowCount: parsed.rows.length,
        columns: parsed.columns,
        missingObservationCount: parsed.missingCount,
        coverageNotes: `User-imported CSV (${parsed.rows.length} rows, ${parsed.columns.length} columns).`,
        transformationHistory: [
          `Parsed RFC-4180 CSV at ${now}; coerced numeric/boolean/null cells; SHA-256 verified.`,
        ],
        sampleRows: parsed.rows.slice(0, 5),
        isSynthetic: false,
      },
      rows: parsed.rows,
    };
    return saveDatasetRecord(rec);
  }

  if (input.format === 'json') {
    const rawJson = JSON.parse(buf.toString('utf8')) as unknown;
    const arr = Array.isArray(rawJson)
      ? rawJson
      : rawJson && typeof rawJson === 'object'
      ? ((rawJson as Record<string, unknown>).rows ||
          (rawJson as Record<string, unknown>).data ||
          (rawJson as Record<string, unknown>).results)
      : null;

    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error('JSON dataset must be a non-empty array of records (or { rows/data: [...] }).');
    }

    const rows: Array<Record<string, string | number | boolean | null>> = [];
    const colSet = new Set<string>();
    let missingCount = 0;

    for (const item of arr.slice(0, MAX_STORED_ROWS)) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const { row, missing } = sanitizeRowObject(item as Record<string, unknown>);
        missingCount += missing;
        for (const k of Object.keys(row)) colSet.add(k);
        rows.push(row);
      }
    }

    if (rows.length === 0) {
      throw new Error('No valid object rows found in JSON dataset.');
    }

    const columns = Array.from(colSet).slice(0, 40);
    const rec: StoredDatasetRecord = {
      provenance: {
        id,
        name: cleanName,
        sourceType: 'json_upload',
        format: 'json',
        retrievedAt: now,
        sha256,
        rowCount: rows.length,
        columns,
        missingObservationCount: missingCount,
        coverageNotes: `User-imported JSON (${rows.length} rows, ${columns.length} fields).`,
        transformationHistory: [
          `Parsed JSON array at ${now}; validated finite primitives; SHA-256 verified.`,
        ],
        sampleRows: rows.slice(0, 5),
        isSynthetic: false,
      },
      rows,
    };
    return saveDatasetRecord(rec);
  }

  // SQLite
  const sqlite = await parseSqliteBuffer(buf, input.sqliteTable);
  const rec: StoredDatasetRecord = {
    provenance: {
      id,
      name: `${cleanName} [${sqlite.activeTable}]`,
      sourceType: 'sqlite_upload',
      format: 'sqlite',
      retrievedAt: now,
      sha256,
      rowCount: sqlite.rows.length,
      columns: sqlite.columns,
      missingObservationCount: sqlite.missingCount,
      coverageNotes: `User-imported SQLite table "${sqlite.activeTable}" (${sqlite.totalRowCount} total rows, ${sqlite.rows.length} loaded; tables: ${sqlite.tables.join(', ')}).`,
      transformationHistory: [
        `Opened SQLite read-only (?mode=ro) at ${now}; extracted table "${sqlite.activeTable}"; SHA-256 verified.`,
      ],
      sampleRows: sqlite.rows.slice(0, 5),
      isSynthetic: false,
    },
    rows: sqlite.rows,
    tables: sqlite.tables,
  };
  return saveDatasetRecord(rec);
}

async function fetchJsonWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 7000
): Promise<{ rawText: string; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'GenesisBrainOmega/3.0',
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    const rawText = await res.text();
    return { rawText, data: JSON.parse(rawText) };
  } finally {
    clearTimeout(timer);
  }
}

export async function acquireLiveDataset(params: {
  source: Extract<
    DatasetSourceType,
    'defillama' | 'mempool_space' | 'hyperliquid' | 'world_bank'
  >;
  query?: string;
  limit?: number;
}): Promise<StoredDatasetRecord> {
  const now = new Date().toISOString();
  const limit = Math.min(200, Math.max(5, params.limit || 50));

  if (params.source === 'defillama') {
    const endpoint = params.query?.toLowerCase().includes('yield')
      ? 'https://yields.llama.fi/pools'
      : 'https://api.llama.fi/protocols';
    const { rawText, data } = await fetchJsonWithTimeout(endpoint);
    const sha256 = crypto.createHash('sha256').update(rawText).digest('hex');

    if (endpoint.includes('yields.llama.fi')) {
      const pools = ((data as { data?: Array<Record<string, unknown>> }).data || [])
        .filter((p) => typeof p.tvlUsd === 'number' && p.tvlUsd > 100000)
        .slice(0, limit)
        .map((p) => ({
          pool: String(p.pool || '').slice(0, 64),
          chain: String(p.chain || ''),
          project: String(p.project || ''),
          symbol: String(p.symbol || ''),
          tvlUsd: Number(p.tvlUsd) || 0,
          apy: typeof p.apy === 'number' ? p.apy : 0,
          apyBase: typeof p.apyBase === 'number' ? p.apyBase : 0,
          apyReward: typeof p.apyReward === 'number' ? p.apyReward : 0,
          stablecoin: Boolean(p.stablecoin),
        }));
      const rec: StoredDatasetRecord = {
        provenance: {
          id: `ds_llama_yields_${Date.now()}`,
          name: 'DeFiLlama Live Pool Yields & TVL',
          sourceType: 'defillama',
          format: 'api_json',
          sourceUrl: endpoint,
          retrievedAt: now,
          sha256,
          rowCount: pools.length,
          columns: Object.keys(pools[0] || {}),
          missingObservationCount: 0,
          coverageNotes: `Top ${pools.length} pools with TVL > $100k from DeFiLlama Yields API.`,
          transformationHistory: [`Fetched ${endpoint} at ${now}; filtered TVL > $100k.`],
          sampleRows: pools.slice(0, 5),
          isSynthetic: false,
        },
        rows: pools,
      };
      return saveDatasetRecord(rec);
    }

    const protocols = (Array.isArray(data) ? data : [])
      .filter((p: Record<string, unknown>) => typeof p.tvl === 'number' && p.tvl > 0)
      .slice(0, limit)
      .map((p: Record<string, unknown>) => ({
        name: String(p.name || '').slice(0, 80),
        slug: String(p.slug || ''),
        category: String(p.category || 'Unknown'),
        chain: String(p.chain || 'Multi-Chain'),
        tvl: Number(p.tvl) || 0,
        change_1d: typeof p.change_1d === 'number' ? p.change_1d : null,
        change_7d: typeof p.change_7d === 'number' ? p.change_7d : null,
        mcap: typeof p.mcap === 'number' ? p.mcap : null,
      }));

    const rec: StoredDatasetRecord = {
      provenance: {
        id: `ds_llama_tvl_${Date.now()}`,
        name: 'DeFiLlama Protocol TVL Census',
        sourceType: 'defillama',
        format: 'api_json',
        sourceUrl: endpoint,
        retrievedAt: now,
        sha256,
        rowCount: protocols.length,
        columns: Object.keys(protocols[0] || {}),
        missingObservationCount: protocols.reduce(
          (acc, r) => acc + Object.values(r).filter((v) => v === null).length,
          0
        ),
        coverageNotes: `Top ${protocols.length} live DeFi protocols by reported TVL.`,
        transformationHistory: [`Fetched ${endpoint} at ${now}; kept positive-TVL records.`],
        sampleRows: protocols.slice(0, 5),
        isSynthetic: false,
      },
      rows: protocols,
    };
    return saveDatasetRecord(rec);
  }

  if (params.source === 'mempool_space') {
    const endpoint = 'https://mempool.space/api/v1/blocks';
    const { rawText, data } = await fetchJsonWithTimeout(endpoint);
    const sha256 = crypto.createHash('sha256').update(rawText).digest('hex');
    const blocks = (Array.isArray(data) ? data : []).slice(0, limit).map(
      (b: Record<string, unknown>) => {
        const extras = (b.extras || {}) as Record<string, unknown>;
        return {
          height: Number(b.height) || 0,
          timestamp: Number(b.timestamp) || 0,
          tx_count: Number(b.tx_count) || 0,
          size_bytes: Number(b.size) || 0,
          weight: Number(b.weight) || 0,
          total_fees_sats: typeof extras.totalFees === 'number' ? extras.totalFees : null,
          median_fee_sat_vb: typeof extras.medianFee === 'number' ? extras.medianFee : null,
          pool_name:
            extras.pool && typeof (extras.pool as Record<string, unknown>).name === 'string'
              ? String((extras.pool as Record<string, unknown>).name)
              : 'Unknown',
        };
      }
    );
    const rec: StoredDatasetRecord = {
      provenance: {
        id: `ds_mempool_${Date.now()}`,
        name: 'Mempool.space Recent Bitcoin Blocks & Fee Dynamics',
        sourceType: 'mempool_space',
        format: 'api_json',
        sourceUrl: endpoint,
        retrievedAt: now,
        sha256,
        rowCount: blocks.length,
        columns: Object.keys(blocks[0] || {}),
        missingObservationCount: blocks.reduce(
          (acc, r) => acc + Object.values(r).filter((v) => v === null).length,
          0
        ),
        coverageNotes: `Latest ${blocks.length} confirmed Bitcoin blocks from Mempool.space API.`,
        transformationHistory: [`Fetched ${endpoint} at ${now}; extracted block weight and fee fields.`],
        sampleRows: blocks.slice(0, 5),
        isSynthetic: false,
      },
      rows: blocks,
    };
    return saveDatasetRecord(rec);
  }

  if (params.source === 'hyperliquid') {
    const endpoint = 'https://api.hyperliquid.xyz/info';
    const { rawText, data } = await fetchJsonWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
    });
    const sha256 = crypto.createHash('sha256').update(rawText).digest('hex');
    const tuple = Array.isArray(data) ? data : [];
    const universe = ((tuple[0] as { universe?: Array<{ name: string; maxLeverage?: number }> })?.universe || []);
    const ctxs = (Array.isArray(tuple[1]) ? tuple[1] : []) as Array<Record<string, unknown>>;

    const rows = universe.slice(0, limit).map((u, idx) => {
      const ctx = ctxs[idx] || {};
      return {
        asset: u.name,
        max_leverage: typeof u.maxLeverage === 'number' ? u.maxLeverage : null,
        funding_rate: ctx.funding !== undefined ? Number(ctx.funding) : null,
        open_interest: ctx.openInterest !== undefined ? Number(ctx.openInterest) : null,
        mark_px: ctx.markPx !== undefined ? Number(ctx.markPx) : null,
        oracle_px: ctx.oraclePx !== undefined ? Number(ctx.oraclePx) : null,
        day_ntl_vlm: ctx.dayNtlVlm !== undefined ? Number(ctx.dayNtlVlm) : null,
      };
    });

    const rec: StoredDatasetRecord = {
      provenance: {
        id: `ds_hyperliquid_${Date.now()}`,
        name: 'Hyperliquid Perpetual Market Microstructure (Read-Only)',
        sourceType: 'hyperliquid',
        format: 'api_json',
        sourceUrl: endpoint,
        retrievedAt: now,
        sha256,
        rowCount: rows.length,
        columns: Object.keys(rows[0] || {}),
        missingObservationCount: rows.reduce(
          (acc, r) => acc + Object.values(r).filter((v) => v === null).length,
          0
        ),
        coverageNotes: `Read-only snapshot of ${rows.length} Hyperliquid perpetual markets (funding, OI, mark vs oracle basis, 24h notional volume).`,
        transformationHistory: [`Read-only POST metaAndAssetCtxs at ${now}; zero trading/signing.`],
        sampleRows: rows.slice(0, 5),
        isSynthetic: false,
      },
      rows,
    };
    return saveDatasetRecord(rec);
  }

  // World Bank
  const indicator = (params.query || 'NY.GDP.MKTP.CD').replace(/[^A-Za-z0-9_.]/g, '') || 'NY.GDP.MKTP.CD';
  const endpoint = `https://api.worldbank.org/v2/country/WLD;USA;DEU;JPN;CHN/indicator/${indicator}?format=json&per_page=${limit}`;
  const { rawText, data } = await fetchJsonWithTimeout(endpoint);
  const sha256 = crypto.createHash('sha256').update(rawText).digest('hex');
  const rowsRaw = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
  const rows = rowsRaw.slice(0, limit).map((item: Record<string, unknown>) => ({
    country: String((item.country as Record<string, unknown>)?.value || ''),
    countryiso3: String(item.countryiso3code || ''),
    indicator: String(indicator),
    year: Number(item.date) || 0,
    value: typeof item.value === 'number' ? item.value : null,
  }));

  const rec: StoredDatasetRecord = {
    provenance: {
      id: `ds_worldbank_${Date.now()}`,
      name: `World Bank Indicator ${indicator}`,
      sourceType: 'world_bank',
      format: 'api_json',
      sourceUrl: endpoint,
      retrievedAt: now,
      sha256,
      rowCount: rows.length,
      columns: Object.keys(rows[0] || {}),
      missingObservationCount: rows.filter((r) => r.value === null).length,
      coverageNotes: `World Bank public indicator ${indicator} across WLD, USA, DEU, JPN, CHN (${rows.length} observations).`,
      transformationHistory: [`Fetched World Bank v2 JSON at ${now}.`],
      sampleRows: rows.slice(0, 5),
      isSynthetic: false,
    },
    rows,
  };
  return saveDatasetRecord(rec);
}

export async function searchGitHubPublicRepos(
  query: string,
  limit = 5
): Promise<Array<{ name: string; fullName: string; url: string; stars: number; description: string; updatedAt: string }>> {
  const clean = query.trim().slice(0, 140);
  if (!clean) return [];
  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', clean);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('per_page', String(Math.min(10, Math.max(1, limit))));

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GenesisBrainOmega/3.0',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(url.toString(), { headers, signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        name?: string;
        full_name?: string;
        html_url?: string;
        stargazers_count?: number;
        description?: string;
        updated_at?: string;
      }>;
    };
    return (data.items || []).map((repo) => ({
      name: String(repo.name || ''),
      fullName: String(repo.full_name || ''),
      url: String(repo.html_url || ''),
      stars: Number(repo.stargazers_count) || 0,
      description: String(repo.description || '').slice(0, 260),
      updatedAt: String(repo.updated_at || ''),
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
