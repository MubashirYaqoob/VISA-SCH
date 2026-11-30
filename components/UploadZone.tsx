"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
};

const MAX = 5;

export function UploadZone({ files, onChange, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const previews = useMemo(
    () => files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : "")),
    [files]
  );
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list)].slice(0, MAX);
    onChange(next);
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!disabled) add(e.dataTransfer.files);
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
          drag ? "border-brand bg-brand-soft" : "border-neutral-300 bg-white hover:border-brand"
        } ${disabled ? "pointer-events-none opacity-60" : ""}`}
      >
        <div className="text-4xl">📸</div>
        <p className="mt-2 font-semibold">Documents ki photo lein ya yahan chhorein</p>
        <p className="mt-1 text-sm text-neutral-500">
          Visa, offer letter, contract, payment receipt ya agent ki WhatsApp chat · {MAX} tak · JPG, PNG, PDF
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          multiple
          hidden
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {files.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {files.map((f, i) => (
            <li key={i} className="relative overflow-hidden rounded-xl border border-neutral-200 bg-white">
              {previews[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[i]} alt={f.name} className="h-28 w-full object-cover object-top" />
              ) : (
                <div className="flex h-28 items-center justify-center text-3xl">📄</div>
              )}
              <p className="truncate px-2 py-1 text-xs text-neutral-600">{f.name}</p>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => onChange(files.filter((_, j) => j !== i))}
                  className="absolute right-1 top-1 rounded-full bg-black/60 px-2 text-sm text-white"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
