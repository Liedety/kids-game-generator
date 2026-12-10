import { Gamepad2 } from "lucide-react";
import { SAMPLE_GAMES } from "@kids-game/shared";

export function App() {
  return (
    <main
      style={{
        fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#FAFAF7",
        color: "#1E293B",
        minHeight: "100vh",
        padding: "24px",
      }}
    >
      <div
        style={{
          maxWidth: "480px",
          margin: "0 auto",
          background: "#FFFFFF",
          border: "2px solid #D8E1EC",
          borderRadius: "20px",
          padding: "20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Gamepad2 size={28} color="#4C97FF" />
          <h1 style={{ margin: 0, fontSize: "20px" }}>Фабрика 2D-игр</h1>
        </div>
        <p style={{ color: "#64748B", fontSize: "14px" }}>
          Монорепозиторий готов. Загружено шаблонов движка: {SAMPLE_GAMES.length}.
        </p>
      </div>
    </main>
  );
}

export default App;
