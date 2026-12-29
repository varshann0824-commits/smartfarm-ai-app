import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const helper = await readFile(new URL('../supabase/functions/farm-pilot-llm/rag.ts', import.meta.url), 'utf8');
const handler = await readFile(new URL('../supabase/functions/farm-pilot-llm/index.ts', import.meta.url), 'utf8');

test('retrieval is limited to agricultural questions', () => {
  assert.match(helper, /isAgronomyQuestion/);
  assert.match(helper, /if \(!isAgronomyQuestion\(message\)\) return ''/);
});

test('retrieval embeds with EmbeddingGemma 2 and validates 768-dimensional vectors', () => {
  assert.match(helper, /embeddinggemma-2/);
  assert.match(helper, /vector.length !== 768/);
  assert.match(helper, /Number\.isFinite\(v\)/);
  assert.match(helper, /https:\/\/api\.sarvam\.ai\/v2\/embeddings/);
  assert.match(helper, /task: search result \| query:/);
});

test('retrieval posts embeddings to the isolated gateway with token authentication', () => {
  assert.match(helper, /fetch\(retrievalUrl/);
  assert.match(helper, /'x-farm-pilot-token': gatewayToken/);
  assert.match(helper, /AbortController/);
  assert.match(helper, /controller\.abort\(\), 8000/);
});

test('retrieval requires status, provenance, and region metadata for provisional references', () => {
  assert.match(helper, /publication_status/);
  assert.match(helper, /source_publication_status/);
  assert.match(helper, /source_review_status/);
  assert.match(helper, /source_reuse_status/);
  assert.match(helper, /source_regions/);
  assert.match(helper, /passage_regions/);
  assert.match(helper, /not been agronomist-approved/i);
  assert.match(helper, /fertilizer rates, pesticide doses, chemical prescriptions/);
  assert.match(helper, /resolveKnowledgeRegions/);
});

test('retrieval accepts only non-empty passages with HTTPS source URLs', () => {
  assert.match(helper, /source_url/);
  assert.match(helper, /new URL\(p\.source_url\)\.protocol === 'https:'/);
  assert.match(helper, /if \(!passages\.length\) return ''/);
});

test('missing gateway configuration safely skips retrieval', () => {
  assert.match(handler, /Deno\.env\.get\('RAG_RETRIEVAL_URL'\)/);
  assert.match(handler, /Deno\.env\.get\('RAG_GATEWAY_TOKEN'\)/);
  assert.match(handler, /if \(retrievalUrl && gatewayToken\)/);
  assert.match(handler, /let referenceContext = ''/);
  assert.doesNotMatch(handler, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(handler, /createClient/);
});

test('chat integrates retrieval on the server', () => {
  assert.match(handler, /retrieveFarmKnowledge/);
  assert.match(handler, /retrieveFarmKnowledge\(message, apiKey, retrievalUrl, gatewayToken\)/);
  assert.match(handler, /referenceContext/);
  assert.match(handler, /provisional and has not been agronomist-approved/);
  assert.match(handler, /source-region limits/);
});
