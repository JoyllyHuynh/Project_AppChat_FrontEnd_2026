import { useMemo } from "react";
import { useSelector } from "../../../app/hooks";
import { applyPresence, buildOnlineStatuses, getActiveOnlineStatus, pickPresenceNames} from "../services/presenceUtils";
import usePresence from "./usePresence";
import useVisiblePresence from "./useVisiblePresence";

export default function useConversationPresence(conversations, activeConversation) {
    const byUser = useVisiblePresence();
    const membersByRoom = useSelector(
        (state) => state.chat.membersByRoom
    );

    const activeName = activeConversation?.name;

    const groupMemberNames = useMemo(
        () => Object.values(membersByRoom || {})
            .flat()
            .map((member) => typeof member === "object" && member !== null
                ? String((member as { name?: unknown }).name || "")
                : String(member || ""))
            .filter(Boolean),
        [membersByRoom]
    );

    const names = useMemo(() => {
        const personalNames = pickPresenceNames(
            conversations,
            activeName
        );

        return [...new Set([
            ...personalNames,
            ...groupMemberNames,
        ])];
    }, [conversations, activeName, groupMemberNames]);

    usePresence(names);

    const conversationsWithStatus = useMemo(
        () => applyPresence(conversations, byUser),
        [conversations, byUser]
    );

    const activeConversationWithStatus = useMemo(
        () => (
            activeConversation
                ? applyPresence([activeConversation], byUser)[0]
                : undefined
        ),
        [activeConversation, byUser]
    );

    const onlineStatuses = useMemo(
        () => buildOnlineStatuses(conversations, byUser),
        [conversations, byUser]
    );
    const activeOnlineStatus = getActiveOnlineStatus(activeConversation, onlineStatuses);

    return {
        conversationsWithStatus,
        activeConversationWithStatus,
        onlineStatuses,
        activeOnlineStatus,
    };
}