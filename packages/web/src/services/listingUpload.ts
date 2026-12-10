const MIN_IMAGE_BYTES = 500 * 1024;
const MAX_IMAGE_EDGE = 1800;

export async function prepareListingUpload(file: File): Promise<File> {
  if (file.size < MIN_IMAGE_BYTES || file.type !== "image/jpeg") return file;

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const ratio = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, file.type, 0.86));
      if (!blob || blob.type !== file.type || blob.size >= file.size) return file;
      return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
