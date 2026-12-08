import React from 'react';
import {
    X,
    Phone,
    MessageSquare,
    Edit2,
    UserPlus,
} from 'lucide-react';

import '../../../styles/friend-list.css';
import { useSelector } from 'react-redux';

const EMPTY_AVATARS = {};

const UserProfilePanel = ({
    user,
    onClose,
    sentRequests = {},
    onSendFriendRequest,
}) => {
    const avatarByUser = useSelector((state) => state.avatar?.byUser ?? EMPTY_AVATARS);
    const sharedAvatar = avatarByUser[
            String(user?.name || user?.username || user?.userName || '')
                .trim()
                .toLowerCase()
            ];
    if (!user) return null;

    const handleSendFriendRequest = () => {
        if (onSendFriendRequest) {
            onSendFriendRequest();
        }
    };

    return (
        <div className="zalo-profile-modal-overlay">
            <div className="zalo-profile-modal">

                <div className="zalo-profile-header-bar">
                    <span>Account Information</span>

                    <button
                        onClick={onClose}
                        className="zalo-profile-close-btn"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="zalo-profile-content">

                    <div className="zalo-profile-cover">
                        <img
                            src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop"
                            alt="Cover"
                        />
                    </div>

                    <div className="zalo-profile-user-section">

                        <div className="zalo-profile-avatar-container">
                            <img
                                src={
                                    sharedAvatar ||
                                    user.avatar ||
                                    user.avatarUrl ||
                                    `https://i.pravatar.cc/150?u=${encodeURIComponent(
                                        user.id || user.name || 'user'
                                    )}`
                                }
                                alt={user.name || user.username || 'User'}
                            />
                        </div>

                        <div className="zalo-profile-name-row">
                            <h3>{user.name || user.username || user.userName || 'User'}</h3>
                            <Edit2 size={16} className="zalo-edit-icon" />
                        </div>

                    </div>

                    {onSendFriendRequest && (
                        <div className="zalo-profile-actions">

                            {user.type === 'friend' ? (
                                <button className="zalo-action-btn">
                                    <Phone size={18} />
                                    Call
                                </button>
                            ) : sentRequests[user.name] ? (
                                <button
                                    className="zalo-action-btn"
                                    disabled
                                    style={{
                                        backgroundColor: '#e5e7eb',
                                        color: '#6b7280',
                                        cursor: 'not-allowed',
                                    }}
                                >
                                    <UserPlus size={18} />
                                    Request Sent
                                </button>
                            ) : (
                                <button
                                    className="zalo-action-btn"
                                    onClick={handleSendFriendRequest}
                                >
                                    <UserPlus size={18} />
                                    Add Friend
                                </button>
                            )}

                            <button className="zalo-action-btn primary">
                                <MessageSquare size={18} />
                                Message
                            </button>

                        </div>
                    )}
                    <div className="zalo-profile-section-block">
                        <h4>Photos</h4>
                        <p className="zalo-empty-photos">
                            No photos have been shared yet
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserProfilePanel;
