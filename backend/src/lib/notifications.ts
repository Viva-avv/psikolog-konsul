import { env } from '../config/env';
import { sendMail, type Mail } from './mailer';

/*
 * Email templates. Notifications can show up on lock screens and shared inboxes, so they only ever carry a time and
 * a link: never names, topics, notes, or anything said in a session. Templates take no such parameters by design.
 */

const when = (d: Date) =>
  `${new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(d)} WIB`;

const PRIVACY_LINE =
  'Demi privasi, email ini tidak memuat nama, topik, atau isi sesi. Detailnya hanya bisa dilihat setelah masuk ke Ruang Pulih.';

const body = (...lines: string[]) => [...lines, '', PRIVACY_LINE, '', '— Ruang Pulih'].join('\n');

export type Audience = 'CLIENT' | 'PSYCHOLOGIST';
const homeLink = (audience: Audience) => `${env.appUrl}${audience === 'PSYCHOLOGIST' ? '/psychologist/dashboard' : '/bookings'}`;

type Template = Omit<Mail, 'to'>;

export const templates = {
  emailVerification: (link: string): Template => ({
    subject: 'Verifikasi email Anda',
    text: body('Klik tautan berikut untuk memverifikasi email akun Ruang Pulih Anda (berlaku 24 jam):', link),
  }),
  passwordReset: (link: string): Template => ({
    subject: 'Atur ulang kata sandi',
    text: body(
      'Kami menerima permintaan atur ulang kata sandi. Tautan berikut berlaku 30 menit dan hanya bisa dipakai sekali:',
      link,
      '',
      'Jika Anda tidak memintanya, abaikan email ini; kata sandi Anda tidak berubah.',
    ),
  }),
  passwordChanged: (): Template => ({
    subject: 'Kata sandi Anda telah diubah',
    text: body(
      'Kata sandi akun Ruang Pulih Anda baru saja diubah dan semua sesi masuk lain telah dikeluarkan.',
      'Jika ini bukan Anda, segera atur ulang kata sandi dan hubungi tim kami.',
    ),
  }),
  twoFactorChanged: (enabled: boolean): Template => ({
    subject: enabled ? 'Verifikasi dua langkah diaktifkan' : 'Verifikasi dua langkah dinonaktifkan',
    text: body(
      `Verifikasi dua langkah di akun Ruang Pulih Anda baru saja ${enabled ? 'diaktifkan' : 'dinonaktifkan'}.`,
      'Jika ini bukan Anda, segera atur ulang kata sandi dan hubungi tim kami.',
    ),
  }),
  sessionReminder: (audience: Audience, startAt: Date): Template => ({
    subject: 'Pengingat jadwal Ruang Pulih',
    text: body(`Anda memiliki jadwal pada ${when(startAt)}.`, `Lihat detailnya di ${homeLink(audience)}`),
  }),
  newBooking: (startAt: Date): Template => ({
    subject: 'Ada janji baru di Ruang Pulih',
    text: body(
      `Ada janji baru pada ${when(startAt)} yang menunggu konfirmasi Anda.`,
      `Terima atau jadwalkan ulang di ${homeLink('PSYCHOLOGIST')}`,
    ),
  }),
  bookingAccepted: (startAt: Date): Template => ({
    subject: 'Jadwal Anda telah dikonfirmasi',
    text: body(`Psikolog telah mengonfirmasi jadwal Anda pada ${when(startAt)}.`, `Lihat detailnya di ${homeLink('CLIENT')}`),
  }),
  bookingRescheduled: (startAt: Date): Template => ({
    subject: 'Jadwal Anda diubah',
    text: body(
      `Psikolog memindahkan jadwal Anda ke ${when(startAt)}.`,
      'Jika waktu baru tidak cocok, Anda dapat membatalkannya kapan saja sebelum sesi dimulai dengan pengembalian dana penuh.',
      `Lihat detailnya di ${homeLink('CLIENT')}`,
    ),
  }),
  bookingCancelledByPsychologist: (startAt: Date): Template => ({
    subject: 'Jadwal Anda dibatalkan',
    text: body(
      `Jadwal Anda pada ${when(startAt)} dibatalkan oleh psikolog. Pembayaran (jika ada) akan dikembalikan.`,
      `Lihat detailnya di ${homeLink('CLIENT')}`,
    ),
  }),
  verificationUpdated: (): Template => ({
    subject: 'Status verifikasi akun Anda diperbarui',
    text: body(`Status verifikasi profesi Anda telah diperbarui. Lihat detailnya di ${homeLink('PSYCHOLOGIST')}`),
  }),
  sessionSummaryShared: (): Template => ({
    subject: 'Ada pembaruan dari sesi Anda',
    text: body(`Psikolog Anda membagikan ringkasan sesi. Baca di ${homeLink('CLIENT')}`),
  }),
};

export const notify = (to: string, template: Template) => sendMail({ to, ...template });
