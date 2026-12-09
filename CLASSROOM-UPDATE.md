# Direction Adventure: classroom update

Keep the existing GitHub Pages URL. My Town, Riverside Town, Zoo, and Park Town
are the original four layouts, including Park Town's distinct lot sizes. Building
saves, profiles, and the Firebase project configuration have not been migrated.
Traffic lights are optional, tiny roadside markers. Select Traffic light from
Places, then tap a marked intersection. The Zoo still accepts only animals in
its enclosures. Use the eraser to remove markers and Save / Load to save them.

## Student and teacher flow
1. Students open the current GitHub link and choose a map. Join Class asks for a
   nickname, seat number, and the teacher's five-digit code. Firebase signs in
   anonymously in the background; no ChatGPT, Google, or student account setup.
2. The Classmates list opens automatically after joining a new classroom. A
   sitmate can accept or decline an invitation. Pairing is optional.
3. The teacher opens their existing teacher page, signs in as usual, opens the
   class, and presses Start timer. Students see the same deadline and can place
   buildings during the timer; at the deadline or Stop, editing is locked. The
   teacher can run another timer and should keep the room page open for roster
   updates and pairing. No student data is shared outside the joined room.
4. This first update does not include the private prototype's Treasure Hunt.

## Launch checklist (not yet deployed)
- Export the **current** Direction Adventure Realtime Database security rules
  from Firebase. Preserve a backup.
- Create and review a candidate via
  `node firebase/merge-classroom-rules.mjs current-rules.json candidate-rules.json`.
  It changes only the `rooms/$room/classroom` subtree, never the rest of the rules.
  Check the active project and review the rules yourself before applying.
- Test the merged rules in the emulator with made-up nicknames and seats before
  deploying. If changing the old rules manually, do not make the room/member
  collection public. Only classmates who joined a room may read the minimal
  roster, and invitations are visible only to their sender and recipient.
- Deploy the reviewed rules to the existing project, then merge/update the GitHub
  Pages source. Run a test with a demo class and two school-style devices/tabs.
  The frontend preserves the old Join Class behavior if the new classroom rules
  have not been enabled.
