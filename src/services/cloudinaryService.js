const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

export const uploadImage = async (source) => {
    if (!CLOUD_NAME || !UPLOAD_PRESET) {
        throw new Error("Image upload is not configured.");
    }

    const body = new FormData();
    body.append("file", source);
    body.append("upload_preset", UPLOAD_PRESET);

    let response;
    try {
        response = await fetch(ENDPOINT, { method: "POST", body });
    } catch {
        throw new Error("Network error while uploading the image.");
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(data?.error?.message || "Image upload failed.");
    }

    return data.secure_url;
};