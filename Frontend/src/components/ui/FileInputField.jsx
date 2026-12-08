import React from "react";

const FileInputField = ({ label, id = "fileInput" }) => (
  <div className="mb-4">
    <label
      htmlFor={id}
      className="block text-sm font-bold text-gray-700 mb-2"
    >
      {label}
    </label>
    <input
      type="file"
      id={id}
      className="block w-full text-sm text-gray-900
        file:mr-4 file:py-2 file:px-4
        file:rounded-md file:border-0
        file:text-sm file:font-medium
        file:bg-blue-100 file:text-blue-800
        hover:file:bg-blue-200"
    />
  </div>
);

export default FileInputField;
