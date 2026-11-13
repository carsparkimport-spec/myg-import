// Regression checks for dependency updates. No external requests or email.
// Run: node --test scripts/test-dependency-compatibility.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('GitHub client parses a repository file response on the supported Node runtime', async () => {
  const { Octokit } = await import('@octokit/rest');
  let calls = 0;
  const client = new Octokit({
    request: {
      fetch: async () => {
        calls++;
        return new Response(JSON.stringify({
          type: 'file', encoding: 'base64',
          content: Buffer.from('[{"id":"regression-test"}]').toString('base64'),
        }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
      },
    },
  });
  const response = await client.repos.getContent({
    owner: 'test-only', repo: 'no-network', path: 'vehicles.json',
  });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(Buffer.from(response.data.content, 'base64').toString()), [{ id: 'regression-test' }]);
  assert.equal(calls, 1);
});

test('updated DOCX reader still extracts both published French contracts', async () => {
  const mammoth = require('mammoth');
  for (const path of ['public/cgv/import/fr.docx', 'public/cgv/sale/fr.docx']) {
    const result = await mammoth.extractRawText({ path });
    assert(result.value.length > 100, `Missing contract text: ${path}`);
  }
});

test('patched image processor encodes and decodes the configured image formats', async () => {
  const sharp = require('sharp');
  for (const format of ['jpeg', 'webp', 'avif']) {
    const output = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#dc2626' },
    }).toFormat(format).toBuffer();
    const metadata = await sharp(output).metadata();
    assert.equal(metadata.width, 16);
    assert.equal(metadata.height, 16);
  }
});

test('patched sandbox validator retains basic form-schema behavior', () => {
  const { z } = require('../artifacts/mockup-sandbox/node_modules/zod');
  const schema = z.object({ email: z.string().email(), message: z.string().min(10) });
  assert.equal(schema.safeParse({ email: 'test@example.test', message: 'Test sans aucun envoi réel' }).success, true);
  assert.equal(schema.safeParse({ email: 'invalid', message: 'short' }).success, false);
});
