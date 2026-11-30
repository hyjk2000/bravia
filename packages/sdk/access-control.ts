import { BraviaError, HttpError, type BraviaTransport } from "./transport.ts";

export interface RegistrationOptions {
  /** Stable identity for this controller; reuse it when renewing registration. */
  clientid: string;
  /** Controller name shown by the TV. */
  nickname: string;
  /** PIN displayed by the TV; omit to request one. Used only for this registration. */
  pin?: string;
}

/** PIN pairing, accessed through `Bravia.accessControl`. */
export class AccessControl {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /**
   * Requests a PIN challenge, or submits the PIN with the same controller identity.
   * Store the returned cookie securely to restore the session in another client.
   * PSK authentication does not require pairing.
   *
   * @returns The available session cookie (possibly an existing one), or null on
   * an HTTP/API 401 challenge or a successful response without a cookie.
   * A null result does not confirm registration.
   * @throws On failures other than an HTTP/API 401 response.
   */
  async actRegister({ clientid, nickname, pin }: RegistrationOptions): Promise<string | null> {
    try {
      await this.transport.call<[]>(
        "accessControl",
        "actRegister",
        [{ clientid, nickname }, [{ function: "WOL", value: "yes" }]],
        {
          // The PIN is used only for registration, never retained on the client.
          headers: pin === undefined ? {} : { Authorization: `Basic ${btoa(":" + pin)}` },
        },
      );
      return this.transport.cookie ?? null;
    } catch (error) {
      if (
        (error instanceof HttpError && error.response.status === 401) ||
        (error instanceof BraviaError && error.id === 401)
      ) {
        return null;
      }
      throw error;
    }
  }
}
