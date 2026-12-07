import { expect, test, vi } from "vitest";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { format } from "node:util";
import { BraviaError } from "@hyjk2000/bravia-sdk";
import type { Logging } from "homebridge";
import { Authentication } from "./authentication.ts";

test("a configured PSK uses the same client and never attempts PIN registration", async () => {
  const info = vi.fn();
  const quiet = () => {};
  const log: Logging = Object.assign(quiet, {
    prefix: "test",
    info,
    success: quiet,
    warn: quiet,
    error: quiet,
    debug: quiet,
    log: quiet,
  });
  const authentication = new Authentication({
    config: { name: "TV", ip: "127.0.0.1", psk: "configured-psk" },
    baseUrl: "http://127.0.0.1",
    clientid: "homebridge",
    log,
  });
  let valid = false;
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    if (typeof init?.body !== "string") throw new Error("Expected a JSON-RPC request body");
    const { id } = JSON.parse(init.body) as { id: number };
    return valid
      ? Response.json({ id, result: [{ model: "BRAVIA" }] })
      : Response.json({ id, error: [403, "Forbidden"] }, { status: 403 });
  });
  try {
    await expect(authentication.authenticate()).rejects.toMatchObject({ id: 403, requestId: 1 });
    valid = true;
    const client = await authentication.authenticate();
    await expect(authentication.authenticate()).resolves.toBe(client);

    authentication.refreshAfterFailure(new BraviaError("Forbidden", 403, 3));
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetch.mock.calls) {
      expect(url).toEqual(new URL("http://127.0.0.1/sony/system"));
      expect(new Headers(init?.headers).get("X-Auth-PSK")).toBe("configured-psk");
    }
    expect(info).not.toHaveBeenCalled();
  } finally {
    authentication.stop();
    fetch.mockRestore();
  }
});

test("concurrent PIN sessions use reachable free ports and preserve pairing and shutdown", async () => {
  const registered = new Set<string>();
  let issuedSessions = 0;
  let activeCookie: string | undefined;
  let renewals = 0;
  const renewed = Promise.withResolvers<void>();
  const tv = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      const { id, method, params } = JSON.parse(body) as {
        id: number;
        method: string;
        params: [{ clientid: string }];
      };
      response.setHeader("Content-Type", "application/json");
      if (method === "getSystemInformation") {
        if (activeCookie !== undefined && request.headers.cookie === activeCookie) {
          response.end(JSON.stringify({ id, result: [{ model: "BRAVIA" }] }));
        } else {
          response.writeHead(403);
          response.end(JSON.stringify({ id, error: [403, "Forbidden"] }));
        }
        return;
      }
      const { clientid } = params[0];
      if (registered.has(clientid)) {
        renewals++;
      } else if (request.headers.authorization !== `Basic ${btoa(":1234")}`) {
        response.writeHead(401);
        response.end(JSON.stringify({ id, error: [401, "Unauthorized"] }));
        return;
      }
      registered.add(clientid);
      activeCookie = `auth=paired-${++issuedSessions}`;
      response.setHeader("Set-Cookie", `${activeCookie}; Path=/sony/`);
      response.end(JSON.stringify({ id, result: [] }));
      if (renewals) renewed.resolve();
    });
  });
  tv.listen(0, "127.0.0.1");
  await once(tv, "listening");
  const address = tv.address() as AddressInfo;
  const start = (name: string) => {
    const page = Promise.withResolvers<URL>();
    const quiet = () => {};
    const log: Logging = Object.assign(quiet, {
      prefix: "test",
      info: (...args: unknown[]) => {
        const match = format(...args).match(/http:\/\/\S+/);
        if (match) {
          const url = new URL(match[0]);
          url.hostname = "127.0.0.1";
          page.resolve(url);
        }
      },
      success: quiet,
      warn: quiet,
      error: quiet,
      debug: quiet,
      log: quiet,
    });
    const authentication = new Authentication({
      config: { name, ip: "127.0.0.1" },
      baseUrl: `http://127.0.0.1:${address.port}`,
      clientid: name,
      log,
    });
    const result = authentication.authenticate();
    const ready = Promise.race([
      page.promise,
      result.then(() => {
        throw new Error("Expected a PIN challenge");
      }),
    ]);
    return { authentication, result, ready };
  };
  const first = start("First TV");
  const second = start("Second TV");
  try {
    const [firstUrl, secondUrl] = await Promise.all([first.ready, second.ready]);
    expect(firstUrl.port).not.toBe(secondUrl.port);
    for (const url of [firstUrl, secondUrl]) {
      const page = await fetch(url);
      expect(page.status).toBe(200);
      await page.text();
    }
    const pairUrl = new URL(`${firstUrl.pathname}/pair`, firstUrl);
    const rejected = await fetch(pairUrl, {
      method: "POST",
      headers: { Origin: "http://untrusted.invalid" },
      body: new URLSearchParams({ pin: "1234" }),
    });
    expect(rejected.status).toBe(403);
    await rejected.text();
    const wrongPin = await fetch(pairUrl, {
      method: "POST",
      body: new URLSearchParams({ pin: "0000" }),
    });
    expect(wrongPin.status).toBe(401);
    await wrongPin.text();
    const paired = await fetch(pairUrl, {
      method: "POST",
      headers: { Origin: firstUrl.origin },
      body: new URLSearchParams({ pin: "1234" }),
    });
    expect(paired.status).toBe(200);
    await paired.text();
    const client = await first.result;
    await expect(client.system.getSystemInformation()).resolves.toMatchObject({
      result: [{ model: "BRAVIA" }],
    });
    activeCookie = undefined;
    await expect(client.system.getSystemInformation()).rejects.toMatchObject({ id: 403 });
    const expired = new BraviaError("Forbidden", 403, 1);
    first.authentication.refreshAfterFailure(expired);
    first.authentication.refreshAfterFailure(expired);
    await renewed.promise;
    await expect
      .poll(() => client.system.getSystemInformation())
      .toMatchObject({
        result: [{ model: "BRAVIA" }],
      });
    expect(renewals).toBe(1);
    const cancelled = expect(second.result).rejects.toThrow("TV authentication stopped.");
    second.authentication.stop();
    await cancelled;
    await expect(fetch(secondUrl)).rejects.toThrow();
  } finally {
    first.authentication.stop();
    second.authentication.stop();
    await Promise.allSettled([first.result, second.result]);
    tv.closeAllConnections();
    tv.close();
    await once(tv, "close");
  }
});
