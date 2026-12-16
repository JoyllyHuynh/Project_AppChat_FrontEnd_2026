import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "../../../app/hooks";
import { useNavigate } from "react-router-dom";
import { Search, UsersRound, MessageSquare } from "lucide-react";
import "../../../styles/group-list.css";

const HIDDEN_ROOM_NAMES = new Set([
  "webchat_avatars",
  "webchat_avatars_test",
]);

const normalizeName = (value) => String(value || "").trim().toLowerCase();

const readJoinedGroupsForUser = (username, membersByRoom = {}) => {
  const cleanUser = normalizeName(username);
  if (!cleanUser) return [];

  const storageKey = `webchat_conversations_${cleanUser}`;

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.conversations)
        ? parsed.conversations
        : [];

    const seen = new Set();

    return items
      .filter((item) => item && Number(item.type) === 1)
      .filter((item) => {
        const roomName = String(item.name || "").trim();
        const normalizedRoom = normalizeName(roomName);

        if (!normalizedRoom || HIDDEN_ROOM_NAMES.has(normalizedRoom)) {
          return false;
        }

        if (seen.has(normalizedRoom)) {
          return false;
        }
        const roomMembers = membersByRoom?.[roomName] ?? membersByRoom?.[normalizedRoom];
        if (Array.isArray(roomMembers) && roomMembers.length > 0) {
          const isMember = roomMembers.some((member) => {
            const memberName =
              typeof member === "string"
                ? member
                : member?.name || member?.username || member?.userName || "";
            return normalizeName(memberName) === cleanUser;
          });

          if (!isMember) {
            return false;
          }
        }

        seen.add(normalizedRoom);
        return true;
      });
  } catch (error) {
    console.error("[GroupList] Failed to read joined groups:", error);
    return [];
  }
};

export const GroupList = () => {
  const navigate = useNavigate();
  const authUser = useSelector((state) => state.auth?.user);
  const membersByRoom = useSelector((state) => state.chat?.membersByRoom || {});
  const username = authUser?.username || "";

  const [groups, setGroups] = useState(() =>
    readJoinedGroupsForUser(username, membersByRoom)
  );
  const [searchTerm, setSearchTerm] = useState("");

  const syncGroups = useCallback(() => {
    setGroups(readJoinedGroupsForUser(username, membersByRoom));
  }, [username, membersByRoom]);

  useEffect(() => {
    syncGroups();
  }, [syncGroups]);

  useEffect(() => {
    const cleanUser = normalizeName(username);
    const targetKey = cleanUser ? `webchat_conversations_${cleanUser}` : null;

    const handleStorageChange = (e) => {
      if (!e.key || !targetKey || e.key === targetKey) {
        syncGroups();
      }
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("focus", syncGroups);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("focus", syncGroups);
    };
  }, [username, syncGroups]);

  const filteredGroups = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const list = !keyword
      ? groups
      : groups.filter((group) => {
        const displayName = String(group.customName || group.name || "").toLowerCase();
        return displayName.includes(keyword);
      });

    return [...list].sort((a, b) => {
      const nameA = String(a.customName || a.name || "");
      const nameB = String(b.customName || b.name || "");
      return nameA.localeCompare(nameB, "vi", { sensitivity: "base" });
    });
  }, [groups, searchTerm]);

  const groupedGroups = useMemo(() => {
    return filteredGroups.reduce((acc, group) => {
      const displayName = String(group.customName || group.name || "#").trim();
      const firstChar = displayName.charAt(0).toUpperCase();
      const letter = /[A-ZÀ-Ỹ]/.test(firstChar) ? firstChar : "#";

      if (!acc[letter]) {
        acc[letter] = [];
      }
      acc[letter].push(group);
      return acc;
    }, {});
  }, [filteredGroups]);

  const handleOpenChat = (group) => {
    navigate("/chat", {
      state: {
        selectedConversationName: group.name,
        type: 1,
      },
    });
  };

  return (
    <section className="group-list-page">
      <div className="group-list-header">
        <h2 className="group-list-title">
          List groups and Communities ({filteredGroups.length})
        </h2>

        <div className="group-search-box">
          <input
            type="text"
            placeholder="Search Groups..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="group-search-input"
          />
          <Search size={16} className="group-search-icon" />
        </div>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="group-list-empty">
          <UsersRound size={36} className="group-list-empty-icon" />
          <p className="group-list-empty-text">
            {searchTerm.trim()
              ? "No matching groups found."
              : "You haven't joined any groups or communities yet."}
          </p>
        </div>
      ) : (
        <div className="group-list-container">
          {Object.keys(groupedGroups)
            .sort((a, b) => {
              if (a === "#") return 1;
              if (b === "#") return -1;
              return a.localeCompare(b, "vi", { sensitivity: "base" });
            })
            .map((letter) => (
              <div key={letter} className="group-group-section">
                <div className="group-group-letter">{letter}</div>

                {groupedGroups[letter].map((group) => {
                  const groupId = group.id || group.name;
                  const displayTitle = group.customName || group.name;

                  return (
                    <div
                      key={groupId}
                      onClick={() => handleOpenChat(group)}
                      className="group-row-item"
                    >
                      <div className="group-card-left">
                        <div className="group-avatar">
                          {group.avatar ? (
                            <img src={group.avatar} alt={displayTitle} />
                          ) : (
                            String(displayTitle || "G").charAt(0).toUpperCase()
                          )}
                        </div>

                        <div className="group-meta">
                          <div className="group-name">{displayTitle}</div>
                          <div className="group-sub">
                            {group.memberCount ? `${group.memberCount} members` : "Group chat"}
                          </div>
                        </div>
                      </div>

                      <MessageSquare size={18} className="group-chat-icon" />
                    </div>
                  );
                })}
              </div>
            ))}
        </div>
      )}
    </section>
  );
};

export default GroupList;