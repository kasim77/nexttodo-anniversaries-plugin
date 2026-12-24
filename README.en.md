Anniversaries (Minimal) keeps birthdays, anniversaries, countdowns and festivals on one page, and puts them on NextTodo's calendar — solar or lunar.

Sorted by the soonest, with the days left in plain sight. Open an entry for the big number, the lunar date and the weekday; birthdays also work out age, zodiac and constellation. Every task lives in the plugin's own "Anniversaries" folder and leaves your own tasks untouched.

## How to use

1. Download `plugin.zip` from [Releases](https://github.com/kasim77/nexttodo-anniversaries-plugin/releases), then pick it in Settings → Plugins → Add plugin → Install from file. An "Anniversaries" page appears in the sidebar (under "Plugins" on phones).
2. Tap + to add a day: name it, pick a kind and a date, and save. With a kind tab selected, + starts that kind directly.
3. Tap an entry to expand it: tap the big number to flip between "left" and "since", use the "Pin" switch at the top right to keep it first, or edit / delete it there.
4. Each day appears in NextTodo's calendar and todos. To see "🎂 Friend's birthday" inside calendar cells, turn on "Write tasks' titles in the cells" in the calendar settings.
5. For the home screen: turn "Home screen widget" off and on in settings to pop up the 4 steps, then follow them: pinch the home screen → tap Widgets or Cards at the bottom → search NextTodo or scroll to the Plugins group at the very bottom → tap "Plugin card" to drop it on the home screen, pick Anniversaries when Choose card shows up (if it doesn't, long-press the widget → Settings / Edit), then drag its frame to 2×2 or 2×4. It shows the nearest 1–3 days (3 by default; change under Days shown). At 2×4 each row has it all: the name, the birthday age or anniversary years ("60th birthday" / "10th anniversary"), the small date, and "in 4 days" on one line at the right, pinned ones marked "Pin". At 2×2 only the name and the days left show — no date, age or pin mark. Tapping opens the plugin. It recalculates for the new day after midnight.

## Settings

The gear at the top right opens:

- **Task start**: how many days early a task starts showing, 0–30. At 3 an entry shows up in the calendar and todos three days ahead; at 0 it appears only on the day. Changing it updates all existing tasks at once.
- **Show age / years**: birthdays show "26th birthday", anniversaries show "1st anniversary"; applies to task titles and the 2×4 widget (not 2×2).
- **Home screen widget**: on by default; publishes the Anniversaries card so widgets can pick it. Off withdraws it from the widget's card list.
- **Days shown**: how many of the nearest days the widget shows, 1–3 (3 by default).
- **Pinned first**: on, pinned days come first and, when there are more pinned days than the count above, only the nearest pinned ones show; off, everything is sorted by how close it is to today.
- **Add the home screen widget**: turn "Home screen widget" off and on in settings to pop up the 4 steps (pinch the home screen → Widgets / Cards at the bottom → search NextTodo or scroll to Plugins → drop Plugin card and pick Anniversaries → resize to 2×2 or 2×4). A plugin can't place a widget itself; Android only lets you add it from the home screen.

## Permissions

This plugin asks for no permissions: it does not read or change your own tasks, and makes no network requests.

- Every task lives in an "Anniversaries" folder that the plugin made and owns; the plugin only creates, updates and deletes tasks inside that folder. Those tasks still show up in the calendar and todos as usual, and you can manage them normally.
- Records and settings are kept in the plugin's own storage, synced with your account, up to 1 MB.

## FAQ

- **How do lunar birthdays work?** Pick "Lunar" and choose the month and day; the plugin works out this year's solar date and rolls to the same lunar day next year. Leap months are never used as the base, so a birthday never comes twice in a year.
- **How do reminders arrive?** Each entry can remind you a number of days before, at a time you choose, as a system notification. The web app sends none; the desktop app does not send while closed, but catches up when reopened.
- **Where is the home screen widget?** NextTodo shows plugin cards through its "Plugin card" widget: place it, resize it to 2×4 (or 2×2), then pick the "Anniversaries" card under "Anniversaries (Minimal)". 2×4 shows the name, age / years, date and days left; 2×2 shows just the name and days left. Needs NextTodo 1.4.1304 or later (plugin API 1.7; the Plugin card widget arrived in 1.2.1154); older NextTodo asks you to update first.
- **Can't find the widget?** 1) Pinch the home screen with two fingers (or press and hold an empty spot) → tap Widgets or Cards at the bottom → search NextTodo at the top, or scroll to the Plugins group at the very bottom and look under NextTodo for Plugin card. 2) If it's still missing, check the version in NextTodo's Settings → About, update to 1.4.1304 or later (the Plugin card widget arrived in 1.2.1154), open NextTodo once, then reboot. 3) The built-in Calendar Anniversary card is not from this plugin; look under NextTodo for Plugin card.
- **Upgrading from 2.22.0 or earlier?** From 2.23.0 tasks live in the plugin's own folder and the plugin no longer asks for write access. Entries that earlier versions made in a plain "Anniversaries" folder are left untouched; if you see duplicates, delete the old ones by hand.
