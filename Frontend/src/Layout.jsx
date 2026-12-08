import { Outlet, useLocation } from "react-router-dom";
import { SidebarDemo } from "./components/Sidebardemo";
import { Navbar } from "components/Navigation";
import { AppPageHeader, PageHeaderProvider } from "components/AppPageHeader";
import { useEffect, useRef, useState } from "react";
import { IconX } from "@tabler/icons-react";

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mainRef = useRef(null);
  const { pathname } = useLocation();

  // Always scroll the main content area back to the top when navigating to a new page/report
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [pathname]);

  // Close the drawer with the Escape key
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  return (
    <div className="h-screen flex overflow-hidden relative">
      {/* Sidebar — full height from top to bottom */}
      <aside
        className={`absolute z-40 top-0 left-0 h-full max-w-[100vw] overflow-x-hidden overflow-y-hidden lg:max-w-none lg:overflow-visible lg:relative lg:translate-x-0 transform transition-transform duration-300 ease-in-out bg-[#0f172a]
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Close button inside the sidebar (top-right of the 260px sidebar), small screens only */}
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
          className="lg:hidden absolute top-3 left-[216px] z-[60] h-9 w-9 flex items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 active:scale-95 transition"
        >
          <IconX className="w-5 h-5" />
        </button>

        <SidebarDemo onLinkClick={() => setSidebarOpen(false)} />
      </aside>

      {/* Overlay for small screens */}
      {sidebarOpen && (
        <div
          className="absolute inset-0 bg-black opacity-30 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        ></div>
      )}

      {/* Right column: Navbar + Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Menu button lives in the Navbar (below lg). It only opens the drawer and hides while it is open */}
        <Navbar
          menuOpen={sidebarOpen}
          onMenuClick={() => setSidebarOpen(true)}
        />

        {/* Main Content */}
        <main ref={mainRef} className="flex-1 min-w-0 overflow-auto bg-[#f8fafc] p-3 sm:p-5">
          <PageHeaderProvider>
            <AppPageHeader />
            <Outlet />
          </PageHeaderProvider>
        </main>
      </div>
    </div>
  );
}