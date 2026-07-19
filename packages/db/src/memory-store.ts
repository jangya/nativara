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

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class MemoryReviewStore implements ReviewStore {
  readonly #sources = new Map<string, SourceRecord>();
  readonly #interfaces = new Map<string, InterfaceRevision>();
  readonly #deployments = new Map<string, DeploymentRecord>();

  public async ensureIndexes(): Promise<void> {}

  public async findSourceByHash(sourceHash: string): Promise<SourceRecord | null> {
    const source = [...this.#sources.values()].find(
      (candidate) => candidate.sourceHash === sourceHash,
    );
    return source === undefined ? null : clone(source);
  }

  public async getSource(id: string): Promise<SourceRecord | null> {
    const source = this.#sources.get(id);
    return source === undefined ? null : clone(source);
  }

  public async insertSource(source: SourceRecord): Promise<boolean> {
    const parsed = SourceRecordSchema.parse(source);
    if (
      this.#sources.has(parsed.id) ||
      (await this.findSourceByHash(parsed.sourceHash)) !== null
    ) {
      return false;
    }
    this.#sources.set(parsed.id, clone(parsed));
    return true;
  }

  public async insertInterface(revision: InterfaceRevision): Promise<boolean> {
    const parsed = InterfaceRevisionSchema.parse(revision);
    const key = this.#interfaceKey(parsed.interfaceId, parsed.revision);
    if (this.#interfaces.has(key)) {
      return false;
    }
    this.#interfaces.set(key, clone(parsed));
    return true;
  }

  public async getLatestInterface(
    interfaceId: string,
  ): Promise<InterfaceRevision | null> {
    const revisions = [...this.#interfaces.values()]
      .filter((candidate) => candidate.interfaceId === interfaceId)
      .sort((left, right) => right.revision - left.revision);
    return revisions[0] === undefined ? null : clone(revisions[0]);
  }

  public async getInterfaceRevision(
    interfaceId: string,
    revision: number,
  ): Promise<InterfaceRevision | null> {
    const record = this.#interfaces.get(this.#interfaceKey(interfaceId, revision));
    return record === undefined ? null : clone(record);
  }

  public async replaceInterface(
    expected: InterfaceRevisionExpectation,
    replacement: InterfaceRevision,
  ): Promise<boolean> {
    const parsed = InterfaceRevisionSchema.parse(replacement);
    const key = this.#interfaceKey(expected.interfaceId, expected.revision);
    const current = this.#interfaces.get(key);
    if (
      current === undefined ||
      current.status !== expected.status ||
      current.updatedAt !== expected.updatedAt
    ) {
      return false;
    }
    this.#interfaces.set(key, clone(parsed));
    return true;
  }

  public async getDeployment(
    interfaceId: string,
    revision: number,
  ): Promise<DeploymentRecord | null> {
    const deployment = this.#deployments.get(
      this.#interfaceKey(interfaceId, revision),
    );
    return deployment === undefined ? null : clone(deployment);
  }

  public async listDeployments(): Promise<DeploymentRecord[]> {
    return [...this.#deployments.values()]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map(clone);
  }

  public async insertDeployment(
    deployment: DeploymentRecord,
  ): Promise<boolean> {
    const parsed = DeploymentRecordSchema.parse(deployment);
    const key = this.#interfaceKey(parsed.interfaceId, parsed.revision);
    if (this.#deployments.has(key)) {
      return false;
    }
    this.#deployments.set(key, clone(parsed));
    return true;
  }

  #interfaceKey(interfaceId: string, revision: number): string {
    return `${interfaceId}:${revision}`;
  }
}
