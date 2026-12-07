import type { BraviaTransport, RpcResponse } from "./transport.ts";

export interface RegistrationOptions {
  /** Stable client ID; reuse it when renewing registration. */
  clientid: string;
  /** Client name shown by the TV. */
  nickname: string;
  /** PIN displayed by the TV for an unregistered client. */
  pin?: string;
}

/** PIN pairing, accessed through `Bravia.accessControl`. */
export class AccessControl {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /**
   * Establishes a session for this client. Reuse a registered `clientid` to renew
   * the session without a PIN. The client retains the session internally.
   * @throws `BraviaError` with code 401 when the TV requests or rejects a PIN.
   */
  actRegister({ clientid, nickname, pin }: RegistrationOptions): Promise<RpcResponse<[]>> {
    return this.transport.call<[]>(
      "accessControl",
      "actRegister",
      [{ clientid, nickname }, [{ function: "WOL", value: "yes" }]],
      {
        headers: pin === undefined ? {} : { Authorization: `Basic ${btoa(":" + pin)}` },
      },
    );
  }
}
