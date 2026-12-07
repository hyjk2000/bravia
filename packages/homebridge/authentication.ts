import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { hostname } from "node:os";
import { Bravia, BraviaError } from "@hyjk2000/bravia-sdk";
import type { Logging } from "homebridge";
import type { TvConfig } from "./config.ts";

const MAX_BODY_BYTES = 1024;

function authenticationRequired(error: unknown): boolean {
  return error instanceof BraviaError && (error.id === 401 || error.id === 403);
}

function respond(response: ServerResponse, status: number, body: string, html = false): void {
  if (response.destroyed || response.writableEnded) {
    return;
  }
  response.writeHead(status, {
    "Content-Type": html ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    Connection: "close",
  });
  response.end(body);
}

class FormError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readForm(request: IncomingMessage): Promise<URLSearchParams> {
  const { promise, resolve, reject } = Promise.withResolvers<URLSearchParams>();
  let size = 0;
  let complete = false;
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => {
    if (complete) {
      return;
    }
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      complete = true;
      chunks.length = 0;
      reject(new FormError(413, "Request body is too large.\n"));
      return;
    }
    chunks.push(chunk);
  });
  request.on("end", () => {
    if (!complete) {
      complete = true;
      resolve(new URLSearchParams(Buffer.concat(chunks, size).toString("utf8")));
    }
  });
  request.on("error", () => {
    if (!complete) {
      complete = true;
      reject(new FormError(400, "Could not read request.\n"));
    }
  });
  request.on("aborted", () => {
    if (!complete) {
      complete = true;
      reject(new FormError(400, "Request was interrupted.\n"));
    }
  });
  return promise;
}

interface PendingRegistration {
  resolve: () => void;
  reject: (error: Error) => void;
}

export interface AuthenticationOptions {
  config: TvConfig;
  baseUrl: string;
  clientid: string;
  log: Logging;
}

/** A single TV's registration session; the HTTP server exists only while a PIN is needed. */
export class Authentication {
  private stopped = false;
  private server?: Server;
  private pending?: PendingRegistration;
  private submitting = false;
  private readonly client: Bravia;
  private renewal?: Promise<void>;
  private readonly formToken = randomBytes(24).toString("base64url");

  private readonly options: AuthenticationOptions;

  constructor(options: AuthenticationOptions) {
    this.options = options;
    this.client = new Bravia({ baseUrl: options.baseUrl, psk: options.config.psk || undefined });
  }

  async authenticate(): Promise<Bravia> {
    this.assertRunning();
    if (this.options.config.psk) {
      await this.client.system.getSystemInformation();
    } else {
      await this.renew();
    }
    this.assertRunning();
    return this.client;
  }

  refreshAfterFailure(error: unknown): void {
    if (this.stopped || this.options.config.psk || this.renewal || !authenticationRequired(error)) {
      return;
    }
    void this.renew().catch(() => {
      if (!this.stopped) {
        this.options.log.warn("[%s] Could not renew TV registration.", this.options.config.name);
      }
    });
  }

  private renew(): Promise<void> {
    this.renewal ??= this.register().finally(() => {
      this.renewal = undefined;
    });
    return this.renewal;
  }

  private actRegister(pin?: string) {
    return this.client.accessControl.actRegister({
      clientid: this.options.clientid,
      nickname: "Homebridge Bravia",
      pin,
    });
  }

  private async register(): Promise<void> {
    try {
      await this.actRegister();
    } catch (error) {
      this.assertRunning();
      if (error instanceof BraviaError && error.id === 401) return this.waitForPin();
      throw error;
    }
    this.assertRunning();
  }

  stop(): void {
    this.stopped = true;
    const pending = this.pending;
    this.pending = undefined;
    pending?.reject(new Error("TV authentication stopped."));
    this.closeServer(true);
  }

  private assertRunning(): void {
    if (this.stopped) {
      throw new Error("TV authentication stopped.");
    }
  }

