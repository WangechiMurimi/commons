import { Route, Routes } from "react-router";
import { LoginPage } from "@/features/auth/LoginPage";
import { AddPage } from "@/features/capture/AddPage";
import { NotesPage } from "@/features/notes/NotesPage";
import { RecentlyDeletedPage } from "@/features/recently-deleted/RecentlyDeletedPage";
import { ManageSpacesPage } from "@/features/spaces/ManageSpacesPage";
import { AppShell } from "@/features/shell/AppShell";
import { NotFoundPage } from "./NotFoundPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<NotesPage />} />
        <Route path="/spaces" element={<ManageSpacesPage />} />
        <Route path="/add" element={<AddPage />} />
        <Route path="/deleted" element={<RecentlyDeletedPage />} />
      </Route>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
