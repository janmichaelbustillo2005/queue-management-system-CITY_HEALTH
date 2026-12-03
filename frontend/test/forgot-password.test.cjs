const { before, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const swc = require("next/dist/build/swc");

let compiled;
before(async () => {
  await swc.loadBindings();
  const filename = path.join(__dirname, "../pages/forgot-password.js");
  compiled = (await swc.transform(fs.readFileSync(filename, "utf8"), {
    filename,
    jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" }
  })).code;
});

const jsx = (type, props) => ({ type, props: props || {} });
const tick = () => new Promise(resolve => setImmediate(resolve));
function nodes(tree, predicate, found = []) {
  if (Array.isArray(tree)) tree.forEach(child => nodes(child, predicate, found));
  else if (tree && typeof tree === "object" && tree.props) {
    if (predicate(tree)) found.push(tree);
    nodes(tree.props.children, predicate, found);
  }
  return found;
}
function text(tree) {
  if (tree == null || typeof tree === "boolean") return "";
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (Array.isArray(tree)) return tree.map(text).join("");
  return text(tree.props?.children);
}

function mount(request) {
  const hooks = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = typeof initial === "function" ? initial() : initial;
      return [hooks[index], next => { hooks[index] = typeof next === "function" ? next(hooks[index]) : next; }];
    },
    useEffect() { cursor++; }
  };
  const css = new Proxy({}, { get: (_target, key) => key === "__esModule" || typeof key === "symbol" ? undefined : key });
  const mod = { exports: {} };
  vm.runInNewContext(compiled, {
    module: mod, exports: mod.exports,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "fragment" };
      if (name === "next/head") return function Head() {};
      if (name === "next/link") return function Link() {};
      if (name === "../styles/login.module.css") return css;
      if (name === "../lib/branding") return { OFFICE_IDENTITY: { fullName: "Cabadbaran City Health Office and Family Planning Center" } };
      if (name === "../lib/api") return { request };
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });
  return {
    hooks,
    render() { cursor = 0; return mod.exports.default(); },
    async submit() {
      const form = nodes(this.render(), node => node.type === "form")[0];
      let prevented = false;
      await form.props.onSubmit({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
    },
    async flush() { await tick(); await tick(); }
  };
}

test("a rejected resend request reports an error and clears the busy state", async () => {
  const calls = [];
  const page = mount(async (url) => {
    calls.push(url);
    if (url === "/auth/recovery/request") return { success: true, challenge_id: "5a3e0902-1b54-4fa3-9a30-b8604b77d9ab", cooldown: 0, message: "Check your email." };
    throw new Error("offline");
  });
  await page.submit();
  page.hooks[9] = 0;
  let resend = nodes(page.render(), node => node.type === "button" && /Resend OTP/u.test(text(node)))[0];
  assert.ok(resend, "resend control appears in the verification step");
  await resend.props.onClick();
  await page.flush();
  const rendered = page.render();
  resend = nodes(rendered, node => node.type === "button" && /Resend OTP/u.test(text(node)))[0];
  assert.equal(page.hooks[8], false, "a failed request must release the busy state");
  assert.equal(text(resend), "Didn't receive the code? Resend OTP");
  assert.match(text(rendered), /Recovery is temporarily unavailable\./u);
  assert.deepEqual(calls, ["/auth/recovery/request", "/auth/recovery/resend"]);
});

test("the challenge ID from the OTP request is retained for OTP verification", async () => {
  const challengeId = "5a3e0902-1b54-4fa3-9a30-b8604b77d9ab";
  const calls = [];
  const page = mount(async (url, options) => {
    const body = JSON.parse(options?.body || "{}");
    calls.push({ url, body });
    if (url === "/auth/recovery/request") return { success: true, challenge_id: challengeId, cooldown: 60, message: "Check your email." };
    if (url === "/auth/recovery/verify") return { success: true, reset_token: "synthetic-reset-grant" };
    throw new Error(`Unexpected request: ${url}`);
  });

  await page.submit();
  assert.equal(page.hooks[2], challengeId);
  assert.equal(page.hooks[9], 60);
  const resend = nodes(page.render(), node => node.type === "button" && /Resend OTP/u.test(text(node)))[0];
  assert.equal(text(resend), "Resend OTP in 60s");

  page.hooks[4] = "123456";
  await page.submit();
  assert.deepEqual(calls, [
    { url: "/auth/recovery/request", body: { email: "" } },
    { url: "/auth/recovery/verify", body: { challenge_id: challengeId, code: "123456" } }
  ]);
  assert.equal(page.hooks[1], "");
  assert.equal(page.hooks[3], "synthetic-reset-grant");
});
