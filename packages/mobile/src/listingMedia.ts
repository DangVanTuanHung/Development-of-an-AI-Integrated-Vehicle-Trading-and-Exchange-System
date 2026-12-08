import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";

export async function prepareListingMedia(asset: ImagePickerAsset): Promise<ImagePickerAsset> {
  if (asset.type === "video") {
    const mimeType = asset.mimeType || (/\.webm$/i.test(asset.fileName || asset.uri) ? "video/webm" : "video/mp4");
    if (!["video/mp4", "video/webm"].includes(mimeType)) throw new Error("Video cần ở định dạng MP4 hoặc WebM.");
    return { ...asset, mimeType };
  }
  const context = ImageManipulator.manipulate(asset.uri, { maxWidth: 1600, maxHeight: 1600 });
  let image: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
  try {
    image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: .85 });
    const fileSize = Platform.OS === "web" ? undefined : new File(saved.uri).size;
    return { ...asset, ...saved, type: "image", mimeType: "image/jpeg", fileName: "vehicle-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + ".jpg", fileSize, file: undefined };
  } finally { image?.release(); context.release(); }
}
