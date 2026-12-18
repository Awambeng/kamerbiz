// Synthetic OIDC provider for the isolated browser stack. Never deploy this service.
import { createServer } from "node:http";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "synthetic", use: "sig", alg: "RS256" };
const issuer = "http://localhost:18999";
const codes = new Map();
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const escape = (value) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const token = (claims) => {
  const body = encode({ alg: "RS256", kid: "synthetic", typ: "JWT" }) + "." + encode(claims);
  return body + "." + sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url");
};
createServer(async (req, res) => {
  const url = new URL(req.url, issuer);
  const json = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  };
  if (url.pathname === "/health") return json(200, { synthetic: true });
  if (url.pathname === "/jwks") return json(200, { keys: [jwk] });
  if (url.pathname === "/auth" || url.pathname === "/approve") {
    const redirect = url.searchParams.get("redirect_uri");
    if (redirect !== "http://localhost:18081/realms/kamerbiz/broker/google/endpoint")
      return json(400, { error: "invalid_redirect_uri" });
    if (url.searchParams.get("client_id") !== "kamerbiz-fixture")
      return json(400, { error: "invalid_client" });
    if (url.pathname === "/auth") {
      const fields = [...url.searchParams]
        .map(
          ([key, value]) => `<input type="hidden" name="${escape(key)}" value="${escape(value)}">`,
        )
        .join("");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      return res.end(
        `<!doctype html><html lang="en"><title>Synthetic identity</title><main><h1>Test identity provider</h1><p>Fictional accounts only.</p><form action="/approve">${fields}<label>Test email <input name="email" type="email" required></label><button>Continue with test identity</button><button name="cancel" value="yes" formnovalidate>Cancel test login</button></form></main></html>`,
      );
    }
    const destination = new URL(redirect);
    destination.searchParams.set("state", url.searchParams.get("state") ?? "");
    if (url.searchParams.has("cancel")) destination.searchParams.set("error", "access_denied");
    else {
      const email = url.searchParams.get("email") ?? "";
      if (!email.endsWith("@example.invalid"))
        return json(400, { error: "fictional_email_required" });
      const code = randomBytes(24).toString("base64url");
      codes.set(code, { email, nonce: url.searchParams.get("nonce"), created: Date.now() });
      destination.searchParams.set("code", code);
    }
    res.writeHead(302, { Location: destination.href, "Cache-Control": "no-store" });
    return res.end();
  }
  if (url.pathname === "/token" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 10000) return json(413, {});
    }
    const form = new URLSearchParams(body),
      record = codes.get(form.get("code"));
    codes.delete(form.get("code"));
    if (!record || Date.now() - record.created > 60000)
      return json(400, { error: "invalid_grant" });
    const now = Math.floor(Date.now() / 1000),
      claims = {
        iss: issuer,
        aud: "kamerbiz-fixture",
        sub: createHash("sha256").update(record.email).digest("hex"),
        email: record.email,
        email_verified: true,
        name: "Google Pilot",
        given_name: "Google",
        family_name: "Pilot",
        nonce: record.nonce,
        iat: now,
        exp: now + 120,
      };
    const jwt = token(claims);
    return json(200, { access_token: jwt, id_token: jwt, token_type: "Bearer", expires_in: 120 });
  }
  if (url.pathname === "/userinfo") {
    try {
      return json(
        200,
        JSON.parse(
          Buffer.from(
            req.headers.authorization.split(" ")[1].split(".")[1],
            "base64url",
          ).toString(),
        ),
      );
    } catch {
      return json(401, {});
    }
  }
  return json(404, {});
}).listen(18999, "0.0.0.0", () => process.stdout.write("Synthetic identity provider ready\n"));
