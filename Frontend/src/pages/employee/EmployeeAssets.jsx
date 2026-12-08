import React, { useState, useEffect } from "react";
import { Card, CardContent } from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Badge } from "components/ui/Badge";
import { Input } from "components/ui/Input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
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
  Plus,
  RotateCcw,
  RefreshCw,
  Package,
  AlertCircle,
  Clock,
  Edit,
  Search,
  CheckCircle2,
} from "lucide-react";
import axios from "api/axios";
import { toast } from "react-toastify";
import usePermissions from "hooks/usePermissions";

const EmployeeAssets = ({ employeeId }) => {
  const { canCreate, canEdit, canView, canManage, loading: permissionsLoading } = usePermissions();
  const canManageInventory = canManage('inventory');
  const canViewAssignments = canManageInventory && canView('inventory_assignments');
  const canIssueAssets = canManageInventory && canCreate('inventory_assignments') && canView('inventory');
  const canReturnAssets = canManageInventory && canEdit('inventory_return');
  const canReplaceAssets = canManageInventory && canEdit('inventory_replace');
  const [assets, setAssets] = useState([]);
  const [availableAssets, setAvailableAssets] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [returnActionType, setReturnActionType] = useState('return');
  const [selectedReturnAssetId, setSelectedReturnAssetId] = useState("");
  const [returnSearch, setReturnSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // Form states
  const [issueData, setIssueData] = useState({
    issue_date: new Date().toISOString().split('T')[0],
    notes: "",
    assets: []
  });
  const [returnData, setReturnData] = useState({ condition: "Good", notes: "" });

  useEffect(() => {
    if (permissionsLoading) return;

    if (canViewAssignments) fetchEmployeeAssets();
    else {
      setAssets([]);
      setLoading(false);
    }

    if (canIssueAssets) fetchAvailableAssets();
    else setAvailableAssets([]);
    // Permission values are refreshed with the active session; re-fetch when
    // that initial permission load completes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId, permissionsLoading]);

  const fetchEmployeeAssets = async () => {
    try {
      const res = await axios.get(`/assets/employee/${employeeId}`);
      setAssets(res.data);
    } catch (error) {
      console.error("Error fetching assets:", error);
      setAssets([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableAssets = async () => {
    try {
      const res = await axios.get("/assets/available");
      setAvailableAssets(res.data);
    } catch (error) {
      setAvailableAssets([]);
    }
  };

  const handleIssueAsset = async () => {
    if (!canIssueAssets) {
      toast.error("You do not have permission to assign assets.");
      return;
    }

    if (issueData.assets.length === 0) {
      toast.warning("Please select at least one asset");
      return;
    }
    try {
      await axios.post("/assets/assign", {
        employee_id: employeeId,
        issue_date: issueData.issue_date,
        notes: issueData.notes,
        assets: issueData.assets.map(id => ({
          id,
          condition: "Good",
          expected_return_date: null,
          quantity: 1
        }))
      });
      toast.success("Tools issued successfully");
      setShowIssueModal(false);
      setIssueData({ issue_date: new Date().toISOString().split('T')[0], notes: "", assets: [] });
      fetchEmployeeAssets();
      fetchAvailableAssets();
    } catch (error) {
      toast.error("Failed to issue tool");
    }
  };

  const toggleAssetSelection = (id) => {
    setIssueData(prev => ({
      ...prev,
      assets: prev.assets.includes(id)
        ? prev.assets.filter(aId => aId !== id)
        : [...prev.assets, id]
    }));
  };

  const handleReturnAsset = async () => {
    if (returnActionType === 'replace' ? !canReplaceAssets : !canReturnAssets) {
      toast.error(`You do not have permission to ${returnActionType} assets.`);
      return;
    }

    try {
      const finalNote = `[${returnActionType.toUpperCase()}] ${returnData.notes}`.trim();
      await axios.post("/assets/return", {
        assignment_id: selectedAsset.assignment_id,
        asset_id: selectedAsset.asset_id,
        return_date: new Date().toISOString().split('T')[0],
        condition_on_return: returnData.condition,
        deduction_amount: 0,
        notes: finalNote
      });
      toast.success(`Asset successfully ${returnActionType === 'return' ? 'returned' : 'flagged for replacement'}`);
      setShowReturnModal(false);
      fetchEmployeeAssets();
      fetchAvailableAssets();

      if (returnActionType === 'replace') {
        setTimeout(() => setShowIssueModal(true), 500);
      }
    } catch (error) {
      toast.error(`Failed to process ${returnActionType}`);
    }
  };

  const getStatusBadge = (status) => {
    const variants = {
      Assigned: "bg-blue-50 text-blue-700 border-blue-200",
      Returned: "bg-green-50 text-green-700 border-green-200",
      Damaged: "bg-orange-50 text-orange-700 border-orange-200",
      Lost: "bg-red-50 text-red-700 border-red-200"
    };
    return <Badge variant="outline" className={variants[status] || ""}>{status}</Badge>;
  };

  // Shared by the desktop table row and the mobile card
  const openActionModal = (asset, type) => {
    setSelectedAsset(asset);
    setSelectedReturnAssetId(String(asset.id));
    setReturnActionType(type);
    setShowReturnModal(true);
  };

  const renderRowActions = (asset) => (
    <div className="flex justify-end gap-1">
      {canReplaceAssets && (<Button
        variant="ghost"
        size="icon"
        title="Replace Asset"
        className="h-8 w-8 text-indigo-600 hover:bg-indigo-50"
        onClick={() => openActionModal(asset, 'replace')}
      >
        <RefreshCw className="w-4 h-4" />
      </Button>)}
      {canReturnAssets && (<Button
        variant="ghost"
        size="icon"
        title="Return Asset"
        className="h-8 w-8 text-amber-600 hover:bg-amber-50"
        onClick={() => openActionModal(asset, 'return')}
      >
        <RotateCcw className="w-4 h-4" />
      </Button>)}
    </div>
  );

  if (permissionsLoading || !canViewAssignments) return null;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">Assigned Tools & Assets</h3>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {canIssueAssets && (
            <Button onClick={() => setShowIssueModal(true)} size="sm" className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white">
              <Plus className="w-3.5 h-3.5" />
              Issue Tool
            </Button>
          )}
          {canReturnAssets && (<Button
            onClick={() => { setReturnActionType('return'); setSelectedReturnAssetId(""); setShowReturnModal(true); }}
            size="sm"
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Return Asset
          </Button>)}
          {canReplaceAssets && (<Button
            onClick={() => { setReturnActionType('replace'); setSelectedReturnAssetId(""); setShowReturnModal(true); }}
            size="sm"
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Replace Asset
          </Button>)}
        </div>
      </div>

      <Card className="overflow-hidden border-none shadow-md">
        <CardContent className="p-0">
          {/* Mobile: card list */}
          <div className="md:hidden">
            {assets.length > 0 ? (
              <div className="divide-y divide-border/50">
                {assets.map((asset) => (
                  <div key={asset.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium break-words">{asset.item_name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{asset.asset_code}</p>
                      </div>
                      <div className="shrink-0">{getStatusBadge(asset.status)}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{asset.category_name}</span>
                      <span>Issued: {new Date(asset.issue_date).toLocaleDateString()}</span>
                    </div>
                    {renderRowActions(asset)}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10">
                <Package className="w-12 h-12 mx-auto mb-2 text-muted-foreground opacity-20" />
                <p className="text-muted-foreground">No tools assigned to this employee.</p>
              </div>
            )}
          </div>

          {/* Desktop / tablet: table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Asset Name</TableHead>
                  <TableHead>Serial No</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.length > 0 ? (
                  assets.map((asset) => (
                    <TableRow key={asset.id} className="hover:bg-muted/5 transition-colors">
                      <TableCell className="font-medium">{asset.item_name}</TableCell>
                      <TableCell className="font-mono text-xs">{asset.asset_code}</TableCell>
                      <TableCell>{asset.category_name}</TableCell>
                      <TableCell className="text-xs">{new Date(asset.issue_date).toLocaleDateString()}</TableCell>
                      <TableCell>{getStatusBadge(asset.status)}</TableCell>
                      <TableCell className="text-right">
                        {renderRowActions(asset)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12">
                      <Package className="w-12 h-12 mx-auto mb-2 text-muted-foreground opacity-20" />
                      <p className="text-muted-foreground">No tools assigned to this employee.</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Issue Tool Modal */}
      <Dialog open={showIssueModal} onOpenChange={setShowIssueModal}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <Package className="w-5 h-5 text-primary" />
              Issue Tools to Employee
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                  <Clock className="w-3 h-3" /> Issue Date
                </label>
                <Input
                  type="date"
                  className="h-10 border-primary/20"
                  value={issueData.issue_date}
                  onChange={(e) => setIssueData({ ...issueData, issue_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                  <Edit className="w-3 h-3" /> Note
                </label>
                <Input
                  placeholder="Notes..."
                  className="h-10 bg-muted/10 border-primary/20"
                  value={issueData.notes}
                  onChange={(e) => setIssueData({ ...issueData, notes: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
                <label className="text-xs font-bold uppercase text-muted-foreground">Select Available Items ({issueData.assets.length} picked)</label>
                <div className="relative w-full sm:w-40">
                  <Input
                    placeholder="Search..."
                    className="h-7 text-[10px]"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>
              <div className="border rounded-xl max-h-48 overflow-y-auto p-3 bg-muted/10 ring-1 ring-inset ring-slate-200/50">
                <div className="grid grid-cols-1 gap-2">
                  {availableAssets
                    .filter(a => (a.item_name || '').toLowerCase().includes(searchTerm.toLowerCase()) || (a.asset_code || '').toLowerCase().includes(searchTerm.toLowerCase()))
                    .map(asset => {
                      const isSelected = issueData.assets.includes(asset.id);
                      return (
                        <div
                          key={asset.id}
                          onClick={() => toggleAssetSelection(asset.id)}
                          className={`flex items-center justify-between gap-2 p-3 rounded-lg border cursor-pointer transition-all ${isSelected ? 'bg-primary/10 border-primary shadow-sm' : 'bg-white border-slate-200 hover:border-primary/50'
                            }`}
                        >
                          <div className="flex flex-col min-w-0">
                            <span className={`text-sm font-bold break-words ${isSelected ? 'text-primary' : 'text-slate-700'}`}>{asset.item_name}</span>
                            <span className="text-[10px] font-mono text-muted-foreground uppercase">{asset.asset_code}</span>
                          </div>
                          {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0 text-primary" />}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setShowIssueModal(false)}>Cancel</Button>
            <Button onClick={handleIssueAsset} className="w-full sm:w-auto bg-primary text-white px-8 font-semibold">Confirm Issuance</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Return Tool Modal */}
      <Dialog open={showReturnModal} onOpenChange={setShowReturnModal}>
        <DialogContent className="sm:max-w-[450px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
              {returnActionType === 'return' ? (
                <RotateCcw className="w-5 h-5 text-amber-500" />
              ) : (
                <RefreshCw className="w-5 h-5 text-indigo-500" />
              )}
              {returnActionType === 'return' ? 'Return Asset' : 'Replace Asset'}
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Select Assigned Asset</label>
              <Select
                value={selectedReturnAssetId}
                onValueChange={(val) => {
                  setSelectedReturnAssetId(val);
                  setSelectedAsset(assets.find(a => a.id === parseInt(val)));
                }}
              >
                <SelectTrigger className="bg-white border-primary/10">
                  <SelectValue placeholder="Choose an asset to return..." />
                </SelectTrigger>
                <SelectContent>
                  <div className="p-2 sticky top-0 bg-white z-10">
                    <Input
                      placeholder="Search..."
                      value={returnSearch}
                      onChange={(e) => setReturnSearch(e.target.value)}
                      className="h-8 text-xs"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                  {assets
                    .filter(a =>
                      returnSearch === "" ||
                      (a.item_name || '').toLowerCase().includes(returnSearch.toLowerCase()) ||
                      (a.asset_code || '').toLowerCase().includes(returnSearch.toLowerCase())
                    )
                    .map(asset => (
                      <SelectItem key={asset.id} value={String(asset.id)}>
                        <div className="flex flex-col">
                          <span className="font-bold">{asset.item_name} ({asset.asset_code})</span>
                        </div>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {selectedReturnAssetId && (
              <div className="p-4 bg-muted/20 border border-border/50 rounded-lg space-y-3">
                <div className="flex flex-col">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider mb-1">Target Asset Info</p>
                  <span className="font-bold text-slate-800 break-words">{selectedAsset?.item_name}</span>
                  <span className="text-[10px] font-mono text-muted-foreground uppercase">{selectedAsset?.asset_code}</span>
                </div>

                <div className="pt-3 border-t border-border/50">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    You are about to <span className="font-bold text-slate-700">{returnActionType === 'return' ? 'return' : 'replace'}</span> this asset.
                    {returnActionType === 'replace' && ' After confirming, the issuance module will automatically open for the new item.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 pt-2">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Return Condition</label>
                    <Select
                      value={returnData.condition}
                      onValueChange={(val) => setReturnData({ ...returnData, condition: val })}
                    >
                      <SelectTrigger className="bg-white border-primary/10">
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
                  <label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Tracking Notes</label>
                  <Input
                    placeholder="Notes..."
                    value={returnData.notes}
                    onChange={(e) => setReturnData({ ...returnData, notes: e.target.value })}
                    className="bg-white border-primary/10"
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setShowReturnModal(false)} className="w-full sm:w-auto px-6">Cancel</Button>
            <Button
              onClick={handleReturnAsset}
              className={`w-full sm:w-auto font-semibold px-6 shadow-md transition-all hover:scale-105 active:scale-95 ${returnActionType === 'return' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-indigo-500 hover:bg-indigo-600'
                } text-white`}
            >
              Confirm {returnActionType === 'return' ? 'Return' : 'Replacement'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmployeeAssets;