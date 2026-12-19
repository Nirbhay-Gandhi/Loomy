import { ExportError } from './exportPdf';

/**
 * Sends an exported PDF blob to the browser's built-in PDF viewer in a hidden
 * iframe and asks that viewer to print. The exported bytes already contain all
 * annotations and page rotation, so the print output matches Download.
 */
export function printPdfBlob(blob: Blob): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.reject(new ExportError('Printing is only available in a browser.'));
  }
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.setAttribute('data-pdf-print-frame', 'true');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.title = 'PDF print output';
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '1px';
  frame.style.height = '1px';
  frame.style.border = '0';
  frame.style.opacity = '0';
  frame.style.pointerEvents = 'none';

  return new Promise<void>((resolve, reject) => {
    let finished = false;
    let loadTimer = 0;
    let cleanupTimer = 0;

    const cleanup = () => {
      window.clearTimeout(loadTimer);
      window.clearTimeout(cleanupTimer);
      frame.remove();
      URL.revokeObjectURL(url);
    };

    const fail = (message: string, cause?: unknown) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new ExportError(message, { cause }));
    };

    frame.addEventListener(
      'load',
      () => {
        if (finished) return;
        try {
          const printWindow = frame.contentWindow;
          if (!printWindow) throw new Error('Print frame has no window');
          // The built-in PDF viewer needs a moment after `load` to initialize
          // its plugin before the print command is accepted.
          window.setTimeout(() => {
            try {
              printWindow.focus();
              printWindow.print();
              finished = true;
              cleanupTimer = window.setTimeout(cleanup, 60_000);
              resolve();
            } catch (error) {
              fail(
                'Printing was blocked by the browser. Download the annotated PDF and print it from your PDF viewer instead.',
                error,
              );
            }
          }, 350);
        } catch (error) {
          fail(
            'Printing was blocked by the browser. Download the annotated PDF and print it from your PDF viewer instead.',
            error,
          );
        }
      },
      { once: true },
    );
    frame.addEventListener(
      'error',
      () =>
        fail(
          'The PDF print preview could not be loaded. Download the annotated PDF and print it from your PDF viewer instead.',
        ),
      { once: true },
    );

    loadTimer = window.setTimeout(
      () =>
        fail(
          'The PDF print preview timed out. Download the annotated PDF and print it from your PDF viewer instead.',
        ),
      20_000,
    );
    frame.src = url;
    document.body.appendChild(frame);
  });
}
