// Stand-in for Supabase Auth during the tests: no real account is ever contacted.
// The e-mail travels inside the Google code; the only valid V1 password is below.
import { createServer } from "node:http";

const V1_PASSWORD = "Old-V1-Password-1";

createServer((request, response) => {
  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};
    const email = body.auth_code ?? (body.password === V1_PASSWORD ? body.email : null);
    response.setHeader("Content-Type", "application/json");
    response.statusCode = email || request.method === "GET" ? 200 : 400;
    response.end(
      JSON.stringify(
        email ? { user: { email, email_confirmed_at: "2026-01-01", user_metadata: {} } } : {}
      )
    );
  });
}).listen(5999, "127.0.0.1");
