import { useEffect, useRef, useState, useLayoutEffect } from "react";
import type { ChangeEvent } from "react";
import { useDispatch, useSelector } from "../../../app/hooks";
import ChatInfoPanel from "./ChatInfoPanel";
import UserProfilePanel from "../../user/components/UserProfilePanel";
import AddMemberModal from "./AddMemberModal";
import { isConversationMuted } from "../services/mutedConversationService";
import { isConversationPinned } from "../services/pinnedConversationService";
import { send } from "../../../services/api/socketClient";
import { uploadImage, uploadFile } from "../../../services/cloudinaryService";
import { createGroupInvite, encodeGroupInviteMessage, } from "../services/groupInviteService";
import { sendPeopleChatMessage } from "../services/chatSocketService";
import Avatar from "../../../components/common/Avatar";
import {
    ArrowLeft,
    Phone,
    Video,
    MoreHorizontal,
    Paperclip,
    Smile,
    Send,
    Image,
    Plus,
    Users,
    UserRound,
    Search,
    FileText,
    FileSpreadsheet,
    Presentation,
    FileArchive,
    File,
    LogOut
} from "lucide-react";

function getDateKey(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function getMessageMenuKey(item, dateKey, index) {
    return [
        item.id ?? "no-id",
        item.senderId ?? "",
        item.sentAt ?? item.time ?? "",
        dateKey,
        index,
    ].join("::");
}

function isSameMessageGroup(previous, current) {
    if (!previous || !current) return false;

    const previousSender = String(previous.senderId || "")
        .trim()
        .toLowerCase();

    const currentSender = String(current.senderId || "")
        .trim()
        .toLowerCase();

    if (previousSender !== currentSender) return false;

    const previousTime = new Date(previous.sentAt).getTime();
    const currentTime = new Date(current.sentAt).getTime();

    if (
        Number.isNaN(previousTime) ||
        Number.isNaN(currentTime)
    ) {
        return false;
    }

    const timeDifference = Math.abs(currentTime - previousTime);

    return timeDifference <= 2 * 60 * 1000;
}

function formatMessageDate(timestamp) {
    const messageDate = new Date(timestamp);
    const today = new Date();

    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (getDateKey(messageDate.getTime()) === getDateKey(today.getTime())) {
        return "Today";
    }

    if (getDateKey(messageDate.getTime()) === getDateKey(yesterday.getTime())) {
        return "Yesterday";
    }

    return messageDate.toLocaleDateString("en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
}

function formatMessageDateTime(timestamp) {
    if (!timestamp) return "Unknown";

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return "Unknown";
    }

    return date.toLocaleString("en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

function normalizeSearchText(text) {
    return String(text || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function getMessageLocalDate(timestamp) {
    if (timestamp === null || timestamp === undefined || timestamp === "") {
        return "";
    }

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function renderHighlightedText(text, query) {
    const originalText = String(text || "");
    const normalizedQuery = normalizeSearchText(query);

    if (!normalizedQuery) return originalText;

    const characters = Array.from(originalText);
    let normalizedText = "";
    const indexMap = [];

    characters.forEach((character, index) => {
        const normalizedCharacter = normalizeSearchText(character);

        for (const char of normalizedCharacter) {
            normalizedText += char;
            indexMap.push(index);
        }
    });

    const ranges = [];
    let searchFrom = 0;

    while (searchFrom < normalizedText.length) {
        const matchIndex = normalizedText.indexOf(
            normalizedQuery,
            searchFrom
        );

        if (matchIndex === -1) break;

        const start = indexMap[matchIndex];
        const end = indexMap[
            matchIndex + normalizedQuery.length - 1
        ];

        if (start !== undefined && end !== undefined) {
            ranges.push({ start, end });
        }

        searchFrom = matchIndex + normalizedQuery.length;
    }

    if (ranges.length === 0) return originalText;

    const result = [];
    let currentIndex = 0;

    ranges.forEach((range, index) => {
        if (range.start < currentIndex) return;

        if (range.start > currentIndex) {
            result.push(
                <span key={`text-${index}`}>
                    {characters.slice(currentIndex, range.start).join("")}
                </span>
            );
        }

        result.push(
            <mark
                key={`highlight-${index}`}
                className="message-search-text-highlight"
            >
                {characters.slice(
                    range.start,
                    range.end + 1
                ).join("")}
            </mark>
        );

        currentIndex = range.end + 1;
    });

    if (currentIndex < characters.length) {
        result.push(
            <span key="text-end">
                {characters.slice(currentIndex).join("")}
            </span>
        );
    }

    return result;
}

function formatFileSize(bytes) {
    if (bytes < 1024) {
        return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileType(fileName) {
    const extension = fileName.split(".").pop().toLowerCase();

    const types = {
        pdf: { label: "PDF", icon: "pdf" },
        doc: { label: "Word", icon: "word" },
        docx: { label: "Word", icon: "word" },
        xls: { label: "Excel", icon: "excel" },
        xlsx: { label: "Excel", icon: "excel" },
        ppt: { label: "PowerPoint", icon: "powerpoint" },
        pptx: { label: "PowerPoint", icon: "powerpoint" },
        txt: { label: "Text", icon: "text" },
        zip: { label: "ZIP", icon: "archive" },
    };

    return types[extension] || {
        label: "File",
        icon: "file",
    };
}

function parseChatMessageContent(content) {
    if (typeof content !== "string") {
        return {
            text: "",
            attachments: [],
        };
    }

    try {
        const parsed = JSON.parse(content);

        if (
            parsed?.kind === "webchat_message" &&
            parsed.version === 1
        ) {
            return {
                text: parsed.text || "",
                attachments: Array.isArray(parsed.attachments)
                    ? parsed.attachments
                    : [],
            };
        }
    } catch {
    }

    return {
        text: content,
        attachments: [],
    };
}

function getMessageSearchContent(content) {
    const parsed = parseChatMessageContent(content);

    const attachmentNames = parsed.attachments
        .map((attachment) => attachment.fileName || "")
        .filter(Boolean);
    return [
        parsed.text,
        ...attachmentNames,
    ]
        .filter(Boolean)
        .join(" ");
}

const EMPTY_AVATARS = {};

interface ChatAttachmentState {
    file: File;
    id?: string;
    previewUrl?: string;
}

interface ChatMessageState {
    id?: string | number;
    name?: string;
    senderId?: string;
    sentAt?: string;
    time?: string;
    createAt?: string;
    mes?: string;
    type?: number;
    size?: number;
    date?: string;
    [key: string]: unknown;
}

interface ChatWindowProps {
    conversation: {
        id?: string;
        _id?: string;
        name?: string;
        customName?: string;
        type?: number;
        owner?: string;
        ownerName?: string;
        createdBy?: string;
        creator?: string;
        avatar?: string;
        status?: string;
        members?: Array<Record<string, unknown> | string>;
        membersLoaded?: boolean;
        memberCount?: number;
        onlineCount?: number;
        [key: string]: unknown;
    };
    messages: ChatMessageState[];
    currentUser: {
        id?: string;
        username?: string;
        name?: string;
        avatar?: string;
        avatarUrl?: string;
        [key: string]: unknown;
    };
    onSendMessage: (content: string) => Promise<void> | void;
    onBack: () => void;
    onUpdateConversationName: (roomId: string, name: string) => void;
    mutedConversations?: string[];
    onToggleMuteConversation?: (conversation: Record<string, unknown>, type?: number) => void;
    pinnedConversations?: string[];
    onTogglePinConversation?: (conversation: Record<string, unknown>, type?: number) => void;
    onLeaveRoom?: (roomName: string) => void | Promise<void>;
    conversations?: Record<string, unknown>[];
    onDeleteRoom?: (roomName: string) => void;
}

function ChatWindow({
    conversation,
    messages,
    currentUser,
    onSendMessage,
    onBack,
    onUpdateConversationName,
    mutedConversations = [],
    onToggleMuteConversation,
    pinnedConversations = [],
    onTogglePinConversation,
    onLeaveRoom,
    conversations,
    onDeleteRoom = (_roomName: string) => {},
}: ChatWindowProps) {
    const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
    const [selectedGroupMember, setSelectedGroupMember] = useState(null);
    const [message, setMessage] = useState("");
    const [activeMessageMenu, setActiveMessageMenu] = useState(null);
    const [selectedMessageInfo, setSelectedMessageInfo] = useState(null);
    const [menuPlacement, setMenuPlacement] = useState("menu-down");
    const [menuMaxHeight, setMenuMaxHeight] = useState(null);
    const messageContainerRef = useRef(null);
    const activeMessageButtonRef = useRef(null);
    const messageMenuRef = useRef(null);
    const messageActionsRef = useRef(null);
    const messagesEndRef = useRef(null);
    const [showCopyToast, setShowCopyToast] = useState(false);
    const copyToastTimerRef = useRef(null);
    const [selectedAttachments, setSelectedAttachments] = useState<ChatAttachmentState[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const selectedAttachmentsRef = useRef([]);
    const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [isMessageSearchOpen, setIsMessageSearchOpen] = useState(false);
    const [messageSearchQuery, setMessageSearchQuery] = useState("");
    const [activeSearchResultIndex, setActiveSearchResultIndex] = useState(0);
    const [highlightedMessageId, setHighlightedMessageId] = useState(null);
    const [messageSenderFilter, setMessageSenderFilter] = useState("all");
    const [messageStartDate, setMessageStartDate] = useState("");
    const [messageEndDate, setMessageEndDate] = useState("");
    const highlightTimerRef = useRef(null);

    const handleSaveRoomName = () => {
        if (!newGroupName.trim()) return;

        const trimmedName = newGroupName.trim();
        const roomId = conversation.id || conversation._id;

        if (typeof onUpdateConversationName === 'function') {
            onUpdateConversationName(roomId, trimmedName);
        }

        conversation.customName = trimmedName;
        setIsRenameModalOpen(false);
    };
    const presenceByUser = useSelector(
        (state) => state.presence.byUser
    );

    const avatarByUser = useSelector((state) => state.avatar?.byUser ?? EMPTY_AVATARS);
    const getSharedAvatar = (username) => avatarByUser[String(username || "").trim().toLowerCase()];

    useEffect(() => {
        setSelectedAttachments([]);
        selectedAttachmentsRef.current = [];

        return () => {
            selectedAttachmentsRef.current.forEach((attachment) => {
                if (attachment.previewUrl) {
                    URL.revokeObjectURL(attachment.previewUrl);
                }
            });

            selectedAttachmentsRef.current = [];
        };
    }, [conversation?.name]);

    useEffect(() => {
        if (activeMessageMenu === null) return;

        const handleClickOutside = (event) => {
            if (
                messageActionsRef.current &&
                !messageActionsRef.current.contains(event.target)
            ) {
                setActiveMessageMenu(null);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [activeMessageMenu]);

    useEffect(() => {
        return () => {
            if (highlightTimerRef.current) {
                clearTimeout(highlightTimerRef.current);
            }
        };
    }, []);

    const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false);
    const membersByRoom = useSelector(
        (state) => state.chat.membersByRoom || {}
    );

    const rawRoomMembers =
        Number(conversation?.type) === 1
            ? membersByRoom[conversation.name] || []
            : [];

    const roomMembers = rawRoomMembers.map((member) => {
        if (typeof member === "string") {
            return { name: member, avatar: getSharedAvatar(member) || "" };
        }
        const memberName = member.name || member.username || member.userName || "";
        return {
            ...member,
            name: memberName,
            avatar: getSharedAvatar(memberName) || member.avatar || member.avatarUrl || "",
        };
    });

    const normalizeSenderId = (value) =>
        String(value ?? "").trim().toLowerCase();

    const currentUserIdentifiers = [
        currentUser?.username,
        currentUser?.id,
    ]
        .map(normalizeSenderId)
        .filter(Boolean);

    const senderOptions = [
        {
            value: "all",
            label: "All",
            identifiers: [],
        },
        {
            value: "__me__",
            label: "I",
            identifiers: currentUserIdentifiers,
        },
    ];

    const otherMembers = Number(conversation?.type) === 1
        ? roomMembers
        : [{
            name: conversation?.name || "User",
            username: conversation?.username,
            userId: conversation?.userId,
            id: conversation?.userId,
        }];

    otherMembers.forEach((member) => {
        const identifiers = [
            member?.username,
            member?.userName,
            member?.userId,
            member?.id,
            member?.name,
        ]
            .map(normalizeSenderId)
            .filter(Boolean);

        if (
            identifiers.some((id) => currentUserIdentifiers.includes(id))
        ) {
            return;
        }

        const primaryIdentifier = identifiers[0];

        if (!primaryIdentifier) return;

        if (
            senderOptions.some((option) =>
                option.identifiers.some((id) => identifiers.includes(id))
            )
        ) {
            return;
        }

        senderOptions.push({
            value: `member:${primaryIdentifier}`,
            label: member?.name || member?.username || member?.userName || primaryIdentifier,
            identifiers,
        });
    });

    const handleOpenGroupMemberProfile = (senderId) => {
        if (Number(conversation?.type) !== 1) return;

        const sender = String(senderId || "").trim().toLowerCase();

        const member = roomMembers.find((item) => {
            const name = String(item.name || "").trim().toLowerCase();
            const username = String(item.username || "").trim().toLowerCase();
            const id = String(item.id ?? "").trim().toLowerCase();

            return (
                name === sender ||
                username === sender ||
                id === sender
            );
        });

        if (member) {
            setSelectedGroupMember(member);
        } else {
            console.warn(
                "[GROUP PROFILE] Không tìm thấy thành viên:",
                senderId,
                roomMembers
            );
        }
    };

    useLayoutEffect(() => {
        if (activeMessageMenu === null) return;

        const menu = messageMenuRef.current;
        const button = activeMessageButtonRef.current;
        const container = messageContainerRef.current;

        if (!menu || !button || !container) return;

        const menuHeight = menu.offsetHeight;

        const buttonRect = button.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        const spaceAbove = buttonRect.top - containerRect.top;
        const spaceBelow = containerRect.bottom - buttonRect.bottom;

        const requiredSpace = menuHeight + 10;

        if (spaceBelow >= requiredSpace) {
            setMenuPlacement("menu-down");
            setMenuMaxHeight(null);
        } else if (spaceAbove >= requiredSpace) {
            setMenuPlacement("menu-up");
            setMenuMaxHeight(null);
        } else if (spaceAbove > spaceBelow) {
            setMenuPlacement("menu-up");
            setMenuMaxHeight(Math.max(100, spaceAbove - 10));
        } else {
            setMenuPlacement("menu-down");
            setMenuMaxHeight(Math.max(100, spaceBelow - 10));
        }
    }, [activeMessageMenu, messages]);

    const groupedMessages = messages.reduce<Record<string, { date: string; messages: ChatMessageState[] }>>((groups, item) => {

        const dateKey = getDateKey(item.sentAt);

        if (!groups[dateKey]) {
            groups[dateKey] = {
                date: item.sentAt,
                messages: [],
            };
        }

        groups[dateKey].messages.push(item);

        return groups;
    }, {});

    const normalizedSearchQuery = normalizeSearchText(messageSearchQuery);

    const selectedSenderOption = senderOptions.find(
        (option) => option.value === messageSenderFilter
    );

    const messageSearchResults = normalizedSearchQuery
        ? messages.filter((item) => {
            const matchesKeyword = normalizeSearchText(
                getMessageSearchContent(item.content)
            ).includes(normalizedSearchQuery);

            if (!matchesKeyword) return false;

            if (messageSenderFilter !== "all") {
                const senderId = normalizeSenderId(item.senderId);

                const matchesSender =
                    selectedSenderOption?.identifiers.includes(senderId);

                if (!matchesSender) return false;
            }

            if (messageStartDate || messageEndDate) {
                const messageDate = getMessageLocalDate(item.sentAt);

                if (!messageDate) return false;

                if (messageStartDate && messageDate < messageStartDate) {
                    return false;
                }

                if (messageEndDate && messageDate > messageEndDate) {
                    return false;
                }
            }

            return true;
        })
        : [];

    const messageSearchResultsForPanel = messageSearchResults.map((item) => ({
        ...item,
        searchPreview: getMessageSearchContent(item.content) || item.content,
        searchTime: formatMessageDateTime(item.sentAt),
    }));

    const handleNavigateSearchResult = (index) => {
        if (
            index < 0 ||
            index >= messageSearchResults.length
        ) return;

        const targetMessage = messageSearchResults[index];

        if (!targetMessage?.id) {
            console.warn("Message ID not found:", targetMessage);
            return;
        }

        setActiveSearchResultIndex(index);
        setHighlightedMessageId(String(targetMessage.id));

        if (highlightTimerRef.current) {
            clearTimeout(highlightTimerRef.current);
        }

        requestAnimationFrame(() => {
            const element = document.getElementById(
                `message-${targetMessage.id}`
            );

            if (!element) {
                console.warn("Message element not found:", targetMessage.id);
                return;
            }

            element.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        });

        highlightTimerRef.current = setTimeout(() => {
            setHighlightedMessageId(null);
        }, 2000);
    };

    const handleMessageSearchChange = (value) => {
        setMessageSearchQuery(value);
        setActiveSearchResultIndex(0);
    };

    const handleMessageSenderFilterChange = (value) => {
        setMessageSenderFilter(value);
        setActiveSearchResultIndex(0);
        setHighlightedMessageId(null);
    };

    const handleMessageDateFilterChange = (type, value) => {
        if (type === "start") {
            setMessageStartDate(value);
        } else if (type === "end") {
            setMessageEndDate(value);
        }

        setActiveSearchResultIndex(0);
        setHighlightedMessageId(null);
    };

    const handleClearMessageDateFilter = () => {
        setMessageStartDate("");
        setMessageEndDate("");
        setActiveSearchResultIndex(0);
        setHighlightedMessageId(null);
    };

    const messageInputRef = useRef(null);

    const renderAttachmentIcon = (fileName) => {
        const type = getFileType(fileName);

        const icons = {
            pdf: <FileText size={23} className="file-icon-pdf" />,
            word: <FileText size={23} className="file-icon-word" />,
            excel: <FileSpreadsheet size={23} className="file-icon-excel" />,
            powerpoint: <Presentation size={23} className="file-icon-powerpoint" />,
            text: <FileText size={23} className="file-icon-text" />,
            archive: <FileArchive size={23} className="file-icon-archive" />,
            file: <File size={23} className="file-icon-default" />,
        };

        return icons[type.icon] || icons.file;
    };

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth",
        });
    }, [messages]);

    const handleCopyMessage = async (content) => {
        try {
            await navigator.clipboard.writeText(content);

            setActiveMessageMenu(null);
            setShowCopyToast(true);

            if (copyToastTimerRef.current) {
                clearTimeout(copyToastTimerRef.current);
            }

            copyToastTimerRef.current = setTimeout(() => {
                setShowCopyToast(false);
            }, 2000);

        } catch (error) {
            console.error("Copy message failed:", error);
        }
    };

    useEffect(() => {
        return () => {
            if (copyToastTimerRef.current) {
                clearTimeout(copyToastTimerRef.current);
            }
        };
    }, []);

    const handleSend = async () => {
        const content = message.trim();

        if (!conversation || isUploading) return;

        if (!content && selectedAttachments.length === 0) return;

        try {
            setIsUploading(true);

            let messageToSend = content;

            if (selectedAttachments.length > 0) {
                const uploadedAttachments = await Promise.all(
                    selectedAttachments.map(async (attachment) => {
                        const file = attachment.file;
                        if (file.type.startsWith("image/")) {
                            const imageUrl = await uploadImage(file);

                            return {
                                resourceType: "image",
                                url: imageUrl,
                                fileName: file.name,
                                mimeType: file.type,
                                size: file.size,
                            };
                        }
                        const uploadedFile = await uploadFile(file);

                        return {
                            ...uploadedFile,
                        };
                    })
                );

                messageToSend = JSON.stringify({
                    kind: "webchat_message",
                    version: 1,
                    text: content,
                    attachments: uploadedAttachments,
                });
            }

            await onSendMessage(messageToSend);

            setMessage("");

            if (messageInputRef.current) {
                messageInputRef.current.style.height = "auto";
            }

            handleClearAttachments();

        } catch (error) {
            console.error("[CHAT] Send attachment failed:", error);

            alert(
                error.message ||
                "Cannot upload or send file. Please try again."
            );
        } finally {
            setIsUploading(false);
        }
    };

    const handleMessageChange = (e) => {
        const value = e.target.value;

        setMessage(value);

        e.target.style.height = "auto";

        e.target.style.height = `${Math.min(
            e.target.scrollHeight,
            100
        )}px`;
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleAttachmentChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        const isImageInput = event.target === imageInputRef.current;

        const MAX_FILE_SIZE = 20 * 1024 * 1024;
        const MAX_ATTACHMENTS = 10;

        const allowedDocumentExtensions = [
            "pdf", "doc", "docx", "xls", "xlsx",
            "ppt", "pptx", "txt", "zip"
        ];

        const validFiles = [];

        files.forEach((file) => {
            if (file.size > MAX_FILE_SIZE) {
                alert(`${file.name} exceeds the 20 MB limit.`);
                return;
            }

            if (isImageInput) {
                if (!file.type.startsWith("image/")) {
                    alert(`${file.name} is not a valid image.`);
                    return;
                }
            } else {
                const extension = file.name
                    .split(".")
                    .pop()
                    .toLowerCase();

                if (!allowedDocumentExtensions.includes(extension)) {
                    alert(`${file.name} is not a supported document.`);
                    return;
                }
            }

            validFiles.push(file);
        });

        const remainingSlots =
            MAX_ATTACHMENTS - selectedAttachmentsRef.current.length;

        if (remainingSlots <= 0) {
            alert("You can attach up to 10 files.");
            event.target.value = "";
            return;
        }

        const filesToAdd = validFiles.slice(0, remainingSlots);

        if (validFiles.length > remainingSlots) {
            alert("Only 10 attachments are allowed.");
        }

        const newAttachments = filesToAdd.map((file) => ({
            id: `${Date.now()}-${Math.random()}`,
            file,
            previewUrl: file.type.startsWith("image/")
                ? URL.createObjectURL(file)
                : null,
        }));

        setSelectedAttachments((current) => {
            const updated = [...current, ...newAttachments];

            selectedAttachmentsRef.current = updated;

            return updated;
        });

        event.target.value = "";
    };

    const handleRemoveAttachment = (attachmentId) => {
        setSelectedAttachments((current) => {
            const attachmentToRemove = current.find(
                (item) => item.id === attachmentId
            );

            if (attachmentToRemove?.previewUrl) {
                URL.revokeObjectURL(attachmentToRemove.previewUrl);
            }

            const updated = current.filter(
                (item) => item.id !== attachmentId
            );

            selectedAttachmentsRef.current = updated;

            return updated;
        });
    };

    const handleClearAttachments = () => {
        selectedAttachmentsRef.current.forEach((attachment) => {
            if (attachment.previewUrl) {
                URL.revokeObjectURL(attachment.previewUrl);
            }
        });

        selectedAttachmentsRef.current = [];
        setSelectedAttachments([]);
    };

    if (!conversation) {
        return (
            <main className="chat-window empty-chat">

                <div className="empty-chat-content">
                    <div className="empty-chat-icon">
                        <Send size={32} />
                    </div>

                    <h2>Your messages, all in one place</h2>

                    <p>
                        Select a conversation to start chatting
                        with your friends and colleagues.
                    </p>
                </div>

            </main>
        );
    }

    return (
        <main className="chat-window">

            {showCopyToast && (
                <div className="copy-toast">
                    <span>Copied</span>
                </div>
            )}

            {selectedMessageInfo && (
                <div
                    className="message-info-overlay"
                    onClick={() => setSelectedMessageInfo(null)}
                >
                    <div
                        className="message-info-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="message-info-header">
                            <h3>Message Information</h3>

                            <button
                                type="button"
                                onClick={() => setSelectedMessageInfo(null)}
                            >
                                ×
                            </button>
                        </div>

                        <div className="message-info-body">
                            <div className="message-info-sender">
                                {String(selectedMessageInfo.senderId || "").trim().toLowerCase() ===
                                    String(currentUser?.username || currentUser?.id || "").trim().toLowerCase() ? (
                                    <Avatar
                                        src={
                                            getSharedAvatar(currentUser?.username || currentUser?.id) ||
                                            currentUser?.avatar ||
                                            currentUser?.avatarUrl ||
                                            ""
                                        }
                                        alt="Sender avatar"
                                        className="message-info-avatar"
                                    />
                                ) : (
                                    <Avatar
                                        src={getSharedAvatar(selectedMessageInfo.senderId) || ""}
                                        alt="Sender avatar"
                                        className="message-info-avatar"
                                    />
                                )}

                                <div className="message-info-sender-details">
                                    <p className="message-info-name">
                                        {selectedMessageInfo.senderId}
                                    </p>
                                    <span>Sender</span>
                                </div>
                            </div>

                            <div className="message-info-field">
                                <span>Message</span>
                                <p className="message-info-content">
                                    {selectedMessageInfo.content}
                                </p>
                            </div>

                            <div className="message-info-field">
                                <span>Date and time</span>
                                <p className="message-info-time">
                                    {formatMessageDateTime(selectedMessageInfo.sentAt)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* --- CONTAINER CHIA 2 CỘT: CỘT TRÁI LÀ KHUNG CHAT, CỘT PHẢI LÀ PANEL THÔNG TIN NHÓM --- */}
            <div style={{ display: "flex", flex: 1, width: "100%", height: "100%", overflow: "hidden" }}>

                {/* Cột bên trái chứa toàn bộ giao diện chat cũ của bạn */}
                <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", overflow: "hidden" }}>

                    <header className="chat-header">
                        <button
                            type="button"
                            className="mobile-back-button"
                            title="Back to conversations"
                            onClick={onBack}
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div className="chat-user-info">
                            <div className="chat-header-avatar">
                                {Number(conversation.type) === 1 ? (
                                    <div
                                        style={{
                                            width: 44,
                                            height: 44,
                                            borderRadius: "50%",
                                            background: "#e8f0fe",
                                            color: "#2563eb",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Users size={23} />
                                    </div>
                                ) : (
                                    <Avatar
                                        src={
                                            getSharedAvatar(conversation.name) ||
                                            conversation.avatar ||
                                            ""
                                        }
                                        alt={conversation.name}
                                        className="chat-header-avatar-img"
                                    />
                                )}

                                {Number(conversation.type) === 0 &&
                                    conversation.status === "online" && (
                                        <span className="online-indicator"></span>
                                    )}
                            </div>

                            <div className="chat-user-details">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <h3 title={conversation.customName || conversation.name} style={{ margin: 0 }}>
                                        {conversation.customName || conversation.name}
                                    </h3>
                                </div>

                                {Number(conversation.type) === 0 && (
                                    <p style={{ margin: 0 }}>
                                        {conversation.status === "online"
                                            ? "Active now"
                                            : conversation.status === "offline"
                                                ? "Offline"
                                                : "Checking..."}
                                    </p>
                                )}

                                {Number(conversation.type) === 1 && conversation.membersLoaded && (
                                    <p style={{ margin: 0 }}>
                                        {conversation.memberCount} members · {conversation.onlineCount} online
                                    </p>
                                )}
                            </div>

                            {isRenameModalOpen && (
                                <div style={{
                                    position: 'fixed',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    zIndex: 1000
                                }}>
                                    <div style={{
                                        backgroundColor: '#fff',
                                        padding: '24px',
                                        borderRadius: '8px',
                                        width: '400px',
                                        boxShadow: '0 4px 16px rgba(0,0,0,0.15)'
                                    }}>
                                        <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 'bold', color: '#333' }}>
                                            Rename group
                                        </h3>
                                        <input
                                            type="text"
                                            value={newGroupName}
                                            onChange={(e) => setNewGroupName(e.target.value)}
                                            placeholder="Enter new group name..."
                                            autoFocus
                                            style={{
                                                width: '100%',
                                                padding: '10px 12px',
                                                borderRadius: '6px',
                                                border: '1px solid #ccc',
                                                outline: 'none',
                                                fontSize: '14px',
                                                marginBottom: '20px',
                                                boxSizing: 'border-box'
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleSaveRoomName();
                                                else if (e.key === 'Escape') setIsRenameModalOpen(false);
                                            }}
                                        />
                                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                                            <button
                                                type="button"
                                                onClick={() => setIsRenameModalOpen(false)}
                                                style={{
                                                    padding: '8px 16px',
                                                    borderRadius: '6px',
                                                    border: '1px solid #ccc',
                                                    background: '#fff',
                                                    cursor: 'pointer',
                                                    fontWeight: '500'
                                                }}
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleSaveRoomName}
                                                style={{
                                                    padding: '8px 16px',
                                                    borderRadius: '6px',
                                                    border: 'none',
                                                    background: '#0068ff',
                                                    color: '#fff',
                                                    cursor: 'pointer',
                                                    fontWeight: '500'
                                                }}
                                            >
                                                Save
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="chat-header-actions">
                            <button
                                type="button"
                                className="icon-button"
                                title="Voice call"
                            >
                                <Phone size={19} />
                            </button>

                            <button
                                type="button"
                                className="icon-button"
                                title="Video call"
                            >
                                <Video size={20} />
                            </button>

                            <button
                                type="button"
                                className={`icon-button ${isMessageSearchOpen ? "active" : ""}`}
                                title="Search messages"
                                onClick={() => {
                                    if (isMessageSearchOpen) {
                                        setIsMessageSearchOpen(false);
                                        setIsInfoPanelOpen(false);
                                    } else {
                                        setIsInfoPanelOpen(true);
                                        setIsMessageSearchOpen(true);
                                    }
                                }}
                            >
                                <Search size={20} />
                            </button>

                            <button
                                type="button"
                                className="icon-button"
                                title="More"
                                onClick={() => {
                                    setIsInfoPanelOpen((prev) => {
                                        const nextState = !prev;

                                        if (!nextState) {
                                            setIsMessageSearchOpen(false);
                                        }

                                        return nextState;
                                    });
                                }}
                            >
                                <MoreHorizontal size={21} />
                            </button>
                        </div>
                    </header>

                    <section className="message-container" ref={messageContainerRef} style={{ flex: 1, overflowY: "auto" }}>

                        {Object.entries(groupedMessages).map(([dateKey, group]) => (
                            <div className="message-group" key={dateKey}>

                                <div className="message-date">
                                    <span>{formatMessageDate(group.date)}</span>
                                </div>

                                {group.messages.map((item, index) => {
                                    const previousMessage = group.messages[index - 1];
                                    const nextMessage = group.messages[index + 1];

                                    const isFirstInGroup = !isSameMessageGroup(
                                        previousMessage,
                                        item
                                    );

                                    const isLastInGroup = !isSameMessageGroup(
                                        item,
                                        nextMessage
                                    );

                                    const messageMenuKey = getMessageMenuKey(
                                        item,
                                        dateKey,
                                        index
                                    );

                                    const isMine =
                                        String(item.senderId).trim().toLowerCase() ===
                                        String(currentUser.username || currentUser.id)
                                            .trim()
                                            .toLowerCase();

                                    const senderAvatar = getSharedAvatar(item.senderId);
                                    const parsedContent = parseChatMessageContent(item.content);
                                    return (
                                        <div
                                            id={`message-${item.id}`}
                                            key={messageMenuKey}
                                            className={`message-row ${isMine ? "message-mine" : "message-theirs"
                                                } ${isFirstInGroup ? "message-group-start" : "message-group-middle"
                                                } ${isLastInGroup ? "message-group-end" : ""
                                                } ${String(highlightedMessageId) === String(item.id)
                                                    ? "message-search-highlight"
                                                    : ""
                                                }`}
                                        >
                                            {!isMine && (
                                                isFirstInGroup ? (
                                                    <button
                                                        type="button"
                                                        className="message-avatar message-avatar-fallback"
                                                        onClick={() =>
                                                            handleOpenGroupMemberProfile(item.senderId)
                                                        }
                                                        title={
                                                            Number(conversation.type) === 1
                                                                ? `View ${item.senderId}`
                                                                : ""
                                                        }
                                                        style={{
                                                            border: "none",
                                                            padding: 0,
                                                            cursor: Number(conversation.type) === 1
                                                                ? "pointer"
                                                                : "default",
                                                            background: "transparent",
                                                        }}
                                                    >
                                                        <Avatar
                                                            src={senderAvatar}
                                                            alt={item.senderId || "User"}
                                                            className="message-avatar-img"
                                                        />

                                                        {presenceByUser[item.senderId] === true && (
                                                            <span className="online-indicator"></span>
                                                        )}
                                                    </button>
                                                ) : (
                                                    <div className="message-avatar-placeholder"></div>
                                                )
                                            )}

                                            <div className="message-content">
                                                <div className="message-content-wrapper">
                                                    {parsedContent.attachments.length > 0 && (
                                                        <div className="message-attachments">
                                                            {[...parsedContent.attachments]
                                                                .sort((a, b) => {
                                                                    const aIsImage =
                                                                        a.resourceType === "image" ||
                                                                        a.mimeType?.startsWith("image/");

                                                                    const bIsImage =
                                                                        b.resourceType === "image" ||
                                                                        b.mimeType?.startsWith("image/");

                                                                    return Number(bIsImage) - Number(aIsImage);
                                                                })
                                                                .map((attachment, index) => {
                                                                    const isImage =
                                                                        attachment.resourceType === "image" ||
                                                                        attachment.mimeType?.startsWith("image/");

                                                                    const extension =
                                                                        attachment.fileName?.split(".").pop()?.toUpperCase() || "FILE";

                                                                    const formatFileSize = (bytes) => {
                                                                        if (!bytes) return "";

                                                                        if (bytes < 1024 * 1024) {
                                                                            return `${(bytes / 1024).toFixed(1)} KB`;
                                                                        }

                                                                        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
                                                                    };

                                                                    return isImage ? (
                                                                        <a
                                                                            key={`${attachment.url}-${index}`}
                                                                            href={attachment.url}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="message-image-link"
                                                                        >
                                                                            <img
                                                                                src={attachment.url}
                                                                                alt={attachment.fileName || "Shared image"}
                                                                                className="message-image"
                                                                                loading="lazy"
                                                                            />
                                                                        </a>
                                                                    ) : (
                                                                        <div
                                                                            key={`${attachment.url}-${index}`}
                                                                            className="message-file-card"
                                                                        >
                                                                            <div className={`message-file-icon file-${extension.toLowerCase()}`}>
                                                                                {renderAttachmentIcon(attachment.fileName || "")}
                                                                            </div>

                                                                            <div className="message-file-info">
                                                                                <div className="message-file-name">
                                                                                    {renderHighlightedText(
                                                                                        attachment.fileName || "Unnamed file",
                                                                                        messageSearchQuery
                                                                                    )}
                                                                                </div>

                                                                                <div className="message-file-meta">
                                                                                    {extension}
                                                                                    {attachment.size
                                                                                        ? ` · ${formatFileSize(attachment.size)}`
                                                                                        : ""}
                                                                                </div>
                                                                            </div>

                                                                            <a
                                                                                href={attachment.url}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="message-file-action"
                                                                                title="Open file"
                                                                            >
                                                                                Open
                                                                            </a>
                                                                        </div>
                                                                    );
                                                                })}

                                                        </div>
                                                    )}

                                                    {parsedContent.text && (
                                                        <div className="message-bubble">
                                                            {parsedContent.text}
                                                        </div>
                                                    )}
                                                </div>

                                                {isLastInGroup && (
                                                    <span className="message-time">
                                                        {item.time}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="message-actions"
                                                ref={activeMessageMenu === messageMenuKey
                                                    ? messageActionsRef
                                                    : null}
                                            >
                                                <button
                                                    ref={
                                                        activeMessageMenu === messageMenuKey
                                                            ? activeMessageButtonRef
                                                            : null
                                                    }
                                                    type="button"
                                                    className="message-menu-button"
                                                    title="Message options"
                                                    onClick={() => {
                                                        setMenuPlacement("menu-down");
                                                        setMenuMaxHeight(null);

                                                        setActiveMessageMenu((currentId) =>
                                                            currentId === messageMenuKey ? null : messageMenuKey
                                                        );
                                                    }}
                                                >
                                                    <MoreHorizontal size={18} />
                                                </button>

                                                {activeMessageMenu === messageMenuKey && (
                                                    <div
                                                        ref={messageMenuRef}
                                                        className={`message-action-menu ${isMine ? "sent" : "received"} ${menuPlacement}`}
                                                        style={{
                                                            maxHeight: menuMaxHeight
                                                                ? `${menuMaxHeight}px`
                                                                : undefined,
                                                        }}
                                                    >
                                                        <button
                                                            type="button"
                                                            className="message-action-item"
                                                            onClick={() => handleCopyMessage(item.content)}
                                                        >
                                                            Copy message
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="message-action-item"
                                                            onClick={() => {
                                                                setSelectedMessageInfo(item);
                                                                setActiveMessageMenu(null);
                                                            }}
                                                        >
                                                            View info
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                            </div>
                        ))}

                        <div ref={messagesEndRef}></div>

                    </section>

                    <footer className="chat-input-area">

                        <input ref={fileInputRef} type="file" hidden multiple
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
                            onChange={handleAttachmentChange}
                        />

                        <input ref={imageInputRef} type="file" hidden multiple accept="image/*"
                            onChange={handleAttachmentChange}
                        />

                        {selectedAttachments.length > 0 && (
                            <div className="attachment-preview-list">

                                <div className="attachment-preview-header">
                                    <div className="attachment-preview-heading">
                                        <span>Attachments</span>

                                        <span className="attachment-count">
                                            {selectedAttachments.length}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        className="attachment-clear-button"
                                        onClick={handleClearAttachments}
                                    >
                                        Remove all
                                    </button>
                                </div>

                                <div className="attachment-preview-items">
                                    {selectedAttachments.map((attachment) => (
                                        <div
                                            className="attachment-preview-item"
                                            key={attachment.id}
                                        >
                                            {attachment.previewUrl ? (
                                                <img
                                                    src={attachment.previewUrl}
                                                    alt={attachment.file.name}
                                                    className="attachment-preview-image"
                                                />
                                            ) : (
                                                <div className="attachment-preview-icon">
                                                    {renderAttachmentIcon(attachment.file.name)}
                                                </div>
                                            )}

                                            <div className="attachment-preview-info">
                                                <span
                                                    className="attachment-preview-name"
                                                    title={attachment.file.name}
                                                >
                                                    {attachment.file.name}
                                                </span>

                                                <span className="attachment-preview-size">
                                                    {getFileType(attachment.file.name).label}
                                                    {" · "}
                                                    {formatFileSize(attachment.file.size)}
                                                </span>
                                            </div>

                                            <button
                                                type="button"
                                                className="attachment-remove-button"
                                                title="Remove attachment"
                                                onClick={() =>
                                                    handleRemoveAttachment(attachment.id)
                                                }
                                            >
                                                ×
                                            </button>

                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="chat-input-toolbar">
                            <button type="button" className="icon-button" title="Attach file"
                                onClick={() => fileInputRef.current?.click()}>
                                <Paperclip size={19} />
                            </button>

                            <button type="button" className="icon-button" title="Send image"
                                onClick={() => imageInputRef.current?.click()}>
                                <Image size={19} />
                            </button>

                            <button type="button" className="icon-button" title="More attachments">
                                <Plus size={20} />
                            </button>
                        </div>

                        <div className="chat-input-box">

                            <textarea
                                ref={messageInputRef}
                                placeholder="Type your message..."
                                value={message}
                                onChange={handleMessageChange}
                                onKeyDown={handleKeyDown}
                                rows={1}
                            />

                            <button className="icon-button" title="Emoji">
                                <Smile size={20} />
                            </button>

                            <button
                                className="send-button"
                                onClick={handleSend}
                                disabled={
                                    isUploading ||
                                    (!message.trim() && selectedAttachments.length === 0)
                                }
                                title={isUploading ? "Uploading..." : "Send message"}
                            >
                                <Send size={18} />
                            </button>

                        </div>

                        <p className="input-hint">
                            Press <strong>Enter</strong> to send ·
                            <strong> Shift + Enter</strong> for new line
                        </p>

                    </footer>

                </div>

                {/* Cột bên phải: Bảng thông tin nhóm (chỉ hiện khi bật `isInfoPanelOpen`) */}
                {isInfoPanelOpen && (Number(conversation.type) === 1 || Number(conversation.type) === 0) && (
                    <ChatInfoPanel
                        conversationType={Number(conversation.type)}
                        roomName={conversation.customName || conversation.name}
                        avatar={conversation.avatar}
                        status={conversation.status}
                        members={roomMembers}
                        presenceByUser={presenceByUser}
                        roomOwner={conversation.owner || ""}
                        currentUsername={currentUser?.username || currentUser?.id}
                        username={conversation.name}
                        isMessageSearchOpen={isMessageSearchOpen}
                        messageSearchQuery={messageSearchQuery}
                        messageSearchResults={messageSearchResultsForPanel}
                        activeSearchResultIndex={activeSearchResultIndex}
                        senderOptions={senderOptions}
                        messageSenderFilter={messageSenderFilter}
                        onMessageSenderFilterChange={handleMessageSenderFilterChange}
                        messageStartDate={messageStartDate}
                        messageEndDate={messageEndDate}
                        onMessageDateFilterChange={handleMessageDateFilterChange}
                        onClearMessageDateFilter={handleClearMessageDateFilter}
                        onMessageSearchChange={handleMessageSearchChange}
                        onNavigateSearchResult={handleNavigateSearchResult}
                        onCloseMessageSearch={() => { setIsMessageSearchOpen(false); setIsInfoPanelOpen(false); }}
                        isMuted={isConversationMuted(conversation, conversation?.type, mutedConversations)}
                        onToggleMute={() => onToggleMuteConversation?.(conversation, conversation?.type)}
                        isPinned={isConversationPinned(conversation, conversation?.type, pinnedConversations)}
                        onTogglePin={() => onTogglePinConversation?.(conversation)}
                        onAddMember={() => setIsAddMemberOpen(true)}
                        onRemoveMember={(memberName) => {
                            console.log("Remove member:", memberName);
                        }}
                        onRenameRoom={(newName) => {
                            const roomId = conversation.id || conversation._id || conversation.name;
                            if (typeof onUpdateConversationName === "function") {
                                onUpdateConversationName(roomId, newName);
                            }
                        }}
                        onLeaveRoom={() => {
                            const targetRoomName = conversation?.name;
                            if (targetRoomName && typeof onLeaveRoom === "function") {
                                onLeaveRoom(targetRoomName);
                            }
                        }}
                        onDeleteRoom={() => {
                            const targetRoomName = conversation?.name;
                            if (targetRoomName && typeof onDeleteRoom === "function") {
                                onDeleteRoom(targetRoomName);
                            }
                        }}
                    />
                )}

            </div>

            {selectedGroupMember && (
                <UserProfilePanel
                    user={selectedGroupMember}
                    onClose={() => setSelectedGroupMember(null)}
                />
            )}

            <AddMemberModal
                isOpen={isAddMemberOpen}
                onClose={() => setIsAddMemberOpen(false)}
                existingMembers={roomMembers.map((m) => String(m.name || m.id || "")).filter(Boolean)}
                roomName={conversation?.name || ""}
                roomOwner={
                    conversation?.owner ||
                    conversation?.ownerName ||
                    conversation?.createdBy ||
                    conversation?.creator ||
                    ""
                }
                onAddMembers={async (selectedMemberNames) => {
                    const roomName = conversation?.name;
                    const invitedBy = currentUser?.username || currentUser?.id || "";
                    const targets = Array.isArray(selectedMemberNames)
                        ? selectedMemberNames
                            .map((name) => String(name || "").trim())
                            .filter(Boolean)
                        : [];

                    if (!roomName || targets.length === 0) return;

                    for (const targetName of targets) {
                        const inviteMes = encodeGroupInviteMessage({
                            roomName,
                            invitedBy,
                            targetUsername: targetName,
                        });

                        createGroupInvite({
                            targetUsername: targetName,
                            roomName,
                            invitedBy,
                        });

                        try {
                            await sendPeopleChatMessage(targetName, inviteMes);
                        } catch (err) {
                            console.warn("[GROUP INVITE] Cannot send socket invite:", err);
                        }
                    }

                    window.dispatchEvent(new Event("group-invites-updated"));
                    setIsAddMemberOpen(false);
                    alert(`Đã gửi lời mời vào nhóm "${roomName}" tới ${targets.length} thành viên.`);
                }}
            />

        </main>
    );
}

export default ChatWindow;