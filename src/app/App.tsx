import { Outlet, Route, Routes } from "react-router";
import { ForgotPasswordPage } from "@/features/auth/ForgotPasswordPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { SignUpPage } from "@/features/auth/SignUpPage";
import { SaveSheetPage } from "@/features/capture/SaveSheetPage";
import { FeedsPage } from "@/features/feeds/FeedsPage";
import { useFeedsEnabled } from "@/features/feeds/feeds-enabled";
import { SpacePage } from "@/features/deck/SpacePage";
import { InvitePage } from "@/features/sharing/InvitePage";
import { RecentlyDeletedPage } from "@/features/recently-deleted/RecentlyDeletedPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { ShortcutSetupPage } from "@/features/shortcut/ShortcutSetupPage";
import { AppShell, Workspace } from "@/features/shell/AppShell";
import { ManageSpacesPage } from "@/features/spaces/ManageSpacesPage";
import { SpacesHomePage } from "@/features/spaces/SpacesHomePage";
import { SpacesLayout } from "@/features/spaces/SpacesLayout";
import { NotFoundPage } from "./NotFoundPage";

function WorkspaceLayout() {
  return (
    <Workspace>
      <Outlet />
    </Workspace>
  );
}

export function App() {
  const feedsEnabled = useFeedsEnabled();
  return (
    <Routes>
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<SpacesHomePage />} />
          <Route element={<SpacesLayout />}>
            <Route path="/s/:spaceId" element={<SpacePage />} />
            <Route element={<WorkspaceLayout />}>
              <Route path="/let-go" element={<RecentlyDeletedPage />} />
            </Route>
          </Route>
          <Route element={<WorkspaceLayout />}>
            <Route path="/save" element={<SaveSheetPage />} />
            <Route path="/invite/:token" element={<InvitePage />} />
            {feedsEnabled && <Route path="/feeds" element={<FeedsPage />} />}
            <Route path="/spaces" element={<ManageSpacesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/shortcut" element={<ShortcutSetupPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
    </Routes>
  );
}
