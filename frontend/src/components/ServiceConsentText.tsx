/** Informed consent for counselling, shown before booking and on the booking page. */
export function ServiceConsentText({ psychologist }: { psychologist: string }) {
  return (
    <details className="rounded-2xl bg-mint/60 p-3 text-sm text-slate-700" open>
      <summary className="cursor-pointer font-semibold text-slate-900">Persetujuan layanan (informed consent)</summary>
      <ul className="mt-2 list-inside list-disc space-y-1">
        <li>Konseling dilakukan oleh {psychologist} secara daring (video call atau chat) sesuai jadwal yang Anda pilih.</li>
        <li>
          Isi sesi dijaga kerahasiaannya. Batasnya: bila ada risiko serius bagi keselamatan Anda atau orang lain, atau
          diwajibkan hukum.
        </li>
        <li>
          Psikolog membuat catatan sesi terenkripsi yang hanya bisa dibaca olehnya. Ringkasan untuk Anda hanya terlihat bila
          psikolog membagikannya.
        </li>
        <li>Anda boleh bertanya, menolak, atau menghentikan layanan kapan saja.</li>
        <li>Layanan ini bukan layanan darurat. Dalam keadaan darurat hubungi 119 ext. 8 atau 112.</li>
      </ul>
    </details>
  );
}
