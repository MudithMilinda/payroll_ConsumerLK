const PageWrapper = ({ title, children, path }) => (
  <div className="p-4">
    <h2 className="text-xl font-bold">{title}</h2>
    <div className="text-sm text-gray-500 mb-4">{path}</div>
    <div className="bg-white p-4 rounded shadow">{children}</div>
  </div>
);
export default PageWrapper;
