import { test } from "node:test";
import assert from "node:assert/strict";
import { deleteAdminUsersIndividually } from "../lib/adminBulkDelete";

const users = [
  { id: "one", name: "First user", email: "first@example.test" },
  { id: "two", name: "Second user", email: "second@example.test" },
  { id: "three", name: "Third user", email: "third@example.test" },
];

test("bulk deletion continues and reports each per-user result", async () => {
  const requests: string[] = [];
  const responses = [
    new Response(null, { status: 200 }),
    new Response(JSON.stringify({ error: "Financial history must be retained." }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    }),
    new Response(null, { status: 200 }),
  ];
  const sendRequest: typeof fetch = async (input) => {
    requests.push(String(input));
    const response = responses.shift();
    if (!response) throw new Error("Unexpected request");
    return response;
  };

  const results = await deleteAdminUsersIndividually(
    users,
    "test-admin-password",
    sendRequest
  );

  assert.deepEqual(
    results.map(({ success, error }) => ({ success, error })),
    [
      { success: true, error: undefined },
      { success: false, error: "Financial history must be retained." },
      { success: true, error: undefined },
    ]
  );
  assert.deepEqual(requests, [
    "/api/admin/users/one",
    "/api/admin/users/two",
    "/api/admin/users/three",
  ]);
});

test("bulk deletion continues after a network failure", async () => {
  let requestCount = 0;
  const sendRequest: typeof fetch = async () => {
    requestCount += 1;
    if (requestCount === 1) throw new Error("network unavailable");
    return new Response(null, { status: 200 });
  };

  const results = await deleteAdminUsersIndividually(
    users.slice(0, 2),
    "test-admin-password",
    sendRequest
  );

  assert.equal(results[0].success, false);
  assert.equal(
    results[0].error,
    "Could not reach the server. Check your connection and retry."
  );
  assert.equal(results[1].success, true);
  assert.equal(requestCount, 2);
});
