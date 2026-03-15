import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0E0E11] flex items-center justify-center p-8">
      <div className="max-w-md w-full text-center">
        {/* Large 404 text */}
        <div className="relative mb-8">
          <p className="text-[120px] font-black text-zinc-900 select-none leading-none">
            404
          </p>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
              <span className="text-indigo-400 font-bold text-2xl">N</span>
            </div>
          </div>
        </div>

        <h1 className="text-2xl font-semibold text-zinc-100 mb-3">
          Page not found
        </h1>
        <p className="text-zinc-400 text-sm mb-8 leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Check the URL and try again.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            ← Back to Board
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold rounded-lg border border-zinc-700/50 transition-colors"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
