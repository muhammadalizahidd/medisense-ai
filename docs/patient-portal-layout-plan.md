# Patient portal: new layout

Approved and built 30 Dec 2026. The draft it follows:
`design-reference/patient-portal/new-layout.html` (sample details; open it in a browser).

It changes the layout of the website portal (`/patient`). The rules in `docs/patient-portal-plan.md`,
the card style and the colours stay. The phone app (`/mobile/patient`) keeps its own look.

## 1. What is wrong today

- **Home looks empty.** 141 of the 159 patients on file have no visit booked, so most people see a
  row of zeros and a blank "Nothing is booked" box.
- **Nine menu items, several nearly empty.** Telehealth is a filtered copy of Appointments. Requests
  is a short list. Documents is one list. Account is already in the profile menu.
- **The same number appears several times.** Inner pages repeat the count cards above filters that
  show the same counts.
- **The menu takes 288px** of every page for items people rarely use.

## 2. The menu: nine items become four, across the top

| Today        | Goes to                                                          |
| ------------ | ---------------------------------------------------------------- |
| Home         | **Home**                                                         |
| Appointments | **Visits**                                                       |
| Telehealth   | Visits. A video visit has its own Join button there and on Home  |
| Care plan    | **Care**, Plan                                                   |
| Documents    | Care, Documents                                                  |
| Requests     | Care, Therapy requests. The Request therapy button stays on Home |
| Messages     | **Messages**                                                     |
| My family    | Profile menu, under "Whose care", and a panel on Home            |
| Account      | Profile menu only                                                |

- **Top bar:** logo, the four items, Ask Medisense, and one profile button.
- **Profile menu:** whose care you're looking at, Manage my family, Account, Appearance, Mobile app,
  Guide, Sign out. It replaces the separate person switcher.
- **Looking at someone else:** a strip under the bar on every page says "You're looking at Mia's
  care" with "Back to mine", and the profile button shows Mia. Nobody acts on the wrong person.
- **Phones:** the same four items sit in a bar at the bottom.
- **Old links keep working.** `/patient/appointments`, `/telehealth`, `/documents`, `/requests` and
  `/care` lead to the matching new place, so notifications and bookmarks don't break.

## 3. Home

The four cards stay as they are. Below them:

1. **Next visit**, the main panel: date, time, therapist, place, what to prepare, then Ask to change,
   Add to calendar and Cancel. A video visit shows Join here.
   - **Nothing booked:** the panel lists each therapist they can see, the last visit, and a Request a
     visit button that opens with that service chosen.
   - **Waiting on the patient:** new times offered, or a question about another therapist, come first.
   - **New patient:** the panel follows their therapy request: sent, accepted, finding a therapist.
2. **This week at home:** the weekly check-in and each home activity, answered or logged from here.
3. **Care team**, with Message. A service still being matched is one line.
4. **New documents**, opened from here.
5. **My family:** each person's next visit, with Open.
6. **Goals**, in the left column: where they started, now, and the goal. A bar shows only when the
   goal is a number, because a bar on "help from one person" would invent progress.

On wide screens "Before the visit" sits at the top of the right column, and the last panel in the
shorter column grows, so both columns end on the same line (asked for 29 Dec 2026).

**Rule for the page:** a panel with nothing in it is left out, or offers the next step. There are no
blank boxes. Recent activity moves to Account.

## 4. The other pages

- **Visits:** Coming up, Asked for and Past, listed by month, with the chosen visit beside the list.
  The three count cards go, since the filters show the counts.
- **Care:** Plan, Documents and Therapy requests, each with its own address. If the patient has more
  than one plan, each service gets its own section.
- **Messages:** see section 5.
- **My family:** one card per person, then requests. "How linking works" and the long link form move
  into a sheet behind "Link an existing patient".
- **Account:** same details as now, plus recent activity.

## 5. Messages: therapists shown as family

**Cause.** The filter lists the people linked to the account. Harper's account has 12 links, and two
of those patients, Noah Bennett and Ethan Walsh, have the same names as therapists. Eleven of the
twelve were made by old referrals, before referring and family were separated.

**Fix in the design**

- The filter is headed "Chats about" and reads Everyone, You, then family by first name.
- Chats are grouped under "About you" and "About Mia", with the therapist as the row.
- When looking at one person's care, their chats show first.

**Fix in the data.** Done 30 Dec 2026 with the owner's approval: the 13 links that old referrals made
(11 on Harper's account, 2 on others) are marked Revoked, not deleted. Noah Bennett's link was
approved by staff, so it stays until the team checks it.

## 6. States to cover

Loading, error with Retry, no plan yet, no therapist yet, nothing booked, nobody in the family, a
family member with only some parts shared (the hidden parts leave the menu and Home), long names, 12
or more family members (the menu scrolls), and the AI switch off (Ask Medisense hidden).

## 7. Building it

1. Top bar, profile menu, phone bar, the "looking at" strip and old links.
2. Home.
3. Visits with video visits, and Care with its three parts.
4. Messages, My family and Account.
5. Page guides, Ask Medisense links and notification links to the new places.
6. Testing on a separate database: every action again, keyboard use, and 390, 768, 1280 and 1440px.

No new API routes or stored data are needed. `CLAUDE.md` and `CLAUDE.design.md` are updated with the
portal's top menu when it is built.
