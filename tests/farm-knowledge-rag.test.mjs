import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const helper = await readFile(new URL('../supabase/functions/farm-pilot-llm/rag.ts', import.meta.url), 'utf8');
const handler = await readFile(new URL('../supabase/functions/farm-pilot-llm/index.ts', import.meta.url), 'utf8');

test('retrieval is limited to agricultural questions', () => {
  assert.match(helper, /isAgronomyQuestion/);
  assert.match(helper, /if \(!isAgronomyQuestion\(message\)\) return ''/);
});

test('retrieval uses the embedding model and approved knowledge RPC', () => {
  assert.match(helper, /embeddinggemma-2/);
  assert.match(helper, /vector.length !== 768/);
  assert.match(helper, /match_farm_knowledge/);
  assert.match(helper, /source_url/);
});

test('chat integrates retrieval on the server', () => {
  assert.match(handler, /retrieveFarmKnowledge/);
  assert.match(handler, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(handler, /referenceContext/);
});
