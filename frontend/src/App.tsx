import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout.tsx";
import { AuthProvider } from "./features/auth/AuthContext.tsx";
import { ProgressionProvider } from "./features/progression/ProgressionContext.tsx";
import { AuthScreen } from "./features/auth/AuthScreen.tsx";
import { CatalogScreen } from "./features/catalog/CatalogScreen.tsx";
import { PlayPage } from "./features/catalog/PlayPage.tsx";
import { CreatorScreen } from "./features/creator/CreatorScreen.tsx";
import { EditorScreen } from "./features/editor/EditorScreen.tsx";
import { ProfileScreen } from "./features/profile/ProfileScreen.tsx";
import { PublicProfileScreen } from "./features/profile/PublicProfileScreen.tsx";
import { ThemeProvider } from "./features/theme/ThemeContext.tsx";

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ProgressionProvider>
            <AppLayout>
              <Routes>
                <Route path="/" element={<Navigate to="/create" replace />} />
                <Route path="/auth" element={<AuthScreen />} />
                <Route path="/games" element={<CatalogScreen />} />
                <Route path="/create" element={<CreatorScreen />} />
                <Route path="/editor/:id" element={<EditorScreen />} />
                <Route path="/play/:id" element={<PlayPage />} />
                <Route path="/player/:nickname" element={<PublicProfileScreen />} />
                <Route path="/profile" element={<ProfileScreen />} />
                <Route path="*" element={<Navigate to="/create" replace />} />
              </Routes>
            </AppLayout>
          </ProgressionProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
