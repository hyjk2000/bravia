import type { BraviaTransport, RpcResponse } from "./transport.ts";

/** Source-based options for the version 1.0 content list request. */
export type GetContentListParams = {
  /** Source identifier to browse, such as `extInput:hdmi`; pass it unchanged. */
  source: string;
  /** Zero-based starting position for this page of results. */
  stIdx?: number;
  /** Maximum number of items requested for this page. */
  cnt?: number;
  /** Optional content-type filter understood by the display. */
  type?: string;
};

/**
 * A content or input entry returned by the display.
 * Optional metadata depends on the source and may be absent.
 */
export type ContentListItem = {
  /** Content or input URI, such as `extInput:hdmi?port=1`. */
  uri: string;
  /** Display title, or null when no title is available. */
  title?: string | null;
  /** Position of the entry in the source's content list, when supplied. */
  index?: number;
  /** Display number associated with the entry. */
  dispNum?: string;
  originalDispNum?: string;
  /** Broadcast triplet identifier reported by the display. */
  tripletStr?: string;
  programNum?: number;
  programMediaType?: string;
  startDateTime?: string;
  durationSec?: number;
  channelName?: string;
  isProtected?: boolean;
  /** Direct remote-selection number reported for the entry. */
  directRemoteNum?: number;
  isAlreadyPlayed?: boolean;
};

/**
 * The current content or selected external input.
 * Additional metadata is optional and varies with the source.
 */
export type PlayingContentInfo = {
  /** URI of the current content or input. */
  uri: string;
  source?: string;
  /** Display title, or null when no title is available. */
  title?: string | null;
  /** Display number associated with the current selection. */
  dispNum?: string;
  originalDispNum?: string;
  /** Broadcast triplet identifier reported by the display. */
  tripletStr?: string;
  programNum?: number;
  programTitle?: string;
  startDateTime?: string;
  durationSec?: number;
  playSpeed?: string;
  bivl_serviceId?: string;
  bivl_assetId?: string;
  bivl_provider?: string;
  mediaType?: string;
};

export type SetPlayContentParams = {
  /** Content or input URI returned by the display; pass it unchanged. */
  uri: string;
};

/** Browse available content and inputs, inspect playback, and select content. */
export class AvContent {
  private readonly transport: BraviaTransport;

  constructor(transport: BraviaTransport) {
    this.transport = transport;
  }

  /**
   * Fetch one page of content or inputs using the version 1.0 source-based API.
   * Pagination is explicit: call again with adjusted `stIdx` and `cnt` to fetch
   * further pages; this method does not combine pages.
   */
  public getContentList(params: GetContentListParams): Promise<RpcResponse<[ContentListItem[]]>> {
    return this.transport.call<[ContentListItem[]]>("avContent", "getContentList", [params]);
  }

  public getPlayingContentInfo(): Promise<RpcResponse<[PlayingContentInfo]>> {
    return this.transport.call<[PlayingContentInfo]>("avContent", "getPlayingContentInfo");
  }

  /**
   * Select content or an external input by its URI.
   * USB and DLNA media-file playback is not supported by this operation.
   */
  public setPlayContent(params: SetPlayContentParams): Promise<RpcResponse<[]>> {
    return this.transport.call<[]>("avContent", "setPlayContent", [params]);
  }
}
