import {
  type Collection,
  type Db,
  type Filter,
  MongoServerError,
} from "mongodb";

import {
  DeploymentRecordSchema,
  InterfaceRevisionSchema,
  SourceRecordSchema,
  type DeploymentRecord,
  type InterfaceRevision,
  type SourceRecord,
} from "./schema.js";
import type {
  InterfaceRevisionExpectation,
  ReviewStore,
} from "./store.js";

interface StoredRecord<T> {
  _id: string;
  record: T;
}

export interface RequiredIndex {
  collection: "sources" | "interfaceRevisions" | "deployments";
  keys: Record<string, 1 | -1>;
  unique?: boolean;
}

const requiredIndexes: RequiredIndex[] = [
  {
    collection: "sources",
    keys: { "record.sourceHash": 1 },
    unique: true,
  },
  {
    collection: "interfaceRevisions",
    keys: { "record.interfaceId": 1, "record.revision": 1 },
    unique: true,
  },
  {
    collection: "interfaceRevisions",
    keys: { "record.interfaceId": 1, "record.revision": -1 },
  },
  {
    collection: "deployments",
    keys: { "record.interfaceId": 1, "record.revision": 1 },
    unique: true,
  },
];

function duplicateKey(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11_000;
}

export class MongoReviewStore implements ReviewStore {
  public static readonly requiredIndexes = requiredIndexes;

  readonly #sources: Collection<StoredRecord<SourceRecord>>;
  readonly #interfaces: Collection<StoredRecord<InterfaceRevision>>;
  readonly #deployments: Collection<StoredRecord<DeploymentRecord>>;

  public constructor(database: Db) {
    this.#sources = database.collection("sources");
    this.#interfaces = database.collection("interfaceRevisions");
    this.#deployments = database.collection("deployments");
  }

  public async ensureIndexes(): Promise<void> {
    // Unique compound indexes make publication identity and revision identity
    // enforceable by MongoDB, not just application code.
    // Source: https://www.mongodb.com/docs/drivers/node/current/indexes/
    for (const index of MongoReviewStore.requiredIndexes) {
      const options =
        index.unique === undefined ? {} : { unique: index.unique };
      switch (index.collection) {
        case "sources":
          await this.#sources.createIndex(index.keys, options);
          break;
        case "interfaceRevisions":
          await this.#interfaces.createIndex(index.keys, options);
          break;
        case "deployments":
          await this.#deployments.createIndex(index.keys, options);
          break;
      }
    }
  }

  public async findSourceByHash(sourceHash: string): Promise<SourceRecord | null> {
    const stored = await this.#sources.findOne({
      "record.sourceHash": sourceHash,
    });
    return stored === null ? null : SourceRecordSchema.parse(stored.record);
  }

  public async getSource(id: string): Promise<SourceRecord | null> {
    const stored = await this.#sources.findOne({ _id: id });
    return stored === null ? null : SourceRecordSchema.parse(stored.record);
  }

  public async insertSource(source: SourceRecord): Promise<boolean> {
    const record = SourceRecordSchema.parse(source);
    return this.#insert(this.#sources, { _id: record.id, record });
  }

  public async insertInterface(revision: InterfaceRevision): Promise<boolean> {
    const record = InterfaceRevisionSchema.parse(revision);
    return this.#insert(this.#interfaces, {
      _id: this.#interfaceKey(record.interfaceId, record.revision),
      record,
    });
  }

  public async getLatestInterface(
    interfaceId: string,
  ): Promise<InterfaceRevision | null> {
    const stored = await this.#interfaces
      .find({ "record.interfaceId": interfaceId })
      .sort({ "record.revision": -1 })
      .limit(1)
      .next();
    return stored === null ? null : InterfaceRevisionSchema.parse(stored.record);
  }

  public async getInterfaceRevision(
    interfaceId: string,
    revision: number,
  ): Promise<InterfaceRevision | null> {
    const stored = await this.#interfaces.findOne({
      _id: this.#interfaceKey(interfaceId, revision),
    });
    return stored === null ? null : InterfaceRevisionSchema.parse(stored.record);
  }

  public async replaceInterface(
    expected: InterfaceRevisionExpectation,
    replacement: InterfaceRevision,
  ): Promise<boolean> {
    const record = InterfaceRevisionSchema.parse(replacement);
    // The status and updatedAt predicates form the compare-and-set guard.
    // Source: https://www.mongodb.com/docs/drivers/node/current/crud/update/replace/
    const filter = {
      _id: this.#interfaceKey(expected.interfaceId, expected.revision),
      "record.status": expected.status,
      "record.updatedAt": expected.updatedAt,
    } as Filter<StoredRecord<InterfaceRevision>>;
    const result = await this.#interfaces.replaceOne(filter, { record });
    return result.matchedCount === 1;
  }

  public async getDeployment(
    interfaceId: string,
    revision: number,
  ): Promise<DeploymentRecord | null> {
    const stored = await this.#deployments.findOne({
      "record.interfaceId": interfaceId,
      "record.revision": revision,
    });
    return stored === null ? null : DeploymentRecordSchema.parse(stored.record);
  }

  public async listDeployments(): Promise<DeploymentRecord[]> {
    const deployments = await this.#deployments
      .find({})
      .sort({ "record.createdAt": -1 })
      .toArray();
    return deployments.map((deployment) =>
      DeploymentRecordSchema.parse(deployment.record),
    );
  }

  public async insertDeployment(
    deployment: DeploymentRecord,
  ): Promise<boolean> {
    const record = DeploymentRecordSchema.parse(deployment);
    return this.#insert(this.#deployments, {
      _id: record.deploymentId,
      record,
    });
  }

  async #insert<T>(
    collection: Collection<StoredRecord<T>>,
    value: StoredRecord<T>,
  ): Promise<boolean> {
    try {
      await collection.insertOne(value);
      return true;
    } catch (error) {
      if (duplicateKey(error)) {
        return false;
      }
      throw error;
    }
  }

  #interfaceKey(interfaceId: string, revision: number): string {
    return `${interfaceId}:r${revision}`;
  }
}
