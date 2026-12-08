import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { usePageHeader } from "components/AppPageHeader";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Badge } from "components/ui/Badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "components/ui/Tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "components/ui/Dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Plus,
  Search,
  Package,
  Layers,
  UserCheck,
  Filter,
  Monitor,
  MousePointer2,
  Smartphone,
  HardDrive,
  Clock,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Edit,
  Trash2,
  Download,
  Upload, RotateCcw,
  RefreshCw,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import usePermissions from "hooks/usePermissions";

const AssetInventory = () => {
  const { canCreate, canEdit, canDelete, canView, canManage, loading: permissionsLoading } = usePermissions();
  // The user should only see these tabs if they have VIEW permission. 
  // Being able to 'manage' without 'view' should not reveal the tab content.
  const canManageCategories = canView('inventory_categories');
  const canManageInventory = canView('inventory');
  const canManageAssignments = canView('inventory_assignments');
  const canManageReturn = canCreate('inventory_return');
  const canManageReplace = canCreate('inventory_replace');
  const canManageAssignmentWorkspace =
    canManageAssignments || canManageReturn || canManageReplace;
  const [activeTab, setActiveTab] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [departmentSearch, setDepartmentSearch] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [assetPage, setAssetPage] = useState(1);
  const [categoryPage, setCategoryPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [assignmentTypeFilter, setAssignmentTypeFilter] = useState("all");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("all");
  const [assignmentCategoryFilter, setAssignmentCategoryFilter] = useState("all");
  const [assets, setAssets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    returned: 0,
    replaced: 0,
  });
  const [loading, setLoading] = useState(true);

  // Modal states
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editAsset, setEditAsset] = useState({ id: null, asset_code: "", item_name: "", category_id: "", description: "", current_status: "" });
  const [showEditCategoryModal, setShowEditCategoryModal] = useState(false);
  const [showEditAssignmentModal, setShowEditAssignmentModal] = useState(false);
  const [editAssignment, setEditAssignment] = useState({});
  const [editCategory, setEditCategory] = useState({ id: null, category_name: "", description: "" });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState({ type: "", id: null, name: "" });

  const [returnActionType, setReturnActionType] = useState('return'); // 'return' or 'replace'
  const [selectedReturnAssetId, setSelectedReturnAssetId] = useState("");
  const [returnSearch, setReturnSearch] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [returnCondition, setReturnCondition] = useState("Good");
  const [returnQty, setReturnQty] = useState(1);

  // Form states
  const [newAsset, setNewAsset] = useState({ asset_code: "", item_name: "", category_id: "", description: "", qty: 1 });
  const [newCategory, setNewCategory] = useState({ category_name: "", description: "" });
  const [assignmentForm, setAssignmentForm] = useState({
    employee_id: "",
    issue_date: new Date().toISOString().split('T')[0],
    assets: []
  });

  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    if (permissionsLoading) return;
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsLoading]);

  useEffect(() => { setAssetPage(1); }, [searchTerm, selectedCategoryFilter, entriesPerPage]);
  useEffect(() => { setCategoryPage(1); }, [categorySearch, entriesPerPage]);
  useEffect(() => { setHistoryPage(1); }, [assignmentSearch, departmentSearch, assignmentTypeFilter, assignmentCategoryFilter, entriesPerPage]);
  useEffect(() => {
    const permittedTabs = [
      canManageCategories && 'categories',
      canManageInventory && 'inventory',
      canManageAssignmentWorkspace && 'assignments',
    ].filter(Boolean);

    setActiveTab((current) => permittedTabs.includes(current) ? current : (permittedTabs[0] || ''));
  }, [canManageCategories, canManageInventory, canManageAssignmentWorkspace]);

  // FIX: Promise.all was rejecting the whole batch (assets, categories, employees
  // included) whenever a single request failed — e.g. a 403 on /assets/history
  // for a role without `inventory_assignments.view`. Switched to Promise.allSettled
  // so each request is handled independently, and the history call is now skipped
  // entirely (not even fired) when the user lacks permission to view it.
  const fetchData = async () => {
    setLoading(true);
    try {
      const canViewAssets = canView('inventory');
      const canViewCategories = canView('inventory_categories');
      const canViewHistory = canView('inventory_assignments');
      const canViewEmployees = canViewHistory;

      const [assetRes, catRes, empRes, historyRes] = await Promise.allSettled([
        canViewAssets ? axios.get("/assets") : Promise.resolve({ data: [] }),
        canViewCategories ? axios.get("/assets/categories") : Promise.resolve({ data: [] }),
        canViewEmployees ? axios.get("/assets/assignment-employees") : Promise.resolve({ data: [] }),
        canViewHistory ? axios.get("/assets/history") : Promise.resolve({ data: [] })
      ]);

      const unwrap = (result, fallback = []) =>
        result.status === 'fulfilled' ? result.value.data : fallback;

      if (canViewAssets && assetRes.status === 'rejected') {
        console.error("Error fetching assets:", assetRes.reason);
        toast.error("Failed to load assets");
      }
      if (canViewCategories && catRes.status === 'rejected') {
        console.error("Error fetching categories:", catRes.reason);
        toast.error("Failed to load categories");
      }
      if (canViewEmployees && empRes.status === 'rejected') {
        console.error("Error fetching employees:", empRes.reason);
        toast.error("Failed to load employees");
      }
      if (canViewHistory && historyRes.status === 'rejected') {
        console.error("Error fetching history:", historyRes.reason);
        toast.error("Failed to load assignment history");
      }

      const assetData = unwrap(assetRes);
      const catData = unwrap(catRes);
      const empData = unwrap(empRes);
      const historyData = unwrap(historyRes);

      setAssets(assetData);
      setEmployees(empData);

      const assetCategoryMap = {};
      assetData.forEach(a => {
        assetCategoryMap[a.id] = a.CategoryID;
      });

      const processedHistory = historyData.map(h => ({
        ...h,
        CategoryID: h.CategoryID || assetCategoryMap[h.AssetID] || assetCategoryMap[h.asset_id]
      }));

      setHistory(processedHistory);

      const iconMap = {
        "Laptops": <Monitor className="w-5 h-5" />,
        "Monitors": <Layers className="w-5 h-5" />,
        "Mobile": <Smartphone className="w-5 h-5" />,
        "Accessories": <MousePointer2 className="w-5 h-5" />
      };

      const colors = ["bg-indigo-500", "bg-emerald-500", "bg-rose-500", "bg-amber-500"];

      setCategories(catData.map((cat, i) => ({
        id: cat.id,
        name: cat.category_name,
        count: assetData.filter(a => a.category_id === cat.id).length,
        icon: iconMap[cat.category_name] || <Package className="w-5 h-5" />,
        color: colors[i % colors.length]
      })));

      setStats({
        total: assetData.length,
        active: processedHistory.filter(h => !h.return_date).length,
        returned: processedHistory.filter(h => h.return_date && h.note?.includes("[RETURN]")).length,
        replaced: processedHistory.filter(h => h.return_date && h.note?.includes("[REPLACE]")).length
      });
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to sync with inventory database");
    } finally {
      setLoading(false);
    }
  };

  const handleAddAsset = async () => {
    try {
      await axios.post("/assets", newAsset);
      toast.success("Asset added to inventory");
      setShowAssetModal(false);
      setNewAsset({ asset_code: "", item_name: "", category_id: "", description: "", qty: 1 });
      fetchData();
    } catch (error) {
      toast.error("Failed to add asset");
    }
  };

  const openEditModal = (asset) => {
    setEditAsset({
      id: asset.id,
      asset_code: asset.asset_code,
      item_name: asset.item_name,
      category_id: String(asset.category_id),
      description: asset.description || "",
      current_status: asset.status // Ensure this matches the property name from fetchData
    });
    setShowEditModal(true);
  };

  const handleUpdateAssignment = async () => {
    try {
      const payload = {
        issue_date: editAssignment.issue_date,
        return_date: editAssignment.return_date,
        condition_on_return: editAssignment.condition_on_return,
        notes: editAssignment.notes || editAssignment.note // Handle both naming conventions
      };
      await axios.put(`/assets/history/${editAssignment.id}`, payload);
      toast.success("Assignment updated successfully");
      setShowEditAssignmentModal(false);
      fetchData();
    } catch (error) {
      console.error("Update error:", error);
      toast.error("Update failed. Please check field formats.");
    }
  };

  const openEditAssignmentModal = (log) => {
    setEditAssignment(log);
    setShowEditAssignmentModal(true);
  };

  const handleUpdateAsset = async () => {
    if (!editAsset.item_name || !editAsset.asset_code || !editAsset.category_id) {
      toast.warning("Please fill in all required fields");
      return;
    }
    try {
      await axios.put(`/assets/${editAsset.id}`, {
        asset_code: editAsset.asset_code,
        item_name: editAsset.item_name,
        category_id: editAsset.category_id,
        description: editAsset.description,
        current_status: editAsset.current_status
      });
      toast.success("Asset updated successfully");
      setShowEditModal(false);
      fetchData();
    } catch (error) {
      toast.error("Failed to update asset");
    }
  };

  const openEditCategoryModal = (cat) => {
    setEditCategory({ id: cat.id, category_name: cat.name, description: cat.description || "" });
    setShowEditCategoryModal(true);
  };

  const handleUpdateCategory = async () => {
    if (!editCategory.category_name) {
      toast.warning("Category name is required");
      return;
    }
    try {
      await axios.put(`/assets/categories/${editCategory.id}`, {
        category_name: editCategory.category_name,
        description: editCategory.description
      });
      toast.success("Category updated successfully");
      setShowEditCategoryModal(false);
      fetchData();
    } catch (error) {
      toast.error("Failed to update category");
    }
  };

  const openDeleteConfirm = (type, id, name) => {
    setDeleteTarget({ type, id, name });
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    try {
      if (deleteTarget.type === "asset") {
        await axios.delete(`/assets/${deleteTarget.id}`);
        toast.success("Asset deleted successfully");
      } else if (deleteTarget.type === "category") {
        await axios.delete(`/assets/categories/${deleteTarget.id}`);
        toast.success("Category deleted successfully");
      } else if (deleteTarget.type === 'assignment') {
        await axios.delete(`/assets/history/${deleteTarget.id}`);
        toast.success("Assignment history deleted");
      }
      setShowDeleteConfirm(false);
      setDeleteTarget({ type: "", id: null, name: "" });
      fetchData();
    } catch (error) {
      toast.error("Delete failed. Item may have linked records.");
    }
  };

  const handleExportExcel = () => {
    const filteredHistory = history.filter(log =>
      ((log.item_name || '').toLowerCase().includes(assignmentSearch.toLowerCase()) ||
        (log.asset_code || '').toLowerCase().includes(assignmentSearch.toLowerCase()) ||
        (log.employee_name || '').toLowerCase().includes(assignmentSearch.toLowerCase())) &&
      (log.department || '').toLowerCase().includes(departmentSearch.toLowerCase())
    );

    const headers = ["Asset Code", "Item Name", "Employee ID", "Employee Name", "Department", "Issue Date", "Return Date", "Condition", "Notes"];

    const csvData = filteredHistory.map(row => [
      row.asset_code,
      row.item_name,
      row.display_employee_id,
      row.employee_name,
      row.department || "N/A",
      row.issue_date || "",
      row.return_date || "",
      row.condition_on_return || "",
      row.note || ""
    ]);

    const csvContent = [
      headers.join(","),
      ...csvData.map(row => row.map(item => `"${(item || "").toString().replace(/"/g, '""')}"`).join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "Asset_Assignments_Report.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddCategory = async () => {
    try {
      await axios.post("/assets/categories", newCategory);
      toast.success("New category created");
      setShowCategoryModal(false);
      setNewCategory({ category_name: "", description: "" });
      fetchData();
    } catch (error) {
      toast.error("Failed to create category");
    }
  };

  const handleBulkAssign = async () => {
    if (!assignmentForm.employee_id || assignmentForm.assets.length === 0) {
      toast.warning("Please select an employee and at least one asset");
      return;
    }
    try {
      await axios.post("/assets/assign", assignmentForm);
      toast.success("Assets assigned successfully");
      setShowAssignModal(false);
      setAssignmentForm({ employee_id: "", issue_date: new Date().toISOString().split('T')[0], assets: [] });
      fetchData();
    } catch (error) {
      toast.error("Failed to assign assets");
    }
  };

  const toggleAssetSelection = (asset) => {
    const exists = assignmentForm.assets.find(a => a.id === asset.id);
    if (exists) {
      setAssignmentForm({
        ...assignmentForm,
        assets: assignmentForm.assets.filter(a => a.id !== asset.id)
      });
    } else {
      setAssignmentForm({
        ...assignmentForm,
        assets: [...assignmentForm.assets, { id: asset.id, name: asset.item_name, code: asset.asset_code, condition: "Good" }]
      });
    }
  };

  const updateAssetCondition = (id, condition) => {
    setAssignmentForm({
      ...assignmentForm,
      assets: assignmentForm.assets.map(a => a.id === id ? { ...a, condition } : a)
    });
  };

  const getStatusConfig = (status) => {
    switch (status) {
      case "Available":
        return { color: "bg-green-100 text-green-700 border-green-200", icon: <CheckCircle2 className="w-3 h-3" /> };
      case "Assigned":
        return { color: "bg-blue-100 text-blue-700 border-blue-200", icon: <UserCheck className="w-3 h-3" /> };
      case "Repair":
        return { color: "bg-orange-100 text-orange-700 border-orange-200", icon: <Clock className="w-3 h-3" /> };
      case "Damaged":
        return { color: "bg-red-100 text-red-700 border-red-200", icon: <AlertCircle className="w-3 h-3" /> };
      case "Lost":
        return { color: "bg-red-200 text-red-900 border-red-300", icon: <AlertCircle className="w-3 h-3" /> };
      default:
        return { color: "bg-gray-100 text-gray-700 border-gray-200", icon: null };
    }
  };

  // --- Small shared render helpers (used by both the desktop table and the mobile cards) ---
  const getInitials = (name) =>
    `${name?.split(' ')[0]?.[0] || ""}${name?.split(' ')[1]?.[0] || ""}`;

  const renderHistoryStatus = (log) => {
    if (!log.return_date) {
      return <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 font-black text-[10px] uppercase tracking-tighter">Active</Badge>;
    }
    if (log.note?.includes("[REPLACE]")) {
      return <Badge variant="outline" className="bg-indigo-50 text-indigo-600 border-indigo-200 font-black text-[10px] uppercase tracking-tighter">Replaced</Badge>;
    }
    return <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 font-black text-[10px] uppercase tracking-tighter">Returned</Badge>;
  };

  const renderConditionBadge = (log) => (
    <Badge variant="outline" className={
      log.condition_on_return === 'Good' || log.condition_on_return === 'Brand New' ? 'bg-blue-50 text-blue-600 border-blue-200' :
        'bg-rose-50 text-rose-600 border-rose-200'
    }>
      {log.condition_on_return}
    </Badge>
  );

  // --- Pagination computed data ---
  const perPage = parseInt(entriesPerPage);

  const filteredCategories = categories.filter(cat =>
    cat.name.toLowerCase().includes(categorySearch.toLowerCase())
  );
  const categoryTotalPages = Math.max(1, Math.ceil(filteredCategories.length / perPage));
  const paginatedCategories = filteredCategories.slice((categoryPage - 1) * perPage, categoryPage * perPage);

  const filteredAssets = assets.filter(a =>
    ((a.item_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.asset_code || '').toLowerCase().includes(searchTerm.toLowerCase())) &&
    (selectedCategoryFilter === "all" || String(a.category_id) === selectedCategoryFilter)
  );
  const assetTotalPages = Math.max(1, Math.ceil(filteredAssets.length / perPage));
  const paginatedAssets = filteredAssets.slice((assetPage - 1) * perPage, assetPage * perPage);

  const filteredHistory = history
    .filter(log =>
      ((log.item_name || '').toLowerCase().includes(assignmentSearch.toLowerCase()) ||
        (log.asset_code || '').toLowerCase().includes(assignmentSearch.toLowerCase()) ||
        (log.employee_name || '').toLowerCase().includes(assignmentSearch.toLowerCase())) &&
      (log.department || '').toLowerCase().includes(departmentSearch.toLowerCase())
    )
    .filter(log => assignmentCategoryFilter === "all" || String(log.category_id) === assignmentCategoryFilter)
    .filter(log => {
      if (assignmentTypeFilter === "all") return true;
      if (assignmentTypeFilter === "active") return !log.return_date;
      if (assignmentTypeFilter === "return") return log.return_date && log.note?.includes("[RETURN]");
      if (assignmentTypeFilter === "replace") return log.return_date && log.note?.includes("[REPLACE]");
      return true;
    });
  const historyTotalPages = Math.max(1, Math.ceil(filteredHistory.length / perPage));
  const paginatedHistory = filteredHistory.slice((historyPage - 1) * perPage, historyPage * perPage);

  const canCreateCategory = canManageCategories && canCreate("inventory_categories");
  const canCreateAsset = canManageInventory && canCreate("inventory");
  const canCreateAssignment = canManageAssignmentWorkspace && canManageAssignments && canCreate("inventory_assignments");

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          {canCreateCategory && (
            <button
              type="button"
              onClick={() => setShowCategoryModal(true)}
              className="relative inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Create Category</span>
            </button>
          )}
          {canCreateAsset && (
            <button
              type="button"
              onClick={() => {
                if (categories.length === 0) {
                  toast.warning("Please create an Asset Category first!");
                  return;
                }
                setShowAssetModal(true);
              }}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${
                categories.length === 0
                  ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Add Asset</span>
            </button>
          )}
          {canCreateAssignment && (
            <button
              type="button"
              onClick={() => {
                if (assets.length === 0) {
                  toast.warning("Please add an Asset to the inventory first!");
                  return;
                }
                setShowAssignModal(true);
              }}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${
                assets.length === 0
                  ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Assign Employee</span>
            </button>
          )}
        </div>
      ),
    },
    [canCreateCategory, canCreateAsset, canCreateAssignment, categories.length, assets.length]
  );

  return (
    <div className="space-y-5">
      {/* ── Top KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-600 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">Total Assets</p>
            <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">{stats.total}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-emerald-500 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">Active Assigned</p>
            <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">{stats.active}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-violet-600 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">Returned</p>
            <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">{stats.returned}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-5">

          <Tabs value={activeTab} className="w-full" onValueChange={setActiveTab}>
            <div className="flex items-center mb-5 w-full overflow-x-auto no-scrollbar">
              <TabsList className="flex h-auto gap-1">
                {canManageCategories && (
                  <TabsTrigger
                    value="categories"
                    className="shrink-0 flex items-center gap-2 whitespace-nowrap"
                  >
                    <Layers className="w-4 h-4" />
                    Asset Categories
                    <span className="ml-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-semibold">
                      {categories.length}
                    </span>
                  </TabsTrigger>
                )}

                {canManageInventory && (
                  <TabsTrigger
                    value="inventory"
                    className="shrink-0 flex items-center gap-2 whitespace-nowrap"
                  >
                    <Package className="w-4 h-4" />
                    Asset Inventory
                    <span className="ml-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-semibold">
                      {assets.length}
                    </span>
                  </TabsTrigger>
                )}

                {canManageAssignmentWorkspace && (
                  <TabsTrigger
                    value="assignments"
                    className="shrink-0 flex items-center gap-2 whitespace-nowrap"
                  >
                    <UserCheck className="w-4 h-4" />
                    Assign Employees
                    <span className="ml-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-semibold">
                      {history.length}
                    </span>
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            <AnimatePresence mode="wait">
              {canManageInventory && (<TabsContent value="inventory" key="inventory">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4 mb-4">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4 w-full lg:w-auto">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Show:</span>
                      <Select value={entriesPerPage} onValueChange={setEntriesPerPage}>
                        <SelectTrigger className="w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="25">25</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-sm text-muted-foreground">entries</span>
                    </div>
                    {/* Category Filter */}
                    <Select value={selectedCategoryFilter} onValueChange={setSelectedCategoryFilter}>
                      <SelectTrigger className="w-full sm:w-48 border-primary/20">
                        <SelectValue placeholder="All Categories" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {categories.map(cat => (
                          <SelectItem key={cat.id} value={String(cat.id)}>{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="relative w-full lg:w-64">
                    <Search className="absolute w-4 h-4 transform -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search assets..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10"
                    />
                  </div>
                </div>

                {/* Mobile: card list */}
                <div className="space-y-3 md:hidden">
                  {paginatedAssets.map((asset) => {
                    const config = getStatusConfig(asset.status);
                    return (
                      <div key={asset.id} className="rounded-lg border border-border/50 bg-white p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold break-words">{asset.item_name}</p>
                            <p className="font-mono text-xs text-muted-foreground">{asset.asset_code}</p>
                          </div>
                          <span className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border ${config.color}`}>
                            {asset.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="font-normal">{asset.category_name}</Badge>
                          {asset.employee_name ? (
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold uppercase">
                                {getInitials(asset.employee_name)}
                              </div>
                              <span className="text-sm font-medium">{asset.employee_name}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">Unassigned</span>
                          )}
                        </div>
                        {asset.description && (
                          <p className="text-xs text-muted-foreground break-words">{asset.description}</p>
                        )}
                        {asset.note && (
                          <p className="text-xs text-muted-foreground break-words">Note: {asset.note}</p>
                        )}
                        <div className="flex justify-end gap-2">
                          {canEdit('inventory') && (
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:bg-blue-50" onClick={() => openEditModal(asset)}>
                              <Edit className="w-4 h-4" />
                            </Button>
                          )}
                          {canDelete('inventory') && (
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("asset", asset.id, asset.item_name)}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {paginatedAssets.length === 0 && (
                    <p className="py-8 text-sm text-center text-muted-foreground">No assets found.</p>
                  )}
                </div>

                {/* Desktop / tablet: table */}
                <div className="hidden md:block overflow-x-auto rounded-md border border-border/50">
                  <Table>
                    <TableHeader className="bg-muted/70 text-muted-foreground uppercase text-xs">
                      <TableRow>
                        <TableHead className="w-12 px-4 py-3 font-medium text-center">#</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Asset</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Code</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Description</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Category</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Status</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Holder</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Note</TableHead>
                        <TableHead className="px-4 py-3 text-right font-medium">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedAssets
                        .map((asset, index) => {
                          const config = getStatusConfig(asset.status);
                          return (
                            <TableRow key={asset.id} className="border-t last:border-0 hover:bg-muted/10 transition-colors">
                              <TableCell className="px-4 py-3 text-center font-mono text-[10px] text-muted-foreground">{(assetPage - 1) * perPage + index + 1}</TableCell>
                              <TableCell className="px-4 py-3 font-semibold">{asset.item_name}</TableCell>
                              <TableCell className="px-4 py-3 font-mono text-xs">{asset.asset_code}</TableCell>
                              <TableCell className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[150px]">{asset.description || "—"}</TableCell>
                              <TableCell className="px-4 py-3">
                                <Badge variant="secondary" className="font-normal">{asset.category_name}</Badge>
                              </TableCell>
                              <TableCell className="px-4 py-3">
                                <span className={`px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border ${config.color}`}>
                                  {asset.status}
                                </span>
                              </TableCell>
                              <TableCell className="px-4 py-3">
                                {asset.employee_name ? (
                                  <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold uppercase">
                                      {getInitials(asset.employee_name)}
                                    </div>
                                    <span className="text-sm font-medium">{asset.employee_name}</span>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground italic text-xs">Unassigned</span>
                                )}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[150px]">{asset.note || "—"}</TableCell>
                              <TableCell className="px-4 py-3 text-right">
                                <div className="flex justify-end gap-2">
                                  {canEdit('inventory') && (
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:bg-blue-50" onClick={() => openEditModal(asset)}>
                                      <Edit className="w-4 h-4" />
                                    </Button>
                                  )}
                                  {canDelete('inventory') && (
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("asset", asset.id, asset.item_name)}>
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                </div>
                <PaginationBar currentPage={assetPage} totalPages={assetTotalPages} onPageChange={setAssetPage} />
              </TabsContent>)}

              {canManageCategories && (<TabsContent value="categories" key="categories">
                <div className="flex flex-col lg:flex-row lg:items-center justify-end gap-3 lg:gap-4 mb-4">
                  {/* Category Search */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 w-full lg:w-auto">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Show:</span>
                      <Select value={entriesPerPage} onValueChange={setEntriesPerPage}>
                        <SelectTrigger className="w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="25">25</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-sm text-muted-foreground">entries</span>
                    </div>
                    <div className="relative w-full sm:flex-1 lg:w-72 lg:flex-none">
                      <Search className="absolute w-4 h-4 left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search categories..."
                        value={categorySearch}
                        onChange={(e) => setCategorySearch(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>
                </div>

                {/* Mobile: card list */}
                <div className="space-y-3 md:hidden">
                  {paginatedCategories.map((cat) => (
                    <div key={cat.id} className="rounded-lg border border-border/50 bg-white p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-lg shrink-0 ${cat.color} bg-opacity-10`}>
                          <div className={cat.color.replace('bg-', 'text-')}>{cat.icon}</div>
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 break-words">{cat.name}</p>
                          <Badge variant="secondary" className="mt-1 font-bold bg-slate-100 px-3">{cat.count} items</Badge>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {canEdit('inventory_categories') && (
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:bg-blue-50" onClick={() => openEditCategoryModal(cat)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                        )}
                        {canDelete('inventory_categories') && (
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("category", cat.id, cat.name)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {categories.length === 0 && (
                    <p className="py-8 text-sm text-center text-muted-foreground">No categories found. Create one to get started.</p>
                  )}
                </div>

                {/* Desktop / tablet: table */}
                <div className="hidden md:block overflow-x-auto rounded-md border border-border/50 bg-white">
                  <Table>
                    <TableHeader className="bg-muted/70 text-muted-foreground uppercase text-xs">
                      <TableRow>
                        <TableHead className="w-12 px-4 py-3 font-medium text-center">#</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Category Name</TableHead>
                        <TableHead className="px-4 py-3 font-medium text-center">Total Inventory</TableHead>
                        <TableHead className="px-4 py-3 text-right font-medium">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedCategories
                        .map((cat, index) => (
                          <TableRow key={cat.id} className="border-t last:border-0 hover:bg-muted/10 transition-colors">
                            <TableCell className="px-4 py-3 text-center font-mono text-[10px] text-muted-foreground">{(categoryPage - 1) * perPage + index + 1}</TableCell>
                            <TableCell className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${cat.color} bg-opacity-10`}>
                                  <div className={cat.color.replace('bg-', 'text-')}>{cat.icon}</div>
                                </div>
                                <span className="font-semibold text-slate-800">{cat.name}</span>
                              </div>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-center">
                              <Badge variant="secondary" className="font-bold bg-slate-100 px-3">{cat.count}</Badge>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-2">
                                {canEdit('inventory_categories') && (
                                  <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:bg-blue-50" onClick={() => openEditCategoryModal(cat)}>
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                )}
                                {canDelete('inventory_categories') && (
                                  <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("category", cat.id, cat.name)}>
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      {categories.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                            No categories found. Create one to get started.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <PaginationBar currentPage={categoryPage} totalPages={categoryTotalPages} onPageChange={setCategoryPage} />
              </TabsContent>)}

              {canManageAssignmentWorkspace && (<TabsContent value="assignments" key="assignments">
                <div className="flex flex-col gap-4 mb-4">
                  {/* Action buttons: 2-per-row on mobile, inline on larger screens */}
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 w-full">
                    {canManageReturn && (
                      <Button className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white shadow-sm" onClick={() => { setReturnActionType('return'); setShowReturnModal(true); }}>
                        <RotateCcw className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                        Return Asset
                      </Button>
                    )}
                    {canManageReplace && (
                      <Button className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white shadow-sm" onClick={() => { setReturnActionType('replace'); setShowReturnModal(true); }}>
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                        Replace Asset
                      </Button>
                    )}
                    <Button onClick={handleExportExcel} className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white shadow-md transition-all hover:scale-105">
                      <Download className="w-4 h-4 mr-2 shrink-0" />
                      Export to Excel
                    </Button>
                  </div>

                  {/* Filters */}
                  <div className="flex flex-col gap-3 w-full">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Show:</span>
                      <Select value={entriesPerPage} onValueChange={setEntriesPerPage}>
                        <SelectTrigger className="w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="25">25</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-sm text-muted-foreground">entries</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-wrap xl:items-center gap-2 w-full">
                      {/* Assignment Search */}
                      <div className="relative w-full xl:w-64">
                        <Search className="absolute w-4 h-4 left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Search by asset or employee..."
                          value={assignmentSearch}
                          onChange={(e) => setAssignmentSearch(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                      {/* Department Search */}
                      <div className="relative w-full xl:w-64">
                        <Search className="absolute w-4 h-4 left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Search by department..."
                          value={departmentSearch}
                          onChange={(e) => setDepartmentSearch(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                      {/* Status Filter */}
                      <Select value={assignmentTypeFilter} onValueChange={setAssignmentTypeFilter}>
                        <SelectTrigger className="w-full xl:w-40 border-primary/20">
                          <SelectValue placeholder="All Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Assign Item</SelectItem>
                          <SelectItem value="active">Active Only</SelectItem>
                          <SelectItem value="return">Returned Only</SelectItem>
                          <SelectItem value="replace">Replaced Only</SelectItem>
                        </SelectContent>
                      </Select>
                      {/* Category Filter */}
                      <Select value={assignmentCategoryFilter} onValueChange={setAssignmentCategoryFilter}>
                        <SelectTrigger className="w-full xl:w-40 border-primary/20">
                          <SelectValue placeholder="All Categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Categories</SelectItem>
                          {categories.map(cat => (
                            <SelectItem key={cat.id} value={String(cat.id)}>{cat.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Mobile: card list */}
                <div className="space-y-3 md:hidden">
                  {paginatedHistory.map((log) => (
                    <div key={log.id} className="rounded-lg border border-border/50 bg-white p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 break-words">{log.item_name}</p>
                          <p className="text-[10px] font-mono text-muted-foreground uppercase">{log.asset_code}</p>
                        </div>
                        <div className="shrink-0">{renderHistoryStatus(log)}</div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 shrink-0 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold uppercase">
                          {getInitials(log.employee_name)}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-medium truncate">{log.employee_name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">{log.display_employee_id}</span>
                        </div>
                        <Badge variant="outline" className="ml-auto shrink-0 bg-slate-50 text-slate-700">
                          {log.department || "N/A"}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Issue Date</p>
                          <p className="font-mono text-xs text-slate-600">{log.issue_date}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Return Date</p>
                          <p className="font-mono text-xs">
                            {log.return_date || <span className="text-muted-foreground italic text-[10px]">Ongoing</span>}
                          </p>
                        </div>
                      </div>

                      {(log.condition_on_return || log.deduction_amount > 0) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {log.condition_on_return && renderConditionBadge(log)}
                          {log.deduction_amount > 0 && (
                            <span className="text-[10px] font-bold text-rose-600">
                              Penalty: {log.deduction_amount} LKR
                            </span>
                          )}
                        </div>
                      )}

                      {log.note?.replace(/^\[(RETURN|REPLACE)\]\s*/, "") && (
                        <p className="text-xs text-muted-foreground break-words">
                          {log.note.replace(/^\[(RETURN|REPLACE)\]\s*/, "")}
                        </p>
                      )}

                      <div className="flex justify-end gap-1">
                        {canManageAssignments && canEdit('inventory_assignments') && (
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:bg-blue-50" onClick={() => openEditAssignmentModal(log)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                        )}
                        {canManageAssignments && canDelete('inventory_assignments') && (
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("assignment", log.id, `${log.item_name} assignment`)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {history.length === 0 && !loading && (
                    <div className="py-10 text-center">
                      <UserCheck className="w-10 h-10 mx-auto mb-4 text-muted-foreground opacity-30" />
                      <h3 className="text-lg font-medium text-muted-foreground">No Historical Assignments</h3>
                      <p className="text-sm text-muted-foreground/60">Asset allocations will appear here once tools are issued.</p>
                    </div>
                  )}
                </div>

                {/* Desktop / tablet: table */}
                <div className="hidden md:block overflow-x-auto rounded-md border border-border/50 bg-white">
                  <Table>
                    <TableHeader className="bg-muted/70 text-muted-foreground uppercase text-xs">
                      <TableRow>
                        <TableHead className="w-12 px-4 py-3 font-medium text-center">#</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Asset Details</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Employee</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Department</TableHead>
                        <TableHead className="px-4 py-3 font-medium text-center">Status</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Issue Date</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Return Date</TableHead>
                        <TableHead className="px-4 py-3 font-medium text-center">Condition</TableHead>
                        <TableHead className="px-4 py-3 font-medium">Notes</TableHead>
                        <TableHead className="px-4 py-3 text-right font-medium">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedHistory
                        .map((log, index) => (
                          <TableRow key={log.id} className="border-t last:border-0 hover:bg-muted/10 transition-colors">
                            <TableCell className="px-4 py-3 text-center font-mono text-[10px] text-muted-foreground">{(historyPage - 1) * perPage + index + 1}</TableCell>
                            <TableCell className="px-4 py-3">
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-800">{log.item_name}</span>
                                <span className="text-[10px] font-mono text-muted-foreground uppercase">{log.asset_code}</span>
                              </div>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold uppercase">
                                  {getInitials(log.employee_name)}
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium">{log.employee_name}</span>
                                  <span className="text-[10px] font-mono text-muted-foreground">{log.display_employee_id}</span>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-sm font-medium text-slate-700">
                              <Badge variant="outline" className="bg-slate-50 text-slate-700">
                                {log.department || "N/A"}
                              </Badge>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-center">
                              {renderHistoryStatus(log)}
                            </TableCell>
                            <TableCell className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{log.issue_date}</TableCell>
                            <TableCell className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                              {log.return_date || <span className="text-muted-foreground italic text-[10px]">Ongoing</span>}
                            </TableCell>
                            <TableCell className="px-4 py-3 text-center">
                              {log.condition_on_return ? (
                                renderConditionBadge(log)
                              ) : (
                                <span className="text-muted-foreground text-xs italic">—</span>
                              )}
                              {log.deduction_amount > 0 && (
                                <div className="text-[10px] font-bold text-rose-600 mt-1">
                                  Penalty: {log.deduction_amount} LKR
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="px-4 py-3 text-xs text-muted-foreground max-w-[200px]">
                              <div className="line-clamp-2" title={log.note}>{log.note?.replace(/^\[(RETURN|REPLACE)\]\s*/, "") || "—"}</div>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-1">
                                {canManageAssignments && canEdit('inventory_assignments') && (
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-blue-600 hover:bg-blue-50" onClick={() => openEditAssignmentModal(log)}>
                                    <Edit className="w-3 h-3" />
                                  </Button>
                                )}
                                {canManageAssignments && canDelete('inventory_assignments') && (
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600 hover:bg-red-50" onClick={() => openDeleteConfirm("assignment", log.id, `${log.item_name} assignment`)}>
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      {history.length === 0 && !loading && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-12">
                            <UserCheck className="w-10 h-10 mx-auto mb-4 text-muted-foreground opacity-30" />
                            <h3 className="text-lg font-medium text-muted-foreground">No Historical Assignments</h3>
                            <p className="text-sm text-muted-foreground/60">Asset allocations will appear here once tools are issued.</p>
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <PaginationBar currentPage={historyPage} totalPages={historyTotalPages} onPageChange={setHistoryPage} />
              </TabsContent>)}
            </AnimatePresence>
          </Tabs>
        </CardContent>
      </Card>

      {/* Add Asset Modal */}
      <Dialog open={showAssetModal} onOpenChange={setShowAssetModal}>
        <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Asset</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">Asset Name</label>
              <Input value={newAsset.item_name} onChange={(e) => setNewAsset({ ...newAsset, item_name: e.target.value })} placeholder="e.g. MacBook Pro" />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Serial Number / Asset Code</label>
              <Input value={newAsset.asset_code} onChange={(e) => setNewAsset({ ...newAsset, asset_code: e.target.value })} placeholder="e.g. LAP-001" />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Category</label>
              <Select onValueChange={(val) => setNewAsset({ ...newAsset, category_id: val })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Description</label>
              <Input value={newAsset.description} onChange={(e) => setNewAsset({ ...newAsset, description: e.target.value })} placeholder="Optional description" />
            </div>

          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowAssetModal(false)}>Cancel</Button>
            <Button className="w-full sm:w-auto" onClick={handleAddAsset}>Add to Inventory</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Assign Modal */}
      <Dialog open={showAssignModal} onOpenChange={setShowAssignModal}>
        <DialogContent className="sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <UserCheck className="w-6 h-6 text-primary" />
              Assign Tools to Employee
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-4 max-h-[60vh] sm:max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Searchable Employee Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                  <UserCheck className="w-3 h-3" /> Select Employee
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search employee by name or ID..."
                    className="pl-10 h-10 border-primary/20 focus:border-primary"
                    onChange={(e) => {
                      const search = e.target.value.toLowerCase();
                      const found = employees.find(emp =>
                        (emp.name || '').toLowerCase().includes(search) ||
                        (emp.employeeId || '').toLowerCase().includes(search)
                      );
                      if (found) setAssignmentForm({ ...assignmentForm, employee_id: String(found.id) });
                    }}
                  />
                </div>
                <Select
                  value={assignmentForm.employee_id}
                  onValueChange={(val) => setAssignmentForm({ ...assignmentForm, employee_id: val })}
                >
                  <SelectTrigger className="w-full bg-muted/30 border-dashed">
                    <SelectValue placeholder="Confirm selected employee..." />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map(emp => (
                      <SelectItem key={emp.id} value={String(emp.id)}>{emp.name} ({emp.employeeId})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                  <Clock className="w-3 h-3" /> Issue Date
                </label>
                <Input
                  type="date"
                  className="h-10 border-primary/20"
                  value={assignmentForm.issue_date}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, issue_date: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                <Edit className="w-3 h-3" />  Note
              </label>
              <Input
                placeholder="Enter note..."
                className="h-10 bg-muted/10 border-primary/20"
                value={assignmentForm.notes || ""}
                onChange={(e) => setAssignmentForm({ ...assignmentForm, notes: e.target.value })}
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
                <label className="text-xs font-bold uppercase text-muted-foreground">Select Tools ({assignmentForm.assets.length} items picked)</label>
                <div className="relative w-full sm:w-48">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                  <Input
                    placeholder="Filter items..."
                    className="h-7 pl-7 text-[10px]"
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                    }}
                  />
                </div>
              </div>
              <div className="border rounded-xl max-h-48 overflow-y-auto p-3 bg-muted/10 ring-1 ring-inset ring-slate-200/50">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {assets
                    .filter(a => a.status === 'Available' && ((a.item_name || '').toLowerCase().includes(searchTerm.toLowerCase()) || (a.asset_code || '').toLowerCase().includes(searchTerm.toLowerCase())))
                    .map(asset => {
                      const isSelected = assignmentForm.assets.find(a => a.id === asset.id);
                      return (
                        <div
                          key={asset.id}
                          onClick={() => toggleAssetSelection(asset)}
                          className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between group ${isSelected ? 'bg-primary/10 border-primary shadow-sm' : 'bg-white hover:border-primary/50'}`}
                        >
                          <div className="truncate">
                            <p className={`text-xs font-bold truncate transition-colors ${isSelected ? 'text-primary' : 'text-slate-700'}`}>{asset.item_name}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">{asset.asset_code}</p>
                          </div>
                          {isSelected ? <CheckCircle2 className="w-4 h-4 shrink-0 text-primary" /> : <div className="w-4 h-4 shrink-0 rounded-full border border-slate-200 group-hover:border-primary/30" />}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

            {assignmentForm.assets.length > 0 && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div className="flex justify-between items-center border-b pb-2">
                  <label className="text-xs font-black uppercase text-primary tracking-widest">Final Configuration</label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Batch Count:</span>
                    <Badge className="bg-primary text-white font-black px-3">{assignmentForm.assets.length}</Badge>
                  </div>
                </div>
                <div className="space-y-3 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                  {assignmentForm.assets.map(asset => (
                    <div key={asset.id} className="p-4 bg-white rounded-xl border border-slate-100 shadow-sm space-y-4 relative overflow-hidden group">
                      <div className="absolute left-0 top-0 w-1 h-full bg-primary opacity-50" />
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-sm font-black truncate text-slate-800">{asset.name}</p>
                          <p className="text-[10px] text-muted-foreground font-mono bg-muted/50 px-2 py-0.5 rounded-sm inline-block mt-1">{asset.code}</p>
                        </div>
                        <div className="flex items-center gap-3 sm:gap-4">
                          <div className="text-center px-3 border-x border-slate-100">
                            <p className="text-[8px] uppercase font-bold text-muted-foreground mb-1">Qty</p>
                            <Input
                              type="number"
                              min="1"
                              className="w-12 h-7 text-center text-xs font-black p-0 border-primary/30 focus:border-primary"
                              value={asset.quantity || 1}
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 1;
                                setAssignmentForm({
                                  ...assignmentForm,
                                  assets: assignmentForm.assets.map(a => a.id === asset.id ? { ...a, quantity: val } : a)
                                });
                              }}
                            />
                          </div>
                          <div className="space-y-1">
                            <p className="text-[8px] uppercase font-bold text-muted-foreground">Condition</p>
                            <Select
                              defaultValue="Good"
                              onValueChange={(val) => updateAssetCondition(asset.id, val)}
                            >
                              <SelectTrigger className="w-32 h-8 text-xs font-semibold ring-0 border-slate-200 focus:ring-1 focus:ring-primary/20">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Brand New">✨ Brand New</SelectItem>
                                <SelectItem value="Good">👍 Good</SelectItem>
                                <SelectItem value="Slightly Used">🔄 Slightly Used</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="bg-muted/30 -mx-6 -mb-6 p-6 mt-2 border-t gap-2">
            <Button variant="ghost" onClick={() => setShowAssignModal(false)} className="w-full sm:w-auto font-bold">Cancel</Button>
            <Button
              onClick={handleBulkAssign}
              disabled={assignmentForm.assets.length === 0 || !assignmentForm.employee_id}
              className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-white font-black px-8 shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
            >
              Confirm Issuance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Category Modal */}
      <Dialog open={showCategoryModal} onOpenChange={setShowCategoryModal}>
        <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Asset Category</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">Category Name</label>
              <Input value={newCategory.category_name} onChange={(e) => setNewCategory({ ...newCategory, category_name: e.target.value })} placeholder="e.g. Laptops, Monitors" />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Description</label>
              <Input value={newCategory.description} onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })} placeholder="Optional description" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowCategoryModal(false)}>Cancel</Button>
            <Button className="w-full sm:w-auto bg-primary" onClick={handleAddCategory}>Create Category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Return/Replace Global Modal */}
      <Dialog open={showReturnModal} onOpenChange={setShowReturnModal}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {returnActionType === 'return' ? <RotateCcw className="w-5 h-5 text-amber-500" /> : <RefreshCw className="w-5 h-5 text-indigo-500" />}
              {returnActionType === 'return' ? 'Process Asset Return' : 'Replace Assigned Asset'}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Search & Select Assigned Asset</label>
              <Input
                placeholder="Type to filter by asset name, code, or employee..."
                value={returnSearch}
                onChange={(e) => setReturnSearch(e.target.value)}
                className="mb-2 border-primary/20"
              />
              <Select value={selectedReturnAssetId} onValueChange={setSelectedReturnAssetId}>
                <SelectTrigger className="border-primary/20">
                  <SelectValue placeholder="Select an assigned tool to return..." />
                </SelectTrigger>
                <SelectContent>
                  {history
                    .filter(log => !log.return_date)
                    .filter(log =>
                      returnSearch === "" ||
                      (log.item_name || '').toLowerCase().includes(returnSearch.toLowerCase()) ||
                      (log.asset_code || '').toLowerCase().includes(returnSearch.toLowerCase()) ||
                      (log.employee_name && (log.employee_name || '').toLowerCase().includes(returnSearch.toLowerCase()))
                    )
                    .map(log => (
                      <SelectItem key={log.id} value={String(log.id)}>
                        <div className="flex flex-col">
                          <span className="font-bold">{log.item_name} ({log.asset_code}) - Qty: {log.qty || 1}</span>
                          <span className="text-xs text-muted-foreground">Holder: {log.employee_name}</span>
                        </div>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {selectedReturnAssetId && (
              <div className="p-4 bg-muted/20 border rounded-lg space-y-4 mt-2">
                <p className="text-xs text-muted-foreground">
                  You are about to {returnActionType === 'return' ? 'return' : 'replace'} this asset.
                  {returnActionType === 'replace' && ' After confirming, please open the Assign module to issue the new replacement item.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-muted-foreground">Return Condition</label>
                    <Select value={returnCondition} onValueChange={setReturnCondition}>
                      <SelectTrigger className="bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Good">👍 Good Condition</SelectItem>
                        <SelectItem value="Damaged">⚠️ Damaged</SelectItem>
                        <SelectItem value="Lost">🚫 Lost</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Tracking Notes</label>
                  <Input
                    placeholder="Enter any specific details for the audit log..."
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    className="bg-white"
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setShowReturnModal(false)}>Cancel</Button>
            <Button
              className={`w-full sm:w-auto ${returnActionType === 'return' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-indigo-500 hover:bg-indigo-600'}`}
              disabled={!selectedReturnAssetId}
              onClick={async () => {
                const logToReturn = history.find(log => log.id === parseInt(selectedReturnAssetId));
                if (!logToReturn) return;
                try {
                  const finalNote = `[${returnActionType.toUpperCase()}] ${returnNotes}`.trim();
                  await axios.post("/assets/return", {
                    assignment_id: logToReturn.id,
                    asset_id: logToReturn.asset_id,
                    return_date: new Date().toISOString().split('T')[0],
                    condition_on_return: returnCondition,
                    deduction_amount: 0,
                    notes: finalNote
                  });
                  toast.success(`Asset successfully ${returnActionType === 'return' ? 'returned' : 'flagged for replacement'}`);
                  setShowReturnModal(false);
                  setSelectedReturnAssetId("");
                  setReturnSearch("");
                  setReturnNotes("");
                  setReturnCondition("Good");
                  setReturnQty(1);
                  fetchData();
                  if (returnActionType === 'replace') {
                    setTimeout(() => setShowAssignModal(true), 500);
                  }
                } catch (error) {
                  toast.error("Action failed");
                }
              }}
            >
              Confirm {returnActionType === 'return' ? 'Return' : 'Replacement'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Assignment Modal */}
      <Dialog open={showEditAssignmentModal} onOpenChange={setShowEditAssignmentModal}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <Edit className="w-5 h-5 text-blue-600" />
              Edit Assignment Record
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4 max-h-[60vh] sm:max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar">
            <div className="p-3 bg-muted/20 rounded-lg mb-2">
              <p className="text-xs font-bold text-muted-foreground uppercase mb-1">Asset Info</p>
              <p className="text-sm font-black text-slate-800">{editAssignment.item_name} ({editAssignment.asset_code})</p>
              <p className="text-[10px] text-muted-foreground mt-1 tracking-wider uppercase font-bold">Holder: {editAssignment.employee_name}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <label className="text-xs font-bold uppercase text-muted-foreground">Issue Date</label>
                <Input
                  type="date"
                  value={editAssignment.issue_date || ""}
                  onChange={(e) => setEditAssignment({ ...editAssignment, issue_date: e.target.value })}
                  className="border-primary/20"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-xs font-bold uppercase text-muted-foreground">Return Date</label>
                <Input
                  type="date"
                  value={editAssignment.return_date || ""}
                  onChange={(e) => setEditAssignment({ ...editAssignment, return_date: e.target.value })}
                  className="border-primary/20"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <label className="text-xs font-bold uppercase text-muted-foreground">Return Condition</label>
              <Select
                value={editAssignment.condition_on_return || "Good"}
                onValueChange={(val) => setEditAssignment({ ...editAssignment, condition_on_return: val })}
              >
                <SelectTrigger className="border-primary/20">
                  <SelectValue placeholder="Select condition..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Good">👍 Good</SelectItem>
                  <SelectItem value="Damaged">⚠️ Damaged</SelectItem>
                  <SelectItem value="Lost">🚫 Lost</SelectItem>
                  <SelectItem value="Brand New">✨ Brand New</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <label className="text-xs font-bold uppercase text-muted-foreground">Notes</label>
              <Input
                value={editAssignment.notes || editAssignment.note || ""}
                onChange={(e) => setEditAssignment({ ...editAssignment, notes: e.target.value, note: e.target.value })}
                placeholder="Enter notes..."
                className="border-primary/20"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowEditAssignmentModal(false)}>Cancel</Button>
            <Button
              onClick={handleUpdateAssignment}
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 shadow-md"
            >
              Update History
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Asset Modal */}
      <Dialog open={showEditModal} onOpenChange={setShowEditModal}>
        <DialogContent className="sm:max-w-[450px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <Edit className="w-5 h-5 text-blue-600" />
              Edit Asset
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">
                Asset Name <span className="text-red-500">*</span>
              </label>
              <Input
                value={editAsset.item_name}
                onChange={(e) => setEditAsset({ ...editAsset, item_name: e.target.value })}
                placeholder="e.g. MacBook Pro"
                className="border-primary/20 focus:border-primary"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">
                Serial Number / Asset Code <span className="text-red-500">*</span>
              </label>
              <Input
                value={editAsset.asset_code}
                onChange={(e) => setEditAsset({ ...editAsset, asset_code: e.target.value })}
                placeholder="e.g. LAP-001"
                className="border-primary/20 focus:border-primary"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">
                Category <span className="text-red-500">*</span>
              </label>
              <Select
                value={editAsset.category_id}
                onValueChange={(val) => setEditAsset({ ...editAsset, category_id: val })}
              >
                <SelectTrigger className="border-primary/20">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Description</label>
              <Input
                value={editAsset.description}
                onChange={(e) => setEditAsset({ ...editAsset, description: e.target.value })}
                placeholder="Optional description"
                className="border-primary/20 focus:border-primary"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">
                Equipment Status <span className="text-red-500">*</span>
              </label>
              <Select
                value={editAsset.current_status}
                onValueChange={(val) => setEditAsset({ ...editAsset, current_status: val })}
                disabled={editAsset.current_status === 'Assigned'}
              >
                <SelectTrigger className={`border-primary/20 ${editAsset.current_status === 'Assigned' ? 'bg-muted' : ''}`}>
                  <SelectValue placeholder="Select Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Available">🟢 Available</SelectItem>
                  <SelectItem value="Damaged">⚠️ Damaged</SelectItem>
                  <SelectItem value="Repair">🛠️ Repair</SelectItem>
                  <SelectItem value="Lost">🚫 Lost</SelectItem>
                  {editAsset.current_status === 'Assigned' && (
                    <SelectItem value="Assigned">🔵 Assigned (Locked)</SelectItem>
                  )}
                </SelectContent>
              </Select>
              {editAsset.current_status === 'Assigned' && (
                <p className="text-[10px] text-muted-foreground italic">
                  * Item is currently assigned to an employee. Use the "Return" workflow to change this status.
                </p>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowEditModal(false)}>Cancel</Button>
            <Button
              onClick={handleUpdateAsset}
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 shadow-md transition-all hover:scale-105 active:scale-95"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Category Modal */}
      <Dialog open={showEditCategoryModal} onOpenChange={setShowEditCategoryModal}>
        <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <Layers className="w-5 h-5 text-blue-600" />
              Edit Category
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">
                Category Name <span className="text-red-500">*</span>
              </label>
              <Input
                value={editCategory.category_name || ""}
                onChange={(e) => setEditCategory({ ...editCategory, category_name: e.target.value })}
                placeholder="e.g. Laptops, Monitors"
                className="border-primary/20 focus:border-primary"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium">Description</label>
              <Input
                value={editCategory.description || ""}
                onChange={(e) => setEditCategory({ ...editCategory, description: e.target.value })}
                placeholder="Optional description"
                className="border-primary/20 focus:border-primary"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowEditCategoryModal(false)}>Cancel</Button>
            <Button
              onClick={handleUpdateCategory}
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 shadow-md transition-all hover:scale-105 active:scale-95"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="sm:max-w-[400px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl text-red-600">
              <Trash2 className="w-5 h-5" />
              Confirm Delete
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to permanently delete this {deleteTarget.type}?
            </p>
            <div className="p-3 bg-red-50 border border-red-100 rounded-lg">
              <p className="text-sm font-bold text-red-700 break-words">{deleteTarget.name}</p>
              <p className="text-xs text-red-500 mt-1 capitalize">Type: {deleteTarget.type}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              This action cannot be undone. Assets with active assignments cannot be deleted.
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
            <Button
              onClick={handleConfirmDelete}
              className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-semibold px-6 shadow-md"
            >
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ToastContainer position="top-right" autoClose={2000} />
    </div>
  );
};

const QuickStat = ({ title, value, icon, trend }) => (
  <Card className="border-none shadow-md bg-white transition-all hover:shadow-lg">
    <CardContent className="p-3 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
      <div className="p-2 sm:p-4 rounded-xl bg-muted/30 shadow-inner">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[9px] sm:text-[10px] font-bold text-muted-foreground uppercase tracking-wider sm:tracking-widest truncate">{title}</div>
        <div className="text-xl sm:text-2xl font-black text-foreground">{value}</div>
        <div className="text-[9px] font-bold text-muted-foreground mt-0.5 uppercase">{trend}</div>
      </div>
    </CardContent>
  </Card>
);

const PaginationBar = ({ currentPage, totalPages, onPageChange }) => {
  if (totalPages <= 1) return null;
  const getPages = () => {
    const pages = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };
  return (
    <div className="flex flex-col items-center gap-3 mt-4 px-1 sm:flex-row sm:justify-between">
      <p className="text-xs text-muted-foreground whitespace-nowrap">
        Page <span className="font-semibold text-foreground">{currentPage}</span> of <span className="font-semibold text-foreground">{totalPages}</span>
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="h-8 w-8 flex items-center justify-center rounded-md border border-border text-sm disabled:opacity-40 hover:bg-muted transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {getPages().map((page, i) =>
          page === '...' ? (
            <span key={`el-${i}`} className="h-8 w-8 flex items-center justify-center text-xs text-muted-foreground">…</span>
          ) : (
            <button
              key={page}
              onClick={() => onPageChange(page)}
              className={`h-8 w-8 flex items-center justify-center rounded-md border text-sm font-semibold transition-all ${currentPage === page
                ? 'bg-primary text-white border-primary shadow-md scale-105'
                : 'border-border hover:bg-muted hover:border-primary/40'
                }`}
            >
              {page}
            </button>
          )
        )}
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="h-8 w-8 flex items-center justify-center rounded-md border border-border text-sm disabled:opacity-40 hover:bg-muted transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default AssetInventory;
