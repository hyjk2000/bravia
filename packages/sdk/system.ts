import type { BraviaTransport, RpcResponse } from "./transport.ts";

/** Product and API identity reported by the display's REST server. */
export interface InterfaceInformation {
  /** Broad device category, such as `"tv"`. */
  productCategory: string;
  /** Product family within the device category, such as `"BRAVIA"`. */
  productName: string;
  modelName: string;
  /** REST server name; may be empty when no distinction is needed. */
  serverName: string;
  /** Category-specific interface revision, expressed as `X.Y.Z`. */
  interfaceVersion: string;
}

export interface SystemInformation {
  /** Device category, such as `"TV"`. */
  product: string;
  /** ISO 639 three-letter language code; may be absent or empty. */
  language?: string;
  model: string;
  /** Device serial identifier; may be absent or empty. */
  serial?: string;
  /** Device MAC address; may be absent or empty. */
  macAddr?: string;
  /** Product family name, such as `"BRAVIA"`. */
  name: string;
  /** Category-specific product generation in `X.Y.Z` form; may be absent or empty. */
  generation?: string;
}

export interface PowerStatus {
  /** `"active"` means powered on; `"standby"` means powered off. */
  status: "active" | "standby";
}

export interface SetPowerStatusParams {
  /** `true` requests power on; `false` requests power off. */
  status: boolean;
}

export interface GetInterfaceInformationResponse extends RpcResponse<[InterfaceInformation]> {}

export interface GetSystemInformationResponse extends RpcResponse<[SystemInformation]> {}

export interface GetPowerStatusResponse extends RpcResponse<[PowerStatus]> {}

export interface SetPowerStatusResponse extends RpcResponse<[]> {}

/** Device information and power controls, available through `Bravia.system`. */
export class System {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  getInterfaceInformation(): Promise<GetInterfaceInformationResponse> {
    return this.transport.call<[InterfaceInformation]>("system", "getInterfaceInformation");
  }

  getSystemInformation(): Promise<GetSystemInformationResponse> {
    return this.transport.call<[SystemInformation]>("system", "getSystemInformation");
  }

  /** Reads the current power state; powered-off displays may not respond. */
  getPowerStatus(): Promise<GetPowerStatusResponse> {
    return this.transport.call<[PowerStatus]>("system", "getPowerStatus");
  }

  /**
   * Requests a power-state change, without waiting for the display to become ready.
   * Power-on availability depends on the display's sleep and Remote start settings.
   */
  setPowerStatus(params: SetPowerStatusParams): Promise<SetPowerStatusResponse> {
    return this.transport.call<[]>("system", "setPowerStatus", [params]);
  }
}
