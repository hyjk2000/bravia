# Sony BRAVIA SDK

TypeScript client for Sony BRAVIA JSON-RPC and IRCC-IP APIs.

Requires Node.js 24+ and a network-accessible BRAVIA TV with IP control enabled.
Supported APIs vary by model and firmware.

Use a trusted local network; do not expose the TV's control ports to the internet.

## Installation

```sh
pnpm install @hyjk2000/bravia-sdk
```

## Usage

Enable pre-shared-key authentication on the TV and set `BRAVIA_PSK` to its key:

```ts
import { Bravia, IRCC_CODES } from "@hyjk2000/bravia-sdk";

const tv = new Bravia({
  baseUrl: "http://192.168.1.50:80",
  psk: process.env.BRAVIA_PSK,
  timeoutMs: 10_000, // Optional request deadline; defaults to 10 seconds.
});

const {
  result: [power],
} = await tv.system.getPowerStatus();

if (power.status === "active") {
  await tv.avContent.setPlayContent({ uri: "extInput:hdmi?port=1" });
  await tv.audio.setAudioVolume({ target: "speaker", volume: "25" });
  await tv.ircc.sendCode(IRCC_CODES.VolumeUp);
}
```

## Authentication

Pass a pre-shared key as `psk` for TVs configured to use one.

### PIN registration and session renewal

For TVs configured for PIN pairing, reuse a stable `clientid` each time
you create a client or the TV rejects an expired session.

```ts
import { Bravia, BraviaError } from "@hyjk2000/bravia-sdk";

const tv = new Bravia({ baseUrl: "http://192.168.1.100" });
const clientid = "my-app:stable-uuid";
const nickname = "My app";

try {
  await tv.accessControl.actRegister({ clientid, nickname });
} catch (error) {
  if (!(error instanceof BraviaError) || error.id !== 401) throw error;
  const pin = await readPinFromUser(); // The TV displays the PIN.
  await tv.accessControl.actRegister({ clientid, nickname, pin });
}
```

Persist the `clientid`. The SDK keeps the session cookie for this instance.
Call `actRegister({ clientid, nickname })` with a registered `clientid` to
establish a fresh session without a PIN.

## Application responsibilities

- Manage polling, cached state, credential storage, and content pagination.
- Wait for the TV to accept content requests after powering it on. A suspended
  TV may need Wake-on-LAN, which the SDK does not provide.

## Errors

`BraviaError.id` is the Sony error code; `requestId` is the request correlation
ID. Network and timeout errors propagate separately.

Requests have a configurable `timeoutMs` deadline (10 seconds by default),
including JSON response body reads.
Commands are not automatically retried; retrying a volume step or remote key can
repeat an action the TV already performed, even if the request timed out.

## API documentation

Public methods, parameters, responses, and remote keys are documented in JSDoc.

### Protocol sources

- [Sony REST structure and authentication](https://pro-bravia.sony.net/remote-display-control/rest-api/structure/)
- [Sony API reference](https://pro-bravia.sony.net/remote-display-control/rest-api/reference/)
- [Sony IRCC-IP and power-management guidance](https://pro-bravia.sony.net/remote-display-control/ircc-ip/)

These references cover professional displays. The SDK also uses consumer-TV PIN
registration and the older, source-based content-list API; Sony's reference lists
the newer v1.5 content-list API.

## Development

See the [monorepo README](../../README.md) for setup. From the repository root,
run SDK tests with `pnpm --filter @hyjk2000/bravia-sdk test`, or build and run
`pnpm repl` for an interactive client.

## License

MIT.
