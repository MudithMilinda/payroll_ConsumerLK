import React, { useEffect, useReducer, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Copy, FileSpreadsheet, Grip, Layers3, MousePointer2, Plus, Redo2, Save, Settings2, Trash2, Undo2 } from "lucide-react";
import { toast } from "react-toastify";
import axios from "api/axios";
import { DEFAULT_PAYSLIP_DESIGN, FIELD_LABELS, PayslipDesignCanvas, paperDimensions, isPayslipFieldClipped } from "components/PayslipDesignCanvas";
import { resizeField, snapAxis } from "utils/payslipAlignment";
import { NumericProperty } from "components/ui/NumericProperty";
import { defaultTable, TableProperties, EarningsTableProperties, EarningsCellProperties } from "components/PayslipTables";
import { PayslipSheetPrint } from "components/PayslipSheetPrint";
import { sheetLayout, sheetPaperDimensions } from "utils/payslipSheet";
import { createHistory, payslipHistoryReducer } from "utils/payslipHistory";
import { defaultSignatureGap, duplicatePayslipField, preserveSignatureGaps, rebaseFlowForDrag, signatureDragPlacement } from "utils/payslipFlow";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
const copyDefault = () => JSON.parse(JSON.stringify(DEFAULT_PAYSLIP_DESIGN));
const FIELD_GROUPS = [
  { title: "Basics", fields: ["text", "line", "signature", "logo", "companyName", "companyAddress", "table", "earningsTable"] },
  { title: "Employee", fields: ["employeeName", "employeeId", "designation", "period"] },
  { title: "Salary", fields: ["basicSalary", "allowances", "totalAllowances", "grossSalary", "deductions", "totalDeductions", "tax", "netPay"] },
  { title: "Attendance & contributions", fields: ["workedDays", "otDays", "epfEmployer", "etfEmployer"] },
];

