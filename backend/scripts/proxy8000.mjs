import http from "node:http";

const LISTEN_HOST = "0.0.0.0";
const LISTEN_PORT = 8000;
const TARGET_HOST = "127.0.0.1";
const TARGET_PORT = 3001;

const server = http.createServer((clientReq, clientRes) => {
  const upstreamReq = http.request(
    {
      host: TARGET_HOST,
      port: TARGET_PORT,
      method: clientReq.method,
      path: clientReq.url || "/",
      headers: {
        ...clientReq.headers,
        host: `${TARGET_HOST}:${TARGET_PORT}`,
      },
    },
    (upstreamRes) => {
      if (!clientRes.headersSent) {
        clientRes.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      }
      upstreamRes.pipe(clientRes);
    }
  );

  upstreamReq.on("error", (err) => {
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, { "content-type": "application/json; charset=utf-8" });
      clientRes.end(
        JSON.stringify({
          error: {
            code: "UPSTREAM_UNAVAILABLE",
            message: "Локальный бэкенд на 3001 недоступен.",
            retryable: true,
            detail: err.message,
          },
        })
      );
    } else if (!clientRes.destroyed) {
      clientRes.destroy(err);
    }
  });

  clientReq.on("aborted", () => {
    upstreamReq.destroy();
  });

  clientReq.pipe(upstreamReq);
});

server.listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log(`Tailscale/LAN API proxy listening on http://${LISTEN_HOST}:${LISTEN_PORT} -> http://${TARGET_HOST}:${TARGET_PORT}`);
});
