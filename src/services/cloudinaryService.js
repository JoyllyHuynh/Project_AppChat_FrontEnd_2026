const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
const RAW_ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`;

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

export const uploadFile = async (source) => {
    if (!CLOUD_NAME || !UPLOAD_PRESET) {
        throw new Error("File upload is not configured.");
    }

    if (!(source instanceof File)) {
        throw new Error("Invalid file.");
    }

    const body = new FormData();
    body.append("file", source);
    body.append("upload_preset", UPLOAD_PRESET);

    let response;

    try {
        response = await fetch(RAW_ENDPOINT, {
            method: "POST",
            body,
        });
    } catch {
        throw new Error("Network error while uploading the file.");
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(
            data?.error?.message || "File upload failed."
        );
    }

    if (!data?.secure_url) {
        throw new Error("Cloudinary did not return a valid file URL.");
    }

    return {
        url: data.secure_url,
        fileName: source.name,
        mimeType: source.type || "application/octet-stream",
        size: source.size,
        resourceType: "raw",
    };
};
