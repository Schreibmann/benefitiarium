import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { INTERNAL_LIVE_PREFIX } from './internal-live-protocol.js';
import type { LiveRuntime } from './live/live-runtime.js';

export type InternalLiveServer = {
  server: Server;
  listen: (port: number, host?: string) => Promise<void>;
  close: () => Promise<void>;
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

/**
 * Host LiveRuntime control plane for API /api/v1/live/* proxy (start/stop/status/resync).
 */
export function createInternalLiveServer(runtime: LiveRuntime): InternalLiveServer {
  const server = createServer((req, res) => {
    void handleRequest(req, res);
  });

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;

    try {
      if (method === 'GET' && path === `${INTERNAL_LIVE_PREFIX}/health`) {
        const snapshot = await runtime.getSnapshot();
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (method === 'GET' && path === `${INTERNAL_LIVE_PREFIX}/snapshot`) {
        sendJson(res, 200, await runtime.getSnapshot());
        return;
      }

      if (method === 'POST' && path === `${INTERNAL_LIVE_PREFIX}/start`) {
        sendJson(res, 200, await runtime.start());
        return;
      }

      if (method === 'POST' && path === `${INTERNAL_LIVE_PREFIX}/stop`) {
        sendJson(res, 200, await runtime.stop());
        return;
      }

      if (method === 'POST' && path === `${INTERNAL_LIVE_PREFIX}/resync-favorites`) {
        await runtime.resyncFavorites();
        sendJson(res, 200, { ok: true });
        return;
      }

      sendJson(res, 404, { error: 'NOT_FOUND' });
    } catch (error: unknown) {
      sendJson(res, 500, {
        error: 'LIVE_CONTROL_FAILED',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    server,
    listen(port, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve();
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
}
