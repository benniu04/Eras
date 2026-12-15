"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="bg-ink text-bg rounded-full px-5 py-2 text-sm font-medium transition-opacity hover:opacity-85"
    >
      Print or save as PDF
    </button>
  );
}
