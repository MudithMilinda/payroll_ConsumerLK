import { Plus, Download, Upload } from "lucide-react";

const ActionButtons = ({ onAdd, onImport, onExport }) => (
  <div className="flex space-x-2">
    <button onClick={onExport} className="btn-icon"><Download /></button>
    <button onClick={onImport} className="btn-icon"><Upload /></button>
    <button onClick={onAdd} className="btn-icon"><Plus /></button>
  </div>
);

export default ActionButtons;
