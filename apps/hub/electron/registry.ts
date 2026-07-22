/**
 * Connector registry. Discovers connector packages from `packages/*-connector`
 * in the monorepo, loads their `ConnectorFactory`, and instantiates connectors
 * on demand. The registry knows nothing about any specific connector — it only
 * relies on the plugin API contract.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import type { Connector, ConnectorFactory } from "@assignment-hub/plugin-api";
import type { AvailableConnector } from "../src/types";

// `eval("require")` evaluates a constant string (never user input) purely to
// obtain the real Node `require`, which the Vite/Rollup bundler would otherwise
// rewrite. This lets us load connector packages by absolute path at runtime.
// The only dynamic value is the resolved package path, passed to require() below.
const runtimeRequire = eval("require") as NodeRequire;

interface LoadedFactory {
  typeId: string;
  name: string;
  source: string;
  factory: ConnectorFactory;
}

export class ConnectorRegistry {
  private factories = new Map<string, LoadedFactory>();
  private instances = new Map<string, Connector>();

  constructor(private packagesDir: string | null) {}

  /** (Re)scan the packages directory for connector packages. */
  refresh(): void {
    this.factories.clear();
    if (!this.packagesDir || !fs.existsSync(this.packagesDir)) return;

    for (const entry of fs.readdirSync(this.packagesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.endsWith("-connector")) continue;
      const pkgDir = path.join(this.packagesDir, entry.name);
      const loaded = this.tryLoad(pkgDir);
      if (loaded) this.factories.set(loaded.typeId, loaded);
    }
  }

  private tryLoad(pkgDir: string): LoadedFactory | null {
    try {
      const pkgJsonPath = path.join(pkgDir, "package.json");
      if (!fs.existsSync(pkgJsonPath)) return null;
      const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
        main?: string;
      };
      const mainRel = pkgJson.main ?? "index.js";
      const mainPath = path.join(pkgDir, mainRel);
      if (!fs.existsSync(mainPath)) {
        // The connector hasn't been built yet (no dist). Skip quietly.
        return null;
      }

      const mod = runtimeRequire(mainPath) as Record<string, unknown>;
      const factory = resolveFactory(mod);
      if (!factory) return null;

      // Instantiate once to read the connector's identity metadata.
      const probe = factory.create();
      return {
        typeId: probe.id,
        name: probe.name,
        source: pkgDir,
        factory,
      };
    } catch (err) {
      console.error(`Failed to load connector from ${pkgDir}:`, err);
      return null;
    }
  }

  available(): AvailableConnector[] {
    return [...this.factories.values()].map((f) => ({
      typeId: f.typeId,
      name: f.name,
      source: f.source,
    }));
  }

  hasType(typeId: string): boolean {
    return this.factories.has(typeId);
  }

  /** Get (creating if needed) a connector instance for a configured connector id. */
  instance(connectorId: string, typeId: string): Connector {
    const existing = this.instances.get(connectorId);
    if (existing) return existing;
    const loaded = this.factories.get(typeId);
    if (!loaded) throw new Error(`No connector registered for type "${typeId}"`);
    const created = loaded.factory.create();
    this.instances.set(connectorId, created);
    return created;
  }

  dropInstance(connectorId: string): void {
    this.instances.delete(connectorId);
  }
}

function resolveFactory(mod: Record<string, unknown>): ConnectorFactory | null {
  const candidates = [mod.factory, mod.default, mod];
  for (const candidate of candidates) {
    if (
      candidate &&
      typeof (candidate as ConnectorFactory).create === "function"
    ) {
      return candidate as ConnectorFactory;
    }
  }
  return null;
}
