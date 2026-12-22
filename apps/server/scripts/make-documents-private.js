/**
 * One-time: make resident documents uploaded before private storage private too. Moves every
 * public file in the jptl_compliance_vault folder (including files whose document was deleted)
 * to authenticated delivery, then updates the saved links.
 *
 * Deploy the API change first and back up the database. Safe to run again: it only touches
 * files and links that are still public.
 *   node scripts/make-documents-private.js             # dry run, changes nothing
 *   node scripts/make-documents-private.js --execute
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { getCloudinaryClient } from '../src/shared/config/cloudinary.js';

const FOLDER = 'jptl_compliance_vault';
const execute = process.argv.includes('--execute');

const client = getCloudinaryClient();
if (!client || !process.env.MONGO_URI) {
  console.error('Set MONGO_URI and the CLOUDINARY_* keys first.');
  process.exit(1);
}
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const reasonOf = (error) => error?.message || error?.error?.message || String(error);

async function listPublicFiles() {
  const files = [];
  for (const resourceType of ['image', 'raw', 'video']) {
    let cursor;
    do {
      const page = await client.api.resources({
        type: 'upload', resource_type: resourceType, prefix: `${FOLDER}/`, max_results: 500, ...(cursor ? { next_cursor: cursor } : {}),
      });
      files.push(...page.resources.map((file) => ({ publicId: file.public_id, resourceType })));
      cursor = page.next_cursor;
    } while (cursor);
  }
  return files;
}

await mongoose.connect(process.env.MONGO_URI);
try {
  const documents = mongoose.connection.db.collection('documents');
  const publicLink = new RegExp(`^https?://res\\.cloudinary\\.com/${cloudName}/(image|raw|video)/upload/(?:v\\d+/)?${FOLDER}/`);
  console.log(`Database: ${mongoose.connection.name} · Cloudinary: ${cloudName}`);

  const files = await listPublicFiles();
  const linked = await documents.find({ fileUrl: publicLink }).project({ fileUrl: 1 }).toArray();
  console.log(`${files.length} public file(s) and ${linked.length} saved public link(s) found.`);

  if (!execute) {
    console.log('Dry run: nothing was changed. Pass --execute to make them private.');
  } else {
    const failed = [];
    for (const { publicId, resourceType } of files) {
      try {
        await client.uploader.rename(publicId, publicId, {
          resource_type: resourceType, type: 'upload', to_type: 'authenticated', invalidate: true,
        });
      } catch (error) {
        failed.push(publicId);
        console.error(`Not moved: ${publicId}: ${reasonOf(error)}`);
      }
    }

    // The API reads the delivery type from the saved link and signs its own request.
    let updated = 0;
    for (const doc of linked) {
      const link = decodeURIComponent(doc.fileUrl);
      if (failed.some((publicId) => link.includes(`/${publicId}`))) continue;
      const result = await documents.updateOne(
        { _id: doc._id, fileUrl: doc.fileUrl },
        { $set: { fileUrl: doc.fileUrl.replace('/upload/', '/authenticated/') } },
      );
      updated += result.modifiedCount;
    }
    console.log(`Moved ${files.length - failed.length} file(s), updated ${updated} link(s), ${failed.length} failed.`);
    if (failed.length) process.exitCode = 1;
  }
} catch (error) {
  console.error('Stopped:', reasonOf(error));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
