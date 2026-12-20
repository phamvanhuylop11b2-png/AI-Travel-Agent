import { Outlet } from "react-router-dom";
import { ChatWidgetShell } from "@/components/chat/ChatWidgetShell";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";

export function MainLayout() {
  return (
    <div className="app-shell">
      <Navbar />

      <main className="app-main">
        <div className="app-container">
          <Outlet />
        </div>
      </main>

      <Footer />
      <ChatWidgetShell />
    </div>
  );
}
