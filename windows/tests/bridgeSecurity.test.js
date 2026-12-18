'use strict';

const assert = require('assert');
const { checkBridgeRequest } = require('../bridgeSecurity');

const H = (h) => ({ headers: h });

// Zararlı web sitesi: kendi Origin'i ile istek -> reddedilir
let v = checkBridgeRequest(H({ host: '127.0.0.1:48219', origin: 'https://evil.example', 'x-oer-extension': 'chrome' }));
assert.strictEqual(v.originOk, false);
assert.strictEqual(v.fromExtension, false);

// Basit (preflight'sız) web isteği: özel başlık yok -> eklenti sayılmaz
v = checkBridgeRequest(H({ host: '127.0.0.1:48219', origin: 'https://evil.example' }));
assert.strictEqual(v.fromExtension, false);

// DNS rebinding: yabancı Host -> reddedilir
v = checkBridgeRequest(H({ host: 'evil.example:48219', 'x-oer-extension': 'chrome' }));
assert.strictEqual(v.hostOk, false);

// Gerçek eklenti istekleri kabul edilir
v = checkBridgeRequest(H({ host: '127.0.0.1:48219', origin: 'chrome-extension://abcdefghijklmnop', 'x-oer-extension': 'chrome' }));
assert.strictEqual(v.hostOk && v.originOk && v.fromExtension, true);
v = checkBridgeRequest(H({ host: 'localhost:48219', origin: 'moz-extension://1b2c3d4e-aaaa-bbbb-cccc-1234567890ab', 'x-oer-extension': 'firefox' }));
assert.strictEqual(v.fromExtension, true);
v = checkBridgeRequest(H({ host: '127.0.0.1:48219', 'x-oer-extension': 'edge' }));
assert.strictEqual(v.fromExtension, true);

console.log('bridgeSecurity.test.js: tüm köprü güvenlik testleri geçti');
