import { expect } from "vitest";
import { http, HttpResponse } from "msw";

let nextTvId = 0;
export const HDMI_1 = "extInput:hdmi?port=1";
export const HDMI_2 = "extInput:hdmi?port=2";
export const CHANNEL = "tv:dvbt?trip=1.2.3&srvName=News";
export const CEC = "extInput:cec?type=player&port=1&logicalAddr=8";
export const MIRRORING = "extInput:widi?port=1";
export const APP_URI = "com.sony.dtv.test.example.video.MainActivity";
const HEADPHONE = { target: "headphone", volume: 8, mute: false, minVolume: 0, maxVolume: 50 };

interface RpcRequest {
  id: number;
  method: string;
  version: string;
  params: unknown[];
}

/** Models TV behavior with synthetic device, input, and app data. */
export class MockTv {
  power = false;
  // Isolate MSW's cookie store across tests without relying on private MSW APIs.
  readonly url = `http://bravia-${++nextTvId}.test:8080`;
  playingUri = HDMI_1;
  activeApp: string | undefined;
  readonly calls: string[] = [];
  readonly registeredClients = new Set<string>();
  private sessionNumber = 0;
  private session: string | undefined;
  tunerReady = false;
  readonly volumes = [
    {
      target: "speaker",
      volume: 20,
      mute: false,
      minVolume: 0,
      maxVolume: 100,
    },
  ];
  readonly content: Record<string, { title: string; uri: string; index: number }[]> = {
    "extInput:hdmi": [
      { title: "HDMI 1", uri: HDMI_1, index: 0 },
      { title: "HDMI 2", uri: HDMI_2, index: 1 },
    ],
    "extInput:cec": [{ title: "Example Player", uri: CEC, index: 0 }],
    "extInput:widi": [{ title: "Wireless Input", uri: MIRRORING, index: 0 }],
    "tv:dvbt": [{ title: "News", uri: CHANNEL, index: 0 }],
  };

  expireSession(): void {
    this.session = undefined;
  }

  connectHeadphones(): void {
    this.volumes.push({ ...HEADPHONE });
  }

  private authorized(request: Request): boolean {
    // MSW appends its stored Set-Cookie values (including attributes) after the request header.
    const cookie = request.headers.get("Cookie")?.split(";", 1)[0];
    return (
      (this.session !== undefined && cookie === `auth=${this.session}`) ||
      request.headers.get("X-Auth-PSK") === "test-psk"
    );
  }

