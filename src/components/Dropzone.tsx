import { useRef, useState } from 'react';
import { ShieldCheck, Upload } from 'lucide-react';

interface DropzoneProps {
  accept: string;
  multiple?: boolean;
  buttonLabel: string;
  hint?: string;
  onFiles: (files: File[]) => void;
  inputId?: string;
}

export function Dropzone({
  accept,
  multiple = false,
  buttonLabel,
  hint,
  onFiles,
  inputId = 'file-drop-input',
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
  };

  return (
    <div
      className={`dropzone${isDragging ? ' is-dragging' : ''}`}
      onDragEnter={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        className="visually-hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        className="btn-primary-large"
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={22} aria-hidden="true" />
        {buttonLabel}
      </button>
      <p className="dropzone-hint">
        {hint ?? (multiple ? 'or drop files here' : 'or drop file here')}
      </p>
      <span className="dropzone-local-note">
        <ShieldCheck size={14} aria-hidden="true" />
        Processed locally in your browser &middot; never uploaded
      </span>
    </div>
  );
}
