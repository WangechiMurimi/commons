import { Route, Routes } from "react-router";
import { LoginPage } from "@/features/auth/LoginPage";
import { NotesPage } from "@/features/notes/NotesPage";
import { AppShell } from "@/features/shell/AppShell";
import { NotFoundPage } from "./NotFoundPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<NotesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/login" element={<LoginPage />} />
    </Routes>
  );
}
