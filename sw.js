// Retire the attack-alert worker. Do not touch unrelated site caches or storage.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.registration.unregister()));
