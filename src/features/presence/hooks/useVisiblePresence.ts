import { useMemo } from "react";
import { useSelector } from "../../../app/hooks";

const EMPTY = {};

export default function useVisiblePresence() {
    const byUser = useSelector((state) => state.presence.byUser);
    const hidden = useSelector((state) => state.visibility?.hiddenByUser ?? EMPTY);

    return useMemo(() => {
        const result = {};
        Object.keys(byUser || {}).forEach((name) => {
            result[name] = hidden[name.trim().toLowerCase()] ? false : byUser[name];
        });
        return result;
    }, [byUser, hidden]);
}