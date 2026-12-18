export default function GlobalLoading() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="space-y-4 animate-pulse">
        <div className="h-4 w-32 rounded bg-creme-200" />
        <div className="h-8 w-72 rounded bg-creme-200" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="h-32 rounded-card border border-trait bg-creme-100" />
          <div className="h-32 rounded-card border border-trait bg-creme-100" />
          <div className="h-32 rounded-card border border-trait bg-creme-100" />
        </div>
      </div>
    </main>
  );
}
