import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import bcrypt from "bcryptjs";
import { PGlite } from "@electric-sql/pglite";
import { createApp } from "../app.js";
import { seedAll } from "../scripts/seed-lib.js";

const rd = (f) => JSON.parse(fs.readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
let server, base, pg;
const jar = {};
async function call(method, url, body, who = "admin") {
  const r = await fetch(base + url, { method, headers: { "Content-Type": "application/json", ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie");
  if (sc) jar[who] = sc.split(";")[0];
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}

test.before(async () => {
  pg = new PGlite();
  await pg.exec(fs.readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const q = async (t, p) => (await pg.query(t, p)).rows;
  await seedAll(q, rd("seed.sample.json"), { healthDemo: rd("demo-health.json") });
  await q("INSERT INTO users(username,pw_hash,role) VALUES('admin',$1,'admin'),('tamu',$2,'viewer')", [bcrypt.hashSync("rahasia-admin-1", 4), bcrypt.hashSync("rahasia-tamu-1", 4)]);
  const app = createApp({ query: q }, { secret: "x".repeat(40), adminEnv: { username: "Admin", password: "env-pass-123" } });
  server = http.createServer(app).listen(0);
  base = "http://127.0.0.1:" + server.address().port;
});
test.after(async () => { server.close(); await pg.close(); });

test("health check tanpa login", async () => {
  const r = await call("GET", "/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.db, true);
});

test("login: wajib, salah ditolak, benar berhasil", async () => {
  assert.equal((await call("GET", "/api/data", null, "anon")).status, 200); // mode lihat terbuka
  assert.equal((await call("POST", "/api/simper", { nama: "x", nrp: "x1" }, "anon")).status, 401); // ubah data butuh login
  assert.equal((await call("GET", "/api/me", null, "anon")).status, 401);
  assert.equal((await call("POST", "/api/login", { username: "ADMIN", password: "salah" }, "env")).status, 401);
  assert.equal((await call("POST", "/api/login", { username: "ADMIN", password: "env-pass-123" }, "env")).body.user.role, "admin");
  const envAdd = await call("POST", "/api/simper", { nama: "dari env", nrp: "ENV-1", status: "Belum test" }, "env");
  assert.equal(envAdd.status, 200);
  assert.equal((await call("DELETE", "/api/simper/" + envAdd.body.id, null, "env")).status, 200);
  assert.equal((await call("POST", "/api/login", { username: "admin", password: "salah" })).status, 401);
  assert.equal((await call("POST", "/api/login", { username: "admin", password: "rahasia-admin-1" })).status, 200);
  assert.equal((await call("POST", "/api/login", { username: "tamu", password: "rahasia-tamu-1" }, "tamu")).body.user.role, "viewer");
});

test("GET /api/data memuat roster, SIMPER, kesehatan", async () => {
  const { body } = await call("GET", "/api/data");
  assert.deepEqual(body.ros.ops, ["OPERATOR A", "OPERATOR B"]);
  assert.equal(body.ros.months[0].rows["OPERATOR A"].length, 31);
  assert.equal(body.ros.months[0].rows["OPERATOR A"][10], "I");
  assert.equal(body.sim.length, 2);
  assert.deepEqual(body.sim[0].unit, ["G460", "WT"]);
  assert.equal(body.health.length, 140);
  assert.ok(body.health.some((e) => e.cs) && body.health.some((e) => e.tem.length));
});

test("viewer tidak boleh mengubah data", async () => {
  assert.equal((await call("POST", "/api/simper", { nama: "x", nrp: "x1" }, "tamu")).status, 403);
  assert.equal((await call("PUT", "/api/roster/cell", { op: "OPERATOR A", y: 2026, m: 11, day: 1, code: "E" }, "tamu")).status, 403);
  assert.equal((await call("GET", "/api/data", null, "tamu")).status, 200);
});

test("roster: sel, isi rentang, operator, bulan", async () => {
  assert.equal((await call("PUT", "/api/roster/cell", { op: "OPERATOR A", y: 2026, m: 11, day: 1, code: "E" })).status, 200);
  assert.equal((await call("POST", "/api/roster/fill", { op: "OPERATOR B", y: 2026, m: 11, from: 1, to: 5, code: "I" })).status, 200);
  let r = (await call("GET", "/api/data")).body.ros.months[0].rows;
  assert.equal(r["OPERATOR A"][0], "E");
  assert.deepEqual(r["OPERATOR B"].slice(0, 6), ["I", "I", "I", "I", "I", "S2"]);
  await call("PUT", "/api/roster/cell", { op: "OPERATOR A", y: 2026, m: 11, day: 1, code: "" });
  assert.equal((await call("GET", "/api/data")).body.ros.months[0].rows["OPERATOR A"][0], "");
  assert.equal((await call("PUT", "/api/roster/cell", { op: "OPERATOR A", y: 2026, m: 11, day: 32, code: "S1" })).status, 400);
  assert.equal((await call("PUT", "/api/roster/cell", { op: "OPERATOR A", y: 2026, m: 11, day: 1, code: "XX" })).status, 400);
  assert.equal((await call("POST", "/api/roster/operators", { name: "operator c" })).status, 200);
  assert.equal((await call("POST", "/api/roster/operators", { name: "OPERATOR C" })).status, 409);
  assert.equal((await call("PATCH", "/api/roster/operators", { name: "OPERATOR C", newName: "OPERATOR D" })).status, 200);
  assert.equal((await call("POST", "/api/roster/months", { y: 2027, m: 1 })).status, 200);
  assert.equal((await call("POST", "/api/roster/months", { y: 2027, m: 1 })).status, 409);
  await call("POST", "/api/roster/fill", { op: "OPERATOR D", y: 2027, m: 1, from: 1, to: 28, code: "S1" });
  r = (await call("GET", "/api/data")).body.ros;
  const feb = r.months.find((x) => x.y === 2027);
  assert.equal(feb.rows["OPERATOR D"].filter((c) => c === "S1").length, 28);
  assert.equal((await call("DELETE", "/api/roster/months/2027/1")).status, 200);
  assert.equal((await call("DELETE", "/api/roster/operators?name=OPERATOR%20D")).status, 200);
  assert.equal((await call("GET", "/api/data")).body.ros.ops.length, 2);
});

test("SIMPER: tambah, duplikat NRP, ubah, impor, hapus", async () => {
  const add = await call("POST", "/api/simper", { nama: "baru satu", nrp: "kpp-kt99999", jab: "mekanik", unit: ["G460", " WT "], status: "Belum test", cat: "", mirip: "" });
  assert.equal(add.status, 200);
  assert.equal((await call("POST", "/api/simper", { nama: "dup", nrp: "KPP-KT99999", status: "Belum test" })).status, 409);
  assert.equal((await call("POST", "/api/simper", { nama: "x", nrp: "k1", status: "ngawur" })).status, 400);
  assert.equal((await call("PUT", "/api/simper/" + add.body.id, { nama: "BARU SATU", nrp: "KPP-KT99999", jab: "MEKANIK", unit: ["G460"], status: "Terjadwal test" })).status, 200);
  let s = (await call("GET", "/api/data")).body.sim.find((x) => x.id === add.body.id);
  assert.equal(s.status, "Terjadwal test");
  assert.deepEqual(s.unit, ["G460"]);
  const imp = await call("POST", "/api/simper/import", { rows: [{ nama: "i1", nrp: "KPP-I1", status: "Belum test", unit: ["FT"] }, { nama: "dup", nrp: "KPP-KT99999", status: "Belum test" }] });
  assert.equal(imp.body.added, 1);
  assert.equal((await call("DELETE", "/api/simper/" + add.body.id)).status, 200);
  assert.equal((await call("DELETE", "/api/simper/" + add.body.id)).status, 404);
});

test("kesehatan: karyawan, MCU, temuan, kasus, tindak lanjut", async () => {
  assert.equal((await call("POST", "/api/health/employees", { rows: [{ id: "t-001", nama: "Uji Coba", jab: "Welder", umur: 33, lok: "Bays" }] })).status, 200);
  assert.equal((await call("POST", "/api/health/op", { t: "mcu", id: "T-001", st: "Sudah", d: "2026-12-01", kl: "Klinik Prima Sehat", kes: "Fit dengan catatan" })).status, 200);
  assert.equal((await call("POST", "/api/health/op", { t: "tem", id: "T-001", f: "Gula darah tinggi", cat: "Metabolik", sev: "Sedang", d: "2026-12-01" })).status, 200);
  assert.equal((await call("POST", "/api/health/op", { t: "case", id: "T-001", kat: "Kronis", dx: "Diabetes Mellitus", kond: "Terkontrol" })).status, 200);
  let e = (await call("GET", "/api/data")).body.health.find((x) => x.id === "T-001");
  assert.equal(e.mcu.st, "Sudah"); assert.equal(e.kes, "Fit dengan catatan");
  assert.equal(e.tem[0].tl, "Belum"); assert.equal(e.cs.dx, "Diabetes Mellitus"); assert.equal(e.cs.m.length, 12);
  assert.equal((await call("POST", "/api/health/op", { t: "tl", fid: e.tem[0].id, v: "Rujuk Spesialis" })).status, 200);
  assert.equal((await call("POST", "/api/health/op", { t: "kond", id: "T-001", v: "Rawat inap" })).status, 200);
  e = (await call("GET", "/api/data")).body.health.find((x) => x.id === "T-001");
  assert.equal(e.tem[0].tl, "Rujuk Spesialis"); assert.equal(e.cs.kond, "Rawat inap");
  assert.equal((await call("POST", "/api/health/op", { t: "mcu", id: "TIDAK-ADA", st: "Belum" })).status, 404);
  assert.equal((await call("POST", "/api/health/op", { t: "tem", id: "T-001", f: "x", sev: "Parah" })).status, 400);
  assert.equal((await call("DELETE", "/api/health/employees/T-001")).status, 200);
});

test("audit log tercatat & logout", async () => {
  const n = (await pg.query("SELECT count(*)::int AS n FROM audit_log")).rows[0].n;
  assert.ok(n > 5);
  await call("POST", "/api/logout", {}, "tamu");
});

test("impor Excel: simpan, ulang tanpa duplikat, validasi", async () => {
  const imp = (dataset, rows, who) => call("POST", "/api/import", { dataset, rows }, who);
  assert.equal((await imp("karyawan", [{ id: "x-1", nama: "Uji", jab: "Welder" }], "anon")).status, 401);
  assert.equal((await imp("karyawan", [{ id: "x-1", nama: "Uji", jab: "Welder", umur: "30" }])).status, 200);
  assert.equal((await imp("mcu", [{ id: "X-1", st: "Sudah", d: "2026-03-02", kes: "Fit" }])).status, 200);
  const t = { id: "X-1", f: "Kelainan EKG", sev: "Ringan", d: "2026-03-02" };
  assert.equal((await imp("temuan", [t])).status, 200);
  assert.equal((await imp("temuan", [{ ...t, sev: "Berat" }])).status, 200);
  assert.equal((await imp("kasus", [{ id: "X-1", kat: "Kronis", dx: "Diabetes Mellitus", kond: "Terkontrol" }])).status, 200);
  assert.equal((await imp("simper", [{ nama: "uji", nrp: "imp-1", status: "Belum test" }])).status, 200);
  assert.equal((await imp("roster", [{ op: "operator baru", d: "2027-01-05", code: "S1" }])).status, 200);
  assert.equal((await imp("mcu", [{ id: "TIDAK-ADA", st: "Belum" }])).status, 400);
  assert.equal((await imp("temuan", [{ ...t, sev: "Parah", row: 7 }])).body.error, "Baris 7: Tingkat tidak valid");
  const { body } = await call("GET", "/api/data");
  const e = body.health.find((x) => x.id === "X-1");
  assert.equal(e.tem.length, 1);
  assert.equal(e.tem[0].sev, "Berat");
  assert.equal(e.cs.dx, "Diabetes Mellitus");
  assert.equal(body.ros.months.find((m) => m.y === 2027).rows["OPERATOR BARU"][4], "S1");
});

test("scan MCU: simpan terintegrasi, ulang tidak menggandakan, hanya admin", async () => {
  const body = { karyawan: { id: "xx00001", nama: "Contoh", jab: "Welder", umur: "41", lok: "" }, mcu: { d: "2026-03-05", kl: "Klinik", kes: "Fit dengan catatan" }, temuan: [{ f: "Gula darah tinggi – GDP 140", cat: "Metabolik", sev: "Berat" }] };
  assert.equal((await call("POST", "/api/health/mcu-scan", body, "anon")).status, 401);
  await call("POST", "/api/login", { username: "tamu", password: "rahasia-tamu-1" }, "tamu");
  assert.equal((await call("POST", "/api/health/mcu-scan", body, "tamu")).status, 403);
  assert.equal((await call("POST", "/api/health/mcu-scan", body)).status, 200);
  const emp = async () => (await call("GET", "/api/data")).body.health.find((e) => e.id === "XX00001");
  await call("POST", "/api/health/op", { t: "tl", fid: (await emp()).tem[0].id, v: "Selesai" });
  body.temuan[0].f = "Gula darah tinggi – GDP 150";
  assert.equal((await call("POST", "/api/health/mcu-scan", body)).status, 200);
  let e = await emp();
  assert.deepEqual([e.mcu.st, e.mcu.d, e.kes, e.tem.length, e.tem[0].f, e.tem[0].tl, e.cs], ["Sudah", "2026-03-05", "Fit dengan catatan", 1, "Gula darah tinggi – GDP 150", "Selesai", null]);
  // scan lama tidak menimpa MCU yang lebih baru
  await call("POST", "/api/health/mcu-scan", { ...body, mcu: { d: "2025-01-01", kl: "Lama", kes: "Fit" }, temuan: [], kasus: { kat: "Kronis", dx: "Diabetes Mellitus", kond: "Terkontrol" } });
  e = await emp();
  assert.deepEqual([e.mcu.d, e.kes, e.cs.kat], ["2026-03-05", "Fit dengan catatan", "Kronis"]);
  assert.equal((await call("POST", "/api/health/mcu-scan", { ...body, mcu: { d: "", kes: "Fit" } })).status, 400);
});
