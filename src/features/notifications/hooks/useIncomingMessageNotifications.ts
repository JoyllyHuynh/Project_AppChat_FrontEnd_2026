import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "../../../app/hooks";
import { useLocation } from "react-router-dom";
import { on } from "../../../services/api/socketClient";
import { playNotificationSound } from "../../../utils/sound";
import useSettings from "../../settings/hooks/useSettings.ts";
import { addNotification } from "../notificationSlice";
import { buildMessageNotification } from "../services/messageNotification";
import { loadMutedConversations } from "../../chat/services/mutedConversationService";
import { isAvatarRoom } from "../../chat/services/avatarRoomService";
import { applyIncomingMessageToCache } from "../../chat/services/conversationCache";
import { parseGroupInviteMessage } from "../../chat/services/groupInviteService";
import { isProfileRoom } from "../../chat/services/profileRoomService";

const showDesktopNotification = ({ title, body, tag }) => {
    try {
        const notification = new Notification(title, { body, tag });
        notification.onclick = () => {
            window.focus();
            notification.close();
        };
    } catch {

    }
};

export default function useIncomingMessageNotifications() {
    const dispatch = useDispatch();
    const username = useSelector((state) => state.auth.user?.username);
    const { settings } = useSettings();
    const { pathname } = useLocation();

    const latest = useRef({ settings, pathname });
    useEffect(() => {
        latest.current = { settings, pathname };
    }, [settings, pathname]);

    useEffect(() => {
        if (!username) return undefined;

        return on("SEND_CHAT", (packet) => {
            const payload = packet.data;
            const messages = Array.isArray(payload) ? payload : [payload];
            const mutedConversations = loadMutedConversations();
            messages.forEach((message) => {
                if (isAvatarRoom(message?.to) || isProfileRoom(message?.to)) return;
                if (!latest.current.pathname.startsWith("/chat")) {
                    applyIncomingMessageToCache({ username, message });
                }
                if (parseGroupInviteMessage(message?.mes)) return;
                const result = buildMessageNotification({
                    message,
                    username,
                    settings: latest.current.settings,
                    pathname: latest.current.pathname,
                    tabHidden: document.hidden,
                    notificationPermission:
                        typeof Notification === "undefined" ? "denied" : Notification.permission,
                    mutedConversations,
                });

                if (!result) return;
                if (result.sound) playNotificationSound();
                if (result.inApp) dispatch(addNotification(result.inApp));
                if (result.desktop) showDesktopNotification(result.desktop);
            });
        });
    }, [dispatch, username]);
}