import React, { useState, useEffect, createContext, useContext } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IconSearch, IconX } from "@tabler/icons-react";

// `true` when sidebar should show icons + labels (touch device, or forced)
const SidebarContext = createContext(false);

// Touch devices (mobile/tablet) have no hover, so labels would never show.
// (hover: none) is true on touch-only devices regardless of screen width.
const useIsTouchDevice = () => {
  const [isTouch, setIsTouch] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(hover: none)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(hover: none)");
    const handler = (e) => setIsTouch(e.matches);
    setIsTouch(mql.matches);
    if (mql.addEventListener) {
      mql.addEventListener("change", handler);
      return () => mql.removeEventListener("change", handler);
    }
    mql.addListener(handler);
    return () => mql.removeListener(handler);
  }, []);

  return isTouch;
};

export const Sidebar = ({ children, forceExpanded = false, onExpandedChange }) => {
  const [isHovered, setIsHovered] = useState(false);
  const isTouch = useIsTouchDevice();

  // Desktop: hover expands, mouse-leave collapses (just like the RightSidebar).
  // Touch/mobile: always expanded since there is no hover.
  const expanded = forceExpanded || isTouch || isHovered;

  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  return (
    <SidebarContext.Provider value={expanded}>
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={{ width: expanded ? 260 : 80, transition: "width 0.3s ease-in-out" }}
        className="h-full shrink-0 bg-[#0f172a] text-slate-100 border-r border-slate-800/80 flex flex-col relative z-50"
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
};

export const SidebarBody = ({ children }) => (
  <div className="flex flex-col flex-1 overflow-hidden h-full">
    {children}
  </div>
);

// Modern Search UI
export const SidebarSearch = ({ searchTerm, onSearchChange }) => {
  const isExpanded = useContext(SidebarContext);
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div className="px-3 mb-4 w-full shrink-0">
      <motion.div
        className={`flex items-center gap-2.5 rounded-lg border transition-all duration-300 ${isFocused || searchTerm
          ? "bg-slate-800/90 border-blue-500/60 shadow-sm"
          : isExpanded
            ? "bg-slate-800/60 border-slate-700/70 hover:border-slate-600"
            : "bg-slate-800/40 border-transparent hover:bg-slate-800/80"
          }`}
        animate={{
          justifyContent: isExpanded ? "flex-start" : "center",
          padding: isExpanded ? "7px 11px" : "8px",
        }}
      >
        <IconSearch className={`w-4 h-4 shrink-0 transition-colors ${isFocused ? "text-blue-400" : "text-slate-400"}`} />
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              className="flex-1 flex items-center overflow-hidden"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: "auto", opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <input
                type="text"
                placeholder="Find menu..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                className={`w-full !bg-transparent !border-none !shadow-none !outline-none text-[13px] px-0.5 font-normal placeholder-slate-400 !text-slate-100`}
                style={{ caretColor: "#60a5fa" }}
              />

              {searchTerm && (
                <button
                  onClick={() => onSearchChange("")}
                  className="text-slate-400 hover:text-white transition-colors shrink-0 ml-1"
                >
                  <IconX className="w-4 h-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export const SidebarLink = ({ link, isActive, onClick }) => {
  const isExpanded = useContext(SidebarContext);

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 mx-2.5 rounded-lg text-[13px] font-medium transition-all duration-200 cursor-pointer relative group ${isActive
        ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
        }`}
    >
      <span className={`shrink-0 flex items-center justify-center w-5 h-5 transition-colors ${isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"}`}>
        {link.icon}
      </span>
      <motion.span
        className="whitespace-nowrap overflow-hidden flex flex-col"
        style={{ display: "inline-block", width: isExpanded ? "auto" : "0px" }}
        animate={{ opacity: isExpanded ? 1 : 0, x: isExpanded ? 0 : -10 }}
        transition={{ duration: 0.2 }}
      >
        <span className="leading-tight">{link.label}</span>
        {link.parent && (
          <span className="text-[10px] text-blue-300 font-semibold uppercase tracking-wider mt-0.5 opacity-80">{link.parent}</span>
        )}
      </motion.span>
    </div>
  );
};