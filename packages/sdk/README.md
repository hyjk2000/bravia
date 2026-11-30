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

Pass a pre-shared key as `psk` or a saved session cookie as `cookie`.

### PIN registration and persisted sessions

For TVs configured for PIN pairing instead of a pre-shared key:

```ts
const tv = new Bravia({ baseUrl: "http://192.168.1.100" });
const controller = {
  clientid: "my-controller:stable-uuid",
  nickname: "My controller",
};

await tv.accessControl.actRegister(controller);
// Obtain the PIN displayed by the TV, then submit it with the same identity.
const cookie = await tv.accessControl.actRegister({
  ...controller,
  pin: "1234",
});

if (cookie !== null) {
  // Save securely. In a later process, restore the session:
  const restored = new Bravia({
    baseUrl: "http://192.168.1.100",
    cookie,
  });
}
```

Keep the controller identity across registrations. A null result does not confirm
pairing; see `actRegister` JSDoc for its return conditions. Save `tv.cookie` after
later requests to retain session updates.

## Application responsibilities

- Manage polling, cached state, credential storage, and content pagination.
- Wait for the TV to accept content requests after powering it on. A suspended
  TV may need Wake-on-LAN, which the SDK does not provide.

## Errors

`BraviaError.id` is the Sony error code; `requestId` is the request correlation
ID. HTTP and network errors propagate separately.

Requests have a configurable `timeoutMs` deadline (10 seconds by default),
including JSON response body reads. HTTP errors expose `response.status`.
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
