import ActionButtons from "./ActionButtons";

const PageHeader = ({ title, onAdd, onImport, onExport }) => (
  <div className="flex justify-between items-center mb-4">
    <h3 className="text-lg font-semibold">{title}</h3>
    <ActionButtons onAdd={onAdd} onImport={onImport} onExport={onExport} />
  </div>
);

export default PageHeader;
