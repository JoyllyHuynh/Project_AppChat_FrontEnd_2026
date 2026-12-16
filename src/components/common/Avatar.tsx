
import React, { useEffect, useState } from "react";

const DEFAULT_AVATAR = "/default-avatar.svg";

export default function Avatar({
    src,
    alt = "User avatar",
    className = "",
    ...props
}) {
    const [imageSrc, setImageSrc] = useState(
        src?.trim() || DEFAULT_AVATAR
    );

    useEffect(() => {
        setImageSrc(src?.trim() || DEFAULT_AVATAR);
    }, [src]);

    const handleError = () => {
        if (imageSrc !== DEFAULT_AVATAR) {
            setImageSrc(DEFAULT_AVATAR);
        }
    };

    return (
        <img
            src={imageSrc}
            alt={alt}
            className={className}
            onError={handleError}
            {...props}
        />
    );
}
