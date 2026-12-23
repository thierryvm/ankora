import { createHmac, randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";

export interface Payload {
  accounts: Array<{ id: string; role: string; name: string; balance: number }>;
  recurringItems: Array<{
    id: string;
    title: string;
    paid_months: string[];
    provisioned_so_far: number;
  }>;
  commitments: Array<{
    id: string;
    remaining_balance: number;
    status: string;
    phases: Array<{ monthly_amount: number; months_count: number }>;
  }>;
  transactions: Array<{ id: string; account_id: string | null }>;
}

/** Signs up a new user and opens the app, past the first-visit windows. */
export async function openApp(page: Page) {
  const password = `Aa1${randomBytes(9).toString("hex")}`;
  const send = async (method: string, path: string, data?: object) => {
    const response = await page.request.fetch(path, {
      method,
      headers: {
        origin: "http://localhost:3000",
        "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}`,
      },
      data,
    });
    return (await response.json()) as Payload;
  };
  const created = await send("POST", "/api/auth", {
    action: "register",
    email: `e2e-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password,
  });
  const main = created.accounts.find((entry) => entry.role === "main")?.id ?? "";
  await send("PATCH", "/api/accounts", { id: main, balance: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Passer l'assistant" }).click();
  await page.getByRole("button", { name: "Compris" }).click();
  return { send, main, password, read: () => send("GET", "/api/bootstrap") };
}

/** A profile tab may carry a counter after its name. */
export const profileTab = (page: Page, name: string): Locator =>
  page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name}( \\d+)?$`) });

export async function openProfile(page: Page, tab: string) {
  await page.getByRole("button", { name: "Ouvrir le profil" }).click();
  await profileTab(page, tab).click();
}

/** The six digits an authenticator app would show now for this key. */
export function authenticatorCode(key: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...key.replace(/[^A-Z2-7]/g, "")]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
