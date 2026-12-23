import { MongoClient, type Db, type Document } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var _levrounMongoClient: MongoClient | undefined;
  // eslint-disable-next-line no-var
  var _levrounMongoPromise: Promise<MongoClient> | undefined;
}

export function isMongoEnabled(): boolean {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim());
}

export async function getMongoDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }

  if (globalThis._levrounMongoClient) {
    return globalThis._levrounMongoClient.db("levroun_saleshub");
  }

  if (!globalThis._levrounMongoPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis._levrounMongoPromise = client.connect().then((connected) => {
      globalThis._levrounMongoClient = connected;
      return connected;
    });
  }

  const connected = await globalThis._levrounMongoPromise;
  return connected.db("levroun_saleshub");
}

export async function mongoReadCollection<T>(collectionName: string): Promise<T[]> {
  const db = await getMongoDb();
  const docs = await db.collection(collectionName).find({}).toArray();
  return docs as unknown as T[];
}

export async function mongoInsertOne(
  collectionName: string,
  doc: Record<string, unknown> & { _id: string }
): Promise<void> {
  const db = await getMongoDb();
  await db.collection(collectionName).replaceOne(
    { _id: doc._id } as unknown as Document,
    doc as unknown as Document,
    { upsert: true }
  );
}

export async function mongoFindById<T>(
  collectionName: string,
  id: string
): Promise<T | null> {
  const db = await getMongoDb();
  const doc = await db.collection(collectionName).findOne({ _id: id } as unknown as Document);
  return (doc as unknown as T) ?? null;
}

export async function mongoUpdateById<T>(
  collectionName: string,
  id: string,
  patch: Record<string, unknown>
): Promise<T | null> {
  const db = await getMongoDb();
  const res = await db.collection(collectionName).findOneAndUpdate(
    { _id: id } as unknown as Document,
    { $set: { ...patch, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return (res as unknown as T) ?? null;
}

export async function mongoDeleteById(
  collectionName: string,
  id: string
): Promise<boolean> {
  const db = await getMongoDb();
  const res = await db.collection(collectionName).deleteOne({ _id: id } as unknown as Document);
  return res.deletedCount > 0;
}

export async function mongoReplaceAll(
  collectionName: string,
  rows: Record<string, unknown>[]
): Promise<void> {
  const db = await getMongoDb();
  const col = db.collection(collectionName);
  await col.deleteMany({});
  if (rows.length > 0) {
    await col.insertMany(rows as unknown as Document[]);
  }
}
