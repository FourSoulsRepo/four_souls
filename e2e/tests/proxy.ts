// A TCP proxy between a page and the test server, whose network path
// can die without a word (37.28): nothing passes, and no side hears that
// the other closed. Playwright's own ways to cut the network close the
// socket or fail it, which the app always noticed.
import { connect, createServer, type Server, type Socket } from 'node:net';

// Path is one WebSocket through the proxy.
interface Path {
  page: Socket;
  server: Socket;
  dead: boolean;
  // held counts the bytes the page sent since the path died.
  held: number;
}

export class Proxy {
  port = 0;
  // paths are the WebSockets in the order they opened. The app's other
  // requests pass too, but are not in it.
  readonly paths: Path[] = [];
  // delay holds back what the server says, in ms: a slow live server.
  delay = 0;
  private readonly listener: Server;
  private readonly sockets = new Set<Socket>();

  constructor(private readonly to: number) {
    this.listener = createServer((page) => {
      this.pass(page);
    });
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.listener.listen(0, '127.0.0.1', resolve));
    const at = this.listener.address();
    this.port = typeof at === 'object' && at ? at.port : 0;
  }

  stop(): void {
    this.listener.close();
    for (const s of this.sockets) {
      s.destroy();
    }
  }

  private pass(page: Socket): void {
    const path: Path = { page, server: connect(this.to, '127.0.0.1'), dead: false, held: 0 };
    const { server } = path;
    page.once('data', (first: Buffer) => {
      if (/^upgrade: websocket/im.test(first.toString('latin1'))) {
        this.paths.push(path);
      }
    });
    page.on('data', (b: Buffer) => {
      if (path.dead) {
        path.held += b.length;
      } else {
        server.write(b);
      }
    });
    server.on('data', (b: Buffer) => {
      setTimeout(() => {
        if (!path.dead) {
          page.write(b);
        }
      }, this.delay);
    });
    for (const [from, to] of [
      [page, server],
      [server, page],
    ] as const) {
      this.sockets.add(from);
      from.on('error', () => undefined); // its close follows
      from.on('close', () => {
        this.sockets.delete(from);
        if (!path.dead) {
          to.destroy();
        }
      });
    }
  }
}
