---
"@hyjk2000/bravia-sdk": minor
---

- `actRegister` now passes through API response and keeps cookies internal. Resume session by calling `actRegister` with the registered client ID.
- `HttpError` is now removed and the client always parse error code in JSON-RPC response body.