  private waitForPin(): Promise<void> {
    this.assertRunning();
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    this.pending = { resolve, reject };
    const server = createServer({ maxHeaderSize: 8192 }, (request, response) => {
      void this.handleRequest(request, response).catch(() => {
        this.options.log.error("[%s] Could not handle the PIN request.", this.options.config.name);
        respond(response, 500, "Could not process request.\n");
      });
    });
    this.server = server;
    server.requestTimeout = 30_000;
    server.headersTimeout = 10_000;
    server.setTimeout(30_000, (socket) => socket.destroy());
    server.on("error", () => {
      const pending = this.pending;
      this.pending = undefined;
      this.options.log.error(
        "[%s] Could not listen for PIN registration.",
        this.options.config.name,
      );
      pending?.reject(new Error("Could not start the local PIN server."));
      this.closeServer(true);
    });
    try {
      server.listen(0, "0.0.0.0", () => {
        if (this.stopped) {
          this.closeServer(true);
          return;
        }
        const address = server.address() as AddressInfo;
        this.options.log.info(
          "[%s] Enter the PIN displayed by the TV at http://%s:%s/%s",
          this.options.config.name,
          hostname(),
          address.port,
          this.formToken,
        );
      });
    } catch {
      this.pending = undefined;
      this.closeServer(true);
      reject(new Error("Could not start the local PIN server."));
    }
    return promise;
  }

  private async handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (this.stopped || !this.pending) {
      respond(response, 503, "Registration is not available.\n");
      request.resume();
      return;
    }
    const origin = request.headers.origin;
    if (origin && origin !== `http://${request.headers.host}`) {
      respond(response, 403, "Invalid request origin.\n");
      request.resume();
      return;
    }
    const formPath = `/${this.formToken}`;
    if (request.method === "GET" && request.url === formPath) {
      respond(
        response,
        200,
        `<!doctype html><html lang="en"><meta charset="utf-8"><title>Pair BRAVIA TV</title><h1>Pair BRAVIA TV</h1><p>Enter the PIN displayed by your TV.</p><form method="post" action="${formPath}/pair"><label>PIN <input type="password" name="pin" inputmode="numeric" autocomplete="off" maxlength="16" required></label><button type="submit">Pair</button></form></html>`,
        true,
      );
      request.resume();
      return;
    }
    if (request.url !== `${formPath}/pair`) {
      respond(response, 404, "Not found.\n");
      request.resume();
      return;
    }
    if (request.method !== "POST") {
      respond(response, 405, "Use POST to submit the PIN.\n");
      request.resume();
      return;
    }
    if (
      request.headers["content-type"]?.split(";", 1)[0]?.trim() !==
      "application/x-www-form-urlencoded"
    ) {
      respond(response, 415, "Use the PIN form to submit a request.\n");
      request.resume();
      return;
    }
    let form: URLSearchParams;
    try {
      form = await readForm(request);
    } catch (error) {
      respond(
        response,
        error instanceof FormError ? error.status : 400,
        error instanceof FormError ? error.message : "Invalid request.\n",
      );
      request.resume();
      return;
    }
    const pin = form.get("pin");
    if (!pin || !/^\d{1,16}$/.test(pin)) {
      respond(response, 400, "Enter the numeric PIN displayed by the TV.\n");
      return;
    }
    if (this.submitting) {
      respond(response, 409, "A registration request is already in progress.\n");
      return;
    }
    const pending = this.pending;
    if (this.stopped || !pending) {
      respond(response, 503, "Registration is not available.\n");
      return;
    }
    this.submitting = true;
    try {
      await this.actRegister(pin);
      if (this.stopped || this.pending !== pending) {
        respond(response, 503, "Registration has stopped.\n");
        return;
      }
      this.pending = undefined;
      respond(response, 200, "TV paired. You may close this page.\n");
      pending.resolve();
      this.closeServer(false);
    } catch (error) {
      if (this.stopped || this.pending !== pending) {
        respond(response, 503, "Registration has stopped.\n");
        return;
      }
      if (error instanceof BraviaError && error.id === 401) {
        respond(response, 401, "The TV did not accept the PIN. Reload the form and try again.\n");
        return;
      }
      this.options.log.warn(
        "[%s] TV registration failed; try submitting the PIN again.",
        this.options.config.name,
      );
      respond(response, 502, "TV registration failed. Reload the form and try again.\n");
    } finally {
      this.submitting = false;
    }
  }

  private closeServer(force: boolean): void {
    const server = this.server;
    if (!server) {
      return;
    }
    server.close(() => {
      if (this.server === server) {
        this.server = undefined;
      }
    });
    if (force) {
      server.closeAllConnections();
    }
  }
}
