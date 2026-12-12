# HarnKan (หารกัน): หารค่าทริปแบบ realtime ถ่ายสลิปแล้วติ๊ก "จ่ายแล้ว" ให้อัตโนมัติ

> สถานะ: **MVP ครบ 1–7, deploy แล้ว** ที่ https://harnkan-ten.vercel.app (อัปเดต 2026-12-12: เพิ่มโหมดทดลองเล่น `/demo` แบบ client-only, ระบบ keep-alive ป้องกัน Supabase Free Tier pause `/api/cron/keepalive` + `/api/health`, Security Hardening + `jti` กัน replay + PDPA self-serve erasure `/api/account/erase`; บันทึกการทำงานอยู่ใน HANDOFF.md ซึ่งไม่ได้ commit) · Supabase project `harnkan` ref `ddyjypurrrzasbtfwncs` (Singapore, org "Vector033's Org") · ที่เหลือดู README หัวข้อ Roadmap

## เจ้าของโปรเจกต์
Nawat Wattanawong นักศึกษาวิทยาการคอมพิวเตอร์ มช. ปี 3 เป้าหมายคือสาย **full-stack**

- Resume: `C:\Users\User\Desktop\resume\Nawat_Wattanawong_Resume_v2.pdf`
- Portfolio: https://vector033.github.io
- GitHub: Vector033

## ปัญหาที่แก้
ไปเที่ยวหรือกินข้าวกับเพื่อน มักมีคนจ่ายไปก่อนหลายคน ต้องมาคิดทีหลังว่าใครติดใครเท่าไร โอนแล้วส่งสลิปในแชท แต่ก็ไม่มีใครตามว่าใครจ่ายครบแล้ว

## ผู้ใช้
กลุ่มเพื่อนนักศึกษา 3–10 คนต่อทริป ใช้ผ่านมือถือเป็นหลัก

## MVP (ต้องมี)
1. **สร้างทริป** แล้วเชิญเพื่อนผ่านลิงก์หรือ QR ผู้ร่วมทริปไม่ต้องสมัครสมาชิก ใส่แค่ชื่อเล่นก็เข้าได้
2. **เพิ่มรายจ่าย:** ระบุว่าใครจ่าย จ่ายเท่าไร และหารกับใคร หารเท่ากัน ตามสัดส่วน หรือระบุยอดเองต่อคนได้
3. **Realtime:** ทุกคนในทริปเห็นรายการที่เพิ่มหรือแก้ทันที
4. **สรุปยอดแบบโอนน้อยครั้งที่สุด:** ลดจำนวนการโอนให้เหลือน้อยที่สุด (debt simplification)
5. **QR พร้อมเพย์:** สร้าง QR พร้อมเพย์ตามมาตรฐาน EMVCo ใส่ยอดที่ต้องโอนให้แต่ละคน
6. **อ่านสลิปด้วย AI:** ถ่ายหรืออัปโหลดสลิป แล้ว AI (vision) อ่านยอด เวลา และชื่อผู้รับ มาเทียบกับยอดที่ค้าง ถ้าตรงกันให้ติ๊ก "จ่ายแล้ว" แต่ผู้รับเงินต้องกดยืนยันเองอีกครั้ง
7. **PWA:** ติดตั้งลงมือถือได้ และเพิ่มรายจ่ายได้ตอนไม่มีเน็ต แล้วค่อย sync ทีหลัง

## จุดขายสำหรับ portfolio
- Realtime sync พร้อมการจัดการเมื่อแก้รายการเดียวกันพร้อมกัน (conflict) และโหมดออฟไลน์
- อัลกอริทึมหารยอดที่มี test ครบ ทั้งกรณีปัดเศษสตางค์และกรณีขอบ
- อ่านสลิปภาษาไทยจากหลายธนาคาร แล้ววัดความแม่นยำของการอ่านยอดและชื่อจากชุดสลิปทดสอบ
- ของที่โปรเจกต์ต่างชาติไม่มี คือพร้อมเพย์และการอ่านสลิปไทย

## ข้อห้ามและความเป็นส่วนตัว (สำคัญ)
- สลิปมีชื่อและเลขบัญชีบางส่วน (PDPA)
  - เก็บแค่ข้อมูลที่ดึงออกมาได้ (ยอด เวลา ชื่อย่อ)
  - **ลบรูปสลิปหลังอ่านเสร็จ** หรือเก็บไว้ไม่เกิน 24 ชั่วโมง
- ห้ามอ้างว่า "ตรวจสอบสลิปจริงกับธนาคาร" การยืนยันกับธนาคารต้องใช้ API ของพาร์ทเนอร์ ซึ่งไม่อยู่ในขอบเขตงานนี้ แอปแค่อ่านภาพแล้วให้ผู้รับยืนยันเอง
- สลิปที่ใช้ทดสอบต้องเป็นของตัวเอง หรือของเพื่อนที่ยินยอมและปิดข้อมูลส่วนตัวแล้ว ห้าม commit รูปสลิปจริงลง git
- แอปนี้ไม่ได้ทำหน้าที่ถือเงินหรือโอนเงิน แค่บันทึกและสร้าง QR ให้

