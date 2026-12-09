import React, { useState, useEffect } from 'react';
import { Bell, BellOff, Pin, PinOff, UserPlus, Settings, ChevronDown, ChevronUp, Users, UserRound, Pencil, Check, X, Search,} from 'lucide-react';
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
  isMessageSearchOpen = false,
  messageSearchQuery = '',
  messageSearchResults = [],
  activeSearchResultIndex = 0,
  senderOptions = [],
  messageSenderFilter = "all",
  onMessageSenderFilterChange,
  messageStartDate = "",
  messageEndDate = "",
  onMessageDateFilterChange,
  onClearMessageDateFilter,
  onMessageSearchChange,
  onNavigateSearchResult,
  onCloseMessageSearch,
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

  useEffect(() => {
    if (!isGroup) return;

    if (isMessageSearchOpen) {
      setIsMembersOpen(false);
    } else {
      setIsMembersOpen(true);
    }
  }, [isGroup, isMessageSearchOpen]);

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

  const messageSearchPanel = isMessageSearchOpen && (
    <div className="chat-info-search">
      <div className="chat-info-search-header">
        <Search size={17} />

        <input
          type="text"
          placeholder="Search messages..."
          value={messageSearchQuery}
          onChange={(e) => onMessageSearchChange?.(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && messageSearchResults.length > 0) {
              onNavigateSearchResult?.(activeSearchResultIndex);
            }

            if (e.key === 'Escape') {
              onCloseMessageSearch?.();
            }
          }}
          autoFocus
        />

        <button
          type="button"
          title="Previous result"
          disabled={messageSearchResults.length === 0}
          onClick={() =>
            onNavigateSearchResult?.(
              (activeSearchResultIndex - 1 + messageSearchResults.length) %
                messageSearchResults.length
            )
          }
        >
          <ChevronUp size={17} />
        </button>

        <button
          type="button"
          title="Next result"
          disabled={messageSearchResults.length === 0}
          onClick={() =>
            onNavigateSearchResult?.(
              (activeSearchResultIndex + 1) % messageSearchResults.length
            )
          }
        >
          <ChevronDown size={17} />
        </button>

        <button
          type="button"
          title="Close search"
          onClick={onCloseMessageSearch}
        >
          <X size={17} />
        </button>
      </div>

      <div className="chat-info-search-filters">
        <div className="chat-info-search-filter">
            <label htmlFor="message-sender-filter">
                Sender
            </label>

            <select
                id="message-sender-filter"
                value={messageSenderFilter}
                onChange={(e) =>
                    onMessageSenderFilterChange?.(e.target.value)
                }
            >
                {senderOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>

        <div className="chat-info-search-date-filter">
            <label>Send Date</label>

            <div className="chat-info-search-date-fields">
                <div className="chat-info-search-date-field">
                    <span>From Date</span>
                    <input
                        type="date"
                        value={messageStartDate}
                        max={messageEndDate || undefined}
                        onChange={(e) =>
                            onMessageDateFilterChange?.("start", e.target.value)
                        }
                    />
                </div>

                <div className="chat-info-search-date-field">
                    <span>To Date</span>
                    <input
                        type="date"
                        value={messageEndDate}
                        min={messageStartDate || undefined}
                        onChange={(e) =>
                            onMessageDateFilterChange?.("end", e.target.value)
                        }
                    />
                </div>
            </div>

            <button
                type="button"
                className="chat-info-search-date-clear"
                disabled={!messageStartDate && !messageEndDate}
                onClick={onClearMessageDateFilter}
            >
                Clear date filters
            </button>
        </div>
      </div>

      <div className="chat-info-search-count">
        {messageSearchQuery.trim()
          ? messageSearchResults.length > 0
            ? `${activeSearchResultIndex + 1}/${messageSearchResults.length} results`
            : '0 results'
          : 'Enter a keyword to search'}
      </div>

      {messageSearchQuery.trim() && (
        <div className="chat-info-search-results">
          {messageSearchResults.length > 0 ? (
            messageSearchResults.map((item, index) => (
              <button
                type="button"
                key={item.id ?? index}
                className={`chat-info-search-result ${
                  index === activeSearchResultIndex ? 'selected' : ''
                }`}
                onClick={() => onNavigateSearchResult?.(index)}
              >
                <span className="chat-info-search-sender">
                  {item.senderId}
                </span>

                <span className="chat-info-search-content">
                  {item.searchPreview}
                </span>

                <span className="chat-info-search-time">
                  {item.searchTime}
                </span>
              </button>
            ))
          ) : (
            <div className="chat-info-search-empty">
              No messages found
            </div>
          )}
        </div>
      )}

      {!messageSearchQuery.trim() && (
        <div className="chat-info-search-empty-state">
          <Search size={64} strokeWidth={1.4} />

          <h3>Search Messages</h3>

          <p>
            Enter a keyword to start searching
            messages and files in the conversation.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="chat-info-panel">
      <div className="chat-info-header">
        {isMessageSearchOpen ? (
          <>
            <span>Search in conversation</span>

            <button
              type="button"
              className="chat-info-search-close"
              title="Close search"
              onClick={onCloseMessageSearch}
            >
              <X size={20} />
            </button>
          </>
        ) : (
          isGroup ? 'Group info' : 'Conversation info'
        )}
      </div>

      {isMessageSearchOpen ? (
        <div className="chat-info-search-view">
          {messageSearchPanel}
        </div>
      ) : (
        <>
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
                sortedMembers.map((member, index) => {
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
    </>
    )}
  </div>
  );
};

export default ChatInfoPanel;
