#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SOURCES_PATH = resolve(SCRIPT_DIR, '../knowledge/farm-pilot/sources.json');
const PASSAGES_PATH = resolve(SCRIPT_DIR, '../knowledge/farm-pilot/passages.jsonl');
const MAX_CHUNK_CHARS = 1800; // Safe character cap approximation, not a tokenizer.
const MODEL = 'embeddinggemma-2';
const EMBEDDINGS_URL = 'https://api.sarvam.ai/v2/embeddings';
const DIMENSIONS = 768;
const DOCUMENT_PREFIX = 'title: none | text: ';
const QUERY_PREFIX = 'task: search result | query: ';
const REVIEW_STATES = new Set(['pending_agronomist_review', 'approved', 'rejected']);

export function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function validateEmbedding(vector) {
  if (!Array.isArray(vector) || vector.length !== DIMENSIONS) {
    throw new Error(`Embedding must contain exactly ${DIMENSIONS} values`);
  }
  if (vector.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error('Embedding contains a non-finite or non-numeric value');
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (Math.abs(norm - 1) > 0.03) {
    throw new Error(`Embedding is not unit-normalized (norm=${norm.toFixed(4)})`);
  }
  return true;
}

function sentences(text) {
  return text.split(/(?<=[.!?])\s+/u).map((part) => part.trim()).filter(Boolean);
}

export function splitTextIntoChunks(text, maxChars = MAX_CHUNK_CHARS) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Passage content must not be empty');
  if (!Number.isInteger(maxChars) || maxChars < 200) throw new Error('maxChars must be an integer of at least 200');
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/u).map((part) => part.trim()).filter(Boolean);
  const units = paragraphs.flatMap(sentences);
  const chunks = [];
  let current = '';
  for (const unit of units) {
    if (unit.length > maxChars) throw new Error(`A sentence exceeds the max chunk size (${unit.length} > ${maxChars})`);
    const candidate = current ? `${current} ${unit}` : unit;
    if (candidate.length > maxChars && current) {
      chunks.push(current);
      current = unit;
    } else current = candidate;
  }
  if (current) chunks.push(current);
  return chunks;
}

function requireString(value, field, errors) {
  if (typeof value !== 'string' || !value.trim()) errors.push(`${field} must be a non-empty string`);
}
function requireStringArray(value, field, errors) {
  if (!Array.isArray(value) || !value.length || value.some((item) => typeof item !== 'string' || !item.trim())) {
    errors.push(`${field} must be a non-empty string array`);
  }
}

