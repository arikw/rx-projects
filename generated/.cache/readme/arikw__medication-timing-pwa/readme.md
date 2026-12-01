# Med Timing · מתי לקחת

Works out when to take each medication today, from the time you woke up (or plan to).
Live: https://arikw.github.io/medication-timing-pwa/

Installable on a phone, works offline, Hebrew and English. Data stays on the device.

## Run locally

Static files, no build. The preview container serves the folder as-is (edits show on reload):

    podman run -d --name medication-timing-pwa --restart=unless-stopped -p 8811:80 \
      -v "$PWD:/usr/share/caddy:ro,Z" docker.io/library/caddy:2-alpine

Then open http://localhost:8811/ . Stop/start with `podman stop|start medication-timing-pwa`.
The offline cache (`sw.js`) may serve an older copy once; reload again to get the newest.

## Tests

    node --test tests/*.test.mjs
