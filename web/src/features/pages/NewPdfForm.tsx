/* ============================================================
   NewPdfForm.tsx — the "New PDF" modal.
   The Create menu opens it; user sets a page title and picks a PDF file,
   it gets read as base64 and stored in the mock world (real backend → Supabase object storage).
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { useCreatePdfPage } from './queries';
import { useAppForm } from './appFormStore';
import type { PdfEmbed } from '../../types';

/** Max PDF size for mock storage (localStorage budget). */
const MAX_PDF_SIZE = 10 * 1024 * 1024; // 10 MB

export function NewPdfForm() {
  const ctx = useAppForm((s) => s.pdfCtx);
  const close = useAppForm((s) => s.closePdf);
  const create = useCreatePdfPage();

  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileBase64, setFileBase64] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  /* focus the title field when the modal opens */
  useEffect(() => {
    if (ctx) {
      setTimeout(() => titleRef.current?.focus(), 50);
    }
  }, [ctx]);

  const handleFileSelect = async (picked: File) => {
    if (!picked) return;
    if (picked.type !== 'application/pdf' && !picked.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Please select a PDF file');
      return;
    }
    if (picked.size > MAX_PDF_SIZE) {
      setFileError(`File too large (max ${Math.round(MAX_PDF_SIZE / 1024 / 1024)} MB)`);
      return;
    }
    setFileError(null);
    setFile(picked);
    setIsReading(true);
    try {
      const base64 = await fileToBase64(picked);
      setFileBase64(base64);
    } catch {
      setFileError('Could not read the file');
    } finally {
      setIsReading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (picked) void handleFileSelect(picked);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped) void handleFileSelect(dropped);
  };

  const canSubmit = title.trim().length > 0 && !!file && !!fileBase64 && !create.isPending;

  const submit = () => {
    if (!canSubmit) return;
    const pdfEmbed: PdfEmbed = {
      fileBase64,
      filename: file!.name,
      fileSize: file!.size,
    };
    create.mutate({
      wsId: ctx!.wsId!,
      parentId: ctx!.parentId ?? null,
      subspaceId: ctx!.subspaceId,
      n: title.trim(),
      pdf: pdfEmbed,
    });
    close();
  };

  if (!ctx) return null;

  return (
    <div
      className="veil on"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="modal" style={{ maxWidth: 480 }}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>picture_as_pdf</span>
          <b>New PDF</b>
          <button className="icon-btn" data-tip="Close" onClick={close}>
            <span className="msr">close</span>
          </button>
        </div>

        <div className="m-lbl">Page title</div>
        <div className="m-field">
          <input
            ref={titleRef}
            placeholder="e.g. Design Spec, Research Paper, Meeting Notes"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          />
        </div>

        <div className="m-lbl">PDF file</div>
        <div
          className="m-field pdf-dropzone"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="file-input-hidden"
            onChange={handleInputChange}
            disabled={isReading || create.isPending}
          />
          <button
            type="button"
            className="pdf-dropzone-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isReading || create.isPending}
          >
            {isReading ? (
              <>
                <span className="msr spin" style={{ fontSize: 20 }} aria-hidden="true">progress_activity</span>
                <span>Reading file…</span>
              </>
            ) : file ? (
              <>
                <span className="msr" style={{ fontSize: 28, color: 'var(--link)' }}>picture_as_pdf</span>
                <div style={{ textAlign: 'left', minWidth: 0 }}>
                  <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {file.name}
                  </div>
                  <small style={{ color: 'var(--text-2)' }}>
                    {(file.size / 1024 / 1024).toFixed(2)} MB · Ready to add
                  </small>
                </div>
              </>
            ) : (
              <>
                <span className="msr" style={{ fontSize: 28, color: 'var(--link)' }}>cloud_upload</span>
                <span>Select or drop a PDF</span>
              </>
            )}
          </button>
          {fileError && (
            <div className="m-hint err" style={{ marginTop: 8 }}>
              <span className="msr xs">error</span>
              {fileError}
            </div>
          )}
        </div>

        <div className="m-note">
          <span className="msr xs">info</span>
          The PDF is embedded in this page and stored locally. It will be available
          offline and synced when the real backend connects.
        </div>

        <div className="m-act">
          <button className="btn-sub" type="button" onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={!canSubmit} onClick={submit}>
            <span className="msr">add</span>Add PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // strip data: prefix
      const base64 = result.split(',')[1] ?? result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}