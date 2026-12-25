// Zecroo's service worker: shows notifications the server pushes (backend/src/libs/push.js), also when
// no Zecroo tab is open, and opens the right page when one is clicked. It caches nothing.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/** Asks an open page something (NotificationsProvider answers); false if it doesn't answer. */
function ask(client, message) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 400);
    port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data === true);
    };
    client.postMessage(message, [port2]);
  });
}

const openPages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

// Safari takes the permission away from sites that receive a push without showing it.
const isSafari = /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)|Edg/.test(navigator.userAgent);

async function show({ title, body, href, tag }) {
  if (!isSafari) {
    // Already looking at that conversation: no popup.
    const focused = (await openPages()).filter((c) => c.focused);
    const answers = await Promise.all(focused.map((c) => ask(c, { type: "is-open", href })));
    if (answers.includes(true)) return;
  }
  await self.registration.showNotification(title, {
    body,
    tag: tag || undefined,
    renotify: !!tag, // a newer message in the same conversation alerts again
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { href },
  });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // Not ours; show something rather than nothing.
  }
  event.waitUntil(show({ title: data.title || "Zecroo", body: data.body || "", href: data.href || "/dashboard", tag: data.tag }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.href || "/dashboard", self.location.origin);
  if (url.origin !== self.location.origin) return;
  const href = url.pathname + url.search;
  event.waitUntil(
    (async () => {
      // Meetings get their own tab; everything else reuses an open dashboard.
      if (!href.startsWith("/m/")) {
        for (const client of await openPages()) {
          if (await ask(client, { type: "open", href })) {
            await client.focus().catch(() => {});
            return;
          }
        }
      }
      await self.clients.openWindow(href);
    })(),
  );
});
