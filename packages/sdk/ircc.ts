import type { BraviaTransport } from "./transport.ts";

/**
 * Remote keys and IRCC codes
 * @see https://pro-bravia.sony.net/remote-display-control/ircc-ip/#accordion_5
 */
export const IRCC_CODES = {
  Power: "AAAAAQAAAAEAAAAVAw==",
  Input: "AAAAAQAAAAEAAAAlAw==",
  SyncMenu: "AAAAAgAAABoAAABYAw==",
  Hdmi1: "AAAAAgAAABoAAABaAw==",
  Hdmi2: "AAAAAgAAABoAAABbAw==",
  Hdmi3: "AAAAAgAAABoAAABcAw==",
  Hdmi4: "AAAAAgAAABoAAABdAw==",
  Num1: "AAAAAQAAAAEAAAAAAw==",
  Num2: "AAAAAQAAAAEAAAABAw==",
  Num3: "AAAAAQAAAAEAAAACAw==",
  Num4: "AAAAAQAAAAEAAAADAw==",
  Num5: "AAAAAQAAAAEAAAAEAw==",
  Num6: "AAAAAQAAAAEAAAAFAw==",
  Num7: "AAAAAQAAAAEAAAAGAw==",
  Num8: "AAAAAQAAAAEAAAAHAw==",
  Num9: "AAAAAQAAAAEAAAAIAw==",
  Num0: "AAAAAQAAAAEAAAAJAw==",
  Dot: "AAAAAgAAAJcAAAAdAw==",
  CC: "AAAAAgAAAJcAAAAoAw==",
  Red: "AAAAAgAAAJcAAAAlAw==",
  Green: "AAAAAgAAAJcAAAAmAw==",
  Yellow: "AAAAAgAAAJcAAAAnAw==",
  Blue: "AAAAAgAAAJcAAAAkAw==",
  Up: "AAAAAQAAAAEAAAB0Aw==",
  Down: "AAAAAQAAAAEAAAB1Aw==",
  Right: "AAAAAQAAAAEAAAAzAw==",
  Left: "AAAAAQAAAAEAAAA0Aw==",
  Confirm: "AAAAAQAAAAEAAABlAw==",
  Help: "AAAAAgAAAMQAAABNAw==",
  Display: "AAAAAQAAAAEAAAA6Aw==",
  Options: "AAAAAgAAAJcAAAA2Aw==",
  Back: "AAAAAgAAAJcAAAAjAw==",
  Home: "AAAAAQAAAAEAAABgAw==",
  VolumeUp: "AAAAAQAAAAEAAAASAw==",
  VolumeDown: "AAAAAQAAAAEAAAATAw==",
  Mute: "AAAAAQAAAAEAAAAUAw==",
  Audio: "AAAAAQAAAAEAAAAXAw==",
  ChannelUp: "AAAAAQAAAAEAAAAQAw==",
  ChannelDown: "AAAAAQAAAAEAAAARAw==",
  Play: "AAAAAgAAAJcAAAAaAw==",
  Pause: "AAAAAgAAAJcAAAAZAw==",
  Stop: "AAAAAgAAAJcAAAAYAw==",
  FlashPlus: "AAAAAgAAAJcAAAB4Aw==",
  FlashMinus: "AAAAAgAAAJcAAAB5Aw==",
  Prev: "AAAAAgAAAJcAAAA8Aw==",
  Next: "AAAAAgAAAJcAAAA9Aw==",
  Rewind: "AAAAAgAAAJcAAAAbAw==",
  Forward: "AAAAAgAAAJcAAAAcAw==",
  Exit: "AAAAAQAAAAEAAABjAw==",
  PowerOff: "AAAAAQAAAAEAAAAvAw==",
} as const;

export class Ircc {
  private readonly transport: BraviaTransport;

  /** Use `Bravia.ircc` to access remote-control actions. */
  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /**
   * Send one remote-control key action.
   * The effect depends on the active screen and the display's supported keys.
   *
   * @param code Base64-encoded IRCC code, such as a value from `IRCC_CODES`.
   */
  public sendCode(code: string): Promise<void> {
    const escapedCode = code.replace(/[&<>]/g, (character) => {
      switch (character) {
        case "&":
          return "&amp;";
        case "<":
          return "&lt;";
        default:
          return "&gt;";
      }
    });

    return this.transport.postIrcc(`<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:X_SendIRCC xmlns:u="urn:schemas-sony-com:service:IRCC:1">
      <IRCCCode>${escapedCode}</IRCCCode>
    </u:X_SendIRCC>
  </s:Body>
</s:Envelope>`);
  }
}
