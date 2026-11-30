import type { DocumentType, NoteProgress, ReviewStatus, ServiceType } from './types';

export const SERVICE_INFO: Record<ServiceType, { label: string; short: string; desc: string; needs: string }> = {
  NON_CLINICAL: {
    label: 'Layanan psikologi nonklinis',
    short: 'Psikologi nonklinis',
    desc: 'Konseling dan pendampingan psikologis di luar penanganan gangguan klinis, misalnya stres kerja, relasi, atau pengembangan diri.',
    needs: 'STR dari HIMPSI + SILP (atau SIPP lama dalam masa transisi, akan dikonfirmasi ke penerbit)',
  },
  CLINICAL: {
    label: 'Praktik psikolog klinis',
    short: 'Psikolog klinis',
    desc: 'Asesmen dan intervensi psikologis klinis. Diatur sebagai tenaga kesehatan.',
    needs: 'STR Psikolog Klinis dari Konsil Kesehatan Indonesia + SIP yang sesuai dengan tempat praktik',
  },
};

export const DOCUMENT_INFO: Record<DocumentType, { label: string; issuerHint: string }> = {
  STR_HIMPSI: { label: 'STR dari HIMPSI', issuerHint: 'HIMPSI' },
  SILP: { label: 'Surat Izin Layanan Psikologi (SILP)', issuerHint: 'HIMPSI Wilayah …' },
  SIPP: { label: 'SIPP (izin lama, masa transisi)', issuerHint: 'HIMPSI Wilayah …' },
  STR_KKI: { label: 'STR Psikolog Klinis (Konsil Kesehatan Indonesia)', issuerHint: 'Konsil Kesehatan Indonesia' },
  SIP: { label: 'Surat Izin Praktik (SIP) psikolog klinis', issuerHint: 'Dinas Kesehatan / DPMPTSP Kab./Kota …' },
};

/** Licences per service; each group is satisfied by any one of its types (same rules as the API). */
export const SERVICE_DOCUMENTS: Record<ServiceType, Array<{ label: string; anyOf: DocumentType[] }>> = {
  NON_CLINICAL: [
    { label: 'STR dari HIMPSI', anyOf: ['STR_HIMPSI'] },
    { label: 'SILP, atau SIPP lama (masa transisi)', anyOf: ['SILP', 'SIPP'] },
  ],
  CLINICAL: [
    { label: 'STR Psikolog Klinis dari Konsil Kesehatan Indonesia', anyOf: ['STR_KKI'] },
    { label: 'SIP sesuai tempat praktik', anyOf: ['SIP'] },
  ],
};

export const REVIEW_STATUS: Record<ReviewStatus, { label: string; className: string }> = {
  PENDING: { label: 'Menunggu verifikasi', className: 'bg-butter text-amber-900' },
  APPROVED: { label: 'Disetujui', className: 'bg-teal-100 text-teal-900' },
  REJECTED: { label: 'Ditolak', className: 'bg-red-100 text-red-700' },
};

export const PROGRESS_LABEL: Record<NoteProgress, string> = {
  IMPROVING: 'Membaik',
  STABLE: 'Stabil',
  NEEDS_ATTENTION: 'Perlu perhatian',
};

export const ACCESS_ACTION_LABEL: Record<string, string> = {
  'client.agenda_view': 'Membuka agenda',
  'client.prep_view': 'Melihat persiapan sesi',
  'client.list': 'Membuka daftar klien',
  'client.view': 'Membuka profil klien',
  'client.update_goals': 'Mengubah tujuan konseling',
  'note.read': 'Membaca catatan sesi',
  'note.update': 'Menyimpan catatan sesi',
  'note.finalize': 'Memfinalisasi catatan',
  'note.share_summary': 'Membagikan ringkasan ke klien',
  'summary.read': 'Membaca ringkasan pra-asesmen',
  'chat.history': 'Membaca riwayat chat sesi',
  'video.join': 'Masuk video call',
  'booking.accept': 'Menerima janji',
  'booking.reschedule': 'Menjadwalkan ulang',
  'booking.cancel': 'Membatalkan janji',
  'booking.complete': 'Menandai sesi selesai',
};

export const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
