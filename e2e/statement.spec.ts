import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

const ORIGIN = "http://localhost:3000";

test("a PDF bank statement is read line by line", async ({ page, request }) => {
  await request.post("/api/auth", {
    headers: { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` },
    data: {
      action: "register",
      email: `pdf-${randomBytes(6).toString("hex")}@example.com`,
      display_name: "Test",
      password: `Aa1${randomBytes(9).toString("hex")}`,
    },
  });
  await page.setContent(`<h1>Belfius - Extrait 2026</h1><table width="100%">
    <tr><td>Date</td><td>Libellé</td><td>Montant</td></tr>
    <tr><td>10/12/2026</td><td>COLRUYT LIEGE</td><td>-42,50</td></tr>
    <tr><td>11/12/2026</td><td>SALAIRE DECEMBRE</td><td>+1.250,00</td></tr></table>`);
  const response = await request.post("/api/bank-statement/parse-pdf", {
    headers: { origin: ORIGIN },
    multipart: {
      file: { name: "extrait.pdf", mimeType: "application/pdf", buffer: await page.pdf() },
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  const { parsed } = await response.json();
  expect(parsed.items).toMatchObject([
    { occurred_on: "2026-12-10", amount: 42.5, kind: "expense" },
    { occurred_on: "2026-12-11", amount: 1250, kind: "income" },
  ]);
});
