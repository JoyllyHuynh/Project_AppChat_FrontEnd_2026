import { useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "./Sidebar";
import ConversationList from "../../features/chat/components/ConversationList";
import ChatWindow from "../../features/chat/components/ChatWindow";
import { getConversationLabelData, saveConversationLabelData, generateLabelId, } from "../../features/chat/services/conversationLabelService";
import { useDispatch, useSelector } from "react-redux";
import { fetchUsers } from "../../features/user/userSlice";
import { checkUserExist } from "../../features/user/services/userSocketService";
import { fetchChatMessages, fetchRoomChatMessages, fetchRoomMembers, sendChatMessage, sendRoomMessage, receiveChatMessage, receiveRoomChatMessage, removeRoomData } from "../../features/chat/chatSlice";
import { on } from "../../services/api/socketClient";
import useTheme from "../../hooks/useTheme";
import { joinRoom, getPeopleChatMessages, getRoomChatMessages, outRoom, deleteRoom } from "../../features/chat/services/chatSocketService";
import useConversationPresence from "../../features/presence/hooks/useConversationPresence";
import { useLocation, useNavigate } from "react-router-dom";
import { loadMutedConversations, saveMutedConversations, getConversationMuteKey, isConversationMuted } from "../../features/chat/services/mutedConversationService";
import { fetchAvatars, setAvatar } from "../../store/avatarSlice";
import { AVATAR_ROOM, parseAvatarMessage } from "../../features/chat/services/avatarRoomService";
import { fetchVisibility, setVisibility } from "../../store/visibilitySlice";
import { parseVisibilityMessage } from "../../features/presence/services/visibilityService";
import useVisiblePresence from "../../features/presence/hooks/useVisiblePresence";
import { syncUnreadNotifications, markConversationNotificationsRead } from "../../features/notifications/services/offlineNotifications";
import { fetchNotifications } from "../../features/notifications/notificationSlice";
import useSettings from "../../features/settings/hooks/useSettings";
import { getPinKey, loadPinnedConversations, savePinnedConversations } from "../../features/chat/services/pinnedConversationService";
import { createGroupInvite, parseGroupInviteMessage, removeGroupInvite } from "../../features/chat/services/groupInviteService";
import { fetchProfiles, setProfile } from "../../store/profileSlice";
import { PROFILE_ROOM, parseProfileMessage } from "../../features/chat/services/profileRoomService";

const HIDDEN_ROOMS = new Set(
    [AVATAR_ROOM, PROFILE_ROOM, "webchat_avatars_test"].map((name) => name.toLowerCase())
);
const EMPTY_AVATARS = {};

const parseMessageDate = (value) => {
    if (value == null) return null;

    if (typeof value === "number") {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    if (typeof value === "string") {
        const normalizedValue = value.trim();

        const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(
            normalizedValue
        );

        const date = new Date(
            hasTimezone
                ? normalizedValue
                : normalizedValue.replace(" ", "T") + "Z"
        );

        return Number.isNaN(date.getTime()) ? null : date;
    }

    return null;
};

const getMessagePreview = (content) => {
    if (typeof content === "string" && content.startsWith("__GROUP_INVITE__:")) {
        return "Group invitation";
    }

    try {
        const parsed = JSON.parse(content);

        if (
            parsed?.kind === "webchat_message" &&
            parsed.version === 1
        ) {
            const text = String(parsed.text || "").trim();

            const attachments = Array.isArray(parsed.attachments)
                ? parsed.attachments
                : [];

            if (attachments.length === 0) {
                return text;
            }

            const imageCount = attachments.filter(
                (item) => item.resourceType === "image"
            ).length;

            const fileAttachments = attachments.filter(
                (item) => item.resourceType !== "image"
            );

            const getFileExtension = (fileName) => {
                const extension = String(fileName || "")
                    .split(".")
                    .pop()
                    .toLowerCase();

                return extension && extension !== fileName.toLowerCase()
                    ? extension.toUpperCase()
                    : "FILE";
            };

            const attachmentLabels = [];

            if (imageCount > 0) {
                attachmentLabels.push(
                    imageCount === 1
                        ? "[Image]"
                        : `[${imageCount} images]`
                );
            }

            if (fileAttachments.length === 1) {
                const file = fileAttachments[0];
                const fileName =
                    file.name ||
                    file.fileName ||
                    file.originalFilename ||
                    "Unnamed file";

                const extension = getFileExtension(fileName);

                attachmentLabels.push(
                    `[${extension}] ${fileName}`
                );
            } else if (fileAttachments.length > 1) {
                attachmentLabels.push(
                    `[Files] ${fileAttachments.length} files`
                );
            }

            return [text, ...attachmentLabels]
                .filter(Boolean)
                .join(" ");
        }
    } catch {
    }

    return content;
};

function MainLayout() {

    const dispatch = useDispatch();

    const authUser = useSelector((state) => state.auth.user);

    const username = authUser?.username?.trim().toLowerCase() || "guest";

    const conversationStorageKey = `webchat_conversations_${username}`;

    const { theme, toggleTheme } = useTheme();
    const { settings } = useSettings();

    const location = useLocation();
    const navigate = useNavigate();

    const [conversations, setConversations] = useState(() => {
        try {
            const savedConversations = localStorage.getItem(
                conversationStorageKey
            );

            if (!savedConversations) {
                return [];
            }

            const parsedConversations = JSON.parse(savedConversations);

            if (!Array.isArray(parsedConversations)) return [];

            return parsedConversations.map((conv) =>
                String(conv?.lastMessage || "").includes("__GROUP_INVITE__:")
                    ? { ...conv, lastMessage: "", unread: 0 }
                    : conv
            );
        } catch (error) {
            console.error("Cannot load conversations:", error);
            return [];
        }
    });
    const [mutedConversations, setMutedConversations] = useState(() => loadMutedConversations());

    useEffect(() => {
        saveMutedConversations(mutedConversations);
    }, [mutedConversations]);

    useEffect(() => {
        if (!authUser?.username || conversations.length === 0) return;

        const changed = syncUnreadNotifications({
            username: authUser.username,
            conversations,
            isMuted: (muteKey) => isConversationMuted(muteKey, undefined, mutedConversations),
            showPreview: settings?.messagePreview !== false,
        });

        if (changed) dispatch(fetchNotifications());
    }, [conversations, authUser?.username, mutedConversations, settings?.messagePreview, dispatch]);

    const handleToggleMuteConversation = (convOrName, type) => {
        const key = getConversationMuteKey(convOrName, type);
        if (!key) return;

        setMutedConversations((prev) =>
            prev.includes(key)
                ? prev.filter((item) => item !== key)
                : [...prev, key]
        );
    };

    const handleLeaveRoom = async (roomName) => {
        const trimmedName = String(roomName || "").trim();
        if (!trimmedName) return;

        try {
            const response = await outRoom(trimmedName);

            const normalizedTarget = trimmedName.toLowerCase();

            setConversations((prev) => {
                const next = prev.filter(
                    (conv) =>
                        !(
                            Number(conv.type) === 1 &&
                            String(conv.name || "").trim().toLowerCase() ===
                            normalizedTarget
                        )
                );

                const removedActive = prev.some(
                    (conv) =>
                        String(conv.id) === String(activeIdRef.current) &&
                        Number(conv.type) === 1 &&
                        String(conv.name || "").trim().toLowerCase() ===
                        normalizedTarget
                );

                if (removedActive) {
                    activeIdRef.current = null;
                    setActiveId(null);
                }

                return next;
            });

            requestedRoomMembersRef.current.delete(trimmedName);

            alert(
                response?.mes ||
                response?.data?.mes ||
                "You left the room successfully!"
            );
        } catch (error) {
            console.error("[OUT_ROOM] Failed:", error);
            alert(
                error?.message ||
                "Room not found, or you are not a member (or you are the room owner)"
            );
        }
    };

    const handleDeleteRoom = async (roomName) => {
        const trimmedName = String(roomName || "").trim();
        if (!trimmedName) return;

        try {
            const result = await deleteRoom(trimmedName);
            const normalizedTarget = trimmedName.toLowerCase();

            dispatch(removeRoomData(trimmedName));

            setConversations((prev) => {
                const next = prev.filter(
                    (conv) =>
                        !(
                            Number(conv.type) === 1 &&
                            String(conv.name || "").trim().toLowerCase() ===
                            normalizedTarget
                        )
                );

                const removedActive = prev.some(
                    (conv) =>
                        String(conv.id) === String(activeIdRef.current) &&
                        Number(conv.type) === 1 &&
                        String(conv.name || "").trim().toLowerCase() ===
                        normalizedTarget
                );

                if (removedActive) {
                    activeIdRef.current = null;
                    setActiveId(null);
                }

                return next;
            });

            requestedRoomMembersRef.current.delete(trimmedName);

            alert(
                result?.deletedOnServer
                    ? "Group deleted successfully!"
                    : "Group removed from your chat list successfully!"
            );
        } catch (error) {
            console.error("[DELETE_ROOM] Failed:", error);
            alert(error?.message || "Unable to delete this group.");
        }
    };

    const [pinnedConversations, setPinnedConversations] = useState(() =>
        loadPinnedConversations(authUser?.username)
    );

    useEffect(() => {
        setPinnedConversations(loadPinnedConversations(authUser?.username));
    }, [authUser?.username]);

    const handleTogglePinConversation = (conversation) => {
        const key = getPinKey(conversation);
        if (!key) return;

        setPinnedConversations((prev) => {
            const next = prev.includes(key)
                ? prev.filter((item) => item !== key)
                : [key, ...prev];
            savePinnedConversations(authUser?.username, next);
            return next;
        });
    };

    const [activeId, setActiveId] = useState(null);

    const activeIdRef = useRef(activeId);

    const requestedRoomMembersRef = useRef(new Set());

    const handleNavigationRef = useRef(null);

    const [labelData, setLabelData] = useState(() => ({
        owner: username,
        ...getConversationLabelData(username),
    }));

    const labels = labelData.labels;
    const labelAssignments = labelData.assignments;

    useEffect(() => {
        setLabelData({
            owner: username,
            ...getConversationLabelData(username),
        });
    }, [username]);

    useEffect(() => {
        if (labelData.owner !== username) return;

        saveConversationLabelData(username, {
            labels: labelData.labels,
            assignments: labelData.assignments,
        });
    }, [labelData, username]);

    useEffect(() => {
        if (username === "guest") return;

        try {
            localStorage.setItem(
                conversationStorageKey,
                JSON.stringify(conversations)
            );
        } catch (error) {
            console.error("Cannot save conversations:", error);
        }
    }, [conversations, conversationStorageKey, username]);

    const markNotificationsRead = (conversation) => {
        if (!conversation || !authUser?.username) return;

        const changed = markConversationNotificationsRead({
            username: authUser.username,
            conversation,
        });

        if (changed) dispatch(fetchNotifications());
    };

    const handleSelectConversation = (id) => {
        activeIdRef.current = id;
        setActiveId(id);
        const readAt = Date.now();

        setConversations((prev) =>
            prev.map((item) =>
                String(item.id) === String(id)
                    ? {
                        ...item,
                        unread: 0,
                        lastReadAt: readAt,
                    }
                    : item
            )
        );

        const selectedConversation = conversations.find(
            (item) => item.id === id
        );

        if (!selectedConversation) return;
        markNotificationsRead(selectedConversation);

        if (Number(selectedConversation.type) === 1) {
            dispatch(
                fetchRoomChatMessages({
                    name: selectedConversation.name,
                    page: 1,
                })
            );
        } else {
            dispatch(
                fetchChatMessages({
                    name: selectedConversation.name,
                    page: 1,
                })
            );
        }
    };

    useEffect(() => {
        const targetName = String(location.state?.selectedConversationName || "").trim();
        const targetType = location.state?.type;

        if (!targetName) return;
        if (handleNavigationRef.current === location.key) return;

        const matchedConversation = conversations.find(
            (item) =>
                String(item.name || "").trim().toLowerCase() ===
                targetName.toLowerCase() &&
                (targetType === undefined || Number(item.type) === Number(targetType))
        );

        if (matchedConversation) {
            handleNavigationRef.current = location.key;
            markNotificationsRead(matchedConversation);

            activeIdRef.current = matchedConversation.id;
            setActiveId(matchedConversation.id);

            setConversations((prev) =>
                prev.map((item) =>
                    String(item.id) === String(matchedConversation.id)
                        ? { ...item, unread: 0, lastReadAt: Date.now() }
                        : item
                )
            );

            if (Number(matchedConversation.type) === 1) {
                requestedRoomMembersRef.current.delete(matchedConversation.name);
                dispatch(fetchRoomMembers({ name: matchedConversation.name }));
                dispatch(
                    fetchRoomChatMessages({
                        name: matchedConversation.name,
                        page: 1,
                    })
                );
            } else {
                dispatch(
                    fetchChatMessages({
                        name: matchedConversation.name,
                        page: 1,
                    })
                );
            }

            navigate(location.pathname, { replace: true, state: null });
            return;
        }
        if (Number(targetType) === 1) {
            handleNavigationRef.current = location.key;

            const newRoomConversation = {
                id: targetName,
                name: targetName,
                type: 1,
                avatar: "",
                status: null,
                time: new Date().toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
                lastMessage: "",
                timestamp: Date.now(),
                unread: 0,
                labelId: labelAssignments[targetName] || null,
            };

            setConversations((prev) => {
                const exists = prev.some(
                    (item) =>
                        Number(item.type) === 1 &&
                        String(item.name || "").trim().toLowerCase() ===
                        targetName.toLowerCase()
                );
                if (exists) return prev;
                return [newRoomConversation, ...prev].sort(
                    (a, b) => b.timestamp - a.timestamp
                );
            });

            activeIdRef.current = newRoomConversation.id;
            setActiveId(newRoomConversation.id);

            requestedRoomMembersRef.current.delete(targetName);
            dispatch(fetchRoomMembers({ name: targetName }));
            dispatch(
                fetchRoomChatMessages({
                    name: targetName,
                    page: 1,
                })
            );

            navigate(location.pathname, { replace: true, state: null });
        }
    }, [
        location.state,
        location.key,
        location.pathname,
        conversations,
        labelAssignments,
        dispatch,
        navigate,
    ]);

    const handleSearchUser = async (searchName) => {
        const trimmedName = searchName.trim();

        if (!trimmedName) return;

        if (
            trimmedName.toLowerCase() ===
            authUser?.username?.trim().toLowerCase()
        ) {
            alert("You can't open a conversation with yourself.");
            return;
        }

        const existingConversation = conversations.find(
            (conversation) =>
                Number(conversation.type) === 0 &&
                conversation.name?.trim().toLowerCase() ===
                trimmedName.toLowerCase()
        );

        if (existingConversation) {
            handleSelectConversation(existingConversation.id);
            return;
        }

        try {
            const exists = await checkUserExist(trimmedName);

            if (!exists) {
                alert(`User does not exist "${trimmedName}".`);
                return;
            }

            await dispatch(
                fetchChatMessages({
                    name: trimmedName,
                    page: 1,
                })
            ).unwrap();

            const newConversation = {
                id: trimmedName,
                name: trimmedName,
                type: 0,
                avatar: `https://i.pravatar.cc/150?u=${encodeURIComponent(trimmedName)}`,
                status: null,
                time: "",
                lastMessage: "",
                timestamp: Date.now(),
                unread: 0,
                labelId: null,
            };

            setConversations((prev) => {
                const alreadyExists = prev.some(
                    (conversation) =>
                        Number(conversation.type) === 0 &&
                        conversation.name?.toLowerCase() ===
                        trimmedName.toLowerCase()
                );

                if (alreadyExists) return prev;

                return [newConversation, ...prev];
            });

            activeIdRef.current = newConversation.id;
            setActiveId(newConversation.id);

            console.log(
                "[SEARCH] Opened new conversation:",
                newConversation
            );

        } catch (error) {
            console.error("[SEARCH] Cannot open user:", error);
            alert(
                error?.message ||
                "Could not open a conversation with this user"
            );
        }
    };

    const handleSearchRoom = async (searchName) => {
        const trimmedName = searchName.trim();

        if (!trimmedName) return;

        const existingRoom = conversations.find(
            (conversation) =>
                Number(conversation.type) === 1 &&
                (conversation.customName || conversation.name)?.trim().toLowerCase() ===
                trimmedName.toLowerCase()
        );

        if (existingRoom) {
            handleSelectConversation(existingRoom.id);
            return;
        }

        try {
            const roomData = await joinRoom(trimmedName);

            const roomName = roomData.name || trimmedName;

            const newRoom = {
                id: roomName,
                name: roomName,
                type: 1,
                avatar: "",
                status: null,
                time: "",
                lastMessage: "",
                timestamp: Date.now(),
                unread: 0,
                labelId: null,
            };

            setConversations((prev) => {
                const alreadyExists = prev.some(
                    (conversation) =>
                        Number(conversation.type) === 1 &&
                        conversation.name?.toLowerCase() ===
                        roomName.toLowerCase()
                );

                if (alreadyExists) return prev;

                return [newRoom, ...prev];
            });

            activeIdRef.current = newRoom.id;
            setActiveId(newRoom.id);

            await dispatch(
                fetchRoomChatMessages({
                    name: roomName,
                    page: 1,
                })
            ).unwrap();

            console.log("[SEARCH] Joined room successfully:", roomData);

        } catch (error) {
            console.error("[SEARCH] Cannot join room:", error);

            alert(
                error?.message ||
                "Could not join this chat room."
            );
        }
    };

    const handleAcceptGroupInvite = async (invite) => {
        const roomName = String(invite?.roomName || "").trim();
        const currentUser = String(authUser?.username || "").trim();
        if (!roomName || !currentUser) return;

        try {
            if (typeof joinRoom === "function") {
                await joinRoom(roomName);
            }
            if (invite.id) {
                removeGroupInvite(currentUser, invite.id);
            }
            const newRoomConv = {
                id: roomName,
                name: roomName,
                type: 1,
                avatar: "",
                status: null,
                time: new Date().toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
                lastMessage: `${currentUser} joined the group`,
                timestamp: Date.now(),
                unread: 0,
                labelId: labelAssignments[roomName] || null,
            };

            setConversations((prev) => {
                const exists = prev.some(
                    (c) =>
                        Number(c.type) === 1 &&
                        String(c.name || "").trim().toLowerCase() === roomName.toLowerCase()
                );
                if (exists) return prev;
                return [newRoomConv, ...prev].sort((a, b) => b.timestamp - a.timestamp);
            });

            activeIdRef.current = roomName;
            setActiveId(roomName);

            requestedRoomMembersRef.current.delete(roomName);
            await Promise.allSettled([
                dispatch(fetchRoomMembers({ name: roomName })),
                dispatch(fetchRoomChatMessages({ name: roomName, page: 1 })),
            ]);
        } catch (error) {
            console.error("[ACCEPT_GROUP_INVITE] Failed:", error);
            alert(error?.message || "Không thể tham gia nhóm lúc này.");
        }
    };

    const handleBackToConversationList = () => {
        activeIdRef.current = null;
        setActiveId(null);
    };


    const handleSendMessage = async (content) => {
        const trimmedContent = content.trim();

        if (!trimmedContent || !activeConversation) return;

        const conversationName = activeConversation.name;
        const isGroup = Number(activeConversation.type) === 1;

        try {
            let result;

            if (isGroup) {
                result = await dispatch(
                    sendRoomMessage({
                        to: conversationName,
                        mes: trimmedContent,
                        name: authUser?.username,
                    })
                ).unwrap();
            } else {
                result = await dispatch(
                    sendChatMessage({
                        to: conversationName,
                        mes: trimmedContent,
                        name: authUser?.username,
                    })
                ).unwrap();
            }

            console.log(
                isGroup
                    ? "[SEND_ROOM_CHAT] Success:"
                    : "[SEND_CHAT] Success:",
                result
            );

            const sentAt = parseMessageDate(result.createAt);

            setConversations((prev) =>
                prev
                    .map((conversation) =>
                        String(conversation.name || "").trim().toLowerCase() ===
                            String(conversationName || "").trim().toLowerCase()
                            ? {
                                ...conversation,
                                lastMessage: `You: ${getMessagePreview(result.mes)}`,
                                time: sentAt?.toLocaleTimeString("en-US", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                }) || "",
                                timestamp: sentAt?.getTime() || Date.now(),
                            }
                            : conversation
                    )
                    .sort((a, b) => b.timestamp - a.timestamp)
            );

        } catch (sendError) {
            console.error(
                isGroup
                    ? "[SEND_ROOM_CHAT] Failed:"
                    : "[SEND_CHAT] Failed:",
                sendError
            );
        }
    };
    /* handel xư lý đổi tên cuộc trò chuyện */
    const handleUpdateConversationName = (roomId, newName) => {
        setConversations((prev) =>
            prev.map((conv) =>
                String(conv.id) === String(roomId)
                    ? { ...conv, customName: newName }
                    : conv
            )
        );
    };

    const handleCreateLabel = (name, color) => {
        const trimmedName = name.trim();

        if (!trimmedName) return false;

        const isDuplicate = labels.some(
            (label) =>
                label.name.toLocaleLowerCase("vi") ===
                trimmedName.toLocaleLowerCase("vi")
        );

        if (isDuplicate) return false;

        const newLabel = {
            id: generateLabelId(),
            name: trimmedName,
            color,
        };

        setLabelData((prev) => ({
            ...prev,
            labels: [...prev.labels, newLabel],
        }));

        return true;
    };

    const handleUpdateLabel = (id, name, color) => {
        const trimmedName = name.trim();

        if (!trimmedName) return false;

        const isDuplicate = labels.some(
            (label) =>
                label.id !== id &&
                label.name.toLocaleLowerCase("vi") ===
                trimmedName.toLocaleLowerCase("vi")
        );

        if (isDuplicate) return false;

        setLabelData((prev) => ({
            ...prev,
            labels: prev.labels.map((label) =>
                label.id === id
                    ? { ...label, name: trimmedName, color }
                    : label
            ),
        }));

        return true;
    };

    const handleDeleteLabel = (id) => {
        setLabelData((prev) => ({
            ...prev,
            labels: prev.labels.filter((label) => label.id !== id),
            assignments: Object.fromEntries(
                Object.entries(prev.assignments).filter(
                    ([, labelId]) => labelId !== id
                )
            ),
        }));

        setConversations((prev) =>
            prev.map((conversation) =>
                conversation.labelId === id
                    ? { ...conversation, labelId: null }
                    : conversation
            )
        );
    };

    const handleAssignLabel = (conversationId, labelId) => {
        const conversation = conversations.find(
            (item) => String(item.id) === String(conversationId)
        );

        if (!conversation) return;

        setLabelData((prev) => {
            const assignments = { ...prev.assignments };

            if (labelId) {
                assignments[conversation.name] = labelId;
            } else {
                delete assignments[conversation.name];
            }

            return { ...prev, assignments };
        });

        setConversations((prev) =>
            prev.map((item) =>
                String(item.id) === String(conversationId)
                    ? { ...item, labelId: labelId || null }
                    : item
            )
        );
    };

    const {
        users,
        usersLoading,
        error,
    } = useSelector((state) => state.user);

    const {
        messagesByUser,
        messagesByRoom,
        membersByRoom,
        ownerByRoom,
        loadingByUser,
        loadingByRoom,
        errorByUser,
        errorByRoom,
        sending,
        sendError,
    } = useSelector((state) => state.chat);

    const activeConversation = conversations.find(
        (item) => item.id === activeId
    );

    const { conversationsWithStatus, activeConversationWithStatus } =
        useConversationPresence(conversations, activeConversation);

    const presenceByUser = useVisiblePresence();

    const avatarByUser = useSelector((state) => state.avatar?.byUser ?? EMPTY_AVATARS);
    useEffect(() => {
        console.log("[AVATAR] byUser:", avatarByUser);
    }, [avatarByUser]);
    const conversationsWithGroupPresence = useMemo(() => {
        return conversationsWithStatus.map((conversation) => {
            if (Number(conversation.type) !== 1) {
                const sharedAvatar = avatarByUser[String(conversation.name || "").trim().toLowerCase()];
                return sharedAvatar ? { ...conversation, avatar: sharedAvatar } : conversation;
            }

            const members = membersByRoom?.[conversation.name] || [];
            const roomOwner =
                ownerByRoom?.[conversation.name] ||
                (members.length === 1 ? members[0]?.name || "" : "");

            const onlineCount = members.filter(
                (member) => presenceByUser[member.name] === true
            ).length;

            return {
                ...conversation,
                owner: roomOwner,
                memberCount: members.length,
                onlineCount,
                membersLoaded: Array.isArray(membersByRoom?.[conversation.name]),
            };
        });
    }, [conversationsWithStatus, membersByRoom, ownerByRoom, presenceByUser, avatarByUser]);

    const orderedConversations = useMemo(() => {
        const withPin = conversationsWithGroupPresence.map((conversation) => ({
            ...conversation,
            pinned: pinnedConversations.includes(getPinKey(conversation)),
        }));

        return [
            ...withPin.filter((conversation) => conversation.pinned),
            ...withPin.filter((conversation) => !conversation.pinned),
        ];
    }, [conversationsWithGroupPresence, pinnedConversations]);

    const activeGroupItem = conversationsWithGroupPresence.find(
        (item) => item.id === activeId
    );

    const activeConversationWithPresence = activeConversationWithStatus
        ? {
            ...activeGroupItem,
            ...activeConversationWithStatus,
            avatar: activeGroupItem?.avatar ?? activeConversationWithStatus.avatar,
        }
        : activeConversationWithStatus;

    const personalConversations = conversations.filter(
        (conversation) => Number(conversation.type) === 0
    );

    const groupConversations = conversations.filter(
        (conversation) => Number(conversation.type) === 1
    );

    const activeMessages = activeConversation
        ? (
            Number(activeConversation.type) === 1
                ? messagesByRoom[activeConversation.name] || []
                : messagesByUser[activeConversation.name] || []
        )
            .filter((message) => !parseGroupInviteMessage(message.mes))
            .map((message) => {
                const date =
                    parseMessageDate(message.createAt) ||
                    parseMessageDate(message.createTime);

                const isGroup = Number(activeConversation.type) === 1;

                return {
                    id: message.id,
                    senderId: isGroup
                        ? message.own || message.name
                        : message.name,
                    content: message.mes,
                    sentAt: date ? date.toISOString() : null,
                    time: date
                        ? date.toLocaleTimeString("en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                        })
                        : "",
                    to: message.to,
                    type: message.type,
                };
            })
            .sort((a, b) => {
                const timeA = a.sentAt
                    ? new Date(a.sentAt).getTime()
                    : Number.POSITIVE_INFINITY;

                const timeB = b.sentAt
                    ? new Date(b.sentAt).getTime()
                    : Number.POSITIVE_INFINITY;

                return timeA - timeB;
            })
        : [];

    useEffect(() => {
        console.log("[INIT] Fetch users triggered");
        console.log("[INIT] Auth user:", authUser);

        dispatch(fetchUsers())
            .unwrap()
            .then((result) => {
                console.log("[INIT] Fetch users success:", result);
            })
            .catch((error) => {
                console.error("[INIT] Fetch users failed:", error);
            });
    }, [dispatch]);

    useEffect(() => {
        if (authUser?.username) {
            dispatch(fetchAvatars());
            dispatch(fetchVisibility());
            dispatch(fetchProfiles());
        }
    }, [dispatch, authUser?.username]);

    useEffect(() => {
        console.log("[GET_USER_LIST] Users:", users);
        console.log("[GET_USER_LIST] Loading:", usersLoading);
        console.log("[GET_USER_LIST] Error:", error);
    }, [users, usersLoading, error]);

    useEffect(() => {
        if (usersLoading || users.length === 0 || !authUser?.username) {
            return;
        }

        let cancelled = false;

        const normalizeName = (value) =>
            String(value || "").trim().toLowerCase();

        const loadValidConversations = async () => {
            const currentUsername = normalizeName(authUser.username);
            const results = await Promise.all(
                users.map(async (user) => {
                    const name = String(user.name || "").trim();
                    const type = Number(user.type);

                    if (!name || (type !== 0 && type !== 1)) {
                        return null;
                    }

                    if (HIDDEN_ROOMS.has(name.toLowerCase())) {
                        return null;
                    }

                    if (
                        type === 0 &&
                        normalizeName(name) === currentUsername
                    ) {
                        return null;
                    }

                    let messages = [];

                    try {
                        if (type === 0) {
                            const history = await getPeopleChatMessages(name, 1);
                            messages = Array.isArray(history) ? history : [];
                        } else {
                            const roomData = await getRoomChatMessages(name, 1);
                            messages = Array.isArray(roomData.messages)
                                ? roomData.messages
                                : [];
                        }
                    } catch (error) {
                        console.warn(
                            `[CONVERSATION HISTORY] Cannot load ${name}:`,
                            error
                        );
                    }
                    messages = messages.filter((msg) => {
                        const invite = parseGroupInviteMessage(msg?.mes);
                        if (!invite) return true;

                        const sender = normalizeName(msg?.name || msg?.own);
                        if (sender && sender !== currentUsername && authUser?.username) {
                            createGroupInvite({
                                targetUsername: authUser.username,
                                roomName: invite.roomName,
                                invitedBy: invite.invitedBy || msg.name,
                            });
                        }
                        return false;
                    });
                    const lastMessage = messages.reduce((latest, message) => {
                        const currentDate = parseMessageDate(
                            message.createAt || message.createTime
                        );

                        const latestDate = latest
                            ? parseMessageDate(
                                latest.createAt || latest.createTime
                            )
                            : null;

                        if (!currentDate) return latest;

                        if (!latestDate || currentDate > latestDate) {
                            return message;
                        }

                        return latest;
                    }, null);

                    const messageDate = lastMessage
                        ? parseMessageDate(
                            lastMessage.createAt || lastMessage.createTime
                        )
                        : null;

                    const actionDate = parseMessageDate(user.actionTime);

                    const timestamp = (
                        messageDate || actionDate
                    )?.getTime() || 0;

                    const messageContent = getMessagePreview(
                        lastMessage?.mes || lastMessage?.content || ""
                    );

                    const senderName =
                        lastMessage?.name || lastMessage?.own || "";

                    let lastMessageText = messageContent;

                    if (lastMessage) {
                        if (type === 1) {
                            lastMessageText =
                                normalizeName(senderName) === currentUsername
                                    ? `You: ${messageContent}`
                                    : `${senderName || "Someone"}: ${messageContent}`;
                        } else {
                            lastMessageText =
                                normalizeName(senderName) === currentUsername
                                    ? `You: ${messageContent}`
                                    : `${senderName || name}: ${messageContent}`;
                        }
                    }

                    return {
                        id: user.id ?? name,
                        name,
                        type,
                        avatar:
                            user.avatar ||
                            `https://i.pravatar.cc/150?u=${encodeURIComponent(
                                user.id ?? name
                            )}`,
                        status: null,
                        time: messageDate
                            ? messageDate.toLocaleTimeString("en-US", {
                                hour: "2-digit",
                                minute: "2-digit",
                            })
                            : actionDate
                                ? actionDate.toLocaleTimeString("en-US", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })
                                : "",
                        lastMessage: lastMessageText,
                        timestamp,
                        unread: 0,
                        messages,
                        labelId: labelAssignments[name] || null,
                    };
                })
            );

            if (cancelled) return;

            const validConversations = results.filter(Boolean);

            setConversations((prevConversations) => {
                const mergedConversations = validConversations.map((item) => {
                    const existing = prevConversations.find(
                        (conversation) =>
                            Number(conversation.type) === item.type &&
                            normalizeName(conversation.name) ===
                            normalizeName(item.name)
                    );

                    const {
                        messages: historyMessages = [],
                        ...conversationData
                    } = item;

                    const lastReadAt = Number(
                        existing?.lastReadAt ??
                        existing?.timestamp ??
                        Date.now()
                    );

                    const unreadFromHistory = historyMessages.filter((message) => {
                        const senderName = normalizeName(
                            message.name || message.own
                        );

                        const messageDate = parseMessageDate(
                            message.createAt || message.createTime
                        );

                        return (
                            senderName !== "" &&
                            senderName !== currentUsername &&
                            messageDate &&
                            messageDate.getTime() > lastReadAt
                        );
                    }).length;

                    const existingHasInvite = String(
                        existing?.lastMessage || ""
                    ).includes("__GROUP_INVITE__:");

                    const hasNewerMessage =
                        existing &&
                        !existingHasInvite &&
                        Number(existing.timestamp || 0) >
                        Number(item.timestamp || 0);

                    return {
                        ...conversationData,

                        ...(hasNewerMessage
                            ? {
                                lastMessage: existing.lastMessage,
                                time: existing.time,
                                timestamp: existing.timestamp,
                            }
                            : {}),

                        customName: existing?.customName || null,

                        unread: Math.max(
                            Number(existing?.unread || 0),
                            unreadFromHistory
                        ),

                        lastReadAt,

                        labelId:
                            existing?.labelId ??
                            labelAssignments[item.name] ??
                            null,
                    };
                });

                return mergedConversations.sort(
                    (a, b) => b.timestamp - a.timestamp
                );
            });

            console.log(
                "[CONVERSATION FILTER] Valid conversations:",
                validConversations
            );
        };

        loadValidConversations();

        return () => {
            cancelled = true;
        };
    }, [users, usersLoading, authUser?.username, labelAssignments]);

    useEffect(() => {
        if (usersLoading || users.length === 0) return;

        const groupRooms = users.filter(
            (user) => Number(user.type) === 1 && user.name?.trim() && !HIDDEN_ROOMS.has(user.name.trim().toLowerCase())
        );

        const uniqueRooms = [
            ...new Map(
                groupRooms.map((room) => [
                    room.name.trim(),
                    room,
                ])
            ).values(),
        ];

        const roomsToLoad = uniqueRooms.filter((room) => {
            const roomName = room.name.trim();

            const alreadyLoaded = Array.isArray(
                membersByRoom?.[roomName]
            );

            const alreadyRequested =
                requestedRoomMembersRef.current.has(roomName);

            return !alreadyLoaded && !alreadyRequested;
        });

        if (roomsToLoad.length === 0) return;

        let cancelled = false;

        const loadRoomMembers = async () => {
            for (let i = 0; i < roomsToLoad.length; i += 5) {
                if (cancelled) break;

                const batch = roomsToLoad.slice(i, i + 5);

                const requests = batch.map(async (room) => {
                    const roomName = room.name.trim();

                    requestedRoomMembersRef.current.add(roomName);

                    try {
                        await dispatch(
                            fetchRoomMembers({ name: roomName })
                        ).unwrap();

                        console.log(
                            `[GROUP MEMBERS] Loaded: ${roomName}`
                        );
                    } catch (error) {
                        requestedRoomMembersRef.current.delete(roomName);

                        console.error(
                            `[GROUP MEMBERS] Failed: ${roomName}`,
                            error
                        );
                    }
                });

                await Promise.allSettled(requests);
            }
        };

        loadRoomMembers();

        return () => {
            cancelled = true;
        };
    }, [users, usersLoading, membersByRoom, dispatch]);

    useEffect(() => {
        const unsubscribe = on("SEND_CHAT", (packet) => {
            console.log("[REALTIME] SEND_CHAT received:", packet);

            if (packet.status === "error") {
                console.error("[REALTIME] SEND_CHAT error:", packet.mes);
                return;
            }

            const payload = packet.data;
            console.log("[REALTIME DEBUG] Raw SEND_CHAT:", {
                status: packet.status,
                payload,
                receivedAt: new Date().toISOString(),
            });

            const incomingMessages = Array.isArray(payload)
                ? payload
                : [payload];

            console.log(
                "[REALTIME DEBUG] Number of messages:",
                incomingMessages.length
            );

            incomingMessages.forEach((message) => {

                const invitePayload = parseGroupInviteMessage(message.mes);
                if (invitePayload) {
                    const me = String(authUser?.username || "").trim().toLowerCase();
                    const target = String(invitePayload.targetUsername || "").trim().toLowerCase();
                    if (me && (!target || target === me)) {
                        createGroupInvite({
                            targetUsername: authUser.username,
                            roomName: invitePayload.roomName,
                            invitedBy: invitePayload.invitedBy || message.name,
                        });
                        window.dispatchEvent(new Event("group-invites-updated"));
                    }
                    return;
                }

                if (!message?.mes) return;

                if (message.to === AVATAR_ROOM) {
                    const avatarUrl = parseAvatarMessage(message.mes);
                    const avatarSender = String(message.name || "").trim().toLowerCase();

                    if (avatarUrl !== undefined && avatarSender) {
                        dispatch(setAvatar({ username: avatarSender, url: avatarUrl }));
                    }

                    const visible = parseVisibilityMessage(message.mes);
                    if (visible !== undefined && avatarSender) {
                        dispatch(setVisibility({ username: avatarSender, visible }));
                    }
                    return;
                }

                if (message.to === PROFILE_ROOM) {
                    const profile = parseProfileMessage(message.mes);
                    const profileSender = String(message.name || "").trim().toLowerCase();

                    if (profile && profileSender) {
                        dispatch(setProfile({ username: profileSender, profile }));
                    }
                    return;
                }

                const normalizeName = (value) =>
                    String(value || "").trim().toLowerCase();

                const currentUsername = normalizeName(authUser?.username);
                const senderName = normalizeName(message.name);
                const isMine = senderName === currentUsername;

                const date =
                    parseMessageDate(message.createAt) ||
                    parseMessageDate(message.createTime) ||
                    new Date();

                const normalizedMessage = {
                    ...message,
                    createAt: date.toISOString(),
                };

                const isRoomMessage =
                    message.type === "room" ||
                    Number(message.type) === 1;

                if (isRoomMessage) {
                    const roomName = message.to;

                    if (!roomName) {
                        console.warn(
                            "[REALTIME] Room message has no room name:",
                            message
                        );
                        return;
                    }

                    dispatch(
                        receiveRoomChatMessage({
                            roomName,
                            message: normalizedMessage,
                        })
                    );

                    setConversations((prev) =>
                        prev
                            .map((conversation) =>
                                String(conversation.name || "").trim().toLowerCase() ===
                                    String(roomName || "").trim().toLowerCase()
                                    ? {
                                        ...conversation,
                                        lastMessage:
                                            isMine
                                                ? `You: ${getMessagePreview(message.mes)}`
                                                : `${message.name || "Someone"}: ${getMessagePreview(message.mes)}`,
                                        time: date.toLocaleTimeString("en-US", {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        }),
                                        timestamp: date.getTime(),
                                        unread:
                                            isMine
                                                ? conversation.unread
                                                : String(activeIdRef.current) === String(conversation.id)
                                                    ? 0
                                                    : conversation.unread + 1,

                                        lastReadAt:
                                            !isMine &&
                                                String(activeIdRef.current) === String(conversation.id)
                                                ? date.getTime()
                                                : conversation.lastReadAt,
                                    }
                                    : conversation
                            )
                            .sort((a, b) => b.timestamp - a.timestamp)
                    );

                    return;
                }

                const conversationName = isMine
                    ? message.to
                    : message.name;

                if (!conversationName) return;

                dispatch(
                    receiveChatMessage({
                        conversationName,
                        message: normalizedMessage,
                    })
                );

                setConversations((prev) =>
                    prev
                        .map((conversation) =>
                            normalizeName(conversation.name) ===
                                normalizeName(conversationName)
                                ? {
                                    ...conversation,
                                    lastMessage: isMine
                                        ? `You: ${getMessagePreview(message.mes)}`
                                        : `${message.name}: ${getMessagePreview(message.mes)}`,
                                    time: date.toLocaleTimeString("en-US", {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    }),
                                    timestamp: date.getTime(),
                                    unread:
                                        isMine
                                            ? conversation.unread
                                            : activeIdRef.current === conversation.id
                                                ? 0
                                                : conversation.unread + 1,
                                }
                                : conversation
                        )
                        .sort((a, b) => b.timestamp - a.timestamp)
                );
            });
        });
        return () => unsubscribe();
    }, [dispatch, authUser?.username]);

    return (
        <div className={`app-container ${activeId ? "mobile-chat-open" : ""}`}>

            <Sidebar theme={theme} onToggleTheme={toggleTheme} />

            <ConversationList
                conversations={orderedConversations}
                groupConversations={groupConversations}
                activeId={activeId}
                onSelect={handleSelectConversation}
                onSearchUser={handleSearchUser}
                onSearchRoom={handleSearchRoom}

                labels={labels}

                onCreateLabel={handleCreateLabel}
                onUpdateLabel={handleUpdateLabel}
                onDeleteLabel={handleDeleteLabel}
                onAssignLabel={handleAssignLabel}
                onUpdateConversationName={handleUpdateConversationName}
            />


            <ChatWindow
                conversation={activeConversationWithPresence}
                messages={activeMessages}
                currentUser={{
                    id: authUser?.username,
                    username: authUser?.username,
                    name: authUser?.fullName || authUser?.username,
                    avatar: authUser?.avatarUrl || "",
                }}
                onSendMessage={handleSendMessage}
                conversations={conversationsWithStatus}
                onBack={handleBackToConversationList}
                onUpdateConversationName={handleUpdateConversationName}
                mutedConversations={mutedConversations}
                onToggleMuteConversation={handleToggleMuteConversation}
                pinnedConversations={pinnedConversations}
                onTogglePinConversation={handleTogglePinConversation}
                onLeaveRoom={handleLeaveRoom}
                onDeleteRoom={handleDeleteRoom}
            />

        </div>
    );
}

export default MainLayout;