## ไม่ทำในรอบนี้
ไม่มีระบบชำระเงินในแอป, ไม่แปลงสกุลเงิน (รอบแรกใช้แค่บาท) และไม่ทำแอป native

## ใช้ร่วมกับ SlipJot
SlipJot (`C:\Users\User\Desktop\SlipJot`) ก็ต้องอ่านสลิปเหมือนกัน ควรแยกส่วนอ่านสลิปเป็น package หรือ service กลาง (input เป็นรูปภาพ, output เป็น JSON ยอด/เวลา/ผู้รับ/ธนาคาร พร้อมค่าความมั่นใจ) ใครทำก่อนให้สร้างส่วนนี้ แล้วอีกโปรเจกต์ใช้ต่อ

## Stack ที่แนะนำ
- Next.js + TypeScript + Tailwind, ทำเป็น PWA ด้วย service worker
- Realtime: Supabase Realtime หรือ WebSocket ที่เขียนเอง
- ออฟไลน์: IndexedDB + คิวรอ sync
- DB: Postgres (Supabase/Neon)
- QR พร้อมเพย์: library ที่รองรับ EMVCo เช่น `promptpay-qr` (ตรวจ license ก่อน)
- อ่านสลิป: LLM vision (Gemini หรือ Claude) พร้อม JSON schema และตรวจผลด้วยกฎ เช่น ยอดต้องเป็นตัวเลขบวก
- Test: Vitest (อัลกอริทึมหาร) + Playwright (2 browser แก้พร้อมกัน)
- Deploy: Vercel

## สิ่งที่ต้องรู้ก่อนเริ่ม (อัปเดต 2026-11-04)
- Node 26 อยู่ที่ `C:\Program Files\nodejs`, Supabase local ใช้พอร์ต 544xx (`npm run db:start`) แยกจาก FactFit (543xx)
- cookie session ชื่อ `sb-harnkan-auth` (ถ้าใช้ชื่อเดียวกับแอปอื่นบน localhost จะได้ session ผิดตัว)
- dev server ในแอป preview ชื่อ `harnkan-dev` (port 3002) อยู่ใน `Desktop\.claude\launch.json`
- `packages/slip-reader` คัดลอกมาจาก SlipJot (ล่าสุด commit 211a0bc; HarnKan เพิ่ม limitInputPixels ใน node/image.ts) ถ้าแก้ contract ต้องแจ้ง SlipJot ด้วย
- deploy: push เข้า main แล้ว Vercel deploy production ให้อัตโนมัติ (เชื่อม Git แล้ว 2026-11-04) หรือ `npx vercel deploy --prod`, auth config ของ production อยู่ที่ `deploy/supabase/config.toml`, รหัส DB อยู่ใน `.env.local` (`SUPABASE_DB_PASSWORD`) เท่านั้น
- ดีไซน์ (2026-11-05): โลก "คูปองศูนย์อาหาร" ข้อมูลสินค้าอยู่ใน `PRODUCT.md` สัญญาทิศทางอยู่ใน `.impeccable/surfaces/src-app.md` และ token อยู่ใน `src/app/globals.css` (ไม่มี DESIGN.md เป็นทางการจนกว่าจะรัน documenter) สเกลตัวอักษรมี 4 ขั้นเท่านั้น (text-meta/body/title/display) ห้ามต่ำกว่า 14px สีแดงใช้กับเลขคูปองเท่านั้น
- ความปลอดภัย: route อ่านสลิปใช้ `SUPABASE_SECRET_KEY` (server only) เพื่อเรียก `record_slip_payment` ต้องตั้งทั้งใน `.env.local` และ Vercel การเปลี่ยน policy ให้เพิ่ม test ใน `tests/db/rpc.test.ts` ทุกครั้ง
- e2e ใช้ `SLIP_READER=fake` (ไฟล์ที่อัปโหลดเป็น JSON คำตอบของโมเดล) ห้ามเปิดใน production

## Milestones (ประมาณ 5–6 สัปดาห์)
1. Schema, สร้างทริปหรือเข้าทริปผ่านลิงก์, เพิ่มรายจ่าย
2. อัลกอริทึมหารและลดการโอน พร้อม test, หน้าสรุปยอด, QR พร้อมเพย์
3. Realtime sync และการจัดการ conflict
4. PWA กับโหมดออฟไลน์
5. อ่านสลิป, ชุดสลิปทดสอบ และวัดความแม่นยำ
6. Polish, ใช้จริงกับทริปเพื่อน และเขียน README

## Definition of done
- มีลิงก์ใช้งานจริง และใช้กับทริปจริงอย่างน้อย 1 ทริป
- README มีภาพหน้าจอและตัวเลขความแม่นยำของการอ่านสลิป
- Test ผ่านใน CI

## วิธีทำงานกับผู้ใช้
ตอบเป็นภาษาไทย และถามก่อน push หรือ deploy ทุกครั้ง
