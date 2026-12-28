import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { request, requestErrorStatus, recoveryMessage } from "./request.mjs";

async function serve(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test("a stalled write times out without being replayed", { timeout: 10_000 }, async (t) => {
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => deadline.signal);
  let received;
  const arrival = new Promise((resolve) => {
    received = resolve;
  });
  let writes = 0;
  const url = await serve(t, (req) => {
    if (req.method === "POST") writes++;
    req.resume();
    received();
  });
  const rejected = assert.rejects(
    request(url, { method: "POST", body: "synthetic order" }, { timeoutMs: 150 }),
    { name: "TimeoutError" },
  );
  await arrival;
  deadline.abort(new DOMException("Synthetic deadline", "TimeoutError"));
  await rejected;
  assert.equal(writes, 1);
});

test(
  "the deadline covers a stalled response body after headers arrive",
  { timeout: 10_000 },
  async (t) => {
    const deadline = new AbortController();
    t.mock.method(AbortSignal, "timeout", () => deadline.signal);
    const url = await serve(t, (_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"pending":');
    });
    const response = await request(url, {}, { timeoutMs: 150 });
    assert.equal(response.status, 200);
    const rejected = assert.rejects(response.json(), { name: "TimeoutError" });
    deadline.abort(new DOMException("Synthetic deadline", "TimeoutError"));
    await rejected;
  },
);

test("late authentication cannot dispatch a timed-out request", async (t) => {
  let requests = 0;
  const url = await serve(t, (_req, res) => {
    requests++;
    res.end();
  });
  let finishToken;
  const token = new Promise((resolve) => {
    finishToken = resolve;
  });
  await assert.rejects(
    request(url, { method: "POST" }, { timeoutMs: 30, getAccessToken: () => token }),
    { name: "TimeoutError" },
  );
  finishToken("synthetic-token");
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requests, 0);
});

test("caller cancellation stops authentication and body reads", async (t) => {
  let requests = 0;
  const url = await serve(t, (_req, res) => {
    requests++;
    res.writeHead(200);
    res.write("partial");
  });
  const before = new AbortController();
  before.abort();
  await assert.rejects(request(url, { signal: before.signal }), { name: "AbortError" });
  assert.equal(requests, 0);

  const duringToken = new AbortController();
  let finishToken;
  const pending = request(
    url,
    { signal: duringToken.signal },
    {
      getAccessToken: () =>
        new Promise((resolve) => {
          finishToken = resolve;
        }),
    },
  );
  await Promise.resolve();
  duringToken.abort();
  await assert.rejects(pending, { name: "AbortError" });
  finishToken("synthetic-token");
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(requests, 0);

  const duringBody = new AbortController();
  const response = await request(url, { signal: duringBody.signal });
  const body = response.text();
  duringBody.abort();
  await assert.rejects(body, { name: "AbortError" });
});

test("successful authenticated requests preserve headers, payload and HTTP errors", async (t) => {
  const url = await serve(t, (req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      if (req.url === "/empty") {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(req.url === "/conflict" ? 409 : 200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          body,
          authorization: req.headers.authorization,
          custom: req.headers["x-test"],
        }),
      );
    });
  });
  const response = await request(
    new Request(url, { headers: { "X-Test": "preserved" } }),
    {
      method: "POST",
      body: "payload",
    },
    { getAccessToken: async () => "synthetic-token" },
  );
  assert.deepEqual(await response.json(), {
    body: "payload",
    authorization: "Bearer synthetic-token",
    custom: "preserved",
  });
  assert.equal(response.url, url + "/");
  assert.equal((await request(url + "/conflict")).status, 409);
  const empty = await request(url + "/empty");
  assert.equal(empty.status, 204);
  assert.equal(await empty.text(), "");
});

test("multipart uploads receive the longer deadline without changing their body", async (t) => {
  const durations = [];
  const original = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (duration) => {
    durations.push(duration);
    return original(duration);
  });
  let uploaded = "";
  const url = await serve(t, (req, res) => {
    req.on("data", (chunk) => {
      uploaded += chunk;
    });
    req.on("end", () => res.end("received"));
  });
  const form = new FormData();
  form.set("evidence", new Blob(["synthetic receipt"]), "receipt.txt");
  assert.equal(await (await request(url, { method: "POST", body: form })).text(), "received");
  await (await request(url)).text();
  assert.deepEqual(durations, [120_000, 30_000]);
  assert.match(uploaded, /synthetic receipt/);
});

test("connection failure and timeout have distinct, cautious bilingual guidance", async (t) => {
  const url = await serve(t, (req) => req.socket.destroy());
  await assert.rejects(request(url), (error) => requestErrorStatus(error) === 0);
  assert.equal(requestErrorStatus(new DOMException("late", "TimeoutError")), -1);
  assert.match(recoveryMessage("en", -1), /taking too long.*saved before trying again/);
  assert.match(recoveryMessage("fr", -1), /trop de temps.*enregistrée avant de réessayer/);
  assert.match(recoveryMessage("en", 0), /Connection interrupted/);
  assert.match(recoveryMessage("fr", 0), /Connexion interrompue/);
  assert.match(recoveryMessage("en", 401), /Sign in again/);
  assert.match(recoveryMessage("fr", 401), /Reconnectez-vous/);
  assert.equal(recoveryMessage("en", 403), undefined);
});
