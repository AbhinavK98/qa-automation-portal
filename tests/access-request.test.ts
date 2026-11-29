import assert from "node:assert/strict";
import test from "node:test";
import { setStoreForTests, tables } from "../src/server/db/index.js";
import { MemoryStore } from "../src/server/db/store.js";
import {
  approveAccessRequest,
  listAccessRequests,
  putAccessRequest,
} from "../src/server/db/users.js";
import {
  renderAccessApprovedEmail,
  renderAccessRequestEmail,
} from "../src/server/email/mailer.js";

test("stores access requests in dedicated access_requests table and approves them", async () => {
  const store = new MemoryStore();
  setStoreForTests(store);

  const saved = await putAccessRequest({
    requestType: "PROJECT",
    targetProject: "qa-web",
    forSelf: true,
    name: "Jane Tester",
    email: "jane@example.com",
    reason: "Need Playwright CI access",
  });

  const storedDoc = await store.get(tables().accessRequests, `ACCESS_REQUEST#${saved.requestId}`, "META");
  assert.ok(storedDoc, "Access request must be stored in access_requests table");
  assert.equal(storedDoc.email, "jane@example.com");
  assert.equal(storedDoc.status, "PENDING");

  const list = await listAccessRequests();
  assert.equal(list.length, 1);
  assert.equal(list[0].requestId, saved.requestId);

  const approved = await approveAccessRequest(saved.requestId);
  assert.ok(approved);
  assert.equal(approved.user.email, "jane@example.com");
  assert.equal(approved.request.status, "APPROVED");

  const updatedDoc = await store.get(tables().accessRequests, `ACCESS_REQUEST#${saved.requestId}`, "META");
  assert.equal(updatedDoc?.status, "APPROVED");
});

test("renders access request and approval email templates", () => {
  const reqMail = renderAccessRequestEmail({
    requestId: "req_123",
    name: "Jane <Tester>",
    email: "jane@example.com",
    requestType: "ADMIN",
    forSelf: true,
    reason: "Team lead",
  });
  assert.match(reqMail.subject, /ADMIN access request/);
  assert.match(reqMail.html, /Jane &lt;Tester&gt;/);
  assert.match(reqMail.text, /req_123/);

  const appMail = renderAccessApprovedEmail({
    name: "Jane",
    role: "admin",
  });
  assert.match(appMail.subject, /approved/i);
  assert.match(appMail.html, /admin/);
});
