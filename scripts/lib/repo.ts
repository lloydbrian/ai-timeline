/** Reading and writing the repository's data files, for scripts and tests (Node only). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as z from 'zod';
import {
  ChainsFile,
  ConnectionsFile,
  ReleaseFile,
  FiguresFile,
  MilestonesFile,
  PublishedIdsFile,
  SourcesFile,
  TaxonomyFile,
  type ChainsData,
  type Dataset,
  type Figures,
  type Release,
} from '../../src/lib/schema.ts';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const FILES = {
  milestones: 'data/milestones.json',
  connections: 'data/connections.json',
  taxonomy: 'data/taxonomy.json',
  sources: 'data/sources.json',
  published: 'data/published-ids.json',
  chains: 'data/generated/chains.json',
  figures: 'data/generated/figures.json',
  release: 'data/generated/release.json',
  lanes: 'packages/tokens/generated/lanes.css',
  seedEvidence: 'tests/fixtures/design-phase-evidence.json',
  rejected: 'tests/fixtures/rejected-18.json',
  seedGraph: 'tests/fixtures/seed-graph.json',
  referenceChains: 'tests/fixtures/reference-chains.json',
} as const;

export function readText(path: string, root = ROOT): string {
  return readFileSync(join(root, path), 'utf8');
}

export function readJson(path: string, root = ROOT): unknown {
  const text = readText(path, root);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${(error as Error).message}`);
  }
}

/** The one JSON layout every file in the repository uses: two spaces, a final newline. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n';
}

export function writeText(path: string, text: string, root = ROOT): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}

export function exists(path: string, root = ROOT): boolean {
  return existsSync(join(root, path));
}

export function parseFile<T extends z.ZodType>(schema: T, path: string, root = ROOT): z.infer<T> {
  const result = schema.safeParse(readJson(path, root));
  if (!result.success) throw new Error(`${path} does not match its schema:\n${z.prettifyError(result.error)}`);
  return result.data;
}

export function loadDataset(root = ROOT): Dataset {
  return {
    milestones: parseFile(MilestonesFile, FILES.milestones, root).milestones,
    connections: parseFile(ConnectionsFile, FILES.connections, root).connections,
    taxonomy: parseFile(TaxonomyFile, FILES.taxonomy, root),
    sources: parseFile(SourcesFile, FILES.sources, root),
    published: parseFile(PublishedIdsFile, FILES.published, root),
  };
}

export function loadChains(root = ROOT): ChainsData {
  return parseFile(ChainsFile, FILES.chains, root);
}

export function loadFigures(root = ROOT): Figures {
  return parseFile(FiguresFile, FILES.figures, root);
}

export function loadRelease(root = ROOT): Release {
  return parseFile(ReleaseFile, FILES.release, root);
}

/** The chain numbers given out so far (ADR-007): the current chains.json, or none before the first build. */
export function loadPreviousChains(root = ROOT): ChainsData['chains'] {
  return exists(FILES.chains, root) ? loadChains(root).chains : [];
}
