export default function ProgramLoading() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-4 w-40 rounded bg-creme-200" />
          <div className="h-9 w-2/3 rounded bg-creme-200" />
          <div className="h-4 w-1/2 rounded bg-creme-100" />
        </div>
        <div className="flex gap-2 border-y border-trait py-4">
          <div className="h-8 w-24 rounded-full bg-creme-200" />
          <div className="h-8 w-28 rounded-full bg-creme-200" />
          <div className="h-8 w-24 rounded-full bg-creme-200" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div className="h-28 rounded-card border border-trait bg-creme-100" />
            <div className="h-28 rounded-card border border-trait bg-creme-100" />
          </div>
          <div className="h-64 rounded-card border border-trait bg-creme-100" />
        </div>
      </div>
    </main>
  );
}
