import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { transformWithOxc } from "vite";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const jsxRuntimeUrl = pathToFileURL(require.resolve("react/jsx-runtime")).href;
let sequence = 0;
const commission = {
  id: "commission-a",
  agentId: "agent-a",
  agentName: "Agent A",
  productName: "Basket",
  orderReference: "KB-SYNTHETIC",
  businessName: "Synthetic store",
  quantity: 2,
  kind: "FIXED",
  value: 50,
  basis: 1000,
  originalAmount: 100,
  amount: 100,
  status: "PAYABLE",
  payoutPhone: "+237600000001",
};

async function ledger({
  businessId,
  manage = true,
  language = "en",
  selected = false,
  status = "PAYABLE",
  action = "dispute",
  businessPhone,
  settled,
  contact = false,
} = {}) {
  const row = { ...commission, status, businessPhone, settled };
  const state = [
    "",
    false,
    "commissions",
    0,
    selected ? row : null,
    action,
    "retry-key",
    [],
    null,
    undefined,
    0,
    null,
    contact ? row.id : undefined,
    false,
    "MTN_MOMO",
    row.id,
  ];
  let index = 0;
  const calls = [];
  const component =
    (tag) =>
    ({ children, ...props }) =>
      React.createElement(tag, props, children);
  globalThis.__ledgerMocks = {
    Fragment: React.Fragment,
    useEffect: () => {},
    useState: () => [state[index++], () => {}],
    useApi: () => async () => {},
    UI: {
      Button: component("button"),
      Input: component("input"),
      Label: component("label"),
      Card: component("article"),
      Table: component("table"),
      TableBody: component("tbody"),
      TableRow: component("tr"),
      TableCell: component("td"),
      TableHeader: component("thead"),
      TableHead: component("th"),
      StatusBadge: ({ label }) => React.createElement("span", null, label),
    },
    formatMoney: (value) => value + " FCFA",
    data: {
      ApiError: class extends Error {},
      Feedback: () => null,
      Pager: () => null,
      selectClass: "",
      json: (method, body) => ({ method, body: JSON.stringify(body) }),
      read: async (_api, path, init) => {
        calls.push({ path, ...init });
      },
      useMutation: () => ({ busy: false, revision: 0, run: async (fn) => fn(), refresh() {} }),
      useResource: (path) => (path?.includes("/commissions?") ? { value: [row] } : undefined),
    },
  };
  const source = (await readFile(new URL("./Ledger.tsx", import.meta.url), "utf8"))
    .replace(
      'import DisputeResolution from "./DisputeResolution";',
      "const DisputeResolution = () => null;",
    )
    .replace(
      'import PaymentProofPreview from "./PaymentProofPreview";',
      "const PaymentProofPreview = () => null;",
    )
    .replace('import PayoutEvidence from "./PayoutEvidence";', "const PayoutEvidence = () => null;")
    .replace(
      'import PayoutResponse, { receiptLabel } from "./PayoutResponse";',
      'const PayoutResponse = () => null; const receiptLabel = () => "Awaiting agent confirmation";',
    )
    .replace(
      'import { dueDate, wholeMoney } from "./Settlement";',
      'const dueDate = value => value; const wholeMoney = value => value + " FCFA";',
    )
    .replace(
      /import \{ Fragment, useEffect, useState, type FormEvent \} from "react";/,
      "const { Fragment, useEffect, useState } = globalThis.__ledgerMocks;",
    )
    .replace(
      /import \{ useApi \} from "@\/auth\/api";/,
      "const { useApi } = globalThis.__ledgerMocks;",
    )
    .replace(
      /import \{([^;]*?)\} from "@\/components\/ui\/[^\"]+";/g,
      (_, names) => `const {${names}} = globalThis.__ledgerMocks.UI;`,
    )
    .replace(
      /import \{ formatMoney \} from "@\/lib\/utils";/,
      "const { formatMoney } = globalThis.__ledgerMocks;",
    )
    .replace(
      /import \{([^;]*?)\} from "\.\/data";/,
      (_, names) => `const {${names}} = globalThis.__ledgerMocks.data;`,
    );
  const result = await transformWithOxc(source, "Ledger.tsx", { jsx: { runtime: "automatic" } });
  const code = result.code.replaceAll('"react/jsx-runtime"', JSON.stringify(jsxRuntimeUrl));
  const { default: Ledger } = await import(
    `data:text/javascript;base64,${Buffer.from(code + "\n// " + sequence++).toString("base64")}`
  );
  const tree = Ledger({ businessId, manage, language });
  return { tree, calls, html: renderToStaticMarkup(tree) };
}

