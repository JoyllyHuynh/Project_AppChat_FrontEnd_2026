import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "../../../app/hooks";
import { useNavigate } from "react-router-dom";
import { Users, Check, X } from "lucide-react";
import { joinRoom } from "../../chat/services/chatSocketService";
import {
    loadGroupInvites,
    removeGroupInvite,
} from "../../chat/services/groupInviteService";
import "../../../styles/group-invites.css";

function formatInviteTime(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString("en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function GroupInvites() {
    const authUser = useSelector((state) => state.auth.user);
    const navigate = useNavigate();
    const username = authUser?.username || "";

    const [invites, setInvites] = useState(() => loadGroupInvites(username));
    const [processingId, setProcessingId] = useState(null);
    const [errorMessage, setErrorMessage] = useState("");

    const refreshInvites = useCallback(() => {
        setInvites(loadGroupInvites(username));
    }, [username]);

    useEffect(() => {
        refreshInvites();
    }, [refreshInvites]);

    useEffect(() => {
        const handleStorageChange = (event) => {
            if (!event.key || event.key.includes("webchat_group_invites_")) {
                refreshInvites();
            }
        };

        window.addEventListener("storage", handleStorageChange);
        window.addEventListener("focus", refreshInvites);
        window.addEventListener("group-invites-updated", refreshInvites);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            window.removeEventListener("focus", refreshInvites);
            window.removeEventListener("group-invites-updated", refreshInvites);
        };
    }, [refreshInvites]);

    const handleAccept = async (invite) => {
        if (!invite?.roomName) return;

        const activeUsername =
            username ||
            JSON.parse(localStorage.getItem("user") || "{}")?.username ||
            invite.targetUsername ||
            "";

        setErrorMessage("");
        setProcessingId(invite.id);

        const nextList = removeGroupInvite(activeUsername, invite.id);
        setInvites(nextList);
        window.dispatchEvent(new Event("group-invites-updated"));

        try {
            await joinRoom(invite.roomName);
        } catch (error) {
            console.warn("[GROUP INVITE] joinRoom warning:", error);
        } finally {
            setProcessingId(null);
            navigate("/chat", {
                state: {
                    selectedConversationName: invite.roomName,
                    type: 1,
                },
            });
        }
    };

    const handleDecline = (inviteId) => {
        setErrorMessage("");
        const nextList = removeGroupInvite(username, inviteId);
        setInvites(nextList);
    };

    return (
        <div className="group-invites-container">
            <div className="group-invites-header">
                <h2>
                    Group and Community Invites
                    {invites.length > 0 && (
                        <span className="group-invites-count">{invites.length}</span>
                    )}
                </h2>
            </div>

            {errorMessage && (
                <div
                    style={{
                        marginBottom: "16px",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        backgroundColor: "rgba(239, 68, 68, 0.14)",
                        color: "#ef4444",
                        fontSize: "13.5px",
                    }}
                >
                    {errorMessage}
                </div>
            )}

            {invites.length === 0 ? (
                <div className="group-invites-empty">
                    <p>No pending group or community invites</p>
                </div>
            ) : (
                <div className="group-invites-list">
                    {invites.map((invite) => {
                        const isBusy = processingId === invite.id;
                        return (
                            <div key={invite.id} className="group-invite-card">
                                <div className="group-invite-info">
                                    <div className="group-invite-avatar">
                                        <Users size={22} />
                                    </div>

                                    <div className="group-invite-details">
                                        <h3 className="group-invite-room">
                                            {invite.roomName}
                                        </h3>
                                        <p className="group-invite-meta">
                                            Invited by <strong>{invite.invitedBy || "Unknown"}</strong>
                                        </p>
                                        {invite.createdAt && (
                                            <span className="group-invite-time">
                                                {formatInviteTime(invite.createdAt)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="group-invite-actions">
                                    <button
                                        type="button"
                                        className="group-invite-btn group-invite-btn-accept"
                                        disabled={isBusy}
                                        onClick={() => handleAccept(invite)}
                                    >
                                        <Check size={16} />
                                        {isBusy ? "Joining..." : "Accept"}
                                    </button>

                                    <button
                                        type="button"
                                        className="group-invite-btn group-invite-btn-decline"
                                        disabled={isBusy}
                                        onClick={() => handleDecline(invite.id)}
                                    >
                                        <X size={16} />
                                        Decline
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default GroupInvites;