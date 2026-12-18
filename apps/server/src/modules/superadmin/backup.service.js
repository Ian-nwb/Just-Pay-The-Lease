import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { getMaintenanceState } from '../../shared/services/systemState.service.js';
import { csvRow } from '../../shared/utils/csv.js';
import { LandError as RequestError, choice } from '../landlord/land/landInput.js';
import { auditSystem } from './platform.service.js';

/*
 * A backup is gzipped text with one JSON value per line: a header, then { c: collection, d: record }
 * for every record, then { end: total }. Records use MongoDB Extended JSON, so ids and dates survive.
 */
const FORMAT = 'jptl-backup';
const VERSION = 1;
const BATCH = 500;
const MAX_UNPACKED = 2 * 1024 ** 3;
const COLLECTION_NAME = /^[a-z][a-z0-9_]*$/;
const { EJSON } = mongoose.mongo.BSON;
const pack = (value) => EJSON.stringify(value, { relaxed: false });
const badFile = (message) => new RequestError(message);

const modelFor = (collection) => Object.values(mongoose.models).find((model) => model.collection.name === collection);

async function collectionNames() {
  const found = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
  return found.map(({ name }) => name).filter((name) => COLLECTION_NAME.test(name) && !name.startsWith('system')).sort();
}

export async function listTables() {
  const names = await collectionNames();
  const counts = await Promise.all(names.map((name) => mongoose.connection.db.collection(name).countDocuments()));
  return names.map((name, i) => ({ name, label: modelFor(name)?.modelName || name, count: counts[i], csv: Boolean(modelFor(name)) }));
}

async function* backupLines() {
  yield `${JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString() })}\n`;
  let total = 0;
  for (const name of await collectionNames()) {
    for await (const record of mongoose.connection.db.collection(name).find().batchSize(BATCH)) {
      total += 1;
      yield `${pack({ c: name, d: record })}\n`;
    }
  }
  yield `${JSON.stringify({ end: total })}\n`;
}

export async function sendBackup(res, actor, ip) {
  await auditSystem(actor, 'DATA_EXPORTED', 'Full backup', ip);
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Content-Disposition', `attachment; filename="jptl-backup-${new Date().toISOString().slice(0, 10)}.jsonl.gz"`);
  // A failure half way closes the connection, so the browser reports a failed download.
  await pipeline(Readable.from(backupLines()), zlib.createGzip(), res).catch((error) => console.error('Backup stopped:', error.message));
}

/** One table as a spreadsheet. Fields the models hide (passwords, 2FA secrets) are left out. */
export async function sendCsv(res, actor, name, ip) {
  const model = COLLECTION_NAME.test(name) && modelFor(name);
  if (!model) throw new RequestError('Table not found.', 404);
  const visible = Object.entries(model.schema.paths).filter(([path, type]) => path !== '__v' && type.options.select !== false);
  const columns = [...new Set(visible.map(([path]) => path.split('.')[0]))];
  await auditSystem(actor, 'DATA_EXPORTED', `${model.modelName} as CSV`, ip);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.write(`\uFEFF${csvRow(columns)}`); // the mark makes Excel read it as UTF-8
  try {
    for await (const record of model.find().lean().cursor({ batchSize: BATCH })) {
      if (!res.write(csvRow(columns.map((column) => record[column])))) await Promise.race([once(res, 'drain'), once(res, 'close')]);
      if (res.destroyed) return;
    }
    res.end();
  } catch (error) {
    console.error('CSV export stopped:', error.message);
    res.destroy();
  }
}

async function* readLines(buffer) {
  const gunzip = zlib.createGunzip();
  Readable.from([buffer]).pipe(gunzip);
  const decoder = new StringDecoder('utf8');
  let size = 0;
  let rest = '';
  try {
    for await (const chunk of gunzip) {
      size += chunk.length;
      if (size > MAX_UNPACKED) throw badFile('This backup is too large to restore here. Use mongorestore instead.');
      const lines = (rest + decoder.write(chunk)).split('\n');
      rest = lines.pop();
      yield* lines;
    }
  } catch (error) {
    throw error.statusCode ? error : badFile('This isn’t a JPTL backup, or the file is damaged.');
  }
  if (rest) yield rest;
}

