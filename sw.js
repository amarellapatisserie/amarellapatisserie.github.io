/* Service worker Amarella: membuat situs bisa dipasang sebagai aplikasi. Data selalu diambil langsung dari internet;
 * kalau internet putus, halaman pembuka membuka salinan aplikasi (cache "amarella-app", diisi index.html). */
const CACHE = "amarella-shell-v16";
const FILES = ["/", "/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/logo.png", "/tart.webp", "/favicon.png"];
/* Gambar & huruf tampilan baru: supaya tampil juga tanpa internet. */
const TAMPILAN = ["/tampilan/hanken.woff2", "/tampilan/ikon-bumbu.webp", "/tampilan/ikon-cake.webp", "/tampilan/ikon-cokelat.webp", "/tampilan/ikon-daging.webp", "/tampilan/ikon-gorengan.webp", "/tampilan/ikon-gula.webp", "/tampilan/ikon-jajan.webp", "/tampilan/ikon-keju.webp", "/tampilan/ikon-kemasan.webp", "/tampilan/ikon-kuker.webp", "/tampilan/ikon-lain.webp", "/tampilan/ikon-mentega.webp", "/tampilan/ikon-minum.webp", "/tampilan/ikon-pot.webp", "/tampilan/ikon-risol.webp", "/tampilan/ikon-roti.webp", "/tampilan/ikon-sayur.webp", "/tampilan/ikon-sl.webp", "/tampilan/ikon-susu.webp", "/tampilan/ikon-tart.webp", "/tampilan/ikon-telur.webp", "/tampilan/ikon-tepung.webp", "/tampilan/lemari-bahan.webp", "/tampilan/lemari-jadi.webp", "/tampilan/marcellus.woff2", "/tampilan/pita-hp2.webp"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => c.addAll(TAMPILAN).catch(() => { }))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "amarella-app").map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
    .catch(() => caches.match(req).then(r => r || (req.mode === "navigate" ? caches.match("/") : undefined))));
});

/* Notifikasi PO dari outlet (push dari server Amarella): tampil walau aplikasi ditutup / sedang di aplikasi lain.
 * Teks diambil dari server (outlet, nomor PO, jumlah barang) memakai alamat push device ini sebagai kunci. */
const APP_URL = "https://script.google.com/macros/s/AKfycbz87NXrHetM_HHVDJYlCePGfeHrLp0s1o-NY0Ij77QEhhIimOij5jVe_wwH0wp_XFr3/exec";
/* j.po = PO outlet (tablet produksi); j.beli = PO pembelian (HP bagian belanja); j.shift = shift orang itu sendiri (HP pribadi). */
async function poRingkas() {
  try {
    const sub = await self.registration.pushManager.getSubscription(); if (!sub) return null;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(APP_URL + "?po=baru&ep=" + encodeURIComponent(sub.endpoint.slice(-40)) + "&t=" + Date.now(), { signal: ctl.signal });
    clearTimeout(t); const j = await r.json(); return j;
  } catch (e) { return null; }
}
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
/* HP pribadi ("shift" / "beli") tidak pernah memakai tulisan dan suara ORDER OUTLET, juga kalau server lambat atau tidak menjawab. */
async function pribadi() { try { const r = await (await caches.open("amarella-app")).match("/push-jenis"); return r ? /^(shift|beli)$/.exec(await r.text()) : null; } catch (e) { return null; } }
/* Pengingat shift = notifikasi biasa tanpa suara dan getar (permintaan pemilik 31 Des 2026). silent tidak boleh bersama vibrate (browser menolak). */
const tampil = (title, body, tag, renotify) => self.registration.showNotification(title, { body, icon: "/icon-192.png", badge: "/favicon.png", tag, renotify, silent: true, data: { url: "/" } });
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    const j = await poRingkas(), po = j && j.po, beli = j && j.beli, shift = (j && j.shift) || [];
    /* Tag = shiftnya, jadi shift yang sama tidak muncul dua kali di HP yang sama. */
    for (const s of shift) await tampil("\u{23F0} Shift Mulai Jam " + s.jam.replace(":", "."), HARI[new Date(s.tanggal + "T12:00:00").getDay()] + " \u00b7 " + s.shift + "\nKetuk untuk melihat jadwal.", "shift-" + s.tanggal + "-" + s.jam, false);
    if (shift.length && !(beli && beli.length)) return;
    if (j && j.uji && !beli) return tampil("\u{23F0} Pengingat Shift Aktif", "HP ini akan mengingatkan Anda 1,5 jam sebelum shift dimulai.", "shift-uji", true);
    const hp = !beli && !(po && po.length) ? await pribadi() : null;
    if (hp && hp[0] === "beli" && !(j && j.shift)) return tampil("Amarella", "Ketuk untuk melihat kabar terbaru.", "shift-umum", true);
    if (hp || (j && j.shift && !beli)) return tampil("\u{23F0} Pengingat Shift", "Ketuk untuk melihat jadwal Anda hari ini.", "shift-umum", true);
    let title = "\u{1F514} ORDER OUTLET MASUK", body = "Ada PO baru dari outlet. Ketuk untuk membuka dan menerima PO.";
    if (po && po.length) {
      const outs = [...new Set(po.map(x => x.outlet))];
      title = "\u{1F514} ORDER " + outs.join(" + ").toUpperCase();
      body = po.map(x => x.noPO + " \u00b7 " + x.n + " barang" + (x.oleh ? " \u00b7 " + x.oleh : "")).join("\n") + "\nKetuk untuk menerima PO.";
    }
    if (beli) {
      title = "\u{1F6D2} PO PEMBELIAN BARU";
      body = beli.length ? beli.map(x => x.noPO + " \u00b7 " + x.supplier + " \u00b7 " + x.n + " barang \u00b7 " + x.bayar).join("\n") : "Buka aplikasi untuk melihat daftar belanja.";
    }
    await self.registration.showNotification(title, {
      body, icon: "/icon-192.png", badge: "/favicon.png", tag: beli ? "po-beli" : "po-outlet", renotify: true, requireInteraction: true,
      vibrate: [800, 250, 800, 250, 800, 250, 800], data: { url: "/" }
    });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) { if (new URL(w.url).origin === self.location.origin && "focus" in w) return w.focus(); }
    return self.clients.openWindow("/");
  }));
});