export function buildChunks(passages, sources, { maxChars = MAX_CHUNK_CHARS } = {}) {
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const hashes = new Set();
  const chunks = [];
  const errors = [];
  const duplicates = [];

  for (const [index, passage] of passages.entries()) {
    const label = `passage[${index}]`;
    for (const field of ['id', 'title', 'content', 'source_id', 'language', 'review_status']) {
      requireString(passage[field], `${label}.${field}`, errors);
    }
    for (const field of ['crops', 'topics', 'regions', 'crop_stages', 'safety_tags']) {
      requireStringArray(passage[field], `${label}.${field}`, errors);
    }
    if (!sourceMap.has(passage.source_id)) errors.push(`${label} has unknown source_id: ${passage.source_id}`);
    if (passage.review_status && !REVIEW_STATES.has(passage.review_status)) {
      errors.push(`${label}.review_status must be pending_agronomist_review, approved, or rejected`);
    }
    if (!/^[a-z0-9][a-z0-9-]*$/u.test(passage.id ?? '')) errors.push(`${label}.id must be lowercase alphanumeric with hyphens`);
    if (typeof passage.content !== 'string' || !passage.content.trim()) continue;

    let parts;
    try { parts = splitTextIntoChunks(passage.content, maxChars); }
    catch (error) {
      errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    parts.forEach((content, partIndex) => {
      const contentHash = sha256(content.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim());
      if (hashes.has(contentHash)) {
        duplicates.push({ passage_id: passage.id, chunk_index: partIndex + 1, content_hash: contentHash });
        return;
      }
      hashes.add(contentHash);
      const source = sourceMap.get(passage.source_id);
      chunks.push({
        chunk_id: `${passage.id}-${String(partIndex + 1).padStart(2, '0')}`,
        passage_id: passage.id,
        title: passage.title,
        content,
        content_hash: contentHash,
        approximate_tokens: Math.ceil(content.length / 4),
        source_id: passage.source_id,
        source_name: source?.publisher ?? null,
        source_title: source?.title ?? null,
        source_url: source?.url ?? null,
        source_region: source?.source_region ?? [],
        source_review_note: source?.review_note ?? null,
        crops: passage.crops,
        topics: passage.topics,
        language: passage.language,
        regions: passage.regions,
        crop_stages: passage.crop_stages,
        review_status: passage.review_status,
        safety_tags: passage.safety_tags,
      });
    });
  }
  if (duplicates.length) errors.push(`${duplicates.length} duplicate content chunk(s) found`);
  return { chunks, errors, duplicates };
}

export async function loadCorpus({ sourcesPath = SOURCES_PATH, passagesPath = PASSAGES_PATH } = {}) {
  const [sourceText, passageText] = await Promise.all([
    readFile(sourcesPath, 'utf8'), readFile(passagesPath, 'utf8'),
  ]);
  const manifest = JSON.parse(sourceText);
  if (!Array.isArray(manifest.sources) || !manifest.sources.length) throw new Error('sources.json must contain a non-empty sources array');
  const sourceIds = new Set();
  manifest.sources.forEach((source, index) => {
    for (const field of ['id', 'publisher', 'title', 'url', 'source_type', 'reuse_status']) {
      const errors = [];
      requireString(source[field], `sources[${index}].${field}`, errors);
      if (errors.length) throw new Error(errors.join('; '));
    }
    if (!/^https:\/\//u.test(source.url)) throw new Error(`Source ${source.id} must use HTTPS`);
    if (sourceIds.has(source.id)) throw new Error(`Duplicate source id: ${source.id}`);
    sourceIds.add(source.id);
  });
  const passages = passageText.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean)
    .map((line, index) => {
      try { return JSON.parse(line); }
      catch (error) { throw new Error(`Invalid JSON on passages.jsonl line ${index + 1}: ${error instanceof Error ? error.message : String(error)}`); }
    });
  if (!passages.length) throw new Error('passages.jsonl contains no passages');
  return { manifest, sources: manifest.sources, passages };
}

async function embedChunks(chunks, apiKey) {
  const output = [];
  const batchSize = 24;
  for (let offset = 0; offset < chunks.length; offset += batchSize) {
    const batch = chunks.slice(offset, offset + batchSize);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(EMBEDDINGS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-subscription-key': apiKey },
        body: JSON.stringify({ model: MODEL, input: batch.map((chunk) => `${DOCUMENT_PREFIX}${chunk.content}`) }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Sarvam embeddings API returned HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
      const payload = await response.json();
      if (!Array.isArray(payload?.data) || payload.data.length !== batch.length) {
        throw new Error('Sarvam embeddings response did not contain one vector per chunk');
      }
      const ordered = [...payload.data].sort((a, b) => a.index - b.index);
      ordered.forEach((item, index) => {
        if (item.index !== index) throw new Error('Sarvam embeddings response has missing or out-of-order indexes');
        validateEmbedding(item.embedding);
        output.push({ ...batch[index], embedding_model: MODEL, embedding: item.embedding });
      });
    } finally { clearTimeout(timeout); }
  }
  return output;
}

async function main() {
  const args = process.argv.slice(2);
  const embed = args.includes('--embed');
  const provisional = args.includes('--provisional');
  const uploadProvisional = args.includes('--upload-provisional');
  const outputIndex = args.indexOf('--output');
  const output = outputIndex >= 0 ? args[outputIndex + 1] : null;
  const knownFlags = ['--embed', '--provisional', '--upload-provisional', '--output'];
  const unknown = args.filter((arg, index) => !knownFlags.includes(arg) && !(index > 0 && args[index - 1] === '--output'));
  if (uploadProvisional && (!embed || !provisional)) {
    throw new Error('--upload-provisional requires both --embed and --provisional');
  }
  if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(', ')}`);
  if (outputIndex >= 0 && !output) throw new Error('--output requires a file path');

  const corpus = await loadCorpus();
  const result = buildChunks(corpus.passages, corpus.sources);
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  const approved = result.chunks.filter((chunk) => chunk.review_status === 'approved');
  const pending = result.chunks.filter((chunk) => chunk.review_status === 'pending_agronomist_review');
  const selected = provisional ? pending : approved;
  const summary = {
    mode: uploadProvisional ? 'provisional_embedding_and_gateway_upload' : embed ? 'embedding_preview_no_database_writes' : 'dry_run',
    sources: corpus.sources.length,
    passages: corpus.passages.length,
    chunks: result.chunks.length,
    pending_review_chunks: pending.length,
    selected_for_embedding: provisional ? 'pending_agronomist_review' : 'approved',
    approved_chunks: approved.length,
    rejected_chunks: result.chunks.filter((chunk) => chunk.review_status === 'rejected').length,
    duplicates: result.duplicates.length,
    approximate_tokens: result.chunks.reduce((total, chunk) => total + chunk.approximate_tokens, 0),
  };
  if (!embed) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return;
  }
  if (!selected.length) throw new Error(provisional
    ? 'No pending passages are available for provisional embedding.'
    : 'No passages approved for embedding. Complete agronomist review first.');
  if (!output && !uploadProvisional) throw new Error('--output <path> is required for an embedding preview');
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) throw new Error('SARVAM_API_KEY is missing from the environment');
  const embedded = await embedChunks(selected, apiKey);

  let destination = null;
  if (output) {
    destination = resolve(process.cwd(), output);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, `${embedded.map((item) => JSON.stringify(item)).join('\n')}\n`, 'utf8');
  }

  let gatewayUpload = null;
  if (uploadProvisional) {
    const gatewayUrl = process.env.RAG_GATEWAY_URL;
    const gatewayToken = process.env.RAG_GATEWAY_TOKEN;
    if (!gatewayUrl || !gatewayToken) {
      throw new Error('RAG_GATEWAY_URL and RAG_GATEWAY_TOKEN must be set in the local environment');
    }
    const gateway = new URL(gatewayUrl);
    if (gateway.protocol !== 'https:') throw new Error('RAG_GATEWAY_URL must use HTTPS');
    const uploaded = [];
    for (let offset = 0; offset < embedded.length; offset += 20) {
      const batch = embedded.slice(offset, offset + 20).map((item) => ({
        chunk_id: item.chunk_id,
        content_hash: item.content_hash,
        embedding_model: item.embedding_model,
        embedding: item.embedding,
        embedded_at: new Date().toISOString(),
      }));
      const response = await fetch(gateway.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-farm-pilot-token': gatewayToken,
        },
        body: JSON.stringify({ action: 'store_provisional_embeddings', embeddings: batch }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new Error(`RAG gateway upload failed with HTTP ${response.status}: ${detail}`);
      }
      const payload = await response.json();
      if (payload?.success !== true) throw new Error('RAG gateway did not confirm the embedding batch');
      uploaded.push(payload.result);
    }
    gatewayUpload = uploaded;
  }

  process.stdout.write(`${JSON.stringify({
    ...summary,
    embedded_chunks: embedded.length,
    output: destination,
    database_writes: uploadProvisional,
    gateway_upload: gatewayUpload,
    review_status_preserved: provisional ? 'pending_agronomist_review' : 'approved',
    publication_status: provisional ? 'provisional' : 'published',
  }, null, 2)}\n`);
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (direct) main().catch((error) => {
  process.stderr.write(`Ingestion failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});

export { DOCUMENT_PREFIX, QUERY_PREFIX, DIMENSIONS as EMBEDDING_DIMENSIONS, MODEL as EMBEDDING_MODEL };
