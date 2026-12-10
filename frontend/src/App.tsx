import { EngineSandbox } from "./engine/EngineSandbox.tsx";

export function App() {
  return (
    <main
      style={{
        fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#FAFAF7",
        color: "#1E293B",
        minHeight: "100vh",
        padding: "16px",
      }}
    >
      <div style={{ maxWidth: "700px", margin: "0 auto" }}>
        <EngineSandbox />
      </div>
    </main>
  );
}

export default App;
