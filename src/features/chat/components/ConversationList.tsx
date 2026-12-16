import {
    Search,
    Plus,
    MoreHorizontal,
    Tag,
    Pencil,
    Trash2,
    X,
    Users,
    Pin,
} from "lucide-react";
import { useState } from "react";
import { useDispatch, useSelector } from "../../../app/hooks";
import { searchServerUsers } from "../../user/userSlice";
import Avatar from "../../../components/common/Avatar";
import type { CSSProperties } from "react";

const DEFAULT_LABEL_COLOR = "#3B82F6";

function ConversationList({
    conversations,
    groupConversations,
    onlineStatuses = {},
    activeId,
    onSelect,
    onSearchUser,
    onSearchRoom,
    labels = [],
    onCreateLabel,
    onUpdateLabel,
    onDeleteLabel,
    onAssignLabel,
    onUpdateConversationName,
}) {
    const [keyword, setKeyword] = useState("");
    const [searchMode, setSearchMode] = useState("all");
    const [openLabelConversationId, setOpenLabelConversationId] = useState(null);

    const [selectedLabelId, setSelectedLabelId] = useState("all");

    const [showLabelManager, setShowLabelManager] = useState(false);

    const [editingLabel, setEditingLabel] = useState(null);

    const [labelName, setLabelName] = useState("");
    const [labelColor, setLabelColor] = useState(DEFAULT_LABEL_COLOR);
    const [labelError, setLabelError] = useState("");

    const normalizedKeyword = keyword.trim().toLocaleLowerCase("vi");

    const activeLabelId = labels.some(
        (label) => label.id === selectedLabelId
    )
        ? selectedLabelId
        : "all";

    const filteredConversations = conversations.filter((conversation) => {
        const displayName = conversation.customName || conversation.name || "";
        const conversationName = displayName.trim().toLocaleLowerCase("vi");

        const matchesKeyword = conversationName.includes(normalizedKeyword);

        const matchesLabel =
            activeLabelId === "all" ||
            conversation.labelId === activeLabelId;

        const matchesMode =
            searchMode === "all" ||
            (searchMode === "rooms" && Number(conversation.type) === 1) ||
            (searchMode === "users" && Number(conversation.type) === 0);

        return matchesKeyword && matchesLabel && matchesMode;
    });

    const dispatch = useDispatch();

    const {
        serverSearchResults,
        serverSearchLoading,
        serverSearchError,
    } = useSelector((state) => state.user);

    const avatarByUser = useSelector(
        (state) => state.avatar?.byUser ?? {}
    );

    const getSharedAvatar = (username) =>
        avatarByUser[String(username || "").trim().toLowerCase()];

    const [showSearchResults, setShowSearchResults] = useState(false);

    const filteredServerSearchResults = serverSearchResults.filter((item) => {
        const name = (item.name || "").trim().toLocaleLowerCase("vi");
        const matchesKeyword = name.includes(normalizedKeyword);

        const matchesMode =
            searchMode === "all" ||
            (searchMode === "rooms" && Number(item.type) === 1) ||
            (searchMode === "users" && Number(item.type) === 0);

        return matchesKeyword && matchesMode;
    });


    const handleOpenCreateForm = () => {
        setEditingLabel(null);
        setLabelName("");
        setLabelColor(DEFAULT_LABEL_COLOR);
        setLabelError("");
    };


    const handleOpenEditForm = (label) => {
        setEditingLabel(label);
        setLabelName(label.name);
        setLabelColor(label.color);
        setLabelError("");
    };

    const handleCancelForm = () => {
        setEditingLabel(null);
        setLabelName("");
        setLabelColor(DEFAULT_LABEL_COLOR);
        setLabelError("");
    };

    const handleSubmitLabel = (event) => {
        event.preventDefault();

        if (!labelName.trim()) {
            setLabelError("Please enter a label name.");
            return;
        }

        const success = editingLabel
            ? onUpdateLabel(
                editingLabel.id,
                labelName,
                labelColor
            )
            : onCreateLabel(labelName, labelColor);

        if (!success) {
            setLabelError(
                "This label name already exists or is invalid"
            );
            return;
        }

        handleCancelForm();
    };

    const normalizeNameForSearch = (value) =>
    String(value || "").trim().toLocaleLowerCase("vi");

    const handleDeleteLabel = (label) => {
        const confirmed = window.confirm(
            `Are you sure you want to delete the label "${label.name}"?`
        );

        if (!confirmed) return;

        onDeleteLabel(label.id);

        if (editingLabel?.id === label.id) {
            handleCancelForm();
        }
    };

    const handleServerSearch = async () => {
        const trimmedKeyword = keyword.trim();
        if (!trimmedKeyword || serverSearchLoading) return;

        setKeyword("");
        setShowSearchResults(false);
        setSearchMode("all");

        const existing = conversations.find(
            (conversation) =>
                normalizeNameForSearch(conversation.name) ===
                    normalizeNameForSearch(trimmedKeyword) &&
                (
                    searchMode === "all" ||
                    (searchMode === "users" && Number(conversation.type) === 0) ||
                    (searchMode === "rooms" && Number(conversation.type) === 1)
                )
        );

        if (existing) {
            onSelect(existing.id);
            return;
        }

        if (searchMode === "users") {
            await onSearchUser(trimmedKeyword);
            return;
        }

        if (searchMode === "rooms") {
            await onSearchRoom(trimmedKeyword);
            return;
        }

        await onSearchUser(trimmedKeyword);
    };

    return (
        <section className="conversation-panel">

            <div className="conversation-header">
                <div>
                    <h2>Messages</h2>
                    <p>Your conversations</p>
                </div>

                <div className="conversation-actions">
                    <button
                        type="button"
                        className="icon-button"
                        title="Manage labels"
                        onClick={() => {
                            setShowLabelManager(true);
                            handleCancelForm();
                        }}
                    >
                        <Tag size={19} />
                    </button>

                    <button
                        type="button"
                        className="icon-button"
                        title="More"
                    >
                        <MoreHorizontal size={20} />
                    </button>

                    <button
                        type="button"
                        className="icon-button primary-icon"
                        title="New chat"
                    >
                        <Plus size={20} />
                    </button>
                </div>
            </div>

            <div className="conversation-search">
                <Search size={18} />

                <input
                    type="text"
                    placeholder="Search users or rooms..."
                    value={keyword}
                    onChange={(e) => {
                        setKeyword(e.target.value);
                        setShowSearchResults(false);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            handleServerSearch();
                        }
                    }}
                />

                <button
                    type="button"
                    className="conversation-search-button"
                    onClick={handleServerSearch}
                    disabled={serverSearchLoading || !keyword.trim()}
                    title="Search"
                >
                    {serverSearchLoading ? (
                        <span className="search-loading">...</span>
                    ) : (
                        <>
                            <Search size={15} />
                            <span>Search</span>
                        </>
                    )}
                </button>
            </div>

            <div className="server-search-options">
                <button
                    type="button"
                    className={`search-mode-button ${searchMode === "all" ? "active" : ""
                        }`}
                    onClick={() => {
                        setSearchMode("all");
                        setShowSearchResults(false);
                    }}
                    aria-pressed={searchMode === "all"}
                >
                    All
                </button>

                <button
                    type="button"
                    className={`search-mode-button ${searchMode === "rooms" ? "active" : ""
                        }`}
                    onClick={() => {
                        setSearchMode("rooms");
                        setShowSearchResults(false);
                    }}
                    aria-pressed={searchMode === "rooms"}
                >
                    <Users size={14} />
                    Rooms
                </button>

                <button
                    type="button"
                    className={`search-mode-button ${searchMode === "users" ? "active" : ""
                        }`}
                    onClick={() => {
                        setSearchMode("users");
                        setShowSearchResults(false);
                    }}
                    aria-pressed={searchMode === "users"}
                >
                    <Users size={14} />
                    Users
                </button>
            </div>

            <div className="conversation-label-filters">
                <button
                    type="button"
                    className={`label-filter-button ${selectedLabelId === "all" ? "active" : ""
                        }`}
                    onClick={() => setSelectedLabelId("all")}
                >
                    All
                </button>

                {labels.map((label) => (
                    <button
                        type="button"
                        key={label.id}
                        className={`label-filter-button ${selectedLabelId === label.id ? "active" : ""
                            }`}
                        style={{
                            "--label-color": label.color,
                        } as CSSProperties & Record<"--label-color", string>}
                        onClick={() => setSelectedLabelId(label.id)}
                    >
                        <span className="label-filter-dot"></span>
                        {label.name}
                    </button>
                ))}
            </div>

            <div className="conversation-list">
                {showSearchResults ? (
                    <>
                        <div className="search-results-header">
                            Search results ({filteredServerSearchResults.length})
                        </div>

                        {serverSearchLoading ? (
                            <div className="empty-conversation">
                                Searching...
                            </div>
                        ) : serverSearchError ? (
                            <div className="empty-conversation">
                                {serverSearchError}
                            </div>
                        ) : filteredServerSearchResults.length > 0 ? (
                            filteredServerSearchResults.map((item) => (
                                <button
                                    type="button"
                                    key={`${item.type}-${item.id}`}
                                    className="conversation-item"
                                    onClick={() => {
                                        const existing = conversations.find(
                                            (conversation) =>
                                                String(conversation.id) === String(item.id)
                                        );

                                        if (existing) {
                                            onSelect(existing.id);
                                        } else {
                                            console.warn(
                                                "[SEARCH] Result not in conversations:",
                                                item
                                            );
                                        }
                                    }}
                                >
                                    
                                    <div className={`conversation-avatar ${Number(item.type) === 1 ? "group-avatar" : ""}`}>
                                        {Number(item.type) === 1 ? (
                                            <Users size={23} />
                                        ) : (
                                            <Avatar
                                                src={
                                                    getSharedAvatar(item.name) ||
                                                    item.avatar ||
                                                    item.avatarUrl ||
                                                    ""
                                                }
                                                alt={item.name || "User"}
                                            />
                                        )}
                                    </div>

                                    <div className="conversation-info">
                                        <div className="conversation-name-wrapper">
                                            <h4>{item.name}</h4>
                                            <span className="group-chat-badge">
                                                {Number(item.type) === 1 ? "Group" : "User"}
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            ))
                        ) : (
                            <div className="empty-conversation">
                                No search results found
                            </div>
                        )}
                    </>
                ) : (
                    filteredConversations.length > 0 ? (
                        filteredConversations.map((conversation) => {
                            const assignedLabel = labels.find(
                                (label) => label.id === conversation.labelId
                            );

                            return (
                                <div
                                    key={conversation.id}
                                    className="conversation-item-wrapper"
                                >
                                    <button
                                        type="button"
                                        className={`conversation-item ${activeId === conversation.id
                                                ? "selected"
                                                : ""
                                            }`}
                                        onClick={() => onSelect(conversation.id)}
                                    >
                                        <div
                                            className={`conversation-avatar ${Number(conversation.type) === 1 ? "group-avatar" : ""
                                                }`}
                                        >
                                            {Number(conversation.type) === 1 ? (
                                                <Users size={23} />
                                            ) : (
                                                <Avatar
                                                    src={
                                                        getSharedAvatar(conversation.name) ||
                                                        conversation.avatar ||
                                                        conversation.avatarUrl ||
                                                        ""
                                                    }
                                                    alt={conversation.customName || conversation.name || "User"}
                                                />
                                            )}

                                            {conversation.status === "online" && (
                                                <span className="online-indicator"></span>
                                            )}
                                        </div>

                                        <div className="conversation-info">
                                            <div className="conversation-top">
                                                <div className="conversation-name-wrapper">
                                                    <h4>{conversation.customName || conversation.name}</h4>
                                                    {conversation.pinned && (<Pin size={13} className="conversation-pin-icon" />)}
                                                    {Number(conversation.type) === 1 && (
                                                        <span className="group-chat-badge">
                                                            <Users size={12} />
                                                                Group
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="conversation-time">
                                                    {conversation.time}
                                                </span>
                                            </div>

                                            {Number(conversation.type) === 1 &&
                                                conversation.membersLoaded &&
                                                conversation.onlineCount > 0 && (
                                                    <div className="group-online-count">
                                                        <span className="online-indicator"></span>
                                                        <span>
                                                            {conversation.onlineCount} online
                                                        </span>
                                                    </div>
                                                )}

                                            <div className="conversation-bottom">
                                                <p>{conversation.lastMessage}</p>

                                                {conversation.unread > 0 && (
                                                    <span className="unread-badge">
                                                        {conversation.unread}
                                                    </span>
                                                )}
                                            </div>

                                            {assignedLabel && (
                                                <span
                                                    className="conversation-label-badge"
                                                    style={{
                                                        "--label-color": assignedLabel.color,
                                                    } as CSSProperties & Record<"--label-color", string>}
                                                >
                                                    <span className="conversation-label-dot"></span>
                                                    {assignedLabel.name}
                                                </span>
                                            )}
                                        </div>                                        
                                    </button>

                                    <button
                                        type="button"
                                        className="conversation-label-action"
                                        title="Assign label"
                                        onClick={() =>
                                            setOpenLabelConversationId((prev) =>
                                                prev === conversation.id
                                                    ? null
                                                    : conversation.id
                                            )
                                        }
                                    >
                                        <Tag size={16} />
                                    </button>

                                    {openLabelConversationId === conversation.id && (
                                        <div className="conversation-label-menu">
                                            <div className="conversation-label-menu-title">
                                                Select label
                                            </div>

                                            <button
                                                type="button"
                                                className="conversation-label-option"
                                                onClick={() => {
                                                    onAssignLabel(conversation.id, null);
                                                    setOpenLabelConversationId(null);
                                                }}
                                            >
                                                No label
                                            </button>

                                            {labels.map((label) => (
                                                <button
                                                    type="button"
                                                    key={label.id}
                                                    className={`conversation-label-option ${conversation.labelId === label.id
                                                            ? "selected"
                                                            : ""
                                                        }`}
                                                    onClick={() => {
                                                        onAssignLabel(
                                                            conversation.id,
                                                            label.id
                                                        );
                                                        setOpenLabelConversationId(null);
                                                    }}
                                                >
                                                    <span
                                                        className="conversation-label-dot"
                                                        style={{
                                                            "--label-color": label.color,
                                                        } as CSSProperties & Record<"--label-color", string>}
                                                    ></span>

                                                    {label.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    ) : (
                        <div className="empty-conversation">
                            No conversations found
                        </div>
                    )
                )}
            </div>

            <div className="conversation-footer">
                <span>{conversations.length} conversations</span>
                <span>WebChat</span>
            </div>

            {showLabelManager && (
                <div
                    className="label-modal-overlay"
                    onClick={() => setShowLabelManager(false)}
                >
                    <div
                        className="label-modal"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="label-modal-header">
                            <div>
                                <h3>Manage labels</h3>
                                <p>
                                    Organize your conversations
                                </p>
                            </div>

                            <button
                                type="button"
                                className="icon-button"
                                onClick={() => setShowLabelManager(false)}
                                title="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form
                            className="label-form"
                            onSubmit={handleSubmitLabel}
                        >
                            <h4>
                                {editingLabel
                                    ? "Edit label"
                                    : "Create new label"}
                            </h4>

                            <input
                                type="text"
                                placeholder="Enter label name..."
                                value={labelName}
                                onChange={(event) => {
                                    setLabelName(event.target.value);
                                    setLabelError("");
                                }}
                                maxLength={30}
                            />

                            <div className="label-color-row">
                                <label htmlFor="label-color">
                                    Label color
                                </label>

                                <input
                                    id="label-color"
                                    type="color"
                                    value={labelColor}
                                    onChange={(event) =>
                                        setLabelColor(event.target.value)
                                    }
                                />
                            </div>

                            {labelError && (
                                <p className="label-error">
                                    {labelError}
                                </p>
                            )}

                            <div className="label-form-actions">
                                {editingLabel && (
                                    <button
                                        type="button"
                                        className="label-cancel-button"
                                        onClick={handleCancelForm}
                                    >
                                        Cancel
                                    </button>
                                )}

                                <button
                                    type="submit"
                                    className="label-save-button"
                                >
                                    {editingLabel ? "Save changes" : "Create label"}
                                </button>
                            </div>
                        </form>

                        <div className="label-list-header">
                            <h4>Your labels</h4>
                            <span>{labels.length} labels</span>
                        </div>

                        <div className="label-manager-list">
                            {labels.length > 0 ? (
                                labels.map((label) => (
                                    <div
                                        className="label-manager-item"
                                        key={label.id}
                                    >
                                        <div className="label-manager-info">
                                            <span
                                                className="label-color-dot"
                                                style={{
                                                    backgroundColor: label.color,
                                                }}
                                            />

                                            <span>{label.name}</span>
                                        </div>

                                        <div className="label-manager-actions">
                                            <button
                                                type="button"
                                                className="icon-button"
                                                title="Edit label"
                                                onClick={() =>
                                                    handleOpenEditForm(label)
                                                }
                                            >
                                                <Pencil size={16} />
                                            </button>

                                            <button
                                                type="button"
                                                className="icon-button label-delete-button"
                                                title="Delete label"
                                                onClick={() =>
                                                    handleDeleteLabel(label)
                                                }
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="empty-label-list">
                                    No labels yet. Create your first label.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

        </section>
    );
}

export default ConversationList;
