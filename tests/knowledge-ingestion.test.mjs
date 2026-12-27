import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadCorpus, buildChunks, splitTextIntoChunks, validateEmbedding,
  EMBEDDING_DIMENSIONS, DOCUMENT_PREFIX, QUERY_PREFIX,
} from '../scripts/ingest-farm-pilot-knowledge.mjs';

function unitVector() {
  const vector = Array(EMBEDDING_DIMENSIONS).fill(0);
  vector[0] = 1;
  return vector;
}

test('loads a multi-domain, multi-crop corpus', async () => {
  const corpus = await loadCorpus();
  assert.ok(corpus.sources.length >= 8);
  assert.ok(corpus.passages.length >= 8);
  const crops = new Set(corpus.passages.flatMap((passage) => passage.crops));
  const topics = new Set(corpus.passages.flatMap((passage) => passage.topics));
  for (const crop of ['rice', 'cotton', 'groundnut', 'maize', 'chilli']) assert.ok(crops.has(crop));
  for (const topic of ['soil-health', 'post-harvest', 'irrigation', 'pest-management', 'crop-planning']) assert.ok(topics.has(topic));
});

test('each passage has source, region, language, topic, and review metadata', async () => {
  const { sources, passages } = await loadCorpus();
  const result = buildChunks(passages, sources);
  assert.deepEqual(result.errors, []);
  for (const passage of passages) {
    assert.ok(sources.some((source) => source.id === passage.source_id));
    assert.ok(passage.regions.length > 0);
    assert.ok(passage.topics.length > 0);
    assert.equal(typeof passage.language, 'string');
    assert.equal(passage.review_status, 'pending_agronomist_review');
  }
});

test('chunking respects sentence boundaries and configured maximum size', () => {
  const text = 'First sentence explains the field context with enough detail for the test. Second sentence gives another useful detail about the crop stage. Third sentence adds a final point about local recommendations.';
  const chunks = splitTextIntoChunks(text, 200);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 200));
  assert.equal(chunks.join(' '), text);
});

test('chunk ids and SHA-256 hashes are deterministic', async () => {
  const { sources, passages } = await loadCorpus();
  const first = buildChunks(passages, sources).chunks;
  const second = buildChunks(passages, sources).chunks;
  assert.deepEqual(first.map((chunk) => chunk.chunk_id), second.map((chunk) => chunk.chunk_id));
  assert.deepEqual(first.map((chunk) => chunk.content_hash), second.map((chunk) => chunk.content_hash));
  assert.ok(first.every((chunk) => /^[a-f0-9]{64}$/u.test(chunk.content_hash)));
});

test('duplicate content is detected', async () => {
  const { sources, passages } = await loadCorpus();
  const result = buildChunks([...passages, { ...passages[0], id: 'duplicate-copy' }], sources);
  assert.equal(result.duplicates.length, 1);
  assert.ok(result.errors.some((error) => error.includes('duplicate content')));
});

test('validates 768-dimensional finite unit vectors', () => {
  assert.equal(validateEmbedding(unitVector()), true);
  assert.throws(() => validateEmbedding([1, 0, 0]), /exactly 768/);
  const nonFinite = unitVector();
  nonFinite[1] = Number.NaN;
  assert.throws(() => validateEmbedding(nonFinite), /non-finite/);
  assert.throws(() => validateEmbedding(Array(768).fill(1)), /unit-normalized/);
});

test('uses the documented Sarvam document and query prefixes', () => {
  assert.equal(DOCUMENT_PREFIX, 'title: none | text: ');
  assert.equal(QUERY_PREFIX, 'task: search result | query: ');
});