  readonly handlers = [
    http.post(`${this.url}/sony/IRCC`, async ({ request }) => {
      expect(request.headers.get("Content-Type")).toBe("text/xml; charset=UTF-8");
      expect(request.headers.get("SOAPAction")).toBe(
        '"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC"',
      );
      if (!this.authorized(request)) {
        return new HttpResponse(null);
      }
      const body = await request.text();
      expect(body).toMatch(/xmlns:s="http:\/\/schemas.xmlsoap.org\/soap\/envelope\/"/);
      expect(body).toMatch(/<u:X_SendIRCC xmlns:u="urn:schemas-sony-com:service:IRCC:1">/);
      const code = body.match(/<IRCCCode>([^<]+)<\/IRCCCode>/)?.[1];
      expect(code).toBeTruthy();
      this.calls.push(`IRCC:${code}`);
      if (code === "AAAAAQAAAAEAAAASAw==") this.volumes[0]!.volume++;
      if (code === "AAAAAQAAAAEAAAATAw==") this.volumes[0]!.volume--;
      if (code === "AAAAAQAAAAEAAAAvAw==") this.power = false;
      // Real IRCC responses may be XML, not JSON.
      return new HttpResponse(
        '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:X_SendIRCCResponse xmlns:u="urn:schemas-sony-com:service:IRCC:1"/></s:Body></s:Envelope>',
        {
          headers: { "Content-Type": "text/xml" },
        },
      );
    }),
    http.post(`${this.url}/sony/:service`, async ({ request, params: path }) => {
      expect(request.headers.get("Content-Type") ?? "").toMatch(/^application\/json/);
      const rpc = (await request.json()) as RpcRequest;
      expect(rpc.version).toBe("1.0");
      expect(Number.isInteger(rpc.id) && rpc.id >= 1 && rpc.id <= 2_147_483_647).toBe(true);
      this.calls.push(rpc.method);
      const success = (result: unknown[], headers?: [string, string][]) =>
        HttpResponse.json({ id: rpc.id, result }, { headers });
      const error = (code: number, message: string) =>
        HttpResponse.json(
          { id: rpc.id, error: [code, message] },
          {
            status: code === 401 || code === 403 ? code : 200,
            headers: code === 401 ? { "WWW-Authenticate": 'Basic realm="Private Page"' } : {},
          },
        );
      expect(Array.isArray(rpc.params)).toBe(true);

      if (path.service === "accessControl" && rpc.method === "actRegister") {
        const [identity, permissions] = rpc.params as [{ clientid: string }, unknown];
        expect(identity).toMatchObject({
          clientid: expect.any(String),
          nickname: expect.any(String),
        });
        expect(permissions).toStrictEqual([{ function: "WOL", value: "yes" }]);
        if (
          !this.registeredClients.has(identity.clientid) &&
          request.headers.get("Authorization") !== "Basic OjEyMzQ="
        ) {
          return error(401, "Unauthorized");
        }
        this.registeredClients.add(identity.clientid);
        this.session = `tv-session-${++this.sessionNumber}`;
        return success(
          [],
          [
            ["Set-Cookie", `auth=${this.session}; Path=/sony/; Max-Age=1209600`],
            ["Set-Cookie", "unrelated=not-the-session; Path=/"],
          ],
        );
      }

      if (path.service === "system" && rpc.method === "getInterfaceInformation") {
        expect(rpc.params).toStrictEqual([]);
        return success([
          {
            productCategory: "tv",
            productName: "BRAVIA",
            modelName: "BRAVIA Test Model",
            serverName: "",
            interfaceVersion: "5.0.1",
          },
        ]);
      }
      if (path.service === "system" && rpc.method === "getPowerStatus") {
        return success([{ status: this.power ? "active" : "standby" }]);
      }
      if (path.service === "audio" && rpc.method === "getVolumeInformation") {
        return success([this.volumes]);
      }
      if (!this.authorized(request)) {
        return HttpResponse.json(
          {
            id: rpc.id,
            error: [403, "Forbidden"],
            auth_url: {
              default: `${this.url}/sony/webauth/auth_default`,
              tv: "http://127.0.0.1:80/sony/webauth/auth_tv",
            },
          },
          { status: 403 },
        );
      }
      // PIN Basic credentials must not leak into subsequent TV requests.
      expect(request.headers.get("Authorization")).toBeNull();
      const input = rpc.params[0] as Record<string, unknown> | undefined;

      switch (`${String(path.service)}/${rpc.method}`) {
        case "system/getSystemInformation":
          return success([
            {
              product: "TV",
              model: "BRAVIA Test Model",
              name: "BRAVIA",
              language: "eng",
              serial: "1000001",
              macAddr: "02:00:00:00:00:01",
              generation: "5.0.1",
            },
          ]);
        case "system/setPowerStatus":
          expect(typeof input?.status).toBe("boolean");
          this.power = input!.status as boolean;
          return success([]);
        case "avContent/getContentList": {
          expect(typeof input?.source).toBe("string");
          const entries = this.content[input!.source as string];
          if (!entries) return error(3, "Illegal Argument");
          if (input!.source === "tv:dvbt" && !this.tunerReady) return error(7, "Illegal State");
          const start = (input!.stIdx as number | undefined) ?? 0;
          const count = (input!.cnt as number | undefined) ?? 50;
          return success([entries.slice(start, start + count)]);
        }
        case "avContent/getPlayingContentInfo": {
          if (!this.power || this.activeApp) return error(7, "Illegal State");
          const current = Object.entries(this.content)
            .flatMap(([source, entries]) => entries.map((entry) => ({ ...entry, source })))
            .find((entry) => entry.uri === this.playingUri);
          expect(current).toBeDefined();
          return success([current]);
        }
        case "avContent/setPlayContent":
          if (!this.power) return error(7, "Illegal State");
          if (
            !Object.values(this.content)
              .flat()
              .some((entry) => entry.uri === input?.uri)
          ) {
            return error(41001, "Content does not exist");
          }
          this.playingUri = input!.uri as string;
          this.activeApp = undefined;
          return success([]);
        case "appControl/getApplicationList":
          return success([
            [
              {
                title: "Example Video",
                uri: APP_URI,
                icon: `${this.url}/DIAL/icon/${APP_URI}.png`,
              },
              { title: 'An "error" story', uri: "app:test" },
            ],
          ]);
        case "appControl/setActiveApp":
          if (!this.power) return error(7, "Illegal State");
          expect(input?.uri).toBe(APP_URI);
          this.activeApp = input!.uri as string;
          return success([]);
        case "audio/setAudioMute":
          expect(typeof input?.status).toBe("boolean");
          for (const volume of this.volumes) volume.mute = input!.status as boolean;
          return success([0]);
        case "audio/setAudioVolume": {
          expect(typeof input?.volume).toBe("string");
          const volume = this.volumes.find((volume) => volume.target === input?.target)!;
          expect(volume).toBeDefined();
          const command = input!.volume as string;
          volume.volume = /^[+-]/.test(command) ? volume.volume + Number(command) : Number(command);
          return success([0]);
        }
        default:
          return error(12, "No Such Method");
      }
    }),
  ];
}
