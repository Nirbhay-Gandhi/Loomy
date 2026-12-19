import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CircleAlert, X } from 'lucide-react';
import { OpenPdfLanding } from './components/OpenPdfLanding';
import { PdfEditor, type PdfExportPayload } from './PdfEditor';
import { validatePdfFile } from './pdf/files';
import './styles/landing.css';

/**
 * Demo shell. The PDF editor itself is reusable; this host owns only the
 * selected File, the hidden file input, and landing-page validation.
 */
export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [sessionKey, setSessionKey] = useState(0);
  const [landingError, setLandingError] = useState<string | null>(null);
  const [editorFileError, setEditorFileError] = useState<string | null>(null);
  const [savedInfo, setSavedInfo] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<File | null>(file);
  fileRef.current = file;
  const validationSequence = useRef(0);

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  /**
   * Demo save handler. In a real integration this would POST `payload.bytes`
   * to a backend (e.g. block storage) and only resolve once it is durably
   * stored. Here we just record that a payload arrived so the flow is visible.
   */
  const handleSavePdf = useCallback((payload: PdfExportPayload) => {
    setSavedInfo(
      `${payload.filename} · ${payload.bytes.byteLength.toLocaleString()} bytes · ` +
        `${payload.numPages} page${payload.numPages === 1 ? '' : 's'} · ` +
        (payload.applied ? 'annotations applied' : 'original'),
    );
  }, []);

  const acceptPickedFile = useCallback(async (picked: File, fromEditor: boolean) => {
    validationSequence.current += 1;
    const sequence = validationSequence.current;
    const result = await validatePdfFile(picked);
    if (sequence !== validationSequence.current) return;
    if (!result.ok) {
      if (fromEditor) {
        setEditorFileError(result.message);
      } else {
        setLandingError(result.message);
      }
      return;
    }
    setLandingError(null);
    setEditorFileError(null);
    setSavedInfo(null);
    setFile(picked);
    setSessionKey((key) => key + 1);
  }, []);

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!picked) return;
    const fromEditor = fileRef.current !== null;
    void acceptPickedFile(picked, fromEditor);
  };

  useEffect(() => {
    document.title = file ? `${file.name} — PDF Reader` : 'Open PDF Reader';
  }, [file]);

  return (
    <>
      <input
        ref={fileInputRef}
        className="file-input-hidden"
        type="file"
        accept=".pdf,application/pdf"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="file-input"
        onChange={handleInputChange}
      />
      {file ? (
        <div className="app-root">
          <PdfEditor
            key={sessionKey}
            file={file}
            onOpenFile={openFilePicker}
            onSavePdf={handleSavePdf}
          />
          {savedInfo && (
            <div className="app-alert app-alert--saved" role="status" data-testid="save-status">
              <span>Payload ready for backend storage: {savedInfo}</span>
            </div>
          )}
          {editorFileError && (
            <div className="app-alert" role="alert" data-testid="editor-file-error">
              <CircleAlert size={18} aria-hidden="true" />
              <span>{editorFileError}</span>
              <button
                type="button"
                className="app-alert__close"
                aria-label="Dismiss file error"
                title="Dismiss"
                onClick={() => setEditorFileError(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <OpenPdfLanding
          onSelectFile={openFilePicker}
          onDropFile={(dropped) => void acceptPickedFile(dropped, false)}
          error={landingError}
        />
      )}
    </>
  );
}
