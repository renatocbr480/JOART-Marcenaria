/* JOART Marcenaria — casca do aplicativo guardada no aparelho (offline).
   Os dados já ficam em cache no aparelho; aqui guardamos a página e os
   scripts para o aplicativo abrir mesmo sem internet.
   Atualização: navegação é network-first (versão nova entra assim que há
   internet) com fallback para a cópia guardada; caches antigos são limpos. */
"use strict";
const VERSION = "joart-marcenaria-v11";
const SHELL = ["./", "./index.html", "./icon.svg", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* Navegação (abrir o aplicativo): rede primeiro para pegar versão nova;
     sem internet, usa a cópia guardada. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html").then((hit) => hit || caches.match("./")))
    );
    return;
  }

  /* Scripts do Firebase (login) e do leitor de foto de comprovante (OCR):
     guarda na primeira vez e reutiliza offline,
     para o aplicativo ao menos abrir e mostrar os dados salvos no aparelho. */
  if (url.hostname === "www.gstatic.com" || url.hostname === "cdn.jsdelivr.net" || url.hostname === "tessdata.projectnaptha.com") {
    event.respondWith(
      caches.match(req).then((hit) => {
        const network = fetch(req).then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => hit);
        return hit || network;
      })
    );
    return;
  }

  /* Arquivos do próprio site (ícone, manifest): cópia guardada primeiro,
     atualizando em segundo plano. */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => hit);
        return hit || network;
      })
    );
  }
  /* Demais pedidos (Drive, APIs do Google) vão direto para a rede. */
});
