Anniversaries (Minimal): Birthdays, anniversaries, countdowns and festivals on your calendar, solar or lunar.

![Anniversaries plugin preview](assets/preview.png)

Sorted by soonest, with the days left in plain sight.

Solar or lunar — the lunar side skips leap months on its own. Birthdays come with age, zodiac and constellation. Every entry also appears on NextTodo's calendar with a character in front of its title, so a glance tells them apart. All tasks are filed into one Anniversaries folder instead of cluttering the root.

## Four kinds

| Kind | For | What it adds |
|---|---|---|
| Countdown | Exams, trips, a baby due | Days left |
| Anniversary | First date, wedding | Big number flips between left and since |
| Birthday | Family and friends | Solar or lunar, age, zodiac, constellation |
| Festival | Spring Festival, Mid-Autumn | Common ones filled in with one tap |

## Usage

1. Download `plugin.zip` from this repository's [Releases](https://github.com/kasim77/nexttodo-anniversaries-plugin/releases), then pick it in Settings → Plugins → Add plugin → Install from file (or use `dist/plugin.zip` after building locally).
2. The left bar (the "Plugins" tab on phones) gains an "Anniversaries" page.
3. Tap "Add a day", name it, pick a kind and a date, and save.
4. Tap an entry for its details: the big number, lunar date, weekday, age, zodiac, note.
5. Tap the gear at the top right for settings, where you can set "start days early" (below).

## Folder and start date

### The Anniversaries folder

On first run the plugin creates an "Anniversaries" folder (named 「纪念日」 in the Chinese UI) and files every new or updated task into it. Existing tasks made before the folder existed are migrated automatically and idempotently. The folder id is kept in the plugin's own storage and shared across devices, recognised in both languages so it is never created twice. If the folder API is unavailable, tasks fall back to the root with no loss of function.

### Start each task N days early

The gear at the top right opens the only global setting, "Start days early", a `− N +` stepper from 0 to 30 days:

- **N > 0**: the task starts n days before the day and is due on the day. With 3 set, an anniversary shows up in the calendar and todos three days ahead.
- **N = 0**: no start date; the task appears only on the day itself.
- **Global**: one setting covers every entry. Changing it rebuilds all existing tasks at once, so there is no need to edit them one by one.
- **Follows repeats**: the start is recomputed as "day − N" on every sync, so when an annual anniversary rolls into the next year its start moves along with it and never stays in the past.

Note that the start date and a reminder are different things: the start decides when a task first appears in the calendar; the reminder decides on which day and at what time a notification fires.

## Lunar dates

Pick "Lunar" and choose the month and day directly. The plugin works out the solar day for this year and rolls to the same lunar day next year. The leap month is never used as the base, so a birthday cannot come twice in one year.

Conversion follows the same tables as the dates the State Council publishes, not the browser's ICU Chinese calendar — the latter is a day off around the 2027 Spring Festival.

## Showing icons on the calendar

The calendar draws small dots by default. Turn on "Write tasks' titles in the cells" in the calendar's settings to see "🎂 Sister's birthday" in the cell itself.

The character in front of the title carries the kind: ⏳ countdown, ⭐ anniversary, 🎂 birthday, 🎉 festival.

## Reminders

Each entry can remind you a number of days before, at a time you choose. The reminder rides on the NextTodo task, so it is a system notification on every platform.

The web app sends none; the desktop app does not send while it is closed, but catches up when reopened.

## Appearance

The filter bar and list sit in one rounded card. With the glass theme on, only that card is translucent — its opacity and blur follow the system theme while the rest of the page shows the wallpaper through. In dark mode the form and picker sheets have a lifted border and shadow so their edges are clear.

## Data

Kept in the plugin's own storage, synced across devices, up to 1 MB — including the folder id and the start-days setting. Each entry also owns a NextTodo task; deleting the task leaves the entry in place but takes it off the calendar.

## Development

You need Node.js 22.12 or later.

```bash
npm install
npm run dev     # reloads a few seconds after a change, with NextTodo's developer mode
npm run build   # makes dist/plugin.zip
npm run check -- --strict
npm test        # lunar, date arithmetic, folder filing and start-date tests
```

## What's new

### 2.22.0

- Renamed to "Anniversaries (Minimal)" with a shorter description.
- Removed scroll damping and softened top/bottom spring bounce; the top bar stays completely still.
- Reworked pinning: an inline "Pin" switch plus a slanted pin badge on the card corner; pinning and unpinning share a collapse → move → expand animation, with multiple pins ordered by soonest date.
- Pin state stays in sync with the "in / since" toggle and survives edits and reloads.
- Removed the note text box from all four forms; festivals now use a clean outlined star.
- Delete confirmation drops the dimming overlay for card shadow, and only Cancel / Delete dismiss it.
- Bottom sheets follow the Family Drawer animation, lock list scrolling while open, and the + button jumps straight to the selected category's form.
