import { Routes, Route, Navigate } from "react-router-dom";

import MainLayout from "../components/layout/MainLayout";
import SidebarLayout from "../components/layout/SidebarLayout";
import FriendPage from "../features/user/pages/FriendPage";
import ProtectedRoute from "../features/auth/components/ProtectedRoute";
import PublicRoute from "../features/auth/components/PublicRoute";
import FriendList from "../features/user/components/FriendList";
import LoginPage from "../features/auth/pages/LoginPage";
import RegisterPage from "../features/auth/pages/RegisterPage";
import NotificationsPage from "../features/notifications/pages/NotificationsPage";
import ProfilePage from "../features/profile/pages/ProfilePage";
import SettingsPage from "../features/settings/pages/SettingsPage";
import GroupList from "../features/user/components/GroupList";
import GroupInvites from "../features/user/components/GroupInvites";

function AppRoutes() {
    return (
        <Routes>
            <Route path="/" element={<Navigate to="/chat" replace />} />

            <Route element={<PublicRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/chat" element={<MainLayout />} />
                <Route element={<SidebarLayout />}>
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                </Route>

                <Route path="/friends" element={<FriendPage />}>
                    <Route index element={<Navigate to="/friends/list" replace />} />
                    <Route path="list" element={<FriendList />} />
                    <Route path="groups" element={<GroupList />} />
                    <Route path="requests" element={<div style={{ flex: 1, padding: '24px' }}><h2>Friend Invitation</h2></div>} />
                    <Route path="invites" element={<GroupInvites />} />                
                    </Route>
            </Route>

            <Route path="*" element={<Navigate to="/chat" replace />} />
        </Routes>
    );
}

export default AppRoutes;
