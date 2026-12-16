import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from '../../../app/hooks';
import { Search } from 'lucide-react';
import { fetchUsers, setSelectedUserProfile } from '../userSlice';
import { sendFriendRequest } from "../services/userSocketService";
import '../../../styles/friend-list.css';
import UserProfilePanel from "./UserProfilePanel";
import { checkUserOnline } from "../../presence/services/presenceSocketApi.ts";
import Avatar from "../../../components/common/Avatar";
import { useNavigate } from 'react-router-dom';

const EMPTY_AVATARS = {};

export const FriendList = () => {
  console.log("[FRIEND LIST] Component rendered");
  const dispatch = useDispatch();

  const {
    users: rawUsers,
    usersLoading,
    error,
    selectedUserProfile,
  } = useSelector((state) => state.user);
  const navigate = useNavigate();
  const handleMessageUser = (targetUser) => {
    const targetName =
      targetUser?.name || targetUser?.username || targetUser?.userName || '';
    if (!targetName) return;

    dispatch(setSelectedUserProfile(null));
    navigate('/chat', {
      state: {
        selectedConversationName: targetName,
        type: 0,
      },
    });
  };

  const avatarByUser = useSelector((state) => state.avatar?.byUser ?? EMPTY_AVATARS);
  const getSharedAvatar = (username) => avatarByUser[String(username || "").trim().toLowerCase()];

  const [usersWithStatus, setUsersWithStatus] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sentRequests, setSentRequests] = useState({});

  useEffect(() => {
    if (rawUsers.length === 0 && !usersLoading) {
      dispatch(fetchUsers());
    }
  }, [dispatch, rawUsers.length, usersLoading]);


  useEffect(() => {
    let isMounted = true;

    const checkOnlineStatuses = async () => {
      if (!rawUsers || rawUsers.length === 0) {
        setUsersWithStatus([]);
        return;
      }

      const normalUsers = rawUsers.filter(
        (user) => Number(user.type) === 0
      );

      setUsersWithStatus(
        normalUsers.map((user) => ({
          ...user,
          isOnline: null,
        }))
      );

      for (const user of normalUsers) {
        if (!isMounted) return;

        try {
          console.log(
            `[ONLINE CHECK] Checking: ${user.name}`
          );

          const isOnline = await checkUserOnline(user.name);

          console.log(
            `[ONLINE RESULT] ${user.name}: ${isOnline}`
          );

          if (!isMounted) return;

          setUsersWithStatus((prev) =>
            prev.map((item) =>
              item.id === user.id
                ? { ...item, isOnline }
                : item
            )
          );
        } catch (error) {
          console.error(
            `[ONLINE ERROR] ${user.name}:`,
            error
          );

          if (!isMounted) return;

          setUsersWithStatus((prev) =>
            prev.map((item) =>
              item.id === user.id
                ? { ...item, isOnline: null }
                : item
            )
          );
        }
      }
    };

    checkOnlineStatuses();

    return () => {
      isMounted = false;
    };
  }, [rawUsers]);


  const displayList = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return usersWithStatus;

    return usersWithStatus.filter((user) =>
      String(user.name || '')
        .toLowerCase()
        .includes(keyword)
    );
  }, [usersWithStatus, searchTerm]);

  const groupedUsers = useMemo(() => {
    return displayList.reduce((acc, user) => {
      const firstLetter = String(user.name || '#').charAt(0).toUpperCase();
      if (!acc[firstLetter]) {
        acc[firstLetter] = [];
      }
      acc[firstLetter].push(user);
      return acc;
    }, {});
  }, [displayList]);

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
  };

  const handleSendFriendRequest = async () => {
    if (!selectedUserProfile) return;
    try {
      await sendFriendRequest(selectedUserProfile.name);
      setSentRequests((prev) => ({
        ...prev,
        [selectedUserProfile.name]: true,
      }));
      alert(`Friend request sent to ${selectedUserProfile.name} successfully!`);
    } catch (error) {
      alert(error.message || 'Failed to send friend request.');
    }
  };

  const handleSelectUser = (user) => {
    dispatch(setSelectedUserProfile(user));
  };

  return (
    <aside className="friend-sidebar">
      <div className="friend-sidebar-header">
        <h2 className="friend-sidebar-title">
          Friend List ({usersWithStatus.length})
        </h2>

        <div className="friend-search-wrapper">
          <input
            type="text"
            placeholder="Search friends..."
            value={searchTerm}
            onChange={handleSearchChange}
            className="friend-search-input"
          />

          <Search
            size={16}
            className="friend-search-icon"
          />
        </div>
      </div>

      <div className="friend-list-container">
        {usersLoading && usersWithStatus.length === 0 && (
          <p className="friend-loading-text">
            Loading users...
          </p>
        )}

        {!usersLoading && error && usersWithStatus.length === 0 && (
          <p className="friend-empty-text">
            {error}
          </p>
        )}

        {!usersLoading && !error && displayList.length === 0 && (
          <p className="friend-empty-text">
            {searchTerm.trim()
              ? 'No matching users found.'
              : 'No users yet.'}
          </p>
        )}

        {Object.keys(groupedUsers).sort().map((letter) => (
          <div key={letter} className="friend-group-section">
            <div className="friend-group-letter" style={{ padding: '8px 16px', fontWeight: 'bold', color: '#6b7280', fontSize: '13px' }}>
              {letter}
            </div>

            {groupedUsers[letter].map((user) => (
              <div
                key={user.id}
                onClick={() => handleSelectUser(user)}
                className="friend-item"
              >
                <div className="friend-avatar-wrapper" style={{ position: 'relative' }}>
                  <Avatar
                    src={
                      getSharedAvatar(user.name) ||
                      user.avatar ||
                      user.avatarUrl ||
                      ""
                    }
                    alt={user.name || "User"}
                    className="friend-avatar"
                  />
                  {/* Chấm trạng thái online/offline */}
                  <span
                    style={{
                      position: 'absolute',
                      bottom: '2px',
                      right: '2px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      backgroundColor:
                        user.isOnline === true
                          ? '#22c55e'
                          : user.isOnline === false
                            ? '#9ca3af'
                            : '#f59e0b',
                      border: '2px solid #ffffff'
                    }}
                  />
                </div>

                <div className="friend-info">
                  <h4 className="friend-name">
                    {user.name}
                  </h4>

                  <p className="friend-status-text">
                    <span
                      style={{
                        color:
                          user.isOnline === true
                            ? '#22c55e'
                            : user.isOnline === false
                              ? '#6b7280'
                              : '#f59e0b'
                      }}
                    >
                      {user.isOnline === true
                        ? 'Online'
                        : user.isOnline === false
                          ? 'Offline'
                          : 'Checking...'}
                    </span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {selectedUserProfile && (
        <UserProfilePanel
          user={{
            ...selectedUserProfile, avatar: getSharedAvatar(selectedUserProfile.name)
              || selectedUserProfile.avatar
          }}
          onClose={() => dispatch(setSelectedUserProfile(null))}
          sentRequests={sentRequests}
          onSendFriendRequest={handleSendFriendRequest}
          onMessage={handleMessageUser}
        />
      )}
    </aside>
  );
};

export default FriendList;