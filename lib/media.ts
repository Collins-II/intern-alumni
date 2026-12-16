import "server-only";
import { v2 as cloudinary } from "cloudinary";
import type { ImageAsset } from "./db";

function configure() {
  if (process.env.CLOUDINARY_URL) {
    cloudinary.config({ secure: true });
  } else {
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      throw new Error("Cloudinary is not configured. Set CLOUDINARY_URL or the Cloudinary cloud name, API key and API secret.");
    }
    cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true });
  }
}

export async function uploadImage(data: Buffer): Promise<ImageAsset> {
  configure();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "image", type: "authenticated", folder: "internalumni", overwrite: false },
      (error, result) => {
        if (error) return reject(error);
        if (!result?.public_id) return reject(new Error("Cloudinary returned an incomplete upload response."));
        resolve({ publicId: result.public_id });
      },
    );
    stream.on("error", reject);
    stream.end(data);
  });
}

export async function deleteImage(publicId: string) {
  configure();
  const result = await cloudinary.uploader.destroy(publicId, { resource_type: "image", type: "authenticated", invalidate: true });
  if (result.result !== "ok" && result.result !== "not found") throw new Error("Cloudinary could not delete the image.");
}

export function imageDeliveryUrl(publicId: string) {
  configure();
  return cloudinary.url(publicId, { resource_type: "image", type: "authenticated", sign_url: true, secure: true });
}