export default function PaysheetDesign() {
  const [history, dispatchHistory] = useReducer(payslipHistoryReducer, undefined, () => createHistory(copyDefault()));
  const design = history.present;
  const setDesign = value => dispatchHistory({ type: "change", value });
  const [designs, setDesigns] = useState([]);
  const [designId, setDesignId] = useState(null);
  const designName = history.name;
  const setDesignName = name => dispatchHistory({ type: "rename", name });
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [activating, setActivating] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedTableCell, setSelectedTableCell] = useState(null);
  const [marquee, setMarquee] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [sheetPreviewOpen, setSheetPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [guides, setGuides] = useState({ x: null, y: null });
  const [company, setCompany] = useState(null);
  const [companyLoadError, setCompanyLoadError] = useState(false);
  const [overflowFields, setOverflowFields] = useState([]);
  const dragRef = useRef(null);
  const paperViewportRef = useRef(null);
  const previewRef = useRef(null);
  const autoScrollFrameRef = useRef(null);
  const selected = selectedIds.length > 1 ? null : design.items.find(item => item.id === selectedId);
  const selectOne = id => { setSelectedId(id); setSelectedIds(id ? [id] : []); };
  const customSizeValid = design.paper !== "custom" || [design.paperWidth, design.paperHeight].every(value => value !== "" && value != null && Number.isFinite(Number(value)) && Number(value) >= 30 && Number(value) <= 1000);
  const [paperWidth, paperHeight] = customSizeValid ? paperDimensions(design) : [null, null];
  const isDirty = savedSnapshot !== JSON.stringify({ design, name: designName });
  const activeDesign = designs.find(item => item.active);

  const openDesign = item => {
    const next = item?.design || copyDefault();
    const name = item?.name || "";
    dispatchHistory({ type: "reset", design: next, name }); setDesignId(item?.id ?? null);
    setSavedSnapshot(JSON.stringify({ design: next, name }));
    selectOne(null);
  };

  const switchDesign = item => {
    if (isDirty && !window.confirm("Discard unsaved changes to this design?")) return;
    openDesign(item);
  };

  useEffect(() => {
    let active = true;
    axios.get("/company/payslip-designs").then(({ data }) => {
      if (active) {
        const items = data.designs || [];
        const initial = items.find(item => item.active) || items[0];
        setDesigns(items);
        const next = initial?.design || copyDefault(), name = initial?.name || "";
        dispatchHistory({ type: "reset", design: next, name }); setDesignId(initial?.id ?? null);
        setSavedSnapshot(JSON.stringify({ design: next, name }));
      }
    })
      .catch(() => { if (active) { setLoadError(true); toast.error("Could not load the saved payslip designs."); } })
      .finally(() => { if (active) setLoading(false); });
    axios.get("/company").then(({ data }) => { if (active) setCompany(data.data || {}); })
      .catch(() => { if (active) setCompanyLoadError(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const paper = previewRef.current?.querySelector(".payslip-design-paper");
    if (!paper) { setOverflowFields([]); return; }
    let active = true;
    const checkOverflow = () => {
      if (!active) return;
      const fields = Array.from(paper.querySelectorAll("[data-payslip-field]"))
        .filter(isPayslipFieldClipped)
        .map(node => ({ id: node.dataset.payslipId, label: node.dataset.payslipField }));
      setOverflowFields(current => JSON.stringify(current) === JSON.stringify(fields) ? current : fields);
    };
    checkOverflow();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(checkOverflow) : null;
    if (observer) { observer.observe(paper); paper.querySelectorAll("[data-payslip-field]").forEach(node => observer.observe(node)); }
    if (document.fonts?.ready) document.fonts.ready.then(checkOverflow);
    return () => { active = false; observer?.disconnect(); };
  }, [design, company, customSizeValid]);

  useEffect(() => () => {
    if (autoScrollFrameRef.current != null) cancelAnimationFrame(autoScrollFrameRef.current);
  }, []);

  useEffect(() => {
    const handleHistoryKey = event => {
      if (sheetPreviewOpen || event.isComposing || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")) return;
      const key = event.key.toLowerCase();
      const undo = key === "z" && !event.shiftKey;
      const redo = key === "y" || (key === "z" && event.shiftKey);
      if (!undo && !redo) return;
      event.preventDefault();
      dispatchHistory({ type: undo ? "undo" : "redo" });
    };
    window.addEventListener("keydown", handleHistoryKey);
    return () => window.removeEventListener("keydown", handleHistoryKey);
  }, [sheetPreviewOpen]);

  useEffect(() => {
    if (!selectedId || selectedIds.length > 1) return;
    const handleDeleteKey = event => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target;
      if (target instanceof Element && (target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']") || event.isComposing)) return;
      event.preventDefault();
      setDesign(current => ({ ...current, items: current.items.filter(item => item.id !== selectedId) }));
      selectOne(null);
    };
    window.addEventListener("keydown", handleDeleteKey);
    return () => window.removeEventListener("keydown", handleDeleteKey);
  }, [selectedId, selectedIds.length]);

  const updateItem = (id, changes) => setDesign(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...changes } : item) }));
  const addItem = type => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const height = ["table", "earningsTable"].includes(type) ? 18 : ["allowances", "deductions"].includes(type) ? 14 : type === "logo" ? 10 : type === "signature" ? 8 : type === "line" ? 2 : 4;
    setDesign(current => ({ ...current, items: [...current.items, { id, type, x: 5, y: 5, width: ["table", "earningsTable"].includes(type) ? 90 : type === "logo" ? 15 : type === "signature" ? 30 : 50, height, text: type === "text" ? "New text" : type === "signature" ? "Signature" : ["table", "earningsTable", "allowances", "deductions", "logo", "line", "companyName"].includes(type) ? "" : `${FIELD_LABELS[type]}: `, fontSize: 12, bold: false, border: false, align: "left", ...(type === "line" ? { lineStyle: "solid" } : {}), ...(type === "table" ? { table: defaultTable() } : {}) }] }));
    selectOne(id);
  };
  const duplicateSelected = () => {
    if (!selected) return;
    if (design.items.length >= 100) { toast.error("A design can contain at most 100 fields."); return; }
    const paper = previewRef.current?.querySelector(".payslip-design-paper");
    const bounds = paper?.getBoundingClientRect();
    const nodes = paper ? Array.from(paper.querySelectorAll("[data-payslip-id]")) : [];
    const boxes = design.items.map(item => {
      const node = nodes.find(candidate => candidate.dataset.payslipId === item.id);
      const field = node?.getBoundingClientRect();
      return { id: item.id, visibleTop: field && bounds?.height ? (field.top - bounds.top) / bounds.height * 100 : NaN, visibleHeight: field && bounds?.height ? field.height / bounds.height * 100 : NaN };
    });
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const items = duplicatePayslipField(design.items, selected.id, id, boxes);
    if (!items) return;
    setDesign(current => ({ ...current, items }));
    selectOne(id);
    setGuides({ x: null, y: null });
  };
  const startDrag = (event, element) => {
    if (event.button !== 0) return;
    event.preventDefault();
    setGuides({ x: null, y: null });
    const group = selectedIds.length > 1 && selectedIds.includes(element.id) ? selectedIds : [element.id];
    if (group.length === 1) selectOne(element.id);
    const paper = event.currentTarget.closest(".payslip-design-paper");
    if (!paper) return;
    const rect = paper.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nodes = Array.from(paper.querySelectorAll("[data-payslip-id]"));
    const boxes = design.items.map(item => {
      const node = nodes.find(candidate => candidate.dataset.payslipId === item.id);
      const bounds = node?.getBoundingClientRect();
      return { id: item.id, visibleTop: bounds ? (bounds.top - rect.top) / rect.height * 100 : NaN, visibleHeight: bounds ? bounds.height / rect.height * 100 : NaN, visibleBottom: bounds ? (bounds.bottom - rect.top) / rect.height * 100 : NaN };
    });
    const baseItems = rebaseFlowForDrag(design.items, boxes);
    if (group.length > 1) {
      if (!baseItems) { toast.error("Move fields inside the paper before moving them together."); return; }
      const members = baseItems.filter(item => group.includes(item.id));
      const viewport = paperViewportRef.current;
      dragRef.current = { mode: "group", ids: group, baseItems, rect, startX: event.clientX, startY: event.clientY, startScrollLeft: viewport?.scrollLeft || 0, startScrollTop: viewport?.scrollTop || 0,
        minX: Math.min(...members.map(item => item.x)), maxX: Math.max(...members.map(item => item.x + item.width)),
        minY: Math.min(...members.map(item => item.y)), maxY: Math.max(...members.map(item => item.y + Math.max(item.height, item.flowHeight ?? 0))),
        others: baseItems.filter(item => !group.includes(item.id)) };
      dispatchHistory({ type: "begin" });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const baseElement = baseItems?.find(item => item.id === element.id) || element;
    const fieldNode = nodes.find(node => node.dataset.payslipId === element.id);
    const visibleHeight = (fieldNode || event.currentTarget).getBoundingClientRect().height / rect.height * 100;
    dragRef.current = { id: element.id, startX: event.clientX, startY: event.clientY, startScrollLeft: paperViewportRef.current?.scrollLeft || 0, startScrollTop: paperViewportRef.current?.scrollTop || 0, x: baseElement.x, y: baseElement.y, width: element.width, height: Math.min(visibleHeight, 100), storedHeight: element.height, rect, baseItems, others: (baseItems || design.items).filter(item => item.id !== element.id) };
    if (element.type === "signature") {
      const fieldBounds = (fieldNode || event.currentTarget).getBoundingClientRect();
      dragRef.current.mode = "signatureDrag";
      dragRef.current.y = (fieldBounds.top - rect.top) / rect.height * 100;
      dragRef.current.boxes = (baseItems || design.items).filter(item => item.id !== element.id).map(item => ({ ...item, visibleBottom: boxes.find(box => box.id === item.id)?.visibleBottom ?? item.y + item.height }));
      dragRef.current.element = baseElement;
      dragRef.current.startScrollLeft = paperViewportRef.current?.scrollLeft || 0;
      dragRef.current.startScrollTop = paperViewportRef.current?.scrollTop || 0;
    }
    dispatchHistory({ type: "begin" });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const startSelection = event => {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    event.preventDefault();
    const paper = event.currentTarget;
    const rect = paper.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width * 100;
    const y = (event.clientY - rect.top) / rect.height * 100;
    dragRef.current = { mode: "selection", paper, x, y, currentX: x, currentY: y };
    setMarquee({ left: x, top: y, width: 0, height: 0 });
    paper.setPointerCapture(event.pointerId);
  };
  const startPaperResize = (event, axis) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const paper = event.currentTarget.parentElement.querySelector(".payslip-design-paper");
    const rect = paper.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setGuides({ x: null, y: null });
    const viewport = paperViewportRef.current;
    dragRef.current = { mode: "paper", axis, startX: event.clientX, startY: event.clientY, pointerX: event.clientX, pointerY: event.clientY, startScrollLeft: viewport?.scrollLeft || 0, startScrollTop: viewport?.scrollTop || 0, width: paperWidth, height: paperHeight, pixelsPerMmX: rect.width / paperWidth, pixelsPerMmY: rect.height / paperHeight };
    dispatchHistory({ type: "begin" });
    event.currentTarget.setPointerCapture(event.pointerId);
    const scrollWhileResizing = () => {
      const drag = dragRef.current;
      const area = paperViewportRef.current;
      if (!drag || drag.mode !== "paper" || !area) { autoScrollFrameRef.current = null; return; }
      const bounds = area.getBoundingClientRect();
      const speed = (point, start, end) => point < start + 40 ? -Math.min(14, Math.max(0, (start + 40 - point) / 2)) : point > end - 40 ? Math.min(14, Math.max(0, (point - end + 40) / 2)) : 0;
      const dx = drag.axis === "height" ? 0 : speed(drag.pointerX, bounds.left, bounds.right);
      const dy = drag.axis === "width" ? 0 : speed(drag.pointerY, bounds.top, bounds.bottom);
      const previousLeft = area.scrollLeft;
      const previousTop = area.scrollTop;
      area.scrollLeft += dx;
      area.scrollTop += dy;
      if (previousLeft !== area.scrollLeft || previousTop !== area.scrollTop) updatePaperResize(drag, area);
      autoScrollFrameRef.current = requestAnimationFrame(scrollWhileResizing);
    };
    autoScrollFrameRef.current = requestAnimationFrame(scrollWhileResizing);
  };
  const startFieldResize = (event, element, axis) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setGuides({ x: null, y: null });
    const paperElement = event.currentTarget.closest(".payslip-design-paper");
    const field = Array.from(paperElement.querySelectorAll("[data-payslip-id]")).find(node => node.dataset.payslipId === element.id);
    if (!field) return;
    const paper = paperElement.getBoundingClientRect();
    if (!paper.width || !paper.height) return;
    const viewport = paperViewportRef.current;
    dragRef.current = { mode: "fieldResize", id: element.id, type: element.type, axis, startX: event.clientX, startY: event.clientY, startScrollLeft: viewport?.scrollLeft || 0, startScrollTop: viewport?.scrollTop || 0, x: element.x, y: element.y, width: element.width, height: Math.max(element.height, field.getBoundingClientRect().height / paper.height * 100), paper };
    dispatchHistory({ type: "begin" });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const updatePaperResize = (drag, viewport) => {
    const dimension = value => Math.round(Math.max(30, Math.min(1000, value)) * 10) / 10;
    const changes = {};
    if (drag.axis !== "height") changes.paperWidth = dimension(drag.width + (drag.pointerX - drag.startX + (viewport?.scrollLeft || 0) - drag.startScrollLeft) / drag.pixelsPerMmX);
    if (drag.axis !== "width") changes.paperHeight = dimension(drag.height + (drag.pointerY - drag.startY + (viewport?.scrollTop || 0) - drag.startScrollTop) / drag.pixelsPerMmY);
    setDesign(current => current.paper === "custom" ? { ...current, ...changes } : current);
  };
  const moveDrag = event => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === "selection") {
      const rect = drag.paper.getBoundingClientRect();
      drag.currentX = Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100));
      drag.currentY = Math.max(0, Math.min(100, (event.clientY - rect.top) / rect.height * 100));
      setMarquee({ left: Math.min(drag.x, drag.currentX), top: Math.min(drag.y, drag.currentY), width: Math.abs(drag.currentX - drag.x), height: Math.abs(drag.currentY - drag.y) });
      return;
    }
    if (drag.mode === "group") {
      const viewport = paperViewportRef.current;
      const x = snapAxis(drag.minX + (event.clientX - drag.startX + (viewport?.scrollLeft || 0) - drag.startScrollLeft) / drag.rect.width * 100, drag.maxX - drag.minX, drag.others.map(item => ({ start: item.x, length: item.width })), drag.rect.width, event.altKey);
      const y = snapAxis(drag.minY + (event.clientY - drag.startY + (viewport?.scrollTop || 0) - drag.startScrollTop) / drag.rect.height * 100, drag.maxY - drag.minY, drag.others.map(item => ({ start: item.y, length: item.flowHeight ?? item.height })), drag.rect.height, event.altKey);
      const dx = x.position - drag.minX, dy = y.position - drag.minY;
      setGuides({ x: x.guide, y: y.guide });
      setDesign(current => ({ ...current, items: preserveSignatureGaps(drag.baseItems.map(item => drag.ids.includes(item.id) ? { ...item, x: item.x + dx, y: item.y + dy } : item)) }));
      return;
    }
    if (drag.mode === "paper") {
      drag.pointerX = event.clientX;
      drag.pointerY = event.clientY;
      updatePaperResize(drag, paperViewportRef.current);
      return;
    }
    if (drag.mode === "fieldResize") {
      const viewport = paperViewportRef.current;
      const changes = resizeField(drag, event.clientX, event.clientY, viewport?.scrollLeft || 0, viewport?.scrollTop || 0);
      updateItem(drag.id, drag.type === "table" && changes.height !== undefined ? { ...changes, tableHeightEnabled: true } : changes);
      return;
    }
    if (drag.mode === "signatureDrag") {
      const viewport = paperViewportRef.current;
      const desiredX = drag.x + (event.clientX - drag.startX + (viewport?.scrollLeft || 0) - drag.startScrollLeft) / drag.rect.width * 100;
      const desiredY = drag.y + (event.clientY - drag.startY + (viewport?.scrollTop || 0) - drag.startScrollTop) / drag.rect.height * 100;
      const position = signatureDragPlacement(drag.element, desiredX, desiredY, drag.boxes);
      const changes = { x: Math.round(position.x * 10000) / 10000, y: Math.round(position.y * 10000) / 10000, gapBefore: position.gapBefore == null ? undefined : Math.round(position.gapBefore * 10000) / 10000 };
      if (drag.baseItems) setDesign(current => ({ ...current, items: preserveSignatureGaps(drag.baseItems.map(item => item.id === drag.id ? { ...item, ...changes } : item), drag.id) }));
      else updateItem(drag.id, changes);
      return;
    }
    const viewport = paperViewportRef.current;
    const x = snapAxis(drag.x + (event.clientX - drag.startX + (viewport?.scrollLeft || 0) - drag.startScrollLeft) / drag.rect.width * 100, drag.width, drag.others.map(item => ({ start: item.x, length: item.width })), drag.rect.width, event.altKey);
    const y = snapAxis(drag.y + (event.clientY - drag.startY + (viewport?.scrollTop || 0) - drag.startScrollTop) / drag.rect.height * 100, drag.height, drag.others.map(item => ({ start: item.y, length: item.flowHeight ?? item.height })), drag.rect.height, event.altKey);
    setGuides({ x: x.guide, y: y.guide });
    const changes = { x: Math.round(x.position * 10000) / 10000, y: Math.round(Math.min(y.position, 100 - drag.storedHeight) * 10000) / 10000 };
    if (drag.baseItems) setDesign(current => ({ ...current, items: preserveSignatureGaps(drag.baseItems.map(item => item.id === drag.id ? { ...item, ...changes } : item), drag.id) }));
    else updateItem(drag.id, changes);
  };
  const endDrag = () => {
    const drag = dragRef.current;
    if (drag && drag.mode !== "selection") dispatchHistory({ type: "end" });
    if (drag?.mode === "selection") {
      const rect = drag.paper.getBoundingClientRect();
      const left = Math.min(drag.x, drag.currentX), right = Math.max(drag.x, drag.currentX);
      const top = Math.min(drag.y, drag.currentY), bottom = Math.max(drag.y, drag.currentY);
      const ids = right - left > 0.2 && bottom - top > 0.2 ? Array.from(drag.paper.querySelectorAll("[data-payslip-id]")).filter(node => {
        const box = node.getBoundingClientRect();
        return (box.right - rect.left) / rect.width * 100 >= left && (box.left - rect.left) / rect.width * 100 <= right && (box.bottom - rect.top) / rect.height * 100 >= top && (box.top - rect.top) / rect.height * 100 <= bottom;
      }).map(node => node.dataset.payslipId) : [];
      setSelectedIds(ids); setSelectedId(ids[ids.length - 1] || null); setMarquee(null);
    }
    dragRef.current = null; if (autoScrollFrameRef.current != null) cancelAnimationFrame(autoScrollFrameRef.current); autoScrollFrameRef.current = null; setGuides({ x: null, y: null });
  };
  const setSize = (key, raw) => {
    if (!selected) return;
    const number = Number(raw);
    if (!Number.isFinite(number)) return;
    const min = key === "width" ? 5 : 2;
    const max = 100 - (key === "width" ? selected.x : selected.y);
    updateItem(selected.id, { [key]: Math.max(min, Math.min(max, number)), ...(selected.type === "table" && key === "height" ? { tableHeightEnabled: true } : {}) });
  };
  const setPosition = (key, raw) => {
    if (!selected || !Number.isFinite(Number(raw))) return;
    const max = 100 - (key === "x" ? selected.width : selected.height);
    updateItem(selected.id, { [key]: Math.max(0, Math.min(max, Number(raw))) });
  };
  const save = async () => {
    if (!design.items.length) { toast.error("Add at least one item before saving."); return false; }
    if (!customSizeValid) { toast.error("Custom width and height must be between 30 and 1000 mm."); return false; }
    if (designId !== 0 && !designName.trim()) { toast.error("Enter a name for this design."); return false; }
    if (design.printLayout) {
      const settings = design.printLayout;
      const [sheetWidth, sheetHeight] = sheetPaperDimensions(settings);
      const [slipWidth, slipHeight] = paperDimensions(design);
      if (!sheetLayout(sheetWidth, sheetHeight, settings.columns, settings.rows, slipWidth, slipHeight, settings.margin ?? 0, settings.gap ?? 0).fits) {
        toast.error("The selected number of payslips does not fit on the print sheet at the designed size.");
        return false;
      }
    }
    const savedDesign = design.paper === "custom" ? { ...design, paperWidth: Number(design.paperWidth), paperHeight: Number(design.paperHeight) } : design;
    setSaving(true);
    try {
      const name = designId === 0 ? "Original design" : designName.trim();
      const { data } = await axios.post("/company/payslip-design", { design: savedDesign, designId, name });
      setDesignId(data.id); setDesignName(name); setDesign(savedDesign);
      setSavedSnapshot(JSON.stringify({ design: savedDesign, name }));
      toast.success("Payslip design saved successfully.");
      try {
        const response = await axios.get("/company/payslip-designs");
        setDesigns(response.data.designs || []);
      } catch {
        setLoadError(true);
        toast.error("Design was saved, but the design list could not be refreshed. Reload the page.");
      }
      return true;
    }
    catch (error) { toast.error(error.response?.data?.error || "Could not save payslip design."); return false; }
    finally { setSaving(false); }
  };
  const activate = async () => {
    if (designId == null || isDirty) return;
    setActivating(true);
    try {
      await axios.post(`/company/payslip-designs/${designId}/activate`);
      setDesigns(current => current.map(item => ({ ...item, active: item.id === designId })));
      toast.success("Active payslip design updated.");
    } catch (error) { toast.error(error.response?.data?.error || "Could not activate the design."); }
    finally { setActivating(false); }
  };

  return <div className="space-y-4 bg-slate-50 p-3 pb-8 sm:p-5">
    <header className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 px-5 py-5 text-white shadow-sm sm:px-6"><div className="absolute -right-10 -top-24 h-48 w-48 rounded-full bg-blue-500/20 blur-3xl" /><div className="relative flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-3"><div className="rounded-xl border border-white/10 bg-white/10 p-2.5"><FileSpreadsheet className="h-6 w-6 text-blue-300" /></div><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-300">Administration / Superadmin</p><h1 className="mt-0.5 text-xl font-bold tracking-tight">Paysheet Design</h1><p className="mt-1 text-xs text-slate-300">Create the payslip layout used for employee view and print.</p></div></div><Link to="/license-management" className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/10"><ArrowLeft size={15} />System Setting</Link></div></header>
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <label className="min-w-[180px] flex-1 space-y-1 text-xs font-semibold text-slate-600">Saved designs<select className={inputClass} disabled={loading || loadError || saving || activating} value={designId == null ? "" : String(designId)} onChange={e => switchDesign(designs.find(item => String(item.id) === e.target.value))}><option value="" disabled>New design</option>{designs.map(item => <option key={item.id} value={item.id}>{item.name}{item.active ? " (Active)" : ""}</option>)}</select></label>
      <label className="min-w-[180px] flex-1 space-y-1 text-xs font-semibold text-slate-600">Design name<input className={inputClass} maxLength={120} value={designName} disabled={loading || loadError || designId === 0} placeholder="Enter design name" onChange={e => setDesignName(e.target.value)} /></label>
      <button type="button" onClick={() => switchDesign(null)} disabled={loading || loadError || saving || activating} className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Plus size={15} />New design</button>
      <button type="button" onClick={activate} disabled={loading || loadError || saving || activating || designId == null || isDirty || activeDesign?.id === designId} className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><Check size={15} />{activeDesign?.id === designId && designId != null ? "Active" : activating ? "Activating..." : "Set active"}</button>
      <p className="basis-full text-[11px] text-slate-500">Active: {activeDesign?.name || "System default"}. Save changes before activating another design. Saving the active design updates payslips.</p>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-800">Print sheet layout</p><p className="mt-1 text-xs text-slate-500">{design.printLayout ? `${design.printLayout.paper === "custom" ? `${design.printLayout.width} × ${design.printLayout.height} mm` : design.printLayout.paper} · ${design.printLayout.columns} columns × ${design.printLayout.rows} rows · ${design.printLayout.columns * design.printLayout.rows} slips per sheet` : "Use the payslip paper size for each employee, or configure several slips per sheet."}</p></div>
      <button type="button" disabled={loading || loadError || !customSizeValid} onClick={() => { if (!design.printLayout) setDesign(current => ({ ...current, printLayout: { paper: "A4", orientation: "portrait", width: 210, height: 297, columns: 1, rows: 2 } })); setSheetPreviewOpen(true); }} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-50">Configure & preview</button>
      {design.printLayout && <button type="button" onClick={() => setDesign(current => { const next = { ...current }; delete next.printLayout; return next; })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600">Use one slip per page</button>}
      <p className="basis-full text-[11px] text-slate-400">Save the design to apply this layout to payslip printing.</p>
    </div>
    <div className="grid grid-cols-2 content-start items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
      <label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-600">Paper size<select className={inputClass} value={design.paper} onChange={e => setDesign(current => ({ ...current, paper: e.target.value, paperWidth: current.paperWidth ?? 210, paperHeight: current.paperHeight ?? 297 }))}><option>A4</option><option>A5</option><option value="custom">Custom</option></select></label>
      {design.paper === "custom" ? <><label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-600">Paper width (mm)<input className={inputClass} type="number" min="30" max="1000" step="0.1" value={design.paperWidth ?? ""} onChange={e => setDesign(current => ({ ...current, paperWidth: e.target.value }))} /></label><label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-600">Paper height (mm)<input className={inputClass} type="number" min="30" max="1000" step="0.1" value={design.paperHeight ?? ""} onChange={e => setDesign(current => ({ ...current, paperHeight: e.target.value }))} /></label></> : <label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-600">Orientation<select className={inputClass} value={design.orientation} onChange={e => setDesign(current => ({ ...current, orientation: e.target.value }))}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>}
      <button type="button" onClick={save} disabled={saving || loading || loadError || !customSizeValid} className="col-span-2 inline-flex h-9 items-center justify-center gap-2 justify-self-end rounded-lg bg-blue-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50 xl:col-span-1 xl:col-start-4"><Save size={15} />{saving ? "Saving..." : "Save Design"}</button>
    </div>
    </div>
    {loadError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">Unable to load the saved design. Reload the page to try again before saving.</p>}
    {companyLoadError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Company details could not be loaded. The preview uses sample company data.</p>}
    {overflowFields.length > 0 && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"><p className="font-bold">Some fields are too small for the preview content.</p><p className="mt-1">Select a field below and increase its width or height, or reduce its font size.</p><div className="mt-2 flex flex-wrap gap-2">{overflowFields.map(field => <button type="button" key={field.id} onClick={() => selectOne(field.id)} className="rounded-md border border-red-200 bg-white px-2 py-1 font-semibold hover:bg-red-100">{field.label}</button>)}</div></div>}
    <div className="grid items-start gap-3 xl:grid-cols-[220px_minmax(0,1fr)_240px] 2xl:grid-cols-[240px_minmax(0,1fr)_260px]">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3"><span className="rounded-lg bg-blue-50 p-1.5 text-blue-600"><Layers3 size={16} /></span><div><h2 className="text-sm font-bold text-slate-800">Add fields</h2><p className="text-[11px] text-slate-400">Click an item to add it</p></div></div><div className="max-h-[65vh] space-y-4 overflow-y-auto p-3">{FIELD_GROUPS.map(group => <div key={group.title}><p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{group.title}</p><div className="grid grid-cols-2 gap-1 xl:grid-cols-1">{group.fields.map(type => <button key={type} type="button" onClick={() => addItem(type)} className="group flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"><span>{FIELD_LABELS[type]}</span><Plus size={14} className="shrink-0 text-slate-400 group-hover:text-blue-600" /></button>)}</div></div>)}</div></section>
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3"><div><h2 className="text-sm font-bold text-slate-800">Paper preview</h2><p className="mt-0.5 text-[11px] text-slate-400">Company details and sample employee data · Drag fields to arrange</p></div><div className="flex flex-wrap items-center gap-2"><div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-700"><button type="button" aria-label="Undo" title="Undo (Ctrl/⌘+Z)" onClick={() => dispatchHistory({ type: "undo" })} disabled={loading || saving || activating || !history.past.length || !!history.gesture} className="inline-flex items-center justify-center px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"><Undo2 size={16} /></button><button type="button" aria-label="Redo" title="Redo (Ctrl/⌘+Shift+Z)" onClick={() => dispatchHistory({ type: "redo" })} disabled={loading || saving || activating || !history.future.length || !!history.gesture} className="inline-flex items-center justify-center border-l border-slate-200 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"><Redo2 size={16} /></button></div><div className="inline-flex items-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700" aria-label="Preview zoom"><button type="button" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(value => Math.max(50, value - 10))} className="px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">−</button><button type="button" title="Reset zoom" onClick={() => setZoom(100)} className="min-w-[3.5rem] border-x border-slate-200 px-2 py-1.5 hover:bg-slate-50">{zoom}%</button><button type="button" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(value => Math.min(200, value + 10))} className="px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">+</button></div><span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700" aria-live="polite">{customSizeValid ? `${paperWidth} × ${paperHeight} mm` : "Invalid paper size"}</span></div></div>
        <div ref={paperViewportRef} className="max-h-[70vh] min-h-[420px] overflow-auto bg-slate-100 p-5 sm:p-8" style={{ backgroundImage: "radial-gradient(#cbd5e1 0.8px, transparent 0.8px)", backgroundSize: "18px 18px" }}>
        {!customSizeValid && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">Enter a paper width and height between 30 and 1000 mm to preview.</div>}
        {customSizeValid && <div ref={previewRef} className="flex min-w-max justify-center pb-4 pr-4"><div className="relative inline-block align-top shadow-[0_8px_30px_rgba(15,23,42,0.14)]" style={{ zoom: zoom / 100 }}><PayslipDesignCanvas design={design} company={company || undefined} selectedId={selectedId} selectedIds={selectedIds} selectedTableCell={selectedTableCell} onSelectTableCell={(id, position) => { selectOne(id); setSelectedTableCell({ id, position }); }} onSelect={id => { if (!selectedIds.includes(id)) selectOne(id); }} onDragStart={startDrag} onSelectionStart={startSelection} onResizeStart={selectedIds.length > 1 ? undefined : startFieldResize} marquee={marquee} guides={guides} overflowIds={overflowFields.map(field => field.id)} />
          {design.paper === "custom" && <>
            <button type="button" aria-label="Drag to resize paper width" title="Drag to resize width" onPointerDown={event => startPaperResize(event, "width")} className="absolute right-0 top-1/2 z-30 h-10 w-3 translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none rounded-full border-2 border-white bg-blue-600 shadow-md" />
            <button type="button" aria-label="Drag to resize paper height" title="Drag to resize height" onPointerDown={event => startPaperResize(event, "height")} className="absolute bottom-0 left-1/2 z-30 h-3 w-10 -translate-x-1/2 translate-y-1/2 cursor-ns-resize touch-none rounded-full border-2 border-white bg-blue-600 shadow-md" />
            <button type="button" aria-label="Drag to resize paper width and height" title="Drag to resize width and height" onPointerDown={event => startPaperResize(event, "both")} className="absolute bottom-0 right-0 z-30 h-5 w-5 translate-x-1/2 translate-y-1/2 cursor-nwse-resize touch-none rounded border-2 border-white bg-blue-600 shadow-md" />
          </>}
        </div></div>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><Grip size={13} />Drag fields to move or resize{design.paper === "custom" ? "; blue outer handles resize paper" : ""}</span><span>Red lines show alignment</span><span>Hold Alt to move freely</span></div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3"><span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600"><Settings2 size={16} /></span><div><h2 className="text-sm font-bold text-slate-800">Properties</h2><p className="text-[11px] text-slate-400">Edit the selected field</p></div></div>{selectedIds.length > 1 ? <div className="p-4 text-xs text-slate-600"><p className="font-semibold text-blue-700">{selectedIds.length} fields selected</p><p className="mt-2">Drag any selected field to move them together.</p><button type="button" className="mt-3 text-blue-600 underline" onClick={() => selectOne(null)}>Clear selection</button></div> : selected ? <div className="max-h-[65vh] space-y-4 overflow-y-auto p-4"><div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"><Check size={14} />{FIELD_LABELS[selected.type]}</div>{!["logo", "line", "companyName", "table", "earningsTable"].includes(selected.type) && <label className="block space-y-1.5 text-xs font-semibold text-slate-600">{selected.type === "text" ? "Text" : ["allowances", "deductions"].includes(selected.type) ? "Heading" : "Label"}<input className={inputClass} maxLength={500} value={selected.text} onChange={e => updateItem(selected.id, { text: e.target.value })} /></label>}{selected.type === "table" && <TableProperties key={selected.id} item={selected} selectedPosition={selectedTableCell?.id === selected.id ? selectedTableCell.position : undefined} onSelectPosition={position => setSelectedTableCell({ id: selected.id, position })} update={changes => updateItem(selected.id, changes)} />}{selected.type === "earningsTable" && <div className="space-y-2 text-xs text-slate-600"><p>Rows automatically follow each employee’s earnings and deductions.</p><label className="block space-y-1">Table layout<select className={inputClass} value={selected.tableLayout || "sideBySide"} onChange={e => updateItem(selected.id, { tableLayout: e.target.value })}><option value="sideBySide">Side by side</option><option value="vertical">Earnings above deductions</option></select></label><div className="grid grid-cols-2 gap-2"><label>Border color<input type="color" className={inputClass} value={selected.borderColor || "#aaaaaa"} onChange={e => updateItem(selected.id, { borderColor: e.target.value })} /></label><label>Header color<input type="color" className={inputClass} value={selected.headerColor || "#eeeeee"} onChange={e => updateItem(selected.id, { headerColor: e.target.value })} /></label></div></div>}{selected.type === "earningsTable" && <EarningsCellProperties item={selected} position={selectedTableCell?.id === selected.id ? selectedTableCell.position : null} update={changes => updateItem(selected.id, changes)} />}{selected.type === "earningsTable" && <EarningsTableProperties key={selected.id} item={selected} update={changes => updateItem(selected.id, changes)} />}{selected.type === "signature" && <label className="block space-y-1.5 text-xs font-semibold text-slate-600">Gap above signature (% of page height)<NumericProperty key={`${selected.id}-gap`} min={0} max={100} value={selected.gapBefore ?? defaultSignatureGap(design.items, selected)} onChange={value => updateItem(selected.id, { gapBefore: value })} /><span className="block text-[10px] font-normal leading-4 text-slate-400">Space after the field above. Adjust as needed; the signature follows when content changes.</span></label>}{selected.type === "line" && <fieldset className="space-y-2"><legend className="mb-2 text-xs font-semibold text-slate-600">Line style</legend>{[["solid", "Solid"], ["dotted", "Dotted"], ["double", "Double"]].map(([value, label]) => <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"><input type="radio" name="payslip-line-style" value={value} checked={(selected.lineStyle || "solid") === value} onChange={() => updateItem(selected.id, { lineStyle: value })} className="accent-blue-600" /><span className="w-12">{label}</span><span aria-hidden="true" className="flex-1" style={{ borderTop: value === "double" ? "3px double #334155" : value === "dotted" ? "1px dotted #334155" : "1px solid #334155" }} /></label>)}</fieldset>}<div><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Position & size</p><div className="grid grid-cols-2 gap-2"><label className="space-y-1 text-xs text-slate-600">Left (%)<NumericProperty key={`${selected.id}-x`} min={0} max={100 - selected.width} value={selected.x} onChange={value => setPosition("x", value)} /></label><label className="space-y-1 text-xs text-slate-600">Top (%)<NumericProperty key={`${selected.id}-y`} min={0} max={100 - selected.height} value={selected.y} onChange={value => setPosition("y", value)} /></label><label className="space-y-1 text-xs text-slate-600">Width (%)<NumericProperty key={`${selected.id}-width`} min={5} max={100 - selected.x} value={selected.width} onChange={value => setSize("width", value)} /></label><label className="space-y-1 text-xs text-slate-600">Height (%)<NumericProperty key={`${selected.id}-height`} min={2} max={100 - selected.y} value={selected.height} onChange={value => setSize("height", value)} /></label></div></div><div className="space-y-2 border-t border-slate-100 pt-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Appearance</p><label className="block space-y-2 text-xs text-slate-600"><span className="flex justify-between"><span>Opacity</span><span className="font-semibold">{selected.opacity ?? 100}%</span></span><input type="range" min="0" max="100" step="1" value={selected.opacity ?? 100} onChange={e => updateItem(selected.id, { opacity: Number(e.target.value) })} className="w-full accent-blue-600" /></label><label className="block space-y-1 text-xs text-slate-600">Font size<NumericProperty key={`${selected.id}-font`} min={6} max={36} value={selected.fontSize} onChange={value => updateItem(selected.id, { fontSize: value })} /></label><label className="block space-y-1 text-xs text-slate-600">Alignment<select className={inputClass} value={selected.align} onChange={e => updateItem(selected.id, { align: e.target.value })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label><div className="flex gap-4 pt-1"><label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={selected.bold} onChange={e => updateItem(selected.id, { bold: e.target.checked })} />Bold</label><label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={selected.border} onChange={e => updateItem(selected.id, { border: e.target.checked })} />Border</label></div></div><button type="button" onClick={duplicateSelected} className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"><Copy size={14} />Duplicate field</button><button type="button" className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100" onClick={() => { setDesign(current => ({ ...current, items: current.items.filter(item => item.id !== selected.id) })); selectOne(null); }}><Trash2 size={14} />Remove field</button><p className="text-[10px] text-slate-400">You can also press Delete or Backspace.</p></div> : <div className="flex flex-col items-center px-5 py-10 text-center"><span className="mb-3 rounded-xl bg-slate-50 p-3 text-slate-400"><MousePointer2 size={20} /></span><p className="text-xs font-semibold text-slate-600">No field selected</p><p className="mt-1 text-[11px] leading-5 text-slate-400">Select an item on the paper to edit its properties.</p></div>}</section>
    </div>
    {sheetPreviewOpen && <PayslipSheetPrint designOverride={design} company={company} onLayoutChange={printLayout => setDesign(current => ({ ...current, printLayout }))} onSave={async () => { if (await save()) setSheetPreviewOpen(false); }} saving={saving} designName={designName} onDesignNameChange={designId === 0 ? undefined : setDesignName} onClose={() => setSheetPreviewOpen(false)} />}
  </div>;
}
