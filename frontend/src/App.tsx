import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout.tsx";
import { EngineSandbox } from "./engine/EngineSandbox.tsx";
import { AuthProvider } from "./features/auth/AuthContext.tsx";
import { AuthScreen } from "./features/auth/AuthScreen.tsx";
import { CatalogScreen } from "./features/catalog/CatalogScreen.tsx";
import { CreatorScreen } from "./features/creator/CreatorScreen.tsx";
import { EditorScreen } from "./features/editor/EditorScreen.tsx";
import { PlayScreen } from "./features/editor/PlayScreen.tsx";
import { ProfileScreen } from "./features/profile/ProfileScreen.tsx";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout>
          <Routes>
            <Route path="/" element={<Navigate to="/create" replace />} />
            <Route path="/auth" element={<AuthScreen />} />
            <Route path="/games" element={<CatalogScreen />} />
            <Route path="/create" element={<CreatorScreen />} />
            <Route path="/editor/:id" element={<EditorScreen />} />
            <Route path="/play/:id" element={<PlayScreen />} />
            <Route path="/profile" element={<ProfileScreen />} />
            <Route path="/sandbox" element={<EngineSandbox />} />
            <Route path="*" element={<Navigate to="/create" replace />} />
          </Routes>
        </AppLayout>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
