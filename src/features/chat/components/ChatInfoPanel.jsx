import React, { useState, useEffect } from 'react';
import { Bell, BellOff, Pin, PinOff, UserPlus, Settings, ChevronDown, ChevronUp, Users, UserRound, Pencil, Check, X } from 'lucide-react';
import '../../../styles/chat-info-panel.css';
import { useSelector } from 'react-redux';

const EMPTY_AVATARS = {};

export const ChatInfoPanel = ({
  conversationType = 1,
  roomName,
  avatar = '',
  status = '',
  members = [],
  presenceByUser = {},
  currentUsername = '',
  onAddMember,
  onRemoveMember,
  onRenameRoom,
  isMuted = false,
  onToggleMute,
  isPinned = false,
  onTogglePin,
}) => {

  const avatarByUser = useSelector((state) => state.avatar?.byUser ?? EMPTY_AVATARS);
  const isGroup = Number(conversationType) === 1;
  const displayName = roomName || (isGroup ? 'Group chat' : 'User');
  const [isMembersOpen, setIsMembersOpen] = useState(true);

  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(roomName || '');

  useEffect(() => {
    setDraftName(roomName || '');
    setIsEditingName(false);
  }, [roomName]);

  const handleSaveName = () => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    onRenameRoom && onRenameRoom(trimmed);
    setIsEditingName(false);
  };

  const handleCancelEdit = () => {
    setDraftName(roomName || '');
    setIsEditingName(false);
  };

  const getMemberStatus = (member) => {
    const candidates = [
      member?.username,
      member?.name,
      member?.userId,
      typeof member === 'string' ? member : '',
    ]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);

    if (candidates.length === 0) return 'offline';

    if (
      currentUsername &&
      candidates.includes(String(currentUsername).trim().toLowerCase())
    ) {
      return 'online';
    }

    if (member?.status === 'online' || member?.online === true) return 'online';
    if (member?.status === 'offline' || member?.online === false) return 'offline';

    for (const [key, val] of Object.entries(presenceByUser || {})) {
      const normalizedKey = String(key || '').trim().toLowerCase();
      if (candidates.includes(normalizedKey)) {
        if (val === true) return 'online';
        if (val === false) return 'offline';
        const rawStatus = typeof val === 'string' ? val : val?.status;
        if (rawStatus === 'online' || val?.online === true) return 'online';
        if (rawStatus === 'offline' || val?.online === false) return 'offline';
      }
    }

    return 'offline';
  };

  const sortedMembers = [...members].sort((a, b) => {
    const aOnline = getMemberStatus(a) === 'online' ? 0 : 1;
    const bOnline = getMemberStatus(b) === 'online' ? 0 : 1;
    return aOnline - bOnline;
  });

  return (
    <div className="chat-info-panel">
      <div className="chat-info-header">{isGroup ? 'Group info' : 'Conversation info'}</div>

      <div className="chat-info-main">
        {isGroup ? (
          <div className="chat-info-avatar-group">
            <Users size={32} color="#0068ff" />
          </div>
        ) : avatar ? (
          <img src={avatar} alt={displayName} className="chat-info-avatar-img" />
        ) : (
          <div className="chat-info-avatar-group">
            <UserRound size={32} color="#0068ff" />
          </div>
        )}
        {isEditingName ? (
          <div className="chat-info-rename-box">
            <input
              type="text"
              className="chat-info-rename-input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={isGroup ? 'Enter new group name...' : 'Enter new nickname...'}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName();
                if (e.key === 'Escape') handleCancelEdit();
              }}
            />
            <button type="button" className="chat-info-rename-btn save" title="Save" onClick={handleSaveName}>
              <Check size={15} />
            </button>
            <button type="button" className="chat-info-rename-btn cancel" title="Cancel" onClick={handleCancelEdit}>
              <X size={15} />
            </button>
          </div>
        ) : (
          <div className="chat-info-name-row">
            <span className="chat-info-group-name">{displayName}</span>
            <button
              type="button"
              className="chat-info-edit-name-btn"
              title={isGroup ? 'Rename group' : 'Change nickname'}
              onClick={() => {
                setDraftName(roomName || '');
                setIsEditingName(true);
              }}
            >
              <Pencil size={14} />
            </button>
          </div>
        )}

        {!isGroup && (
          <div className="chat-info-user-status">
            {status === 'online'
              ? 'Active now'
              : status === 'offline'
                ? 'Offline'
                : 'Checking...'}
          </div>
        )}

        <div className={`chat-info-actions ${isGroup ? "" : "chat-info-actions-direct"}`}>
          <button
            type="button"
            className={`chat-action-btn-item ${isMuted ? 'active' : ''}`}
            title={isMuted ? 'Unmute notifications' : 'Mute notifications'}
            onClick={onToggleMute}
          >
            <div className="chat-action-icon">
              {isMuted ? <BellOff size={18} /> : <Bell size={18} />}
            </div>
            <span>{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>
          <button
            type="button"
            className={`chat-action-btn-item ${isPinned ? 'active' : ''}`}
            title={isPinned ? 'Unpin conversation' : 'Pin conversation'}
            onClick={onTogglePin}
          >
            <div className="chat-action-icon">
              {isPinned ? <PinOff size={18} /> : <Pin size={18} />}
            </div>
            <span>{isPinned ? 'Unpin' : 'Pin'}</span>
          </button>
          {isGroup && (
            <>
              <button className="chat-action-btn-item" title="Add member" onClick={onAddMember}>
                <div className="chat-action-icon"><UserPlus size={18} /></div>
                <span>Add member</span>
              </button>
              <button className="chat-action-btn-item" title="Manage group">
                <div className="chat-action-icon"><Settings size={18} /></div>
                <span>Manage</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isGroup && (
        <div className="chat-info-section">
          <div
            className="chat-section-header"
            onClick={() => setIsMembersOpen(!isMembersOpen)}
          >
            <span>Group members ({members.length})</span>
            {isMembersOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>

          {isMembersOpen && (
            <div className="member-list-container">
              {members.length === 0 ? (
                <p style={{ fontSize: '12px', color: '#6b7280', padding: '4px 0' }}>No members yet.</p>
              ) : (
                members.map((member, index) => {
                  const memberName = member.name || member;
                  const memberStatus = getMemberStatus(member);
                  const isOnline = memberStatus === 'online';

                  return (
                    <div key={index} className="member-item">
                      <div className="member-info">
                        <div className="member-avatar-wrap">
                          <img
                            src={
                              avatarByUser[String(memberName).trim().toLowerCase()] ||
                              member.avatar ||
                              `https://i.pravatar.cc/150?u=${encodeURIComponent(memberName)}`
                            }
                            alt="avatar"
                            className="member-avatar"
                          />
                          <span className={`member-status-dot ${isOnline ? 'online' : 'offline'}`} />
                        </div>

                        <div className="member-text">
                          <span className="member-name">{memberName}</span>
                          <span className={`member-status-text ${isOnline ? 'online' : 'offline'}`}>
                            {isOnline ? 'Online' : 'Offline'}
                          </span>
                        </div>
                      </div>

                      <button
                        className="remove-member-btn"
                        onClick={() => onRemoveMember && onRemoveMember(memberName)}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ChatInfoPanel;
