import { AccessControl } from "./access-control.ts";
import { AppControl } from "./app-control.ts";
import { Audio } from "./audio.ts";
import { AvContent } from "./av-content.ts";
import { Ircc } from "./ircc.ts";
import { System } from "./system.ts";
import { BraviaTransport, type BraviaOptions } from "./transport.ts";

export { AccessControl, type RegistrationOptions } from "./access-control.ts";
export * from "./app-control.ts";
export * from "./audio.ts";
export * from "./av-content.ts";
export * from "./ircc.ts";
export * from "./system.ts";
export { BraviaError, type BraviaOptions, type RpcResponse } from "./transport.ts";

/**
 * Client for one BRAVIA TV. Configure IP control on the TV before connecting.
 * Requests are not retried; callers manage polling, persistence, and wake readiness.
 */
export class Bravia {
  readonly accessControl: AccessControl;
  readonly appControl: AppControl;
  readonly audio: Audio;
  readonly avContent: AvContent;
  readonly ircc: Ircc;
  readonly system: System;

  constructor(options: BraviaOptions) {
    const transport = new BraviaTransport(options);
    this.accessControl = new AccessControl(transport);
    this.appControl = new AppControl(transport);
    this.audio = new Audio(transport);
    this.avContent = new AvContent(transport);
    this.ircc = new Ircc(transport);
    this.system = new System(transport);
  }
}
