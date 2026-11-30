import type { BraviaTransport, RpcResponse } from "./transport.ts";

/** Current audio state and supported volume range for one output. */
export interface VolumeInformation {
  /** Output identifier, such as `"speaker"` or `"headphone"`. */
  target: string;
  volume: number;
  mute: boolean;
  minVolume: number;
  maxVolume: number;
}

/** Global mute setting, without selecting an individual output. */
export interface SetAudioMuteParams {
  /** `true` mutes audio; `false` unmutes it. */
  status: boolean;
}

export interface SetAudioVolumeParams {
  /** Output identifier, such as `"speaker"` or `"headphone"`; `""` selects all outputs. */
  target: string;
  /** Absolute level (`"25"`) or relative change (`"+1"` or `"-1"`), using the target's volume range. */
  volume: string;
}

/** RPC response with the output states and their individual volume limits in `result[0]`. */
export interface GetVolumeInformationResponse extends RpcResponse<[VolumeInformation[]]> {}

/** Mute-change acknowledgment with `result: [0]`; zero is not a mute state. */
export interface SetAudioMuteResponse extends RpcResponse<[0]> {}

/** Volume-change acknowledgment with `result: [0]`; zero is not the resulting volume. */
export interface SetAudioVolumeResponse extends RpcResponse<[0]> {}

/** Audio level and mute controls, available through `Bravia.audio`. */
export class Audio {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /** Reads volume, mute state, and volume limits for each reported audio output. */
  getVolumeInformation(): Promise<GetVolumeInformationResponse> {
    return this.transport.call<[VolumeInformation[]]>("audio", "getVolumeInformation");
  }

  /**
   * Changes the global audio mute setting.
   */
  setAudioMute(params: SetAudioMuteParams): Promise<SetAudioMuteResponse> {
    return this.transport.call<[0]>("audio", "setAudioMute", [params]);
  }

  /**
   * Sets or adjusts an output's volume using that output's reported limits.
   */
  setAudioVolume(params: SetAudioVolumeParams): Promise<SetAudioVolumeResponse> {
    return this.transport.call<[0]>("audio", "setAudioVolume", [params]);
  }
}
