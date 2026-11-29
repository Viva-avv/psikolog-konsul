import Link from 'next/link';

/** Gentle, non-alarming offer to talk to a psychologist. Crisis situations use CrisisPanel instead. */
export function SupportCard({ title = 'Beberapa hari terakhir sepertinya terasa berat.' }: { title?: string }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-medium">{title}</p>
      <p className="mt-1">
        Kamu tidak harus menghadapinya sendirian. Bercerita kepada psikolog bisa membantumu memahami apa yang sedang
        terjadi. Jika kamu merasa tidak aman, hubungi{' '}
        <a href="tel:119" className="font-semibold underline">
          119 ext. 8
        </a>
        .
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/psychologists" className="btn-primary">
          Cari psikolog
        </Link>
        <Link href="/ai-chat" className="rounded-lg border border-amber-300 bg-white px-4 py-2 hover:bg-amber-100">
          Cerita dengan AI pendamping
        </Link>
      </div>
    </div>
  );
}
