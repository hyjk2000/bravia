# @hyjk2000/bravia-sdk

## 0.3.0

### Minor Changes

- 30ffc1e: - `actRegister` now passes through API response and keeps cookies internal. Resume session by calling `actRegister` with the registered client ID.
  - `HttpError` is now removed and the client always parse error code in JSON-RPC response body.

## 0.2.0

### Minor Changes

- 86d61f2: Add missing remote keys from Sony's IRCC-IP reference.

### Patch Changes

- bc059c7: Document public SDK interfaces in JSDoc and streamline the usage guide.

## 0.1.0

### Minor Changes

- df11888: Replace ky with native fetch, retaining HTTP status errors, authentication cookies,
  and no automatic retries. Add a configurable timeoutMs client option, defaulting
  to a 10-second deadline for requests and JSON body reads.
