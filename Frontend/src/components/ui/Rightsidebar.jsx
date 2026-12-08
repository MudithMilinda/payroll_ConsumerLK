import React, { useState, useEffect, createContext, useContext } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IconX, IconChevronLeft } from "@tabler/icons-react";
import { Link } from "react-router-dom";

// Touch devices (mobile/tablet) have no hover — same pattern as ui/Sidebar.jsx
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

// `true` when the right panel should show icons + labels
const RightSidebarContext = createContext(false);

// ✅ Main RightSidebar container
export const RightSidebar = ({ items, onClose, activeSubItem, onSubItemClick, roomy = false }) => {
  const [isHovered, setIsHovered] = useState(false);
  const isTouch = useIsTouchDevice();

  // Mobile/touch: always expanded (unchanged behaviour).
  // Desktop: collapsed (icon-only) by default, expands on hover.
  const expanded = isTouch || isHovered;

  return (
    <RightSidebarContext.Provider value={expanded}>
      {/*
        Width is set via a plain inline `style` (not framer-motion's
        `animate`) so it's applied in the same render/commit as everything
        else — this is what was causing the panel to flash to full/auto
        width for a frame before settling to 280px/72px. `shrink-0` stops a
        flex parent from ever compressing or stretching it either.
      */}
      <motion.div
        initial={{ x: 100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 100, opacity: 0 }}
        onHoverStart={() => setIsHovered(true)}
        onHoverEnd={() => setIsHovered(false)}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        style={{ width: expanded ? (isTouch ? "100%" : 280) : 72, transition: "width 0.3s ease-in-out" }}
        className="h-full shrink-0 bg-[#111827] text-slate-100 overflow-hidden border-l border-slate-800/80 absolute inset-y-0 left-0 z-[60] md:relative no-scrollbar"
      >
        <RightSidebarBody
          items={items}
          onClose={onClose}
          activeSubItem={activeSubItem}
          onSubItemClick={onSubItemClick}
          roomy={roomy}
        />
      </motion.div>
    </RightSidebarContext.Provider>
  );
};

// ✅ Body with close button and menu items
export const RightSidebarBody = ({ items, onClose, activeSubItem, onSubItemClick, roomy }) => {
  const expanded = useContext(RightSidebarContext);

  return (
    <div className="flex flex-col h-full p-3 no-scrollbar" style={{ overflowY: 'auto', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
      {/* Top action area: Back on mobile (left), Close on desktop (right) */}
      <div className="flex justify-between items-center mb-3">
        <button
          onClick={onClose}
          className="text-gray-300 hover:text-white transition-colors flex items-center gap-1 md:hidden"
        >
          <IconChevronLeft className="h-5 w-5" strokeWidth={3} />
          <span className="text-sm font-medium">Back</span>
        </button>

        <button
          onClick={onClose}
          className="text-gray-300 hover:text-white transition-colors hidden md:block ml-auto"
        >
          <IconX className="h-5 w-5" strokeWidth={3} />
        </button>
      </div>

      {/* Header */}
      <div className="mb-4">
        <motion.h3
          className="text-sm font-semibold text-blue-300 whitespace-nowrap overflow-hidden"
          style={{ display: "inline-block", width: expanded ? "auto" : "0px" }}
          animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -10 }}
          transition={{ duration: 0.2 }}
        >
        </motion.h3>
      </div>

      {/* Sub menu items */}
      <div className={`flex flex-col overflow-y-auto no-scrollbar ${roomy ? "gap-4" : "gap-2.5"}`}>
        {items?.map((item, index) => (
          <RightSidebarLink
            key={index}
            link={item}
            isActive={activeSubItem === item.label}
            onClick={() => onSubItemClick?.(item)}
            roomy={roomy}
          />
        ))}
      </div>
    </div>
  );
};

// ✅ Submenu Link with real navigation
export const RightSidebarLink = ({ link, isActive, onClick, roomy = false }) => {
  const expanded = useContext(RightSidebarContext);
  const activeClass = isActive
    ? "bg-blue-600 text-white font-medium shadow-md shadow-blue-600/25"
    : "text-slate-300 hover:bg-slate-800/80 hover:text-white";

  return (
    <Link
      to={link.href || "#"}
      onClick={onClick}
      className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors overflow-hidden ${expanded ? "" : "justify-center"} ${activeClass}`}
    >
      <div className="shrink-0">{link.icon}</div>
      <AnimatePresence>
        {expanded && (
          <motion.span
            className="whitespace-nowrap overflow-hidden leading-snug"
            initial={{ opacity: 0, x: -10, width: 0 }}
            animate={{ opacity: 1, x: 0, width: "auto" }}
            exit={{ opacity: 0, x: -10, width: 0 }}
            transition={{ duration: 0.2 }}
          >
            {link.label}
          </motion.span>
        )}
      </AnimatePresence>
    </Link>
  );
};