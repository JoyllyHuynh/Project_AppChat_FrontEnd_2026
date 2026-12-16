const PREFIX = "[img]";
const ALLOWED_HOST = /^https:\/\/res\.cloudinary\.com\//;

export const makeImageMessage = (url) => `${PREFIX}${url}`;

export const parseImageMessage = (mes) => {
    if (typeof mes !== "string" || !mes.startsWith(PREFIX)) return null;
    const url = mes.slice(PREFIX.length).trim();
    return ALLOWED_HOST.test(url) ? url : null;
};