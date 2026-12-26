import { useRef, useState } from "react";
import { FileImage, Trash2, UploadCloud } from "lucide-react";
import { cn } from "@/utils/cn";

export interface FileUploaderProps {
  id?: string;
  accept?: string;
  multiple?: boolean;
  maxSizeMb?: number;
  label?: string;
  hint?: string;
  onFilesChange?: (files: File[]) => void;
}

export function FileUploader({
  id = "file-upload",
  accept = "image/jpeg,image/png,image/webp",
  multiple = true,
  maxSizeMb = 10,
  label = "Upload site photographs",
  hint = "JPG, PNG, or WEBP up to 10 MB each",
  onFilesChange,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleIncoming = (incoming: FileList | null) => {
    if (!incoming) return;
    const valid: File[] = [];
    for (const file of Array.from(incoming)) {
      if (file.size > maxSizeMb * 1024 * 1024) {
        setError(`"${file.name}" exceeds the ${maxSizeMb} MB limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length) {
      setError(null);
      const next = multiple ? [...files, ...valid] : [valid[0]];
      setFiles(next);
      onFilesChange?.(next);
    }
  };

  const removeFile = (index: number) => {
    const next = files.filter((_, i) => i !== index);
    setFiles(next);
    onFilesChange?.(next);
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleIncoming(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed bg-card px-4 py-7 text-center transition-colors",
          isDragging ? "border-primary bg-teal-soft/50" : "border-input hover:border-primary/60",
        )}
      >
        <UploadCloud className="mb-2 h-7 w-7 text-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-navy">{label}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Drag and drop or click to browse &middot; {hint}
        </p>
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => handleIncoming(e.target.files)}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <ul className="space-y-2" aria-label="Selected files">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileImage className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate font-medium text-navy">{file.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  ({(file.size / 1024).toFixed(0)} KB)
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeFile(idx)}
                aria-label={`Remove ${file.name}`}
                className="ml-2 rounded p-1 text-muted-foreground hover:bg-danger-soft hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
