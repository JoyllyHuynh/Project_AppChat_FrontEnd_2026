import React, { useState } from "react";
import { Users, Check, X } from "lucide-react";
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
    const [invites, setInvites] = useState([]);
    const [processingId, setProcessingId] = useState(null);

    const handleAccept = (invite) => {
        setProcessingId(invite.id);
        setInvites((prev) => prev.filter((item) => item.id !== invite.id));
        setProcessingId(null);
    };

    const handleDecline = (inviteId) => {
        setInvites((prev) => prev.filter((item) => item.id !== inviteId));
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
                                            Invited by <strong>{invite.invitedBy}</strong>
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
                                        Accept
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