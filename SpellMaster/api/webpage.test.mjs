// Web page import: link checks, private-address guard, redirects checked hop by hop.
import assert from 'node:assert';
import { checkUrl, isPrivateAddress, fetchPage } from './webpage.mjs';

for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
  assert.ok(isPrivateAddress(ip), ip);
}
for (const ip of ['8.8.8.8', '172.32.0.1', '151.101.1.69', '2a00:1450:4001::1']) assert.ok(!isPrivateAddress(ip), ip);

assert.strictEqual(checkUrl('https://sv.wikipedia.org/wiki/Viking#x').href, 'https://sv.wikipedia.org/wiki/Viking');
for (const bad of ['ftp://x.se', 'file:///etc/passwd', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'https://user:pw@x.se/', 'http://x.se:8080/', 'http://printer.local/', 'inte en länk']) {
  assert.throws(() => checkUrl(bad), (e) => e.user === true, bad);
}

const html = (body, type = 'text/html; charset=utf-8', status = 200, headers = {}) => new Response(body, { status, headers: { 'content-type': type, ...headers } });
const publicDns = async () => [{ address: '93.184.216.34' }];

// A normal page.
let page = await fetchPage('https://example.com/a', { resolve: publicDns, fetchImpl: async () => html('<p>Hej</p>') });
assert.deepStrictEqual(page, { html: '<p>Hej</p>', url: 'https://example.com/a', plain: false });

// Latin-1 page decoded by its charset.
page = await fetchPage('https://example.com/', { resolve: publicDns, fetchImpl: async () => html(Buffer.from('<p>Hall\xe5</p>', 'latin1'), 'text/html; charset=iso-8859-1') });
assert.strictEqual(page.html, '<p>Hallå</p>');

// A host that resolves to a private address is refused before any fetch.
let fetched = 0;
await assert.rejects(fetchPage('https://evil.example/', { resolve: async () => [{ address: '10.0.0.5' }], fetchImpl: async () => { fetched++; return html('x'); } }), /offentliga/);
assert.strictEqual(fetched, 0);

// A redirect to the cloud metadata address is refused.
await assert.rejects(fetchPage('https://example.com/', {
  resolve: async (host) => [{ address: host === 'example.com' ? '93.184.216.34' : '169.254.169.254' }],
  fetchImpl: async () => html('', 'text/html', 302, { location: 'http://metadata.example/latest' }),
}), /offentliga/);

// A redirect to a public page is followed.
page = await fetchPage('https://example.com/old', {
  resolve: publicDns,
  fetchImpl: async (url) => (url.endsWith('/old') ? html('', 'text/html', 301, { location: '/new' }) : html('<p>Ny</p>')),
});
assert.strictEqual(page.url, 'https://example.com/new');

await assert.rejects(fetchPage('https://example.com/f.pdf', { resolve: publicDns, fetchImpl: async () => html('%PDF', 'application/pdf') }), /PDF/);
await assert.rejects(fetchPage('https://example.com/x', { resolve: publicDns, fetchImpl: async () => html('nej', 'text/html', 404) }), /404/);
await assert.rejects(fetchPage('https://example.com/x', { resolve: publicDns, fetchImpl: async () => html('', 'text/html', 302, { location: '/x' }) }), /för många/);

console.log('Web page import tests passed');
