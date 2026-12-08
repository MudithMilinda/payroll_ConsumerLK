const path = require("path");

module.exports = {
  mode: "production",
  target: "node",
  optimization: { minimize: false },
  entry: "./src/payslipServerRenderer.js",
  output: { path: path.resolve(__dirname, "../Backend/services/generated"), filename: "payslipRenderer.js", library: { type: "commonjs2" } },
  module: { rules: [{ test: /\.[jt]sx?$/, exclude: /node_modules/, use: { loader: "babel-loader", options: { presets: ["@babel/preset-react"] } } }] },
  resolve: { extensions: [".js", ".jsx"] },
};
