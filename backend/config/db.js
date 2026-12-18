const { Pool, types } = require("pg");

// bigint (COUNT, ids) -> JS number, DATE -> plain 'YYYY-MM-DD' string (same behaviour as the old MySQL setup)
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1082, (v) => v);

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add your Supabase connection string to the environment.");
}

// Supabase needs SSL. Remove any sslmode= from the URL so the ssl option below is used.
const connectionString = (process.env.DATABASE_URL || "")
  .replace(/([?&])sslmode=[^&]*&?/i, "$1")
  .replace(/[?&]$/, "");

const pool = new Pool({
  connectionString,
  ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
  max: Number(process.env.DB_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

// "Today" and NOW() follow the clinic's local time (Dire Dawa, UTC+3)
const TIMEZONE = process.env.DB_TIMEZONE || "Africa/Addis_Ababa";
const SET_TZ = `SET TIME ZONE '${TIMEZONE.replace(/'/g, "")}'`;
const tzReady = new WeakSet();
// Set the session time zone once per physical connection, before it is first used
async function ready(client) {
  if (!tzReady.has(client)) {
    await client.query(SET_TZ);
    tzReady.add(client);
  }
  return client;
}
async function poolQuery(text, values) {
  const client = await ready(await pool.connect());
  try {
    return await client.query(text, values);
  } finally {
    client.release();
  }
}
pool.on("error", (err) => console.error("Unexpected database error:", err.message));

// ---------------------------------------------------------------------
// Tiny compatibility layer so controllers can keep the mysql2 style:
//   const [rows]   = await q.query("SELECT ... WHERE id = ?", [id])
//   const [result] = await q.query("INSERT ...")   -> result.insertId / insertIds / affectedRows
//   "IN (?)" with an array, and "VALUES ?" with an array of rows
// ---------------------------------------------------------------------
const NO_ID_TABLES = new Set(["lab_results", "prescription_items"]); // no `id` to return

function translate(sql, params = []) {
  const values = [];
  const bind = (x) => {
    values.push(x === undefined ? null : x);
    return "$" + values.length;
  };
  let text = "";
  let inStr = false;
  let k = 0;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") { inStr = !inStr; text += ch; continue; }
    if (ch === "?" && !inStr) {
      const v = params[k++];
      if (Array.isArray(v)) {
        if (v.length && Array.isArray(v[0]) && /VALUES\s*$/i.test(text)) {
          text += v.map((row) => "(" + row.map(bind).join(",") + ")").join(",");
        } else if (v.length === 0) {
          text += "NULL";
        } else {
          text += v.map(bind).join(",");
        }
      } else {
        text += bind(v);
      }
      continue;
    }
    text += ch;
  }

  // MySQL LIKE is case-insensitive; in Postgres that is ILIKE (string literals are left alone)
  text = text
    .split(/('(?:[^']|'')*')/)
    .map((part, i) => (i % 2 ? part : part.replace(/\bLIKE\b/gi, "ILIKE")))
    .join("");

  return { text, values };
}

async function run(executor, sql, params) {
  let { text, values } = translate(sql, params);
  const ins = /^\s*INSERT\s+INTO\s+([a-z_]\w*)/i.exec(text);
  if (ins && !/\bRETURNING\b/i.test(text) && !NO_ID_TABLES.has(ins[1].toLowerCase())) {
    text += " RETURNING id";
  }
  try {
    const res = await executor.query(text, values);
    if (res.command === "SELECT") return [res.rows, res.fields];
    const rows = res.rows || [];
    return [
      {
        affectedRows: res.rowCount,
        insertId: rows.length ? rows[0].id : undefined,
        insertIds: rows.map((r) => r.id),
      },
      undefined,
    ];
  } catch (err) {
    err.sql = text;
    throw err;
  }
}

const promiseApi = {
  query: (sql, params) => run({ query: poolQuery }, sql, params),
  async getConnection() {
    const client = await ready(await pool.connect());
    return {
      query: (sql, params) => run(client, sql, params),
      beginTransaction: () => client.query("BEGIN"),
      commit: () => client.query("COMMIT"),
      rollback: () => client.query("ROLLBACK"),
      release: () => client.release(),
    };
  },
};

const db = {
  pool,
  promise: () => promiseApi,
  // supports both  db.query(sql, params, callback)  and  await db.query(sql, params)
  query(sql, params, cb) {
    if (typeof params === "function") { cb = params; params = []; }
    const p = run({ query: poolQuery }, sql, params);
    if (!cb) return p;
    p.then(([rows, fields]) => cb(null, rows, fields), (err) => cb(err));
  },
  // `must_change_password` may be boolean or 0/1 depending on how the table was created
  flagIsBoolean: true,
  flag(v) { return db.flagIsBoolean ? !!v : v ? 1 : 0; },
};

pool
  .query(
    `SELECT data_type FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'must_change_password'`,
  )
  .then((r) => { db.flagIsBoolean = !r.rows.length || r.rows[0].data_type === "boolean"; })
  .catch(() => {});

pool
  .query("SELECT 1")
  .then(() => console.log("PostgreSQL (Supabase) connected successfully"))
  .catch((err) => console.error("Database connection failed:", err.message));

module.exports = db;
