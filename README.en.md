Anniversaries (Minimal) keeps birthdays, anniversaries, countdowns and festivals on one page, and puts them on NextTodo's calendar — solar or lunar.

Sorted by the soonest, with the days left in plain sight. Open an entry for the big number, the lunar date and the weekday; birthdays also work out age, zodiac and constellation. Every task lives in the plugin's own "Anniversaries" folder and leaves your own tasks untouched.

## How to use

1. Download `plugin.zip` from [Releases](https://github.com/kasim77/nexttodo-anniversaries-plugin/releases), then pick it in Settings → Plugins → Add plugin → Install from file. An "Anniversaries" page appears in the sidebar (under "Plugins" on phones).
2. Tap + to add a day: name it, pick a kind and a date, and save. With a kind tab selected, + starts that kind directly.
3. Tap an entry to expand it: tap the big number to flip between "left" and "since", use the "Pin" switch at the top right to keep it first, or edit / delete it there.
4. Each day appears in NextTodo's calendar and todos. To see "🎂 Friend's birthday" inside calendar cells, turn on "Write tasks' titles in the cells" in the calendar settings.

## Settings

The gear at the top right opens:

- **Task start**: how many days early a task starts showing, 0–30. At 3 an entry shows up in the calendar and todos three days ahead; at 0 it appears only on the day. Changing it updates all existing tasks at once.
- **Show age / years in tasks**: birthdays show "26th birthday", anniversaries show "1st anniversary".

## Permissions

This plugin asks for no permissions: it does not read or change your own tasks, and makes no network requests.

- Every task lives in an "Anniversaries" folder that the plugin made and owns; the plugin only creates, updates and deletes tasks inside that folder. Those tasks still show up in the calendar and todos as usual, and you can manage them normally.
- Records and settings are kept in the plugin's own storage, synced with your account, up to 1 MB.

## FAQ

- **How do lunar birthdays work?** Pick "Lunar" and choose the month and day; the plugin works out this year's solar date and rolls to the same lunar day next year. Leap months are never used as the base, so a birthday never comes twice in a year.
- **How do reminders arrive?** Each entry can remind you a number of days before, at a time you choose, as a system notification. The web app sends none; the desktop app does not send while closed, but catches up when reopened.
- **Upgrading from 2.22.0 or earlier?** From 2.23.0 tasks live in the plugin's own folder and the plugin no longer asks for write access. Entries that earlier versions made in a plain "Anniversaries" folder are left untouched; if you see duplicates, delete the old ones by hand.
