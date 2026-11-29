import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const schemaRoot = new URL("../base44/entities/", import.meta.url);
const schemas = new Map(readdirSync(schemaRoot).filter((name) => name.endsWith(".jsonc")).map((name) => {
  const schema = JSON.parse(readFileSync(new URL(name, schemaRoot), "utf8"));
  return [schema.name, schema];
}));

function matches(row, query = {}) {
  return Object.entries(query).every(([key, condition]) => {
    const value = row[key];
    if (condition === null || typeof condition !== "object" || Array.isArray(condition)) return value === condition;
    return Object.entries(condition).every(([op, test]) => {
      switch (op) {
        case "$in": return test.includes(value);
        case "$ne": return value !== test;
        case "$gte": return value >= test;
        case "$lte": return value <= test;
        case "$regex": return String(value ?? "").toLowerCase().includes(String(test).toLowerCase());
        default: throw new Error(`Unsupported filter ${op}`);
      }
    });
  });
}

export function openStore(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "social-dojo.sqlite"));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS records (entity TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(entity,id));`);
  const scan = db.prepare("SELECT value FROM records WHERE entity = ?");
  const lookup = db.prepare("SELECT value FROM records WHERE entity = ? AND id = ?");
  const put = db.prepare("INSERT OR REPLACE INTO records (entity,id,value) VALUES (?,?,?)");
  const remove = db.prepare("DELETE FROM records WHERE entity = ? AND id = ?");

  function transaction(run) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function entity(name) {
    const schema = schemas.get(name);
    if (!schema) throw Object.assign(new Error("Unknown entity"), { status: 404 });
    const all = (query) => scan.all(name).map(({ value }) => JSON.parse(value)).filter((row) => matches(row, query));
    const get = (id) => {
      const row = lookup.get(name, id);
      if (!row) throw Object.assign(new Error("Record not found"), { status: 404 });
      return JSON.parse(row.value);
    };
    const save = (row) => {
      put.run(name, row.id, JSON.stringify(row));
      return row;
    };
    const create = (input) => {
      const defaults = Object.fromEntries(Object.entries(schema.properties || {})
        .filter(([, property]) => property.default !== undefined).map(([field, property]) => [field, property.default]));
      const now = new Date().toISOString();
      return save({ ...defaults, ...input, id: randomUUID(), created_date: now, updated_date: now });
    };
    const update = (id, input) => {
      const row = get(id);
      return save({ ...row, ...input, id, created_date: row.created_date, updated_date: new Date().toISOString() });
    };
    const read = (query, sortOrOptions, limit, skip = 0) => {
      const options = sortOrOptions && typeof sortOrOptions === "object" ? sortOrOptions : null;
      const sort = options?.sort ?? (typeof sortOrOptions === "string" ? sortOrOptions : "-created_date");
      const descending = sort.startsWith("-");
      const field = descending ? sort.slice(1) : sort;
      const rows = all(query).sort((a, b) => {
        const left = a[field] ?? "";
        const right = b[field] ?? "";
        return (left > right ? 1 : left < right ? -1 : a.id.localeCompare(b.id)) * (descending ? -1 : 1);
      });
      if (!options) return rows.slice(skip, limit ? skip + limit : undefined);
      const offset = Math.max(0, Number(options.cursor) || 0);
      const next = offset + (Number(options.limit) || 100);
      return { items: rows.slice(offset, next), has_more: next < rows.length, next_cursor: next < rows.length ? String(next) : null };
    };
    return {
      list: (...args) => read(undefined, ...args),
      filter: read,
      get, create, update,
      delete: (id) => ({ deleted: Boolean(remove.run(name, id).changes) }),
      bulkCreate: (rows) => transaction(() => rows.map(create)),
      deleteMany: (query) => transaction(() => {
        const rows = all(query);
        for (const row of rows) remove.run(name, row.id);
        return { deleted_count: rows.length };
      }),
      updateMany: (query, patch) => transaction(() => {
        const rows = all(query);
        for (const row of rows) update(row.id, patch.$set);
        return { updated_count: rows.length };
      }),
      count: (query) => all(query).length,
      aggregate: ({ query, groupBy, sum = [] }) => {
        const groups = new Map();
        for (const row of all(query)) {
          const key = row[groupBy] ?? "";
          const group = groups.get(key) ?? { [groupBy]: key, _id: key, count: 0 };
          group.count += 1;
          for (const field of sum) group[field] = (group[field] || 0) + (Number(row[field]) || 0);
          groups.set(key, group);
        }
        return { rows: [...groups.values()] };
      },
    };
  }

  return { entities: new Proxy({}, { get: (_, name) => entity(name) }), close: () => db.close() };
}
