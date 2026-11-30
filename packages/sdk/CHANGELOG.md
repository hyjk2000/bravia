# @hyjk2000/bravia-sdk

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