/** Yields { name, records } in batches, and fails unless the file is complete. */
async function* readBackup(buffer) {
  let header; let end; let total = 0; let batch = { name: null, records: [] };
  for await (const line of readLines(buffer)) {
    let entry;
    try { entry = EJSON.parse(line, { relaxed: false }); } catch { throw badFile('This isn’t a JPTL backup, or the file is damaged.'); }
    if (!header) {
      header = entry;
      if (header?.format !== FORMAT) throw badFile('This isn’t a JPTL backup.');
      if (Number(header.version) !== VERSION) throw badFile('This backup was made by a different version of JPTL.');
    } else if (entry?.end !== undefined) {
      end = Number(entry.end);
    } else {
      if (end !== undefined || typeof entry?.c !== 'string' || !COLLECTION_NAME.test(entry.c) || entry.c.startsWith('system') || !(entry.d?._id instanceof mongoose.Types.ObjectId)) {
        throw badFile('This backup contains a record that can’t be read.');
      }
      total += 1;
      if (batch.name !== entry.c || batch.records.length >= BATCH) {
        if (batch.name) yield batch;
        batch = { name: entry.c, records: [] };
      }
      batch.records.push(entry.d);
    }
  }
  if (end !== total) throw badFile('This backup is incomplete. Download it again.');
  if (batch.name) yield batch;
}

/** Sort a batch into new, changed and unchanged records. */
async function compare({ name, records }, actor) {
  // The signed-in account and the maintenance switch stay as they are, so a restore can't lock its user out.
  const keep = (record) => (name === 'users' && String(record._id) === String(actor)) || (name === 'systemsettings' && record.key === 'maintenance_mode');
  const candidates = records.filter((record) => !keep(record));
  const current = await mongoose.connection.db.collection(name).find({ _id: { $in: candidates.map((record) => record._id) } }).toArray();
  const byId = new Map(current.map((record) => [String(record._id), pack(record)]));
  const isNew = (record) => !byId.has(String(record._id));
  return {
    added: candidates.filter(isNew),
    changed: candidates.filter((record) => !isNew(record) && byId.get(String(record._id)) !== pack(record)),
  };
}

async function write(name, operations) {
  if (!operations.length) return { written: 0, conflicts: 0 };
  try {
    await mongoose.connection.db.collection(name).bulkWrite(operations, { ordered: false });
    return { written: operations.length, conflicts: 0 };
  } catch (error) {
    const errors = [error.writeErrors || []].flat();
    if (!errors.length || errors.some(({ code }) => code !== 11000)) throw error;
    return { written: operations.length - errors.length, conflicts: errors.length };
  }
}

/**
 * Read a backup and, unless `preview` is set, restore it. Nothing is ever deleted.
 * mode 'add' only adds missing records; 'overwrite' also puts changed records back as they were.
 */
export async function restoreBackup(actor, file, body = {}, { preview = false, ip = '' } = {}) {
  if (!file) throw new RequestError('Choose a backup file.');
  const mode = choice(body.mode, 'restore option', ['add', 'overwrite'], 'add');
  if (!preview && mode === 'overwrite' && !(await getMaintenanceState()).enabled) {
    throw new RequestError('Turn on maintenance mode first, so nobody changes records while they’re being replaced.', 409);
  }
  const tables = new Map();
  const tally = (name) => tables.get(name) || tables.set(name, { name, label: modelFor(name)?.modelName || name, total: 0, added: 0, changed: 0, conflicts: 0 }).get(name);
  // Read to the end before the first write, so a damaged file changes nothing.
  if (!preview) for await (const batch of readBackup(file.buffer)) void batch;
  if (!preview) await auditSystem(actor, 'DATA_IMPORT_STARTED', `${mode === 'add' ? 'Add missing' : 'Add and overwrite'}: ${file.originalname}`, ip);

  for await (const batch of readBackup(file.buffer)) {
    const table = tally(batch.name);
    const { added, changed } = await compare(batch, actor);
    table.total += batch.records.length;
    if (preview) {
      table.added += added.length;
      table.changed += changed.length;
      continue;
    }
    const inserts = await write(batch.name, added.map((document) => ({ insertOne: { document } })));
    const overwrite = mode === 'overwrite' && batch.name !== 'auditlogs'; // history is never rewritten
    const updates = await write(batch.name, overwrite ? changed.map((record) => ({ replaceOne: { filter: { _id: record._id }, replacement: record } })) : []);
    table.added += inserts.written;
    table.changed += updates.written;
    table.conflicts += inserts.conflicts + updates.conflicts;
  }
  const result = [...tables.values()];
  const sum = (key) => result.reduce((total, table) => total + table[key], 0);
  if (!preview) await auditSystem(actor, 'DATA_IMPORTED', `${sum('added')} added, ${sum('changed')} overwritten, ${sum('conflicts')} skipped`, ip);
  return { tables: result, added: sum('added'), changed: sum('changed'), conflicts: sum('conflicts') };
}
