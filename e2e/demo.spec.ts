import { expect, test } from "@playwright/test";

test("client-only /demo works without DB auth: add expense, QR, simulated slip, stamp-and-tear, reset", async ({ page }) => {
  await page.goto("/demo");

  await expect(page.getByRole("heading", { name: "ทริปเชียงใหม่ 3 วัน" })).toBeVisible();
  await expect(page.getByText("ตัวอย่าง", { exact: true })).toBeVisible();
  await expect(page.getByTestId("expense-row")).toHaveCount(5);

  // Add an expense in-memory.
  await page.getByRole("button", { name: /เพิ่มรายจ่าย/ }).click();
  await page.getByLabel("รายการ").fill("ค่าขนม");
  await page.getByLabel("จำนวนเงิน (บาท)").fill("200");
  await page.getByTestId("save-expense").click();
  await expect(page.getByText("ค่าขนม")).toBeVisible();
  await expect(page.getByTestId("expense-row")).toHaveCount(6);

  // Switch to Settle tab, confirm waiting payment (stamp-then-tear -> history).
  await page.getByRole("button", { name: /สรุปยอด/ }).click();
  await expect(page.getByTestId("claim")).toHaveCount(1);
  await page.getByTestId("confirm-payment").click();
  await expect(page.getByTestId("claim")).toHaveCount(0);
  await expect(page.getByText("ได้รับเงินแล้ว").first()).toBeVisible();

  // Open PromptPay QR for มิ้นต์ -> แพร transfer, then run simulated slip scan.
  await page.getByRole("button", { name: /QR พร้อมเพย์/ }).first().click();
  await expect(page.getByTestId("promptpay-qr")).toBeVisible();
  await page.getByRole("button", { name: /โอนแล้ว แนบสลิป/ }).click();
  await page.getByTestId("demo-slip-scan").click();
  await expect(page.getByTestId("slip-result")).toBeVisible();
  await page.getByRole("button", { name: "เสร็จ" }).click();

  // Reset restores initial seeded state.
  await page.getByTestId("demo-reset").click();
  await expect(page.getByTestId("claim")).toHaveCount(1);
  await page.getByRole("button", { name: /รายจ่าย/ }).click();
  await expect(page.getByText("ค่าขนม")).toHaveCount(0);
  await expect(page.getByTestId("expense-row")).toHaveCount(5);
});
