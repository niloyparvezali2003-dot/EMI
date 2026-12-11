export async function requestPdfBlob(url: string): Promise<Blob> {
  const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

  if (!response.ok || !contentType.includes("application/pdf")) {
    const body = await response.text().catch(() => "");
    let message = "The PDF could not be generated. Check the connection and try again.";
    if (body) {
      try {
        const payload = JSON.parse(body) as { error?: string; message?: string };
        message = payload.error || payload.message || message;
      } catch {
        if (response.status === 401) message = "Your session has expired. Unlock the app and try again.";
        else if (response.status === 404) message = "This loan report could not be found.";
      }
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  if (blob.size < 8) throw new Error("The generated PDF is empty. Please try again.");
  return blob;
}

export function downloadPdfBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.position = "fixed";
  anchor.style.left = "-9999px";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Keep the object URL alive long enough for mobile browsers to hand it to
  // their download manager or built-in PDF viewer.
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 120_000);
}

export function openPdfForPrint(blob: Blob) {
  const objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  const viewer = window.open(objectUrl, "_blank");
  if (viewer) {
    viewer.opener = null;
  } else {
    // Some mobile browsers block a new tab. The PDF still opens in the current
    // tab, where the native viewer can print or save it.
    window.location.assign(objectUrl);
  }
  // Keep the document available while the browser's PDF viewer initializes.
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60_000);
}

export function reportFilename(value: string, suffix: string) {
  const safe = value.normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  return `${safe || "loan"}-${suffix}.pdf`;
}
