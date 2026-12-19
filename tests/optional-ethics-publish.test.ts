import test from "node:test";
import assert from "node:assert/strict";
import { checkResearcherPublishAgreements } from "../lib/governance/policies";

test("checkResearcherPublishAgreements blocks until Charter, Code of Conduct, and DPA are accepted", () => {
  const none = checkResearcherPublishAgreements({});
  assert.equal(none.canPublishStudy, false);
  assert.deepEqual(none.missingPolicyKeys, ["charter", "code-of-conduct", "dpa"]);

  const partial = checkResearcherPublishAgreements({
    codeOfConductAcceptedAt: new Date(),
    dpaAcceptedAt: new Date(),
  });
  assert.equal(partial.canPublishStudy, false);
  assert.deepEqual(partial.missingPolicyKeys, ["charter"]);

  const allAccepted = checkResearcherPublishAgreements({
    charterAcceptedAt: new Date(),
    codeOfConductAcceptedAt: new Date(),
    dpaAcceptedAt: new Date(),
  });
  assert.equal(allAccepted.canPublishStudy, true);
  assert.deepEqual(allAccepted.missingPolicyKeys, []);
});
