import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = dirname(fileURLToPath(import.meta.url));
const nm = join(root, 'node_modules');
const pub = join(root, 'public');

const copies = [
  ['@mercuryworkshop/scramjet/dist', 'scramjet'],
  ['@mercuryworkshop/bare-mux/dist', 'bare-mux'],
  ['@mercuryworkshop/epoxy-transport/dist', 'epoxy'],
  ['@mercuryworkshop/libcurl-transport/dist', 'libcurl'],
  ['@titaniumnetwork-dev/ultraviolet/dist', 'uv'],
];

for (const [src, dest] of copies) {
  const target = join(pub, dest);
  mkdirSync(target, { recursive: true });
  cpSync(join(nm, src), target, { recursive: true, force: true });
  console.log(`Copied ${src} -> public/${dest}`);
}

// The published libcurl transport assumes iterable request headers, but the
// proxy SWs pass a plain object. It also returns a stream and stale encoding
// headers, which Scramjet cannot consume. Normalize those here so the copied
// build stays compatible with both engines.
for (const file of ['index.mjs', 'index.js']) {
  const path = join(pub, 'libcurl', file);
  let code = readFileSync(path, 'utf8');
  if (code.includes('typeof headers[Symbol.iterator]')) continue;

  code = code.replace(
    /async request\(remote, method, body, headers, signal\) \{\n    let headersObj = \{\};\n    for \(let \[key, value\] of headers\) \{\n      headersObj\[key\] = value;\n    \}/,
    `async request(remote, method, body, headers, signal) {
    let headersObj = {};
    if (headers && typeof headers[Symbol.iterator] === "function") {
      for (let [key, value] of headers) {
        headersObj[key] = value;
      }
    } else if (headers) {
      for (let key of Object.keys(headers)) {
        headersObj[key] = headers[key];
      }
    }`
  );

  code = code.replace(
    /connect\(url, protocols, requestHeaders, onopen, onmessage, onclose, onerror\) \{\n    let headersObj = \{\};\n    for \(let \[key, value\] of requestHeaders\) \{\n      headersObj\[key\] = value;\n    \}/,
    `connect(url, protocols, requestHeaders, onopen, onmessage, onclose, onerror) {
    let headersObj = {};
    if (requestHeaders && typeof requestHeaders[Symbol.iterator] === "function") {
      for (let [key, value] of requestHeaders) {
        headersObj[key] = value;
      }
    } else if (requestHeaders) {
      for (let key of Object.keys(requestHeaders)) {
        headersObj[key] = requestHeaders[key];
      }
    }`
  );

  code = code.replace(
    /let payload = await this\.session\.fetch\(remote\.href, \{\n      method,\n      headers: headersObj,\n      body,\n      redirect: "manual",\n      signal\n    \}\);\n    return \{\n      body: payload\.body,\n      headers: payload\.raw_headers,\n      status: payload\.status,\n      statusText: payload\.statusText\n    \};/,
    `let payload = await this.session.fetch(remote.href, {
      method,
      headers: headersObj,
      body,
      redirect: "manual",
      signal
    });
    let responseBody = payload.body;
    if (responseBody && typeof responseBody.getReader === "function") {
      responseBody = await new Response(responseBody).arrayBuffer();
    }
    let responseHeaders = payload.raw_headers;
    if (Array.isArray(responseHeaders)) {
      responseHeaders = Object.fromEntries(responseHeaders.filter(function (pair) {
        return !/^(content-encoding|content-length|transfer-encoding|connection)$/i.test(pair[0]);
      }));
    }
    return {
      body: responseBody,
      headers: responseHeaders,
      status: payload.status,
      statusText: payload.statusText
    };`
  );

  writeFileSync(path, code);
  console.log(`Patched public/libcurl/${file}`);
}

writeFileSync(
  join(pub, 'uv', 'uv.config.js'),
  `self.__uv$config = {\n  prefix: "/uv/service/",\n  encodeUrl: Ultraviolet.codec.xor.encode,\n  decodeUrl: Ultraviolet.codec.xor.decode,\n  handler: "/uv/uv.handler.js",\n  client: "/uv/uv.client.js",\n  bundle: "/uv/uv.bundle.js",\n  config: "/uv/uv.config.js",\n  sw: "/uv/uv.sw.js",\n};\n`
);
console.log('Wrote public/uv/uv.config.js');

console.log('Build complete.');
