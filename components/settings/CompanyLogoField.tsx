"use client";

import { Trash2, UploadCloud } from "lucide-react";
import Image from "next/image";
import { ChangeEvent, DragEvent, useRef, useState } from "react";

// The formats mirror the backend's image upload (middleware/upload.ts: imageFilter). The size is
// lower than the backend's 10 MB on purpose: the logo travels in a server action, and the host
// (Vercel) rejects a request body over 4.5 MB before it reaches the backend. next.config.ts
// raises the server action limit to match.
export const MAX_LOGO_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/svg+xml",
  "image/webp",
  "image/gif",
  "image/bmp",
];
// Some systems report no type for a dragged file; the extension decides then.
const ACCEPTED_EXTENSION = /\.(png|jpe?g|svg|webp|gif|bmp)$/i;
const FORMAT_HINT = "PNG, JPG, SVG or WebP · up to 4 MB";

export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const validateLogo = (file: File): string | null => {
  const typeOk = file.type
    ? ACCEPTED_TYPES.includes(file.type.toLowerCase())
    : ACCEPTED_EXTENSION.test(file.name);
  if (!typeOk) {
    return "That file type isn't supported. Use a PNG, JPG, SVG or WebP.";
  }
  if (file.size === 0) return "That file is empty. Choose another.";
  if (file.size > MAX_LOGO_BYTES) {
    return "That file is too large. Logos can be up to 4 MB.";
  }
  return null;
};

const hasFiles = (event: DragEvent) =>
  Array.from(event.dataTransfer?.types ?? []).includes("Files");

type CompanyLogoFieldProps = {
  /** A saved logo URL, or a local `blob:` preview of a file not saved yet. */
  logoUrl: string | null;
  onFileAccepted: (file: File) => void;
  onRemove: () => void;
  labelClassName: string;
};

const CompanyLogoField = ({
  logoUrl,
  onFileAccepted,
  onRemove,
  labelClassName,
}: CompanyLogoFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; size: number } | null>(
    null,
  );

  const showPreview = Boolean(logoUrl) && logoUrl !== failedLogoUrl;
  // The file's name and size are only known for a local preview; a saved logo is just a URL.
  const unsaved = showPreview && logoUrl?.startsWith("blob:") ? pending : null;

  const takeFile = (file: File | undefined) => {
    if (!file) return;
    const problem = validateLogo(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setPending({ name: file.name, size: file.size });
    onFileAccepted(file);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    takeFile(event.target.files?.[0]);
    // Lets the same file be chosen again after a remove or a rejected pick.
    event.target.value = "";
  };

  const handleRemove = () => {
    setError(null);
    setPending(null);
    onRemove();
  };

  const dragHandlers = {
    onDragEnter: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    },
    onDragLeave: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      takeFile(event.dataTransfer.files?.[0]);
    },
  };

  // The dark theme recolors `border-[#…]` and `bg-white` by class name, so the drag state swaps
  // those classes out rather than adding to them.
  const surface = dragging
    ? "border-primary bg-primary/5"
    : "border-[#c7d3da] bg-white hover:border-primary/50";

  return (
    <div>
      <p id="companyLogoLabel" className={labelClassName}>
        Company Logo
      </p>

      {showPreview ? (
        <div
          {...dragHandlers}
          data-testid="company-logo-row"
          data-dragging={dragging || undefined}
          className={`flex flex-wrap items-center gap-3 rounded-md border p-3 ${
            dragging ? "border-primary bg-primary/5" : "border-[#e4e4e4] bg-white"
          }`}
        >
          {/* On a narrow screen this group takes the full row and the buttons wrap below it. */}
          <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-0">
            <span className="theme-light-proof flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#e4e4e4] bg-white">
              <Image
                src={logoUrl as string}
                alt="Company logo preview"
                className="h-full w-full object-contain p-1"
                width={56}
                height={56}
                priority
                unoptimized
                onError={() => setFailedLogoUrl(logoUrl)}
              />
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#222628]">
                {unsaved ? unsaved.name : "Current logo"}
              </p>
              <p className="text-xs text-[#969798]">
                {unsaved
                  ? `${formatFileSize(unsaved.size)} · Saved when you update settings`
                  : FORMAT_HINT}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-md border border-[#e4e4e4] bg-white px-3 py-2 text-sm font-semibold text-[#222628] hover:bg-[#f4f7ff]"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleRemove}
              aria-label="Remove logo"
              className="rounded-md border border-[#e4e4e4] bg-white p-2 text-[#969798] hover:border-red-400 hover:text-red-600"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          {...dragHandlers}
          onClick={() => inputRef.current?.click()}
          aria-describedby="companyLogoHint"
          data-dragging={dragging || undefined}
          className={`flex w-full flex-col items-center justify-center rounded-md border-2 border-dashed px-4 py-6 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${surface}`}
        >
          <UploadCloud size={28} className="text-primary" aria-hidden="true" />
          <span className="mt-2 text-sm text-[#222628]">
            {dragging ? (
              "Drop your logo to upload"
            ) : (
              <>
                Drag and drop your logo, or{" "}
                <span className="font-semibold text-primary">browse</span>
              </>
            )}
          </span>
          <span id="companyLogoHint" className="mt-1 text-xs text-[#969798]">
            {FORMAT_HINT}
          </span>
        </button>
      )}

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}

      <input
        ref={inputRef}
        id="companyLogoInput"
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        onChange={handleInputChange}
        className="hidden"
        tabIndex={-1}
      />
    </div>
  );
};

export default CompanyLogoField;
