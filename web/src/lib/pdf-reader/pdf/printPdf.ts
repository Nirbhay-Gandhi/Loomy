/* ============================================================
   printPdf.ts — print a PDF blob.
   Ported from the open-pdf-reader package.
   ============================================================ */

/** Print a PDF blob by opening it in a new window and calling print(). */
export async function printPdfBlob(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  try {
    const printWindow = window.open(url, '_blank');
    if (!printWindow) {
      throw new Error('Pop-up blocked');
    }
    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  } finally {
    // Revoke after a delay to allow the print dialog to load
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}