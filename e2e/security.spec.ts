import { createHmac, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";
import { Pool } from "pg";

const ORIGIN = "http://localhost:3000";
const V1_PASSWORD = "Old-V1-Password-1";
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const newEmail = () => `sec-${randomBytes(6).toString("hex")}@example.com`;
const newPassword = () => `Aa1${randomBytes(9).toString("hex")}`;
const newIp = () => `10.${[...randomBytes(3)].join(".")}`;

function post(request: APIRequestContext, data: object, path = "/api/auth"): Promise<APIResponse> {
  return request.post(path, { headers: { origin: ORIGIN, "x-forwarded-for": newIp() }, data });
}

async function register(request: APIRequestContext, email = newEmail()) {
  const password = newPassword();
  const response = await post(request, { action: "register", email, display_name: "Test", password });
  expect(response.status(), await response.text()).toBe(200);
  return { email, password };
}

const login = (request: APIRequestContext, email: string, password: string) =>
  post(request, { action: "login", email, password });

/** Six-digit code an authenticator app would show now for this base32 secret. */
function totp(secret: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/[^A-Z2-7]/g, "")]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Makes the sessions of an account look opened an hour ago. */
const ageSessions = (email: string) =>
  pool.query(
    `UPDATE user_sessions SET created_at = NOW() - INTERVAL '1 hour'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
    [email]
  );

const googleLogin = (request: APIRequestContext, email: string) =>
  request.get(`/auth/callback?code=${encodeURIComponent(email)}`, {
    headers: { cookie: "ankora_google_pkce=test-verifier" },
    maxRedirects: 0,
  });

test.afterAll(() => pool.end());

test("a V1 password opens a new V2 account but never an existing one", async ({ request }) => {
  const { email, password } = await register(request);
  expect((await login(request, email, V1_PASSWORD)).status()).toBe(401);
  expect((await login(request, email, password)).status()).toBe(200);
  const v1Email = newEmail();
  expect((await login(request, v1Email, V1_PASSWORD)).status()).toBe(200);
  expect((await login(request, v1Email, V1_PASSWORD)).status()).toBe(200);
});

test("signing up with the admin address does not give admin rights", async ({ request }) => {
  const email = "admin@example.com";
  await pool.query("DELETE FROM users WHERE email = $1", [email]);
  await register(request, email);
  const result = await pool.query("SELECT is_admin FROM users WHERE email = $1", [email]);
  expect(result.rows).toEqual([{ is_admin: false }]);
});

test("sensitive changes ask for the password again", async ({ request }) => {
  const { email, password } = await register(request);
  await ageSessions(email);
  const next = newEmail();
  const sensitive: Array<[object, string]> = [
    [{ action: "update_profile", email: next }, "/api/auth"],
    [{ action: "delete_account", confirm_text: "SUPPRIMER" }, "/api/auth"],
    [{ action: "setup" }, "/api/auth/2fa"],
    [{ action: "register_options" }, "/api/auth/passkey"],
  ];
  for (const [data, path] of sensitive) {
    const refused = await post(request, data, path);
    expect(refused.status(), path).toBe(403);
    expect((await refused.json()).code).toBe("reauth_required");
    expect((await post(request, { ...data, current_password: "wrong" }, path)).status()).toBe(403);
  }
  // Everyday profile changes stay as simple as before.
  expect((await post(request, { action: "update_profile", display_name: "Léa", email })).status()).toBe(200);
  for (const [data, path] of [sensitive[0], sensitive[2], sensitive[3], sensitive[1]]) {
    const accepted = await post(request, { ...data, current_password: password }, path);
    expect(accepted.status(), await accepted.text()).toBe(200);
  }
  expect((await pool.query("SELECT 1 FROM users WHERE email = $1", [next])).rows).toEqual([]);
});

test("deleting an account erases its sign-in record, never someone else's", async ({ request }) => {
  await pool.query("CREATE SCHEMA IF NOT EXISTS auth");
  await pool.query("CREATE TABLE IF NOT EXISTS auth.users (email TEXT)");
  const recordOf = async (email: string) =>
    (await pool.query("SELECT 1 FROM auth.users WHERE email = $1", [email])).rowCount;
  const remove = (current_password: string) =>
    post(request, { action: "delete_account", confirm_text: "SUPPRIMER", current_password });

  const owner = await register(request);
  const bystander = newEmail();
  await pool.query("INSERT INTO auth.users VALUES ($1), ($2)", [owner.email, bystander]);
  await pool.query("UPDATE users SET email_verified = TRUE WHERE email = $1", [owner.email]);
  expect((await remove(owner.password)).status()).toBe(200);
  expect(await recordOf(owner.email)).toBe(0);
  expect(await recordOf(bystander)).toBe(1);

  // An address that was only typed in proves nothing: its record stays.
  const unproven = await register(request);
  await pool.query("INSERT INTO auth.users VALUES ($1)", [unproven.email]);
  expect((await remove(unproven.password)).status()).toBe(200);
  expect(await recordOf(unproven.email)).toBe(1);
});

test("a Google login closes every other way into an unverified account", async ({ playwright }) => {
  const squatter = await playwright.request.newContext({ baseURL: ORIGIN });
  const owner = await playwright.request.newContext({ baseURL: ORIGIN });
  const { email, password } = await register(squatter);
  expect((await squatter.get("/api/bootstrap")).status()).toBe(200);
  const google = await googleLogin(owner, email);
  expect(google.headers()["set-cookie"]).toContain("session");
  expect((await squatter.get("/api/bootstrap")).status()).toBe(401);
  expect((await login(squatter, email, password)).status()).toBe(401);
  await squatter.dispose();
  await owner.dispose();
});

test("a Google login leaves a verified account as it is", async ({ request }) => {
  const { email, password } = await register(request);
  await pool.query("UPDATE users SET email_verified = TRUE WHERE email = $1", [email]);
  await googleLogin(request, email);
  expect((await login(request, email, password)).status()).toBe(200);
});

test("messages sent from an address stay hidden until it is verified", async ({ request }) => {
  const { email } = await register(request);
  await pool.query(
    "INSERT INTO user_feedback (kind, title, user_email) VALUES ('question', 'Message privé', $1)",
    [email]
  );
  expect(await (await request.get("/api/bootstrap")).text()).not.toContain("Message privé");
  await pool.query("UPDATE users SET email_verified = TRUE WHERE email = $1", [email]);
  expect(await (await request.get("/api/bootstrap")).text()).toContain("Message privé");
});

test("password guessing is stopped even from many addresses", async ({ request }) => {
  const { email, password } = await register(request);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    expect((await login(request, email, "wrong-password")).status()).toBe(401);
  }
  expect((await login(request, email, password)).status()).toBe(429);
  const keys = await pool.query("SELECT key_hash FROM auth_throttle");
  expect(JSON.stringify(keys.rows)).not.toContain(email);
});

test("2FA still protects the login, and its codes cannot be guessed", async ({ request }) => {
  const { email, password } = await register(request);
  const setup = await (await post(request, { action: "setup" }, "/api/auth/2fa")).json();
  const confirmed = await post(request, { action: "confirm", code: totp(setup.secret) }, "/api/auth/2fa");
  expect(confirmed.status(), await confirmed.text()).toBe(200);
  const [first, second] = (await confirmed.json()).backupCodes as string[];
  expect((await post(request, { action: "setup" }, "/api/auth/2fa")).status()).toBe(409);

  const challenge = async () => {
    const response = await login(request, email, password);
    expect(response.headers()["set-cookie"] ?? "").not.toContain("session");
    return (await response.json()).challengeToken as string;
  };
  const verify = async (code: string) =>
    (await post(request, { action: "verify_2fa", challengeToken: await challenge(), code })).status();
  expect(await verify(first)).toBe(200);
  // A new challenge each time does not reset the counter.
  for (let attempt = 0; attempt < 5; attempt += 1) expect(await verify("000000")).toBe(401);
  expect(await verify(second)).toBe(429);
});

test("changing the password closes the other sessions", async ({ playwright, request }) => {
  const { email, password } = await register(request);
  const other = await playwright.request.newContext({ baseURL: ORIGIN });
  expect((await login(other, email, password)).status()).toBe(200);
  const next = newPassword();
  const change = { action: "change_password", new_password: next };
  expect((await post(request, { ...change, current_password: "wrong" })).status()).toBe(401);
  expect((await post(request, { ...change, current_password: password })).status()).toBe(200);
  expect((await other.get("/api/bootstrap")).status()).toBe(401);
  expect((await request.get("/api/bootstrap")).status()).toBe(200);
  expect((await login(other, email, next)).status()).toBe(200);
  await other.dispose();
});
