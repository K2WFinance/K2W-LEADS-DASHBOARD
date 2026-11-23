import { MongoClient, Db } from "mongodb";

/**
 * Server-only MongoDB connection manager for K2WFINANCE Lead Dashboard.
 *
 * Implements bounded timeouts, client promise caching across hot lambdas,
 * and failure recovery.
 *
 * STRICTLY READ-ONLY:
 * Does NOT execute any createIndex, write, update, or administrative operations.
 */

interface MongoCache {
  client: MongoClient | null;
  promise: Promise<MongoClient> | null;
}

declare global {
  var _k2wDashboardMongoCache: MongoCache | undefined;
}

const cache: MongoCache = global._k2wDashboardMongoCache || {
  client: null,
  promise: null,
};

if (process.env.NODE_ENV !== "production") {
  global._k2wDashboardMongoCache = cache;
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not defined");
  }

  if (cache.client) {
    return cache.client;
  }

  if (!cache.promise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
      maxPoolSize: 10,
      minPoolSize: 1,
    });

    cache.promise = client
      .connect()
      .then((connectedClient) => {
        cache.client = connectedClient;
        return connectedClient;
      })
      .catch((err) => {
        // Clear cached promise on failure so next request can retry connecting
        cache.promise = null;
        cache.client = null;
        throw err;
      });
  }

  return cache.promise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  const dbName = process.env.MONGODB_DB_NAME || "k2wfinance_preview";
  return client.db(dbName);
}
