import type {
  DeploymentRecord,
  InterfaceRevision,
  SourceRecord,
} from "./schema.js";

export interface InterfaceRevisionExpectation {
  interfaceId: string;
  revision: number;
  status: InterfaceRevision["status"];
  updatedAt: string;
}

export interface ReviewStore {
  ensureIndexes(): Promise<void>;
  findSourceByHash(sourceHash: string): Promise<SourceRecord | null>;
  getSource(id: string): Promise<SourceRecord | null>;
  insertSource(source: SourceRecord): Promise<boolean>;
  insertInterface(revision: InterfaceRevision): Promise<boolean>;
  getLatestInterface(interfaceId: string): Promise<InterfaceRevision | null>;
  getInterfaceRevision(
    interfaceId: string,
    revision: number,
  ): Promise<InterfaceRevision | null>;
  replaceInterface(
    expected: InterfaceRevisionExpectation,
    replacement: InterfaceRevision,
  ): Promise<boolean>;
  getDeployment(
    interfaceId: string,
    revision: number,
  ): Promise<DeploymentRecord | null>;
  listDeployments(): Promise<DeploymentRecord[]>;
  insertDeployment(deployment: DeploymentRecord): Promise<boolean>;
}
