// Parser scan MCU - contoh teks FIKTIF dengan tata letak seperti laporan klinik.
import test from "node:test";
import assert from "node:assert/strict";
await import("../public/mcu.js");

const TXT = `NRP   : XX00001
Nama Karyawan : Contoh Orang
Jabatan : WELDER
Lokasi Kerja : WORKSHOP
J. Kelamin & Umur : L / 41 Th
Tanggal MCU : 05 - 03 - 2026
Tensi : 150 / 95 mmHg
Fisik: OVERWEIGHTLab : ,BSN Meningkat : 140, SGPT Meningkat : 50
KESIMPULAN POKOK   : Drugs : Negatif, Redu: Negatif, RO : Normal, BOF :No Test, EKG : Normal, Audio: Penurunan ringan,
Spirometry: Normal
TINDAKAN DIREKOMENDASIKAN : Saran: olahraga
STATUS FITNESS   : FIT WITH NOTE
Klinik Utama Contoh Medica,
 Glukosa Urine : * * Positif 3 Negatif`;

test("data karyawan, MCU, dan temuan terbaca", () => {
  const o = globalThis.MCU.parse(TXT);
  assert.deepEqual([o.id, o.nama, o.jab, o.umur, o.lok, o.tgl, o.kes], ["XX00001", "Contoh Orang", "WELDER", "41", "WORKSHOP", "2026-03-05", "Fit dengan catatan"]);
  const on = o.tem.filter((t) => t.on).map((t) => [t.f.split(" – ")[0], t.sev]);
  assert.deepEqual(on, [["Gula darah tinggi", "Berat"], ["Fungsi hati (SGPT) meningkat", "Sedang"], ["Kelebihan berat badan (overweight)", "Ringan"], ["Tekanan darah tinggi", "Sedang"], ["Gangguan pendengaran", "Sedang"]]);
  assert.equal(o.tem.find((t) => t.f.startsWith("Glukosa urine")).on, false);
  assert.ok(o.warn.some((w) => w.includes("tidak konsisten")));
});

test("teks kosong: tidak mengarang data, memberi peringatan", () => {
  const o = globalThis.MCU.parse("");
  assert.equal(o.tem.length, 0);
  assert.equal(o.kes, "");
  assert.equal(o.warn.length, 5);
});