function findElement(tree, type) {
  if (!React.isValidElement(tree)) return;
  if (tree.type === type) return tree;
  for (const child of React.Children.toArray(tree.props.children)) {
    const found = findElement(child, type);
    if (found) return found;
  }
}

test("vendors can record a payable commission or report a discrepancy", async () => {
  const { html } = await ledger({ businessId: "store-a" });
  assert.match(html, /Pay agent/);
  assert.match(html, /Report a discrepancy/);
});

test("paid vendor commissions remain disputable without offering another payout", async () => {
  const { html } = await ledger({ businessId: "store-a", status: "PAID" });
  assert.match(html, /Report a discrepancy/);
  assert.doesNotMatch(html, /Pay agent/);
});

test("agents see translated disputes and never receive vendor payout controls", async () => {
  const { html } = await ledger({ language: "fr" });
  assert.match(html, /Signaler un écart/);
  assert.match(html, /À verser/);
  assert.doesNotMatch(html, /Payer l’agent/);
  assert.doesNotMatch(html, /237600000001/);
});

test("read-only and already disputed commissions hide financial actions", async () => {
  for (const props of [{ businessId: "store-a", manage: false }, { status: "DISPUTED" }]) {
    const { html } = await ledger(props);
    assert.doesNotMatch(html, /Report a discrepancy|Pay agent/);
  }
});

test("vendor and agent disputes submit a reason to their scoped endpoint", async () => {
  const OriginalFormData = globalThis.FormData;
  try {
    globalThis.FormData = class {
      get(name) {
        return name === "reason" ? "Transfer amount differs" : null;
      }
    };
    for (const businessId of ["store-a", undefined]) {
      const { tree, calls, html } = await ledger({ businessId, selected: true });
      assert.match(html, /Reason for dispute/);
      assert.doesNotMatch(html, /Amount paid \(FCFA\)/);
      await findElement(tree, "form").props.onSubmit({ preventDefault() {}, currentTarget: {} });
      assert.deepEqual(calls, [
        {
          path:
            (businessId ? "/businesses/store-a" : "/agent") + "/commissions/commission-a/disputes",
          method: "POST",
          body: JSON.stringify({ reason: "Transfer amount differs" }),
        },
      ]);
    }
  } finally {
    globalThis.FormData = OriginalFormData;
  }
});

test("vendor payout keeps its retry key, allocations and external transfer details", async () => {
  const OriginalFormData = globalThis.FormData;
  const values = {
    amount: "100",
    method: "MTN_MOMO",
    reference: null,
    paidOn: "2026-12-13",
  };
  try {
    globalThis.FormData = class {
      get(name) {
        return values[name] ?? null;
      }
    };
    const { tree, calls, html } = await ledger({
      businessId: "store-a",
      selected: true,
      action: "payout",
    });
    assert.match(html, /Amount paid \(FCFA\)/);
    assert.doesNotMatch(html, /Reason for dispute/);
    await findElement(tree, "form").props.onSubmit({ preventDefault() {}, currentTarget: {} });
    assert.deepEqual(calls, [
      {
        path: "/businesses/store-a/payouts",
        method: "POST",
        body: JSON.stringify({
          requestKey: "retry-key",
          agentId: "agent-a",
          commissionIds: ["commission-a"],
          ...values,
        }),
      },
    ]);
  } finally {
    globalThis.FormData = OriginalFormData;
  }
});

test("payable and disputed agent entries expose a copyable business contact", async () => {
  const props = { businessPhone: "+237 600 000 010", contact: true };
  const { html } = await ledger(props);
  assert.match(html, /href="tel:\+237600000010"/);
  assert.match(html, /Copy number/);
  const disputed = await ledger({ ...props, status: "DISPUTED" });
  assert.match(disputed.html, /Contact business about payment/);
  assert.match(disputed.html, /href="tel:/);
  for (const override of [{ status: "PENDING" }, { status: "PAID" }, { businessId: "store-a" }]) {
    const result = await ledger({ ...props, ...override });
    assert.doesNotMatch(result.html, /Call business|Copy number/);
  }
  const missing = await ledger({ contact: true });
  assert.match(missing.html, /no contact number listed/);
});

test("a disputed commission retains its recorded payout marker", async () => {
  const { html } = await ledger({ businessId: "store-a", status: "DISPUTED", settled: true });
  assert.match(html, /Payout recorded/);
  assert.doesNotMatch(html, /Pay agent/);
});
