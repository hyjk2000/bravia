import { parseSetCookie, stringifyCookie } from "cookie";

/** Successful Sony response. List methods place the list inside `result[0]`. */
export type RpcResponse<R extends unknown[]> = {
  /** Request correlation ID, not an error code. */
  id: number;
  /** Method-specific result tuple; setters may return an empty tuple or `[0]`. */
  result: R;
};

type RpcErrorResponse = {
  id: number;
  error: [code: number, message: string];
};

/** Connection and authentication settings for a `Bravia` client. */
export interface BraviaOptions {
  /** TV origin, including scheme and optional port, e.g. `http://192.168.1.100:80`. */
  baseUrl: string;
  /** Pre-shared key configured on the TV; applies to API calls and remote keys. */
  psk?: string;
  /** Request deadline in milliseconds, including JSON body reads. Defaults to 10,000. */
  timeoutMs?: number;
}

/**
 * A request rejected by the Sony API.
 * Network, timeout, and response-parsing failures are separate errors.
 */
export class BraviaError extends Error {
  override name = "BraviaError";

  /** TV diagnostic text. Branch on {@link id}, not this message. */
  public errorMessage: string;
  /** Sony API error code, not the JSON-RPC correlation ID. */
  public id: number;
  /** Correlation ID returned by the TV for the failed request. */
  public requestId: number;

  constructor(errorMessage: string, id: number, requestId: number) {
    super(`${errorMessage} [${id}]`);
    this.errorMessage = errorMessage;
    this.id = id;
    this.requestId = requestId;
  }
}

export class BraviaTransport {
  private readonly baseUrl: URL;
  private readonly psk: string | undefined;
  private readonly timeoutMs: number;
  private sessionCookie: string | undefined;
  private nextId = 1;

  constructor({ baseUrl, psk, timeoutMs = 10_000 }: BraviaOptions) {
    this.baseUrl = new URL("/sony/", baseUrl);
    this.psk = psk;
    this.timeoutMs = timeoutMs;
  }

  private post(
    service: string,
    body: string,
    requestHeaders: Record<string, string>,
  ): Promise<Response> {
    const headers = new Headers(requestHeaders);
    if (this.psk !== undefined && !headers.has("X-Auth-PSK")) {
      headers.set("X-Auth-PSK", this.psk);
    }
    if (this.sessionCookie) {
      headers.set("Cookie", this.sessionCookie);
    }
    // Never retry commands: relative volume changes and remote keys have side effects.
    return fetch(new URL(service, this.baseUrl), {
      method: "POST",
      body,
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  async call<R extends unknown[]>(
    service: string,
    method: string,
    params: readonly unknown[] = [],
    options: { version?: string; headers?: Record<string, string> } = {},
  ): Promise<RpcResponse<R>> {
    const id = this.nextId;
    // Sony reserves zero and restricts IDs to positive signed 32-bit integers.
    this.nextId = id === 2_147_483_647 ? 1 : id + 1;
    const response = await this.post(
      service,
      JSON.stringify({ id, method, version: options.version ?? "1.0", params }),
      { "Content-Type": "application/json", ...options.headers },
    );
    const json = (await response.json()) as RpcResponse<R> | RpcErrorResponse;

    // Sony specifies that a successful result takes precedence over error.
    if ("result" in json) {
      for (const header of response.headers.getSetCookie()) {
        const cookie = parseSetCookie(header);
        if (cookie.name === "auth" && cookie.value !== undefined) {
          this.sessionCookie = stringifyCookie({ auth: cookie.value });
        }
      }
      return json;
    }
    const [code, message] = json.error;
    throw new BraviaError(message, code, json.id);
  }

  async postIrcc(body: string): Promise<void> {
    await this.post("IRCC", body, {
      "Content-Type": "text/xml; charset=UTF-8",
      SOAPAction: '"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC"',
    });
  }
}
