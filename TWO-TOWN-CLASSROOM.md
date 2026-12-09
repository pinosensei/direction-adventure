# Two-town pair adventure

This is the classroom test revision, based on the student waiting lobby. It
preserves the GitHub Pages link, teacher panel, all four existing map layouts,
student profile, and local map saves.

1. Both students join by class code and pair in the lobby. The teacher starts
   the single shared building timer; both students build independently.
2. When building ends, each student confirms a private copy of their town.
   Each town needs at least four different places reachable from a road.
   Confirming does not alter the student's original map. After both confirm,
   one student chooses who will be Local first.
3. The Local says what is in town and taps each place to share its name and
   picture, not its position. Share at least four places to start exploring.
4. The Tourist follows directions on the same map layout, walks right next to
   a candidate plot, and taps it. Four different finds reveal the full town;
   a win never changes roles automatically.
5. Either partner can switch at the top at any time after choosing roles.
   Both towns retain their own talk, revealed places, and tourist position
   for the duration of the class. No second building timer is needed.
   Keep both tablets connected during play. Closing the class clears the copies.

## Release is on hold

The feature is tested with approved classroom rules plus an additive adventure
rules subtree. Do not deploy this test revision until the owner approves it.

1. Export the **currently published** Realtime Database rules and keep them as
   a backup. Prepare an additive candidate:
   `node firebase/merge-adventure-rules.mjs current-rules.json candidate-rules.json`.
   This adds only the adventure subtree; it never deploys.
2. Review the rules on the correct Direction Adventure Firebase project. The
   existing room and pairing rules stay as they are. Private towns are
   readable only by their owners and the existing teacher, not by partners.
3. Test with the Firebase Auth + RTDB emulators and dummy students.
   Run `node tests/maps.mjs`, `node tests/two-town.mjs`, and
   `node tests/two-town-emulator.mjs` (the last requires the demo emulators).
4. After approval, publish the reviewed rules and the GitHub Pages update, then
   run a demo class with two tablets before using it with students.
