Keep birthdays, anniversaries, countdowns, festivals and your life days on one page, soonest first, with the days left in plain sight.

Solar or lunar — the lunar side skips leap months on its own. Birthdays come with age, zodiac and constellation; a life day counts years, months and days. Every entry also appears on NextTodo's calendar with a character in front of its title, so a glance tells them apart.

## Five kinds

| Kind | For | What it adds |
|---|---|---|
| Countdown | Exams, trips, a baby due | Days left |
| Anniversary | First date, wedding | Big number flips between left and since |
| Birthday | Family and friends | Solar or lunar, age, zodiac, constellation |
| Festival | Spring Festival, Mid-Autumn | Common ones filled in with one tap |
| Life day | The day you were born | Years, months, days lived, and the total |

## Usage

1. Download `plugin.zip` from this repository's Releases, then pick it in Settings → Plugins → Add plugin → Install from file (or use `dist/plugin.zip` after building locally).
2. The left bar (the "Plugins" tab on phones) gains an "Anniversaries" page.
3. Tap "Add a day", name it, pick a kind and a date, and save.
4. Tap an entry for its details: the big number, lunar date, weekday, age, zodiac, note.

## Lunar dates

Pick "Lunar" and choose the month and day directly. The plugin works out the solar day for this year and rolls to the same lunar day next year. The leap month is never used as the base, so a birthday cannot come twice in one year.

Conversion follows the same tables as the dates the State Council publishes, not the browser's ICU Chinese calendar — the latter is a day off around the 2027 Spring Festival.

## Showing icons on the calendar

The calendar draws small dots by default. Turn on "Write tasks' titles in the cells" in the calendar's settings to see "🎂 Sister's birthday" in the cell itself.

The character in front of the title carries the kind: ⏳ countdown, ⭐ anniversary, 🎂 birthday, 🎉 festival, 🌱 life day.

## Reminders

Each entry can remind you a number of days before, at a time you choose. The reminder rides on the NextTodo task, so it is a system notification on every platform.

The web app sends none; the desktop app does not send while it is closed, but catches up when reopened.

## Data

Kept in the plugin's own storage, synced across devices, up to 1 MB. Each entry also owns a NextTodo task; deleting the task leaves the entry in place but takes it off the calendar.

## What this cannot do

The plugin runs in NextTodo's sandbox, so a few things from apps like 时光序 are out of reach:

- No home-screen widget — NextTodo's widgets do not load plugins.
- No WeChat, SMS or phone-call reminders, only system notifications.
- No passcode lock.
- A task's badge holds text and one of four colours, not a custom icon, so the icon is a character in the title.

## Development

You need Node.js 22.12 or later.

```bash
npm install
npm run dev     # reloads a few seconds after a change, with NextTodo's developer mode
npm run build   # makes dist/plugin.zip
npm run check -- --strict
node test.mjs   # tests for the lunar and date arithmetic
```
