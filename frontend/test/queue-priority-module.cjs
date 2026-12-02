const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const swc = require("next/dist/build/swc");
const { loadQueueView } = require("./queue-view-module.cjs");
let compiled;
function loadQueuePriority() {
  const filename = path.join(__dirname, "../components/QueuePriorityBadge.js");
  compiled ||= swc.transformSync(fs.readFileSync(filename, "utf8"), {
    filename, jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" }
  }).code;
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props: props || {} });
  vm.runInNewContext(compiled, { module, exports: module.exports, require(name) {
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "../lib/queueView") return loadQueueView();
    throw new Error(`Unexpected priority badge dependency: ${name}`);
  } });
  return module.exports;
}
module.exports = { loadQueuePriority };
