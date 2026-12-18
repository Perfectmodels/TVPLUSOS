const assert = require("node:assert/strict");
const test = require("node:test");
const { conferenceJournalistCandidates, isConferenceJournalist } = require("../lib/conference-journalists.ts");
const user = (id, nom, roleMetier, roleMetiers = [], role = "pointeur") => ({ id, nom, roleMetier, roleMetiers, role });
const users = [
  user("j1", "Alice", "journaliste"), user("j2", "Bob", "correspondant"),
  user("j3", "Chantal", "presentateur", ["journaliste"]),
  user("j4", "David", "journaliste"), user("j5", "Eve", "journaliste"),
  user("tech", "François", "realisateur"), user("pending", "Gisèle", "journaliste", [], "en_attente"),
];
const participants = [{id:"j1",attendance:"present"},{id:"j2",attendance:"invite"},{id:"j3",attendance:"absent"},{id:"j5",attendance:"excuse"},{id:"tech",attendance:"present"}];
test("managers can select active JRI regardless of attendance or enrollment", () => {
  const candidates = conferenceJournalistCandidates(users,participants,true,"manager");
  assert.deepEqual(candidates.map(p=>[p.id,p.attendance]), [["j1","present"],["j2","invite"],["j3","absent"],["j4","non_inscrit"],["j5","excuse"]]);
});
test("individual journalists only submit for themselves when present", () => {
  assert.deepEqual(conferenceJournalistCandidates(users,participants,false,"j1").map(p=>p.id),["j1"]);
  assert.deepEqual(conferenceJournalistCandidates(users,participants,false,"j2"),[]);
  assert.deepEqual(conferenceJournalistCandidates(users,participants,false,"j4"),[]);
  assert.deepEqual(conferenceJournalistCandidates(users,participants,false,"tech"),[]);
});
test("primary and additional professional roles both work", () => {
  assert.equal(isConferenceJournalist([], "journaliste"), true);
  assert.equal(isConferenceJournalist(["correspondant"], "presentateur"), true);
  assert.equal(isConferenceJournalist(["realisateur"], "presentateur"), false);
});
