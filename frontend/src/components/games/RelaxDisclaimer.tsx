export function RelaxDisclaimer() {
  return (
    <p role="note" className="rounded-2xl border border-slate-200 bg-white/70 px-4 py-2.5 text-sm text-slate-600">
      🌿 Game ini adalah <strong>alat relaksasi, bukan terapi</strong>, dan tidak menggantikan psikolog. Jika kamu dalam
      bahaya, hubungi{' '}
      <a href="tel:119" className="font-semibold text-red-700 underline">
        119 ext. 8
      </a>{' '}
      atau{' '}
      <a href="tel:112" className="font-semibold text-red-700 underline">
        112
      </a>
      .
    </p>
  );
}
