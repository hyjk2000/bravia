import type { BraviaTransport, RpcResponse } from "./transport.ts";

export interface Application {
  title: string;
  /** Application URI usable with `setActiveApp`. */
  uri: string;
  /** Icon URL; an absent or empty value means no icon is provided. */
  icon?: string;
}

export interface SetActiveAppParams {
  /** Target application URI, such as one returned by `getApplicationList`. */
  uri: string;
}

export interface GetApplicationListResponse extends RpcResponse<[Application[]]> {}

export interface SetActiveAppResponse extends RpcResponse<[]> {}

/** Application discovery and launch controls, available through `Bravia.appControl`. */
export class AppControl {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /** Lists applications reported by the display, including their launch URIs. */
  getApplicationList(): Promise<GetApplicationListResponse> {
    return this.transport.call<[Application[]]>("appControl", "getApplicationList");
  }

  setActiveApp(params: SetActiveAppParams): Promise<SetActiveAppResponse> {
    return this.transport.call<[]>("appControl", "setActiveApp", [params]);
  }
}
