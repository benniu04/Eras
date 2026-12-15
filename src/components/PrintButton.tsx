"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="bg-ink rounded-full px-5 py-2 text-[0.9375rem] font-medium text-black transition-colors hover:bg-white"
    >
      Print or save as PDF
    </button>
  );
}